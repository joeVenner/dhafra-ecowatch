-- Security audit follow-up: count every paid AI attempt, not only stored reports.

create table public.ai_attempts (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index ai_attempts_user_created_idx on public.ai_attempts (user_id, created_at desc);
alter table public.ai_attempts enable row level security;
revoke all on public.ai_attempts from anon, authenticated;
revoke all on sequence public.ai_attempts_id_seq from anon, authenticated;

-- Atomically checks the caller's hourly limit and the global daily cap, then records
-- the attempt. The per-user advisory lock serialises parallel requests from one user.
-- Returns 'ok', 'user_limit' or 'daily_cap'.
create function public.reserve_ai_attempt(p_user_id uuid, p_hourly_limit int, p_daily_cap int)
returns text
language plpgsql
set search_path = ''
as $$
declare
  recent int;
begin
  if p_hourly_limit is null or p_hourly_limit <= 0 then
    return 'user_limit';
  end if;
  perform pg_advisory_xact_lock(hashtext('ai_attempt:' || p_user_id::text));
  select count(*) into recent
    from public.ai_attempts
   where user_id = p_user_id
     and created_at > now() - interval '1 hour';
  if recent >= p_hourly_limit then
    return 'user_limit';
  end if;
  if not public.reserve_ai_call(p_daily_cap) then
    return 'daily_cap';
  end if;
  insert into public.ai_attempts (user_id) values (p_user_id);
  return 'ok';
end;
$$;

-- Idempotent spot creation: refuses a report that already has a spot.
create or replace function public.create_spot_from_report(
  p_report_id uuid,
  p_waste_types text[],
  p_amount text,
  p_animal_risk text,
  p_scene text,
  p_priority_level text,
  p_priority_score int,
  p_priority_reasons jsonb,
  p_needs_review boolean,
  p_is_hazard boolean
)
returns uuid
language sql
set search_path = ''
as $$
  insert into public.spots (
    location, waste_types, amount, animal_risk, scene,
    priority_level, priority_score, priority_reasons, needs_review, is_hazard
  )
  select r.location, p_waste_types, p_amount, p_animal_risk, p_scene,
         p_priority_level, p_priority_score, p_priority_reasons, p_needs_review, p_is_hazard
  from public.reports r
  where r.id = p_report_id
    and r.spot_id is null
  returning id;
$$;

revoke execute on function public.reserve_ai_attempt(uuid, int, int) from public, anon, authenticated;
grant execute on function public.reserve_ai_attempt(uuid, int, int) to service_role;
