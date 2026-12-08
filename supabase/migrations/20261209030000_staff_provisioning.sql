-- Staff roles only for accounts an admin provisioned (security audit 8 Dec).
-- Admin-created accounts carry app_metadata.staff_provisioned = true (set by the server, never
-- editable by the user). A reporter who saved their own account (email not verified) can no
-- longer be promoted, so squatting a future staff member's email gains nothing.
-- Same function as in 20261209010000_admin_accounts.sql, plus the 'not_provisioned' result.

create or replace function public.admin_change_account(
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
  subject_is_provisioned boolean;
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
  -- Reporters create their own accounts without proving the email is theirs. Such an account
  -- must never become staff: whoever squatted a future staff member's email knows its password.
  select coalesce((u.raw_app_meta_data ->> 'staff_provisioned')::boolean, false)
    into subject_is_provisioned from auth.users u where u.id = p_subject;
  if p_role in ('responder', 'supervisor', 'admin') and current_row.role = 'reporter' and not coalesce(subject_is_provisioned, false) then
    return 'not_provisioned';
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
