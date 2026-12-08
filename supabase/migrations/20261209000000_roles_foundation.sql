-- Role foundation for staff panels (expansion phase A). Additive only: the code that is live
-- today never writes the new role or columns, so this is safe to apply before deploying.
--
-- Roles (database name -> UI name): reporter -> user, responder -> worker,
-- supervisor -> worker admin (new), admin -> admin.

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('reporter', 'responder', 'supervisor', 'admin'));

alter table public.label_events drop constraint label_events_actor_role_check;
alter table public.label_events
  add constraint label_events_actor_role_check check (actor_role in ('reporter', 'responder', 'supervisor', 'admin'));

-- A disabled account keeps its history but every API call is refused.
alter table public.profiles add column is_disabled boolean not null default false;

-- A worker admin can assign a spot to one worker. Assignment is advice, not a lock:
-- claiming still decides who is cleaning it.
alter table public.spots add column assigned_to uuid references public.profiles (id) on delete set null;
alter table public.spots add column assigned_at timestamptz;
create index spots_assigned_to_idx on public.spots (assigned_to) where assigned_to is not null;

-- Account and role changes are audited against the person they affect. Deleting a person
-- (a data deletion request) keeps the audit row but drops the link to them.
alter table public.audit_events add column subject_id uuid references public.profiles (id) on delete set null;
create index audit_events_subject_idx on public.audit_events (subject_id) where subject_id is not null;

-- Changes a person's role and writes the audit row in one transaction, so a role can never
-- change without a record. Returns the previous role, or null if the profile does not exist.
create function public.set_role_audited(p_subject uuid, p_role text, p_actor uuid, p_note text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_role text;
begin
  select role into previous_role from public.profiles where id = p_subject for update;
  if previous_role is null then
    return null;
  end if;
  update public.profiles set role = p_role where id = p_subject;
  insert into public.audit_events (actor_id, subject_id, from_status, to_status, note)
  values (p_actor, p_subject, 'role:' || previous_role, 'role:' || p_role, left(p_note, 500));
  return previous_role;
end;
$$;
revoke execute on function public.set_role_audited(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.set_role_audited(uuid, text, uuid, text) to service_role;
