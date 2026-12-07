-- Helpers for POST /api/reports/:id/confirm.

-- Mergeable spots near a report, with the fields needed to recompute priority.
-- Reads the report's location inside the database, so exact coordinates never
-- travel through the API.
create function public.find_dedup_candidates_for_report(p_report_id uuid, radius_m double precision)
returns table (
  id uuid,
  status text,
  waste_types text[],
  amount text,
  animal_risk text,
  scene text,
  report_count int,
  distance_m double precision
)
language sql
stable
set search_path = extensions, pg_temp
as $$
  select s.id, s.status, s.waste_types, s.amount, s.animal_risk, s.scene, s.report_count,
         extensions.st_distance(s.location, r.location) as distance_m
  from public.reports r
  join public.spots s
    on s.status in ('open', 'claimed')
   and extensions.st_dwithin(s.location, r.location, radius_m)
  where r.id = p_report_id
  order by distance_m
  limit 10;
$$;

-- Creates a spot at a report's exact location (copied inside the database).
create function public.create_spot_from_report(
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
  returning id;
$$;

-- Atomic points increment (never below zero).
create function public.add_points(p_user_id uuid, p_delta int)
returns int
language sql
set search_path = ''
as $$
  update public.profiles
     set points = greatest(0, points + p_delta)
   where id = p_user_id
  returning points;
$$;

revoke execute on function public.find_dedup_candidates_for_report(uuid, double precision) from public, anon, authenticated;
revoke execute on function public.create_spot_from_report(uuid, text[], text, text, text, text, int, jsonb, boolean, boolean) from public, anon, authenticated;
revoke execute on function public.add_points(uuid, int) from public, anon, authenticated;
grant execute on function public.find_dedup_candidates_for_report(uuid, double precision) to service_role;
grant execute on function public.create_spot_from_report(uuid, text[], text, text, text, text, int, jsonb, boolean, boolean) to service_role;
grant execute on function public.add_points(uuid, int) to service_role;
