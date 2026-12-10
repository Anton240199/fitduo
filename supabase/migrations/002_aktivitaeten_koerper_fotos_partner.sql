-- =====================================================================
-- FitDuo – Migration 002
-- Ist-Stand/Onboarding, Körpermaße, beliebige Aktivitäten, eigene Übungen,
-- Fortschrittsfotos (Storage), Anstupsen, Schritte (Vorbereitung).
--
-- Voraussetzung: supabase/schema.sql (= Migration 001) wurde ausgeführt.
-- Komplett im Supabase SQL Editor ausführen. Kann gefahrlos erneut
-- ausgeführt werden.
--
-- Sichtbarkeit:
--   * activities, activity_types, exercises, steps: beide lesen, jeder
--     schreibt nur seine eigenen Daten (apply_standard_rls)
--   * body_measurements: nur ich selbst (apply_private_rls). Der Partner
--     sieht nur die prozentuale Gewichtsveränderung über
--     weight_change_percent().
--   * progress_photos: nur ich, außer visibility = 'partner'
--   * nudges: nur Absender und Empfänger
-- =====================================================================

-- ---------------------------------------------------------------------
-- Hilfsfunktion: private RLS – nur der Besitzer darf lesen und schreiben
-- ---------------------------------------------------------------------
create or replace function public.apply_private_rls(tbl regclass)
returns void
language plpgsql
as $$
begin
  execute format('grant select, insert, update, delete on %s to authenticated', tbl);
  execute format('alter table %s enable row level security', tbl);

  execute format('drop policy if exists "read_all_authenticated" on %s', tbl);
  execute format('drop policy if exists "read_own" on %s', tbl);
  execute format('drop policy if exists "insert_own" on %s', tbl);
  execute format('drop policy if exists "update_own" on %s', tbl);
  execute format('drop policy if exists "delete_own" on %s', tbl);

  execute format(
    'create policy "read_own" on %s for select to authenticated using (user_id = (select auth.uid()))', tbl);
  execute format(
    'create policy "insert_own" on %s for insert to authenticated with check (user_id = (select auth.uid()))', tbl);
  execute format(
    'create policy "update_own" on %s for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', tbl);
  execute format(
    'create policy "delete_own" on %s for delete to authenticated using (user_id = (select auth.uid()))', tbl);
end;
$$;

revoke execute on function public.apply_private_rls(regclass) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- profiles: Ist-Stand-Felder und Onboarding-Status
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists height_cm               numeric(4,1) check (height_cm between 50 and 250),
  add column if not exists fitness_level           text check (fitness_level in ('anfaenger', 'fortgeschritten', 'profi')),
  add column if not exists training_days_per_week  integer check (training_days_per_week between 1 and 7),
  add column if not exists target_date             date,
  add column if not exists onboarding_done         boolean not null default false;

-- ---------------------------------------------------------------------
-- body_measurements: Gewicht und Maße, ein Eintrag pro Tag (privat)
-- Der älteste Eintrag ist der Ist-Stand ("Start") für Vorher/Nachher.
-- ---------------------------------------------------------------------
create table if not exists public.body_measurements (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  measured_on  date not null default current_date,
  weight       numeric(5,1) check (weight between 20 and 400),
  chest        numeric(5,1) check (chest > 0),
  waist        numeric(5,1) check (waist > 0),
  hips         numeric(5,1) check (hips > 0),
  upper_arm    numeric(5,1) check (upper_arm > 0),
  thigh        numeric(5,1) check (thigh > 0),
  note         text,
  created_at   timestamptz not null default now(),
  unique (user_id, measured_on)
);
create index if not exists body_measurements_user_date_idx on public.body_measurements (user_id, measured_on);
select public.apply_private_rls('public.body_measurements');

-- Prozentuale Gewichtsveränderung seit dem ersten Eintrag.
-- Läuft mit erhöhten Rechten, gibt aber nur den Prozentwert heraus,
-- nie absolute Gewichte. Für die Partner-Übersicht.
create or replace function public.weight_change_percent(p_user uuid)
returns numeric
language sql
stable
security definer set search_path = ''
as $$
  with w as (
    select weight, measured_on from public.body_measurements
    where user_id = p_user and weight is not null
  )
  select case when f.weight = 0 then null
              else round((l.weight - f.weight) / f.weight * 100, 1) end
  from (select weight from w order by measured_on asc  limit 1) f,
       (select weight from w order by measured_on desc limit 1) l;
$$;
revoke execute on function public.weight_change_percent(uuid) from public, anon;
grant execute on function public.weight_change_percent(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- activity_types: eigene Aktivitätstypen pro Nutzer
-- (die Standardtypen stehen im App-Code)
-- ---------------------------------------------------------------------
create table if not exists public.activity_types (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 40),
  created_at  timestamptz not null default now(),
  unique (user_id, name)
);
select public.apply_standard_rls('public.activity_types');

-- ---------------------------------------------------------------------
-- activities: jede Art von Training (Kraft, Pilates, Joggen, ...)
-- Krafttraining-Workouts erzeugen per Trigger automatisch einen Eintrag.
-- ---------------------------------------------------------------------
create table if not exists public.activities (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  type           text not null check (length(trim(type)) between 1 and 40),
  activity_date  date not null default current_date,
  duration_min   integer not null check (duration_min between 1 and 1440),
  distance_km    numeric(6,2) check (distance_km >= 0),
  intensity      text check (intensity in ('leicht', 'mittel', 'hart')),
  note           text,
  workout_id     uuid unique references public.workouts (id) on delete cascade,
  created_at     timestamptz not null default now()
);
create index if not exists activities_user_date_idx on public.activities (user_id, activity_date desc);
select public.apply_standard_rls('public.activities');

-- Abgeschlossenes Workout -> activities-Eintrag
create or replace function public.workout_to_activity()
returns trigger
language plpgsql
as $$
begin
  if new.finished_at is not null and old.finished_at is null then
    insert into public.activities (user_id, type, activity_date, duration_min, workout_id, note)
    values (
      new.user_id,
      'Krafttraining',
      (new.started_at at time zone 'Europe/Berlin')::date,
      least(1440, greatest(1, round(extract(epoch from (new.finished_at - new.started_at)) / 60)::integer)),
      new.id,
      new.plan_name
    )
    on conflict (workout_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists workouts_to_activity on public.workouts;
create trigger workouts_to_activity
  after update of finished_at on public.workouts
  for each row execute function public.workout_to_activity();

-- Bereits abgeschlossene Workouts nachtragen
insert into public.activities (user_id, type, activity_date, duration_min, workout_id, note)
select w.user_id, 'Krafttraining', (w.started_at at time zone 'Europe/Berlin')::date,
       least(1440, greatest(1, round(extract(epoch from (w.finished_at - w.started_at)) / 60)::integer)),
       w.id, w.plan_name
from public.workouts w
where w.finished_at is not null
on conflict (workout_id) do nothing;

-- ---------------------------------------------------------------------
-- exercises: eigene Übungsbibliothek
-- ---------------------------------------------------------------------
create table if not exists public.exercises (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  category    text not null default 'kraft' check (category in ('kraft', 'cardio', 'mobility', 'pilates')),
  created_at  timestamptz not null default now(),
  unique (user_id, name)
);
select public.apply_standard_rls('public.exercises');

-- ---------------------------------------------------------------------
-- progress_photos: Fortschrittsfotos (Dateien im Storage-Bucket)
-- ---------------------------------------------------------------------
create table if not exists public.progress_photos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  taken_on      date not null default current_date,
  storage_path  text not null unique,
  perspective   text not null default 'vorne' check (perspective in ('vorne', 'seitlich', 'hinten')),
  visibility    text not null default 'privat' check (visibility in ('privat', 'partner')),
  created_at    timestamptz not null default now()
);
create index if not exists progress_photos_user_date_idx on public.progress_photos (user_id, taken_on desc);

grant select, insert, update, delete on public.progress_photos to authenticated;
alter table public.progress_photos enable row level security;
drop policy if exists "read_own_or_shared" on public.progress_photos;
drop policy if exists "insert_own" on public.progress_photos;
drop policy if exists "update_own" on public.progress_photos;
drop policy if exists "delete_own" on public.progress_photos;
create policy "read_own_or_shared" on public.progress_photos
  for select to authenticated
  using (user_id = (select auth.uid()) or visibility = 'partner');
create policy "insert_own" on public.progress_photos
  for insert to authenticated
  with check (user_id = (select auth.uid()) and storage_path like (select auth.uid())::text || '/%');
create policy "update_own" on public.progress_photos
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and storage_path like (select auth.uid())::text || '/%');
create policy "delete_own" on public.progress_photos
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Storage-Bucket (privat, nur JPEG, max. 1 MB pro Datei)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- Dateien liegen unter "<user_id>/<datei>.jpg"
drop policy if exists "progress_photos_select" on storage.objects;
drop policy if exists "progress_photos_insert" on storage.objects;
drop policy if exists "progress_photos_update" on storage.objects;
drop policy if exists "progress_photos_delete" on storage.objects;
create policy "progress_photos_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'progress-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.progress_photos p
        where p.storage_path = name and p.visibility = 'partner'
      )
    )
  );
create policy "progress_photos_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "progress_photos_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "progress_photos_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- nudges: "Anstupsen" – kleine Nachricht in der App
-- ---------------------------------------------------------------------
create table if not exists public.nudges (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade, -- Absender
  to_user_id  uuid not null references public.profiles (id) on delete cascade,
  message     text not null check (length(trim(message)) between 1 and 200),
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  check (user_id <> to_user_id)
);
create index if not exists nudges_to_user_idx on public.nudges (to_user_id, created_at desc);

grant select, insert, delete on public.nudges to authenticated;
grant update (read_at) on public.nudges to authenticated; -- Empfänger darf nur "gelesen" setzen
alter table public.nudges enable row level security;
drop policy if exists "read_involved" on public.nudges;
drop policy if exists "insert_own" on public.nudges;
drop policy if exists "update_recipient" on public.nudges;
drop policy if exists "delete_involved" on public.nudges;
create policy "read_involved" on public.nudges
  for select to authenticated
  using (user_id = (select auth.uid()) or to_user_id = (select auth.uid()));
create policy "insert_own" on public.nudges
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "update_recipient" on public.nudges
  for update to authenticated
  using (to_user_id = (select auth.uid()))
  with check (to_user_id = (select auth.uid()));
create policy "delete_involved" on public.nudges
  for delete to authenticated
  using (user_id = (select auth.uid()) or to_user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- steps: Schritte pro Tag und Person (UI folgt in der nächsten Runde,
-- Befüllung per iPhone-Kurzbefehl)
-- ---------------------------------------------------------------------
create table if not exists public.steps (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day         date not null default current_date,
  steps       integer not null check (steps between 0 and 200000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, day)
);
drop trigger if exists steps_updated_at on public.steps;
create trigger steps_updated_at
  before update on public.steps
  for each row execute function public.set_updated_at();
select public.apply_standard_rls('public.steps');
