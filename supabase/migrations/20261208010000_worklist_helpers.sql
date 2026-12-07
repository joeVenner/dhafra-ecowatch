-- Responder worklist helpers (code review 8 Dec).

-- Exact coordinates plus the newest report photo per spot, one row per spot.
-- Called through RPC (POST body), so 200 ids never hit URL length limits or max_rows.
create function public.worklist_details(spot_ids uuid[])
returns table (id uuid, lat double precision, lng double precision, photo_path text)
language sql
stable
set search_path = extensions, pg_temp
as $$
  select s.id,
         extensions.st_y(s.location::extensions.geometry),
         extensions.st_x(s.location::extensions.geometry),
         newest.photo_path
  from public.spots s
  left join lateral (
    select r.photo_path from public.reports r
    where r.spot_id = s.id
    order by r.created_at desc
    limit 1
  ) newest on true
  where s.id = any (spot_ids);
$$;

-- Applies one already-validated spot status change and its audit row together.
-- The update only happens if the spot is still in the state the caller read, so
-- concurrent changes cannot both win. Returns false when nothing matched.
create function public.apply_spot_change(
  p_spot_id uuid,
  p_actor_id uuid,
  p_from_status text,
  p_to_status text,
  p_expected_claimed_by uuid,
  p_new_claimed_by uuid,
  p_note text
)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.spots
     set status = p_to_status,
         claimed_by = p_new_claimed_by,
         claimed_at = case when p_new_claimed_by is null then null else now() end
   where id = p_spot_id
     and status = p_from_status
     and claimed_by is not distinct from p_expected_claimed_by;
  if not found then
    return false;
  end if;
  insert into public.audit_events (spot_id, actor_id, from_status, to_status, note)
  values (p_spot_id, p_actor_id, p_from_status, p_to_status, p_note);
  return true;
end;
$$;

revoke execute on function public.worklist_details(uuid[]) from public, anon, authenticated;
revoke execute on function public.apply_spot_change(uuid, uuid, text, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.worklist_details(uuid[]) to service_role;
grant execute on function public.apply_spot_change(uuid, uuid, text, text, uuid, uuid, text) to service_role;
