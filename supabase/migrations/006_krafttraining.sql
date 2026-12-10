-- =====================================================================
-- FitDuo – Migration 006: Krafttraining
-- (Muskelgruppen, Pausen, Wiederholungsbereich, Aufwärmsätze, RPE,
--  Trainingskalender)
--
-- Im Supabase SQL Editor komplett ausführen. Kann gefahrlos erneut
-- ausgeführt werden. Ändert keine bestehenden Daten.
-- =====================================================================

-- ---------------------------------------------------------------------
-- exercises: Muskelgruppen, Equipment, Bewegungsmuster, Ort
-- (Die eingebaute Übungsliste steht im App-Code; hier nur eigene Übungen.)
-- ---------------------------------------------------------------------
alter table public.exercises
  add column if not exists primary_muscles   text[] not null default '{}',
  add column if not exists secondary_muscles text[] not null default '{}',
  add column if not exists equipment         text,
  add column if not exists pattern           text,
  add column if not exists location          text not null default 'beide';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'exercises_muscles_valid') then
    alter table public.exercises add constraint exercises_muscles_valid check (
      primary_muscles <@ array['brust','schultern','bizeps','trizeps','unterarme','bauch','latissimus',
        'oberer_ruecken','unterer_ruecken','gesaess','quadrizeps','beinbeuger','waden']::text[]
      and secondary_muscles <@ array['brust','schultern','bizeps','trizeps','unterarme','bauch','latissimus',
        'oberer_ruecken','unterer_ruecken','gesaess','quadrizeps','beinbeuger','waden']::text[]
      and cardinality(primary_muscles) <= 4 and cardinality(secondary_muscles) <= 6);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exercises_equipment_valid') then
    alter table public.exercises add constraint exercises_equipment_valid check (equipment is null or equipment in
      ('langhantel','kurzhantel','maschine','kabel','koerpergewicht','kettlebell','band','sonstiges'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exercises_pattern_valid') then
    alter table public.exercises add constraint exercises_pattern_valid check (pattern is null or pattern in
      ('druecken_h','druecken_v','ziehen_h','ziehen_v','kniebeuge','hueftstreckung','einbeinig','isolation','rumpf'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'exercises_location_valid') then
    alter table public.exercises add constraint exercises_location_valid check (location in ('studio','zuhause','beide'));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- plan_exercises: Satzpause und Ziel-Wiederholungsbereich
-- (reps bleibt der Startwert; rep_min/rep_max steuern die Progression)
-- ---------------------------------------------------------------------
alter table public.plan_exercises
  add column if not exists rest_seconds smallint not null default 90,
  add column if not exists rep_min      smallint,
  add column if not exists rep_max      smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'plan_exercises_rest_valid') then
    alter table public.plan_exercises add constraint plan_exercises_rest_valid check (rest_seconds between 15 and 600);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'plan_exercises_range_valid') then
    alter table public.plan_exercises add constraint plan_exercises_range_valid check (
      (rep_min is null or rep_min between 1 and 100)
      and (rep_max is null or rep_max between 1 and 100)
      and (rep_min is null or rep_max is null or rep_min <= rep_max));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- sets: Aufwärmsatz und optionale Anstrengung (RPE 1–10)
-- Aufwärmsätze zählen nicht für Rekorde, Volumen und Progression.
-- ---------------------------------------------------------------------
alter table public.sets
  add column if not exists is_warmup boolean not null default false,
  add column if not exists rpe       numeric(3,1);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sets_rpe_valid') then
    alter table public.sets add constraint sets_rpe_valid check (rpe is null or (rpe between 1 and 10 and rpe * 2 = round(rpe * 2)));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- calendar_events: geplante Trainings, Ruhetage, Termine
-- Gemeinsame Kalenderstruktur (später auch für gemeinsame Ziele).
-- Erledigte Workouts kommen weiterhin aus "workouts" – kein doppelter Eintrag.
-- Beide dürfen lesen (für den gemeinsamen Kalender), jeder schreibt nur seine.
-- ---------------------------------------------------------------------
create table if not exists public.calendar_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  event_date  date not null,
  kind        text not null check (kind in ('training', 'ruhetag', 'termin')),
  title       text check (title is null or length(trim(title)) between 1 and 80),
  plan_id     uuid references public.plans (id) on delete set null,
  note        text check (note is null or length(note) <= 300),
  created_at  timestamptz not null default now(),
  check (event_date between date '2020-01-01' and date '2100-12-31')
);
create index if not exists calendar_events_user_date_idx on public.calendar_events (user_id, event_date);
select public.apply_standard_rls('public.calendar_events');

-- Ein verknüpfter Plan muss einem selbst gehören
drop policy if exists "insert_own" on public.calendar_events;
create policy "insert_own" on public.calendar_events
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (plan_id is null or exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid())))
  );
drop policy if exists "update_own" on public.calendar_events;
create policy "update_own" on public.calendar_events
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (plan_id is null or exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid())))
  );

-- Kontrolle: erwartete Spalten und Policies
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'exercises'
     and column_name in ('primary_muscles','secondary_muscles','equipment','pattern','location')) as exercises_cols,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'plan_exercises'
     and column_name in ('rest_seconds','rep_min','rep_max')) as plan_cols,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'sets'
     and column_name in ('is_warmup','rpe')) as set_cols,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'calendar_events') as calendar_policies;
