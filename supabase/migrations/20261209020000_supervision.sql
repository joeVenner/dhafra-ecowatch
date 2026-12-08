-- Worker admin (supervisor) tools: assign spots to workers, and review doubtful items.
-- Every function re-checks the acting person inside the transaction and writes an audit row.

-- A reopened spot pays no points when it is cleaned again (no reopen-and-reclean farming).
alter table public.spots add column reopened_at timestamptz;

-- True when this profile is an active worker admin or admin.
create function public.is_active_reviewer(p_actor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = p_actor and role in ('supervisor', 'admin') and not is_disabled
  );
$$;

-- Assigns an open or claimed spot to an active worker, or clears the assignment (p_assignee null).
-- Returns 'ok', 'forbidden', 'not_found', 'not_assignable' or 'invalid_assignee'.
create function public.assign_spot(p_spot uuid, p_assignee uuid, p_actor uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_spot public.spots%rowtype;
begin
  if not public.is_active_reviewer(p_actor) then
    return 'forbidden';
  end if;
  select * into current_spot from public.spots where id = p_spot for update;
  if not found then
    return 'not_found';
  end if;
  if current_spot.status not in ('open', 'claimed') then
    return 'not_assignable';
  end if;
  if p_assignee is not null and not exists (
    select 1 from public.profiles
    where id = p_assignee and role in ('responder', 'supervisor', 'admin') and not is_disabled
  ) then
    return 'invalid_assignee';
  end if;
  if current_spot.assigned_to is not distinct from p_assignee then
    return 'ok';
  end if;
  update public.spots
     set assigned_to = p_assignee,
         assigned_at = case when p_assignee is null then null else now() end
   where id = p_spot;
  insert into public.audit_events (spot_id, actor_id, subject_id, from_status, to_status)
  values (
    p_spot, p_actor, p_assignee,
    'assign:' || coalesce(current_spot.assigned_to::text, 'none'),
    'assign:' || coalesce(p_assignee::text, 'none')
  );
  return 'ok';
end;
$$;

-- Review actions on one spot:
--   approve: clear needs_review (status unchanged)
--   flag:    open or claimed -> flagged (hidden from public pages; claim and assignment cleared)
--   unflag:  flagged -> open
--   reopen:  a doubtful (needs_review) cleaned spot -> open; points already given are kept,
--            and none are paid again when it is cleaned a second time
-- Returns 'ok', 'forbidden', 'not_found', 'wrong_status' or 'invalid_action'.
create function public.review_spot(p_spot uuid, p_action text, p_actor uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_spot public.spots%rowtype;
  next_status text;
begin
  if not public.is_active_reviewer(p_actor) then
    return 'forbidden';
  end if;
  select * into current_spot from public.spots where id = p_spot for update;
  if not found then
    return 'not_found';
  end if;

  if p_action = 'approve' then
    -- A clean-up waiting for its decision is settled there, not here.
    if not current_spot.needs_review or current_spot.status = 'pending_review' then
      return 'wrong_status';
    end if;
    update public.spots set needs_review = false where id = p_spot;
    insert into public.audit_events (spot_id, actor_id, from_status, to_status, note)
    values (p_spot, p_actor, current_spot.status, current_spot.status, 'review:approved');
    return 'ok';
  end if;

  next_status := case
    when p_action = 'flag' and current_spot.status in ('open', 'claimed') then 'flagged'
    when p_action = 'unflag' and current_spot.status = 'flagged' then 'open'
    when p_action = 'reopen' and current_spot.status = 'cleaned' and current_spot.needs_review then 'open'
    else null
  end;
  if p_action not in ('flag', 'unflag', 'reopen') then
    return 'invalid_action';
  end if;
  if next_status is null then
    return 'wrong_status';
  end if;

  update public.spots
     set status = next_status,
         needs_review = false,
         claimed_by = null,
         claimed_at = null,
         assigned_to = null,
         assigned_at = null,
         cleaned_at = case when p_action = 'reopen' then null else cleaned_at end,
         kg_removed = case when p_action = 'reopen' then null else kg_removed end,
         bags_filled = case when p_action = 'reopen' then null else bags_filled end,
         reopened_at = case when p_action = 'reopen' then now() else reopened_at end
   where id = p_spot;
  -- The note keeps what was cleared, so the trail can be read back.
  insert into public.audit_events (spot_id, actor_id, from_status, to_status, note)
  values (
    p_spot, p_actor, current_spot.status, next_status,
    'review:' || p_action
      || '; claimed_by ' || coalesce(current_spot.claimed_by::text, 'none')
      || '; assigned_to ' || coalesce(current_spot.assigned_to::text, 'none')
      || '; needs_review ' || current_spot.needs_review::text
  );
  return 'ok';
end;
$$;

-- Same as before (cleanup_flow), except that a reopened spot pays no points when cleaned again.
create or replace function public.decide_cleanup(
  p_cleanup_id uuid,
  p_actor_id uuid,
  p_is_admin boolean,
  p_decision text,
  p_note text,
  p_to_status text,
  p_responder_points int,
  p_reporter_points int
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  c public.cleanups%rowtype;
  spot_status text;
  spot_reopened_at timestamptz;
  reporter uuid;
begin
  select * into c from public.cleanups where id = p_cleanup_id for update;
  if not found then
    return 'not_found';
  end if;
  if c.responder_id <> p_actor_id and not coalesce(p_is_admin, false) then
    return 'forbidden';
  end if;
  if c.decided_at is not null then
    return 'already_decided';
  end if;
  select status, reopened_at into spot_status, spot_reopened_at from public.spots where id = c.spot_id for update;
  if spot_status is distinct from 'pending_review' then
    return 'wrong_status';
  end if;
  -- A spot closes only when a person confirms an AI "cleaned" verdict.
  if p_to_status = 'cleaned' and not (c.ai_verdict = 'cleaned' and p_decision = 'confirmed') then
    return 'inconsistent';
  end if;
  if p_to_status not in ('cleaned', 'open') then
    return 'inconsistent';
  end if;
  if (coalesce(p_responder_points, 0) > 0 or coalesce(p_reporter_points, 0) > 0) and p_to_status <> 'cleaned' then
    return 'inconsistent';
  end if;
  if coalesce(p_responder_points, 0) not between 0 and 100 or coalesce(p_reporter_points, 0) not between 0 and 100 then
    return 'inconsistent';
  end if;

  update public.cleanups
     set human_verdict = p_decision, human_note = p_note, decided_at = now()
   where id = p_cleanup_id;

  update public.spots
     set status = p_to_status,
         claimed_by = null,
         claimed_at = null,
         cleaned_at = case when p_to_status = 'cleaned' then now() else cleaned_at end,
         kg_removed = case when p_to_status = 'cleaned' then coalesce(c.kg_removed, kg_removed) else kg_removed end,
         bags_filled = case when p_to_status = 'cleaned' then coalesce(c.bags_filled, bags_filled) else bags_filled end,
         -- A low-confidence AI "cleaned" stays closed but is queued for a second look.
         needs_review = needs_review or (p_to_status = 'cleaned' and c.ai_output ->> 'confidence' = 'low')
   where id = c.spot_id;

  insert into public.audit_events (spot_id, actor_id, from_status, to_status, evidence_path, note)
  values (c.spot_id, p_actor_id, 'pending_review', p_to_status, c.after_photo_path,
          'decision ' || p_decision || '; AI ' || coalesce(c.ai_verdict, 'none'));

  -- Points were paid when this spot was first cleaned; a reopened spot pays none again.
  if spot_reopened_at is not null then
    return 'ok';
  end if;
  if p_responder_points > 0 and not exists (
    select 1 from public.reports r where r.spot_id = c.spot_id and r.reporter_id = c.responder_id
  ) then
    perform public.add_points(c.responder_id, p_responder_points);
  end if;
  if p_reporter_points > 0 then
    for reporter in
      select distinct r.reporter_id from public.reports r
       where r.spot_id = c.spot_id and r.reporter_id is not null and r.reporter_id <> c.responder_id
    loop
      perform public.add_points(reporter, p_reporter_points);
    end loop;
  end if;
  return 'ok';
end;
$$;

-- Active workers with their current load. Emails only for named accounts.
create function public.supervise_team()
returns table (
  id uuid,
  email text,
  nickname text,
  role text,
  assigned_open int,
  claimed int,
  cleaned_7d int
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id,
         case when coalesce(u.is_anonymous, false) then null else u.email::text end,
         p.nickname,
         p.role,
         (select count(*)::int from public.spots s where s.assigned_to = p.id and s.status in ('open', 'claimed', 'pending_review')),
         (select count(*)::int from public.spots s where s.claimed_by = p.id and s.status in ('claimed', 'pending_review')),
         (select count(*)::int from public.cleanups c
            where c.responder_id = p.id and c.human_verdict = 'confirmed' and c.ai_verdict = 'cleaned'
              and c.decided_at > now() - interval '7 days')
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.role in ('responder', 'supervisor', 'admin') and not p.is_disabled
  order by p.role, p.created_at
  limit 200;
$$;

revoke execute on function public.is_active_reviewer(uuid) from public, anon, authenticated;
revoke execute on function public.assign_spot(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.review_spot(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public.supervise_team() from public, anon, authenticated;
grant execute on function public.is_active_reviewer(uuid) to service_role;
grant execute on function public.assign_spot(uuid, uuid, uuid) to service_role;
grant execute on function public.review_spot(uuid, text, uuid) to service_role;
grant execute on function public.supervise_team() to service_role;
