-- Worker admin (supervisor) tools: assign spots to workers, and review doubtful items.
-- Every function re-checks the acting person inside the transaction and writes an audit row.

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
--   reopen:  cleaned -> open (a doubtful clean-up; points already given are kept)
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
    if not current_spot.needs_review then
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
    when p_action = 'reopen' and current_spot.status = 'cleaned' then 'open'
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
         cleaned_at = case when next_status = 'open' then null else cleaned_at end
   where id = p_spot;
  insert into public.audit_events (spot_id, actor_id, from_status, to_status, note)
  values (p_spot, p_actor, current_spot.status, next_status, 'review:' || p_action);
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
