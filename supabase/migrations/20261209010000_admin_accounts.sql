-- Admin panel: list accounts and change role / disabled state with guards and audit.
-- Additive only (new functions); nothing live calls them yet.

-- Named accounts (staff, and reporters who created an optional account). Anonymous
-- reporters are not listed: there is nothing to manage and no name to show.
create function public.admin_list_accounts(p_limit int default 500)
returns table (
  id uuid,
  email text,
  role text,
  nickname text,
  is_disabled boolean,
  points int,
  created_at timestamptz,
  last_sign_in_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, u.email::text, p.role, p.nickname, p.is_disabled, p.points, p.created_at, u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role <> 'reporter' or coalesce(u.is_anonymous, false) = false
  order by (p.role = 'reporter'), p.role, u.email
  limit least(greatest(p_limit, 1), 1000);
$$;

-- Changes one account's role and/or disabled flag. Guards, in one transaction:
--   * nobody changes their own role or disables themselves (no self-lockout),
--   * the last active admin can be neither demoted nor disabled.
--   * the acting admin is re-checked here (still an active admin when the change commits),
--   * staff roles are never given to anonymous sessions.
-- Returns 'ok', 'not_found', 'self', 'last_admin', 'invalid_role', 'forbidden' or 'anonymous_subject'.
create function public.admin_change_account(
  p_subject uuid,
  p_actor uuid,
  p_role text,
  p_disabled boolean,
  p_note text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_row public.profiles%rowtype;
  subject_is_anonymous boolean;
  active_admins int;
  loses_admin boolean;
begin
  if p_role is not null and p_role not in ('reporter', 'responder', 'supervisor', 'admin') then
    return 'invalid_role';
  end if;
  if p_subject = p_actor then
    return 'self';
  end if;
  -- Serialise admin changes: lock every active admin row (in a fixed order, so two concurrent
  -- changes cannot deadlock) before counting them.
  perform 1 from public.profiles where role = 'admin' and not is_disabled order by id for update;
  if not exists (select 1 from public.profiles where id = p_actor and role = 'admin' and not is_disabled) then
    return 'forbidden';
  end if;
  select * into current_row from public.profiles where id = p_subject for update;
  if not found then
    return 'not_found';
  end if;
  select coalesce(u.is_anonymous, false) into subject_is_anonymous from auth.users u where u.id = p_subject;
  if p_role in ('responder', 'supervisor', 'admin') and p_role <> current_row.role and coalesce(subject_is_anonymous, true) then
    return 'anonymous_subject';
  end if;

  loses_admin := current_row.role = 'admin' and not current_row.is_disabled
    and ((p_role is not null and p_role <> 'admin') or coalesce(p_disabled, false));
  if loses_admin then
    select count(*) into active_admins from public.profiles where role = 'admin' and not is_disabled;
    if active_admins <= 1 then
      return 'last_admin';
    end if;
  end if;

  if p_role is not null and p_role <> current_row.role then
    update public.profiles set role = p_role where id = p_subject;
    insert into public.audit_events (actor_id, subject_id, from_status, to_status, note)
    values (p_actor, p_subject, 'role:' || current_row.role, 'role:' || p_role, left(p_note, 500));
  end if;
  if p_disabled is not null and p_disabled <> current_row.is_disabled then
    update public.profiles set is_disabled = p_disabled where id = p_subject;
    insert into public.audit_events (actor_id, subject_id, from_status, to_status, note)
    values (
      p_actor, p_subject,
      case when current_row.is_disabled then 'account:disabled' else 'account:active' end,
      case when p_disabled then 'account:disabled' else 'account:active' end,
      left(p_note, 500)
    );
  end if;
  return 'ok';
end;
$$;

revoke execute on function public.admin_list_accounts(int) from public, anon, authenticated;
revoke execute on function public.admin_change_account(uuid, uuid, text, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_list_accounts(int) to service_role;
grant execute on function public.admin_change_account(uuid, uuid, text, boolean, text) to service_role;

-- Emails for a handful of account ids (the activity feed), instead of loading every account.
create function public.admin_emails_for(p_ids uuid[])
returns table (id uuid, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.email::text from auth.users u where u.id = any(p_ids[1:200]);
$$;
revoke execute on function public.admin_emails_for(uuid[]) from public, anon, authenticated;
grant execute on function public.admin_emails_for(uuid[]) to service_role;
