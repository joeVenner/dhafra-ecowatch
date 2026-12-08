-- Sample data marker (8 Dec, Phase C). The hackathon demo database may hold generated sample
-- history so dashboards have something to show. Every sample row is marked, so real field-test
-- numbers can always be told apart and `npm run seed:demo -- --remove` deletes them all.
-- Additive with defaults: safe under the code that is live now.

alter table public.spots add column is_demo boolean not null default false;
alter table public.reports add column is_demo boolean not null default false;
alter table public.cleanups add column is_demo boolean not null default false;

create index spots_is_demo_idx on public.spots (is_demo) where is_demo;
create index reports_is_demo_idx on public.reports (is_demo) where is_demo;

-- Real reports never merge into sample spots (security audit 8 Dec): otherwise removing the
-- sample data would orphan real reports and delete real clean-ups and audit rows with the spot.
create or replace function public.find_dedup_candidates(lat double precision, lng double precision, radius_m double precision)
returns table (id uuid, status text, waste_types text[], distance_m double precision)
language sql
stable
set search_path = extensions, pg_temp
as $$
  select s.id, s.status, s.waste_types,
         extensions.st_distance(s.location, extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography) as distance_m
  from public.spots s
  where s.status in ('open', 'claimed')
    and not s.is_demo
    and extensions.st_dwithin(s.location, extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography, radius_m)
  order by distance_m
  limit 10;
$$;

create or replace function public.find_dedup_candidates_for_report(p_report_id uuid, radius_m double precision)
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
   and not s.is_demo
   and extensions.st_dwithin(s.location, r.location, radius_m)
  where r.id = p_report_id
  order by distance_m
  limit 10;
$$;

-- The public view says which spots are sample data, so the map, insights and exports can label them.
create or replace view public.public_spots as
select id, status, waste_types, amount, animal_risk, priority_level, report_count,
       round(extensions.st_y(location::extensions.geometry)::numeric, 3) as lat,
       round(extensions.st_x(location::extensions.geometry)::numeric, 3) as lng,
       first_reported_at, cleaned_at, kg_removed, bags_filled, is_demo
from public.spots
where status <> 'flagged';
