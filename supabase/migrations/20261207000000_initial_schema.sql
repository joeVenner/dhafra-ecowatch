-- Dhafra EcoWatch: initial schema (spec section 9).
--
-- Access model: the browser never reads or writes these tables directly except
-- through the rounded public view. Every write goes through Next.js server routes
-- using the service role, after validating the caller's session and role.
-- RLS is enabled everywhere as defence in depth.

create extension if not exists postgis with schema extensions;

-- ---------------------------------------------------------------------------
-- Profiles: anonymous reporters and invited responders
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'reporter' check (role in ('reporter', 'responder', 'admin')),
  nickname text check (char_length(nickname) <= 40),
  ui_language text not null default 'ar' check (ui_language in ('ar', 'en')),
  points int not null default 0 check (points >= 0),
  created_at timestamptz not null default now()
);

-- Create a profile for every new auth user (anonymous or email).
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Spots: one physical waste location; many reports can merge into it
-- ---------------------------------------------------------------------------
create table public.spots (
  id uuid primary key default gen_random_uuid(),
  location extensions.geography(point, 4326) not null, -- exact; never exposed publicly
  status text not null default 'open'
    check (status in ('open', 'claimed', 'pending_review', 'cleaned', 'flagged')),
  waste_types text[] not null default '{}',
  amount text check (amount in ('none', 'small', 'medium', 'large')),
  animal_risk text check (animal_risk in ('low', 'medium', 'high')),
  scene text,
  priority_level text not null check (priority_level in ('low', 'medium', 'high', 'critical')),
  priority_score int not null check (priority_score between 0 and 100),
  priority_reasons jsonb not null default '[]',
  needs_review boolean not null default false,
  is_hazard boolean not null default false,
  report_count int not null default 1 check (report_count >= 1),
  claimed_by uuid references public.profiles (id),
  claimed_at timestamptz,
  first_reported_at timestamptz not null default now(),
  last_reported_at timestamptz not null default now(),
  cleaned_at timestamptz,
  kg_removed numeric check (kg_removed >= 0),
  bags_filled int check (bags_filled >= 0)
);
create index spots_location_idx on public.spots using gist (location);
create index spots_status_idx on public.spots (status);

-- ---------------------------------------------------------------------------
-- Reports: one submission by one person
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid references public.spots (id) on delete set null,
  reporter_id uuid references public.profiles (id) on delete set null,
  photo_path text not null, -- blurred image in the private "photos" bucket
  captured_at timestamptz not null,
  gps_accuracy_m numeric not null check (gps_accuracy_m >= 0),
  location extensions.geography(point, 4326) not null,
  channel text not null default 'web' check (channel in ('web', 'qr', 'whatsapp')),
  ui_language text check (ui_language in ('ar', 'en')),
  voice_language text,
  transcript_original text,
  transcript_en text,
  transcript_ar text,
  keep_voice boolean not null default false,
  use_for_training boolean not null default false, -- separate opt-in
  confirmed_at timestamptz, -- set when the reporter confirms or corrects the labels
  created_at timestamptz not null default now()
);
create index reports_reporter_created_idx on public.reports (reporter_id, created_at desc);
create index reports_spot_idx on public.reports (spot_id);

-- ---------------------------------------------------------------------------
-- Clean-up attempts on a spot
-- ---------------------------------------------------------------------------
create table public.cleanups (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid not null references public.spots (id) on delete cascade,
  responder_id uuid not null references public.profiles (id),
  after_photo_path text not null,
  ai_verdict text check (ai_verdict in ('cleaned', 'partial', 'not_cleaned')),
  ai_output jsonb,
  human_verdict text check (human_verdict in ('confirmed', 'disagreed')),
  human_note text check (char_length(human_note) <= 500),
  kg_removed numeric check (kg_removed >= 0),
  bags_filled int check (bags_filled >= 0),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index cleanups_spot_idx on public.cleanups (spot_id);

-- ---------------------------------------------------------------------------
-- Raw AI outputs, kept for evaluation and audit
-- ---------------------------------------------------------------------------
create table public.ai_analyses (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports (id) on delete cascade,
  cleanup_id uuid references public.cleanups (id) on delete cascade,
  kind text not null check (kind in ('vision', 'verify', 'slots', 'transcribe', 'translate')),
  model text not null,
  prompt_version text not null,
  output jsonb not null,
  latency_ms int,
  input_tokens int,
  output_tokens int,
  created_at timestamptz not null default now()
);
create index ai_analyses_report_idx on public.ai_analyses (report_id);

-- ---------------------------------------------------------------------------
-- Every human confirmation or correction: the training and eval labels
-- ---------------------------------------------------------------------------
create table public.label_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role text not null check (actor_role in ('reporter', 'responder', 'admin')),
  ai_labels jsonb not null,
  human_labels jsonb not null,
  agreed boolean not null, -- human == AI on waste_present and waste types
  created_at timestamptz not null default now()
);
create index label_events_report_idx on public.label_events (report_id);

-- ---------------------------------------------------------------------------
-- Every status change
-- ---------------------------------------------------------------------------
create table public.audit_events (
  id bigserial primary key,
  spot_id uuid references public.spots (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  from_status text,
  to_status text,
  evidence_path text,
  note text,
  created_at timestamptz not null default now()
);
create index audit_events_spot_idx on public.audit_events (spot_id);

-- ---------------------------------------------------------------------------
-- Global AI spend guard: one row per UTC day
-- ---------------------------------------------------------------------------
create table public.ai_usage_daily (
  day date primary key,
  calls int not null default 0
);

-- Atomically reserves one AI call for today. Returns false when the cap is reached.
create function public.reserve_ai_call(daily_cap int)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  new_count int;
begin
  -- A zero, negative or null cap (misconfigured env var) allows no calls.
  if daily_cap is null or daily_cap <= 0 then
    return false;
  end if;
  insert into public.ai_usage_daily as u (day, calls)
  values ((now() at time zone 'utc')::date, 1)
  on conflict (day) do update set calls = u.calls + 1
    where u.calls < daily_cap
  returning calls into new_count;
  return new_count is not null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dedup candidates: open or claimed spots within a radius, nearest first
-- ---------------------------------------------------------------------------
create function public.find_dedup_candidates(lat double precision, lng double precision, radius_m double precision)
returns table (id uuid, status text, waste_types text[], distance_m double precision)
language sql
stable
set search_path = extensions, pg_temp
as $$
  select s.id, s.status, s.waste_types,
         extensions.st_distance(s.location, extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography) as distance_m
  from public.spots s
  where s.status in ('open', 'claimed')
    and extensions.st_dwithin(s.location, extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography, radius_m)
  order by distance_m
  limit 10;
$$;

-- Exact coordinates for responder routes (called with the service role only).
create function public.spot_coordinates(spot_ids uuid[])
returns table (id uuid, lat double precision, lng double precision)
language sql
stable
set search_path = extensions, pg_temp
as $$
  select s.id, extensions.st_y(s.location::extensions.geometry), extensions.st_x(s.location::extensions.geometry)
  from public.spots s
  where s.id = any (spot_ids);
$$;

-- ---------------------------------------------------------------------------
-- Public view: rounded coordinates (~100 m) and no personal data
-- ---------------------------------------------------------------------------
create view public.public_spots as
select id, status, waste_types, amount, animal_risk, priority_level, report_count,
       round(extensions.st_y(location::extensions.geometry)::numeric, 3) as lat,
       round(extensions.st_x(location::extensions.geometry)::numeric, 3) as lng,
       first_reported_at, cleaned_at, kg_removed, bags_filled
from public.spots
where status <> 'flagged';

-- ---------------------------------------------------------------------------
-- Row-level security and grants
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.spots enable row level security;
alter table public.reports enable row level security;
alter table public.cleanups enable row level security;
alter table public.ai_analyses enable row level security;
alter table public.label_events enable row level security;
alter table public.audit_events enable row level security;
alter table public.ai_usage_daily enable row level security;

-- Browser clients get no direct table access; server routes use the service role.
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, authenticated, public;

-- A signed-in user may read their own profile and their own reports.
create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "read own reports" on public.reports
  for select to authenticated using (reporter_id = (select auth.uid()));
grant select on public.profiles, public.reports to authenticated;

-- The public view runs with its owner's rights (it bypasses RLS on spots by design;
-- the Supabase advisor will warn about a security-definer view, which is intended)
-- and exposes only rounded locations and non-personal fields. It is read by the
-- server's public routes; browsers get no direct grant, so every read is rate-limitable.
revoke all on public.public_spots from anon, authenticated;

revoke all on all sequences in schema public from anon, authenticated;

-- New objects in later migrations must not inherit browser access by default.
-- The global (not schema-scoped) revoke is needed to remove Postgres's implicit
-- EXECUTE to PUBLIC on new functions.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Storage: private buckets; images are served through short-lived signed URLs
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('photos', 'photos', false, 2097152, array['image/jpeg']),
  ('audio', 'audio', false, 5242880, array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav'])
on conflict (id) do nothing;
