-- Phase B (B1): a dollar budget for the new AI tools (mission planner, hotspots, assistant).
-- Reporting and clean-up checks keep their own call cap (reserve_ai_attempt) and are never
-- blocked by this budget. Every call reserves a worst-case cost first and settles the real
-- cost afterwards, so a day can never be overspent by concurrent calls.

create table public.ai_spend_events (
  id bigserial primary key,
  user_id uuid references public.profiles (id) on delete set null,
  tool text not null check (tool ~ '^[a-z_]{1,40}$'),
  reserved_usd numeric(10, 6) not null check (reserved_usd >= 0),
  actual_usd numeric(10, 6) check (actual_usd >= 0),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index ai_spend_events_created_idx on public.ai_spend_events (created_at desc);
create index ai_spend_events_user_created_idx on public.ai_spend_events (user_id, created_at desc);
alter table public.ai_spend_events enable row level security;
revoke all on public.ai_spend_events from anon, authenticated;
revoke all on sequence public.ai_spend_events_id_seq from anon, authenticated;

-- Reserves p_usd for one call of p_tool by p_user_id. Today's spend counts settled calls at
-- their real cost and open ones at their reservation. One global lock serialises
-- reservations (volumes are tiny), so two calls can never both pass on the last cents.
-- Returns the event id, or null with p_reason set: 'user_limit' or 'budget'.
create function public.reserve_ai_spend(
  p_user_id uuid,
  p_tool text,
  p_usd numeric,
  p_daily_budget_usd numeric,
  p_hourly_limit int,
  out event_id bigint,
  out reason text
)
language plpgsql
set search_path = ''
as $$
declare
  spent numeric;
  recent int;
begin
  if p_usd is null or p_usd < 0 or p_daily_budget_usd is null or p_daily_budget_usd <= 0 then
    reason := 'budget';
    return;
  end if;
  if p_hourly_limit is null or p_hourly_limit <= 0 then
    reason := 'user_limit';
    return;
  end if;
  perform pg_advisory_xact_lock(hashtext('ai_spend'));
  if p_user_id is not null then
    select count(*) into recent
      from public.ai_spend_events
     where user_id = p_user_id
       and created_at > now() - interval '1 hour';
    if recent >= p_hourly_limit then
      reason := 'user_limit';
      return;
    end if;
  end if;
  select coalesce(sum(coalesce(actual_usd, reserved_usd)), 0) into spent
    from public.ai_spend_events
   where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  if spent + p_usd > p_daily_budget_usd then
    reason := 'budget';
    return;
  end if;
  insert into public.ai_spend_events (user_id, tool, reserved_usd)
  values (p_user_id, p_tool, p_usd)
  returning id into event_id;
  reason := 'ok';
end;
$$;

-- Records the real cost of a reserved call (0 when the call failed before any tokens).
create function public.settle_ai_spend(p_event_id bigint, p_actual_usd numeric)
returns void
language sql
set search_path = ''
as $$
  update public.ai_spend_events
     set actual_usd = greatest(coalesce(p_actual_usd, reserved_usd), 0),
         settled_at = now()
   where id = p_event_id
     and settled_at is null;
$$;

revoke execute on function public.reserve_ai_spend(uuid, text, numeric, numeric, int) from public, anon, authenticated;
revoke execute on function public.settle_ai_spend(bigint, numeric) from public, anon, authenticated;
grant execute on function public.reserve_ai_spend(uuid, text, numeric, numeric, int) to service_role;
grant execute on function public.settle_ai_spend(bigint, numeric) to service_role;
