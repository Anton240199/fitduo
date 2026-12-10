-- =====================================================================
-- FitDuo – Migration 005: Gesundheit und Dashboard
-- Daily Check-in, Trinktracker, Supplements, Morgen-/Abendroutinen,
-- Ziele für Wasser/Schritte und das anpassbare Dashboard auf "Heute".
--
-- Voraussetzung: Migrationen 001–004 wurden ausgeführt.
-- Komplett im Supabase SQL Editor ausführen. Kann gefahrlos erneut
-- ausgeführt werden. Es werden keine bestehenden Daten verändert.
--
-- Sichtbarkeit:
--   * checkins, supplements, supplement_logs, routines, routine_steps,
--     routine_step_logs: nur ich selbst (Gesundheitsdaten)
--   * water_logs: beide lesen (für spätere Duelle/gemeinsame Ziele),
--     jeder schreibt nur seine eigenen
--   * profiles.water_goal_ml / steps_goal / dashboard_layout: wie das
--     übrige Profil
--
-- Verknüpfte Routinen-Schritte schreiben direkt in die Quelle
-- (habit_logs, supplement_logs, water_logs). So entsteht kein doppelter
-- Eintrag. Durchschnitte, Quoten und Streaks werden in der App berechnet
-- und nicht gespeichert.
-- =====================================================================

-- ---------------------------------------------------------------------
-- profiles: Ziele und Dashboard-Layout
-- dashboard_layout: [{"id": "wasser", "visible": true}, ...]
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists water_goal_ml     integer check (water_goal_ml between 500 and 8000),
  add column if not exists steps_goal        integer check (steps_goal between 1000 and 100000),
  add column if not exists dashboard_layout  jsonb check (dashboard_layout is null or jsonb_typeof(dashboard_layout) = 'array');

-- ---------------------------------------------------------------------
-- checkins: ein Eintrag pro Tag, Skala 1–5, alle Werte optional
-- ---------------------------------------------------------------------
create table if not exists public.checkins (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date           date not null default public.berlin_today(),
  sleep_quality  smallint check (sleep_quality between 1 and 5),
  sleep_hours    numeric(3,1) check (sleep_hours between 0 and 24),
  energy         smallint check (energy between 1 and 5),
  mood           smallint check (mood between 1 and 5),
  stress         smallint check (stress between 1 and 5),
  soreness       smallint check (soreness between 1 and 5),
  note           text check (note is null or length(note) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, date)
);
create index if not exists checkins_user_date_idx on public.checkins (user_id, date desc);
drop trigger if exists checkins_updated_at on public.checkins;
create trigger checkins_updated_at
  before update on public.checkins
  for each row execute function public.set_updated_at();
select public.apply_private_rls('public.checkins');
-- keine Einträge für die Zukunft
drop policy if exists "insert_own" on public.checkins;
drop policy if exists "update_own" on public.checkins;
create policy "insert_own" on public.checkins
  for insert to authenticated
  with check (user_id = (select auth.uid()) and date <= public.berlin_today());
create policy "update_own" on public.checkins
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and date <= public.berlin_today());

-- ---------------------------------------------------------------------
-- supplements: Name, Marke, Dosierung als Freitext, Einnahmezeiten
--   times: Einnahmezeiten als Text, z. B. {"Morgens","Abends"} oder {"08:00"}
--          (Anzahl = wie oft pro Tag)
--   days:  Wochentage 1 = Mo … 7 = So
-- Archivieren statt löschen, damit die Historie erhalten bleibt.
-- ---------------------------------------------------------------------
create table if not exists public.supplements (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  brand       text check (brand is null or length(brand) <= 60),
  dosage      text check (dosage is null or length(dosage) <= 80),
  times       text[] not null default '{Morgens}' check (
                cardinality(times) between 1 and 6 and length(array_to_string(times, '')) <= 120),
  days        smallint[] not null default '{1,2,3,4,5,6,7}' check (
                cardinality(days) between 1 and 7 and days <@ '{1,2,3,4,5,6,7}'::smallint[]),
  start_date  date not null default public.berlin_today(),
  note        text check (note is null or length(note) <= 300),
  archived    boolean not null default false,
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists supplements_user_idx on public.supplements (user_id, archived);
select public.apply_private_rls('public.supplements');
revoke delete on public.supplements from authenticated;
drop policy if exists "delete_own" on public.supplements;

-- supplement_logs: eine Zeile pro Einnahme (slot = Index in times)
create table if not exists public.supplement_logs (
  supplement_id  uuid not null references public.supplements (id) on delete cascade,
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date           date not null,
  slot           smallint not null default 0 check (slot between 0 and 5),
  created_at     timestamptz not null default now(),
  primary key (supplement_id, date, slot)
);
create index if not exists supplement_logs_user_date_idx on public.supplement_logs (user_id, date desc);
select public.apply_private_rls('public.supplement_logs');
-- Abhaken nur für die letzten 7 Tage und nur für eigene Supplements
drop policy if exists "insert_own" on public.supplement_logs;
drop policy if exists "update_own" on public.supplement_logs;
drop policy if exists "delete_own" on public.supplement_logs;
create policy "insert_own" on public.supplement_logs
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and date between public.berlin_today() - 7 and public.berlin_today()
    and exists (select 1 from public.supplements s where s.id = supplement_id and s.user_id = (select auth.uid()))
  );
create policy "update_own" on public.supplement_logs
  for update to authenticated
  using (user_id = (select auth.uid()) and date >= public.berlin_today() - 7)
  with check (
    user_id = (select auth.uid())
    and date between public.berlin_today() - 7 and public.berlin_today()
    and exists (select 1 from public.supplements s where s.id = supplement_id and s.user_id = (select auth.uid()))
  );
create policy "delete_own" on public.supplement_logs
  for delete to authenticated
  using (user_id = (select auth.uid()) and date >= public.berlin_today() - 7);

-- ---------------------------------------------------------------------
-- routines: Morgen-/Abendroutine oder eigene
-- ---------------------------------------------------------------------
create table if not exists public.routines (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 40),
  emoji       text not null default '☀️' check (length(emoji) between 1 and 16),
  kind        text not null default 'morgen' check (kind in ('morgen', 'abend', 'sonstige')),
  days        smallint[] not null default '{1,2,3,4,5,6,7}' check (
                cardinality(days) between 1 and 7 and days <@ '{1,2,3,4,5,6,7}'::smallint[]),
  start_date  date not null default public.berlin_today(),
  archived    boolean not null default false,
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists routines_user_idx on public.routines (user_id, archived);
select public.apply_private_rls('public.routines');
revoke delete on public.routines from authenticated;
drop policy if exists "delete_own" on public.routines;

-- routine_steps: Schritte einer Routine
--   link_kind: none       → Abhaken über routine_step_logs
--              habit      → erfüllt die Gewohnheit habit_id (habit_logs)
--              supplement → Einnahme supplement_id/supplement_slot (supplement_logs)
--              water      → trägt water_ml in water_logs ein
--              checkin    → erledigt, sobald der Check-in des Tages existiert
--   created_on / archived_on: Ein Schritt zählt an Tagen mit
--   created_on <= Tag < archived_on. Entfernen = archived_on setzen, damit
--   vergangene Tage unverändert bleiben.
create table if not exists public.routine_steps (
  id               uuid primary key default gen_random_uuid(),
  routine_id       uuid not null references public.routines (id) on delete cascade,
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title            text not null check (length(trim(title)) between 1 and 60),
  duration_min     smallint check (duration_min between 1 and 120),
  position         integer not null default 0,
  link_kind        text not null default 'none' check (link_kind in ('none', 'habit', 'supplement', 'water', 'checkin')),
  habit_id         uuid references public.habits (id) on delete set null,
  supplement_id    uuid references public.supplements (id) on delete set null,
  supplement_slot  smallint check (supplement_slot between 0 and 5),
  water_ml         integer check (water_ml between 10 and 3000),
  created_on       date not null default public.berlin_today(),
  archived_on      date,
  created_at       timestamptz not null default now()
);
create index if not exists routine_steps_routine_idx on public.routine_steps (routine_id, position);
select public.apply_private_rls('public.routine_steps');
revoke delete on public.routine_steps from authenticated;
drop policy if exists "delete_own" on public.routine_steps;
-- nur in eigene Routinen und nur mit eigenen Gewohnheiten/Supplements verknüpfen
drop policy if exists "insert_own" on public.routine_steps;
drop policy if exists "update_own" on public.routine_steps;
create policy "insert_own" on public.routine_steps
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid()))
    and (habit_id is null or exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())))
    and (supplement_id is null or exists (select 1 from public.supplements s where s.id = supplement_id and s.user_id = (select auth.uid())))
  );
create policy "update_own" on public.routine_steps
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid()))
    and (habit_id is null or exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())))
    and (supplement_id is null or exists (select 1 from public.supplements s where s.id = supplement_id and s.user_id = (select auth.uid())))
  );

-- routine_step_logs: nur für Schritte ohne Verknüpfung
create table if not exists public.routine_step_logs (
  step_id     uuid not null references public.routine_steps (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date        date not null,
  created_at  timestamptz not null default now(),
  primary key (step_id, date)
);
create index if not exists routine_step_logs_user_date_idx on public.routine_step_logs (user_id, date desc);
select public.apply_private_rls('public.routine_step_logs');
drop policy if exists "insert_own" on public.routine_step_logs;
drop policy if exists "update_own" on public.routine_step_logs;
drop policy if exists "delete_own" on public.routine_step_logs;
create policy "insert_own" on public.routine_step_logs
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and date between public.berlin_today() - 1 and public.berlin_today()
    and exists (select 1 from public.routine_steps s where s.id = step_id and s.user_id = (select auth.uid()))
  );
create policy "delete_own" on public.routine_step_logs
  for delete to authenticated
  using (user_id = (select auth.uid()) and date >= public.berlin_today() - 1);
revoke update on public.routine_step_logs from authenticated;

-- ---------------------------------------------------------------------
-- water_logs: einzelne Getränke, Tagessumme wird berechnet
-- ---------------------------------------------------------------------
create table if not exists public.water_logs (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date             date not null default public.berlin_today(),
  amount_ml        integer not null check (amount_ml between 10 and 3000),
  drink            text not null default 'wasser' check (drink in ('wasser', 'tee', 'kaffee', 'schorle', 'sonstiges')),
  routine_step_id  uuid references public.routine_steps (id) on delete set null,
  created_at       timestamptz not null default now()
);
create index if not exists water_logs_user_date_idx on public.water_logs (user_id, date desc);
create index if not exists water_logs_step_idx on public.water_logs (routine_step_id, date) where routine_step_id is not null;
select public.apply_standard_rls('public.water_logs');
drop policy if exists "insert_own" on public.water_logs;
drop policy if exists "update_own" on public.water_logs;
create policy "insert_own" on public.water_logs
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and date <= public.berlin_today()
    and (routine_step_id is null or exists (select 1 from public.routine_steps s where s.id = routine_step_id and s.user_id = (select auth.uid())))
  );
create policy "update_own" on public.water_logs
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and date <= public.berlin_today()
    and (routine_step_id is null or exists (select 1 from public.routine_steps s where s.id = routine_step_id and s.user_id = (select auth.uid())))
  );

-- Kontrolle: erwartet checkins 4, water_logs 4, supplements 3,
-- supplement_logs 4, routines 3, routine_steps 3, routine_step_logs 3
select
  (select count(*) from pg_policy where polrelid = 'public.checkins'::regclass)          as checkins,
  (select count(*) from pg_policy where polrelid = 'public.water_logs'::regclass)        as water_logs,
  (select count(*) from pg_policy where polrelid = 'public.supplements'::regclass)       as supplements,
  (select count(*) from pg_policy where polrelid = 'public.supplement_logs'::regclass)   as supplement_logs,
  (select count(*) from pg_policy where polrelid = 'public.routines'::regclass)          as routines,
  (select count(*) from pg_policy where polrelid = 'public.routine_steps'::regclass)     as routine_steps,
  (select count(*) from pg_policy where polrelid = 'public.routine_step_logs'::regclass) as routine_step_logs;
