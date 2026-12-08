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

-- Account and role changes are audited against the person they affect. No cascade: accounts are
-- disabled, never deleted, so an audit row can never lose who it was about.
alter table public.audit_events add column subject_id uuid references public.profiles (id);
create index audit_events_subject_idx on public.audit_events (subject_id) where subject_id is not null;
