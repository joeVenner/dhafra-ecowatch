-- Responder sign-in: an anonymous user redeems the invite code to become a responder.
-- Attempts are rate limited per user so the code cannot be guessed by brute force.

create table public.invite_attempts (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index invite_attempts_user_created_idx on public.invite_attempts (user_id, created_at desc);
create index invite_attempts_created_idx on public.invite_attempts (created_at desc);
alter table public.invite_attempts enable row level security;
revoke all on public.invite_attempts from anon, authenticated;
revoke all on sequence public.invite_attempts_id_seq from anon, authenticated;

-- Records an attempt. Returns 'ok', 'user_limit', or 'global_limit'. The global ceiling
-- matters because anonymous identities are cheap: a per-user limit alone is not enough.
create function public.reserve_invite_attempt(p_user_id uuid, p_hourly_limit int, p_global_hourly_limit int)
returns text
language plpgsql
set search_path = ''
as $$
declare
  recent int;
  recent_global int;
begin
  if p_hourly_limit is null or p_hourly_limit <= 0 or p_global_hourly_limit is null or p_global_hourly_limit <= 0 then
    return 'user_limit';
  end if;
  -- One global lock: invite attempts are rare, and it makes the global count exact.
  perform pg_advisory_xact_lock(hashtext('invite_attempt'));
  select count(*) into recent
    from public.invite_attempts
   where user_id = p_user_id
     and created_at > now() - interval '1 hour';
  if recent >= p_hourly_limit then
    return 'user_limit';
  end if;
  select count(*) into recent_global
    from public.invite_attempts
   where created_at > now() - interval '1 hour';
  if recent_global >= p_global_hourly_limit then
    return 'global_limit';
  end if;
  insert into public.invite_attempts (user_id) values (p_user_id);
  return 'ok';
end;
$$;

-- Raises a reporter to responder (never changes an admin) and records it in the audit trail.
-- Returns the resulting role, or null when the profile does not exist.
create function public.promote_to_responder(p_user_id uuid, p_nickname text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  current_role_name text;
begin
  select role into current_role_name from public.profiles where id = p_user_id for update;
  if current_role_name is null then
    return null;
  end if;
  update public.profiles
     set role = case when role = 'reporter' then 'responder' else role end,
         nickname = coalesce(p_nickname, nickname)
   where id = p_user_id;
  if current_role_name = 'reporter' then
    insert into public.audit_events (actor_id, from_status, to_status, note)
    values (p_user_id, 'role:reporter', 'role:responder', 'invite code redeemed');
  end if;
  return case when current_role_name = 'reporter' then 'responder' else current_role_name end;
end;
$$;

revoke all on function public.reserve_invite_attempt(uuid, int, int) from public, anon, authenticated;
revoke all on function public.promote_to_responder(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_invite_attempt(uuid, int, int) to service_role;
grant execute on function public.promote_to_responder(uuid, text) to service_role;
