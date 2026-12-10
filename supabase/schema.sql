-- =====================================================================
-- FitDuo – Datenbankschema für Supabase
-- Komplett im Supabase SQL Editor ausführen (kann gefahrlos erneut
-- ausgeführt werden).
--
-- Regel für alle Tabellen (Row Level Security):
--   * Lesen:    jeder eingeloggte Nutzer darf alles lesen
--               (für spätere Challenges / gegenseitiges Anschauen)
--   * Schreiben: jeder darf nur Zeilen mit seiner eigenen user_id
--               anlegen, ändern und löschen
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Hilfsfunktion: Standard-RLS auf eine Tabelle mit Spalte user_id anwenden.
-- Neue Tabellen (weights, meals, steps, ...) brauchen dann nur:
--   select public.apply_standard_rls('public.weights');
-- ---------------------------------------------------------------------
create or replace function public.apply_standard_rls(tbl regclass)
returns void
language plpgsql
as $$
begin
  -- Neuere Supabase-Projekte vergeben keine Tabellenrechte mehr automatisch
  execute format('grant select, insert, update, delete on %s to authenticated', tbl);
  execute format('alter table %s enable row level security', tbl);

  execute format('drop policy if exists "read_all_authenticated" on %s', tbl);
  execute format('drop policy if exists "insert_own" on %s', tbl);
  execute format('drop policy if exists "update_own" on %s', tbl);
  execute format('drop policy if exists "delete_own" on %s', tbl);

  execute format(
    'create policy "read_all_authenticated" on %s for select to authenticated using (true)', tbl);
  execute format(
    'create policy "insert_own" on %s for insert to authenticated with check (user_id = (select auth.uid()))', tbl);
  execute format(
    'create policy "update_own" on %s for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', tbl);
  execute format(
    'create policy "delete_own" on %s for delete to authenticated using (user_id = (select auth.uid()))', tbl);
end;
$$;

-- Nur im SQL Editor nutzbar, nicht über die App-API
revoke execute on function public.apply_standard_rls(regclass) from public, anon, authenticated;

-- Hilfsfunktion: updated_at automatisch setzen
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles: ein Profil pro Nutzer (id = auth.users.id)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  name           text,
  goal           text check (goal in ('muskelaufbau', 'abnehmen', 'definition')),
  target_weight  numeric(5,1) check (target_weight > 0),
  calorie_goal   integer check (calorie_goal > 0),
  protein_goal   integer check (protein_goal > 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- profiles nutzt "id" statt "user_id", daher eigene Policies
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
alter table public.profiles enable row level security;
drop policy if exists "read_all_authenticated" on public.profiles;
drop policy if exists "insert_own" on public.profiles;
drop policy if exists "update_own" on public.profiles;
create policy "read_all_authenticated" on public.profiles
  for select to authenticated using (true);
create policy "insert_own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Profil automatisch bei der Registrierung anlegen
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- plans: Trainingspläne
-- ---------------------------------------------------------------------
create table if not exists public.plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  created_at  timestamptz not null default now()
);
create index if not exists plans_user_id_idx on public.plans (user_id);
select public.apply_standard_rls('public.plans');

-- ---------------------------------------------------------------------
-- plan_exercises: Übungen eines Plans (Sätze × Wiederholungen)
-- ---------------------------------------------------------------------
create table if not exists public.plan_exercises (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.plans (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  sets        integer not null default 3 check (sets between 1 and 20),
  reps        integer not null default 10 check (reps between 1 and 100),
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists plan_exercises_plan_id_idx on public.plan_exercises (plan_id);
create index if not exists plan_exercises_user_id_idx on public.plan_exercises (user_id);
select public.apply_standard_rls('public.plan_exercises');

-- Zusätzlich: Übungen dürfen nur in eigene Pläne geschrieben werden
drop policy if exists "insert_own" on public.plan_exercises;
create policy "insert_own" on public.plan_exercises
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid()))
  );
drop policy if exists "update_own" on public.plan_exercises;
create policy "update_own" on public.plan_exercises
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------
-- workouts: eine Trainingseinheit (finished_at = null → läuft noch)
-- ---------------------------------------------------------------------
create table if not exists public.workouts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  plan_id      uuid references public.plans (id) on delete set null,
  plan_name    text,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  note         text
);
create index if not exists workouts_user_started_idx on public.workouts (user_id, started_at desc);
select public.apply_standard_rls('public.workouts');

-- ---------------------------------------------------------------------
-- sets: abgehakte Sätze eines Workouts
-- ---------------------------------------------------------------------
create table if not exists public.sets (
  id                 uuid primary key default gen_random_uuid(),
  workout_id         uuid not null references public.workouts (id) on delete cascade,
  user_id            uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  plan_exercise_id   uuid references public.plan_exercises (id) on delete set null,
  exercise_name      text not null,
  exercise_position  integer not null default 0,
  set_number         integer not null check (set_number > 0),
  weight             numeric(6,2) check (weight >= 0),
  reps               integer not null check (reps > 0),
  created_at         timestamptz not null default now()
);
create index if not exists sets_workout_id_idx on public.sets (workout_id);
create index if not exists sets_user_exercise_idx on public.sets (user_id, exercise_name, created_at desc);
select public.apply_standard_rls('public.sets');

-- Zusätzlich: Sätze dürfen nur in eigene Workouts geschrieben werden
drop policy if exists "insert_own" on public.sets;
create policy "insert_own" on public.sets
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid()))
  );
drop policy if exists "update_own" on public.sets;
create policy "update_own" on public.sets
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid()))
  );

-- =====================================================================
-- SPÄTER: Vorlagen für weitere Tabellen
-- Einfach den Kommentar entfernen und im SQL Editor ausführen.
-- Jede Tabelle hat user_id und bekommt per apply_standard_rls dieselben
-- Regeln (alle lesen, nur eigene Daten schreiben).
-- =====================================================================

-- create table if not exists public.weights (
--   id          uuid primary key default gen_random_uuid(),
--   user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
--   measured_on date not null default current_date,
--   weight      numeric(5,1) not null check (weight > 0),
--   created_at  timestamptz not null default now(),
--   unique (user_id, measured_on)
-- );
-- select public.apply_standard_rls('public.weights');

-- create table if not exists public.meals (
--   id          uuid primary key default gen_random_uuid(),
--   user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
--   eaten_at    timestamptz not null default now(),
--   name        text not null,
--   calories    integer check (calories >= 0),
--   protein     numeric(6,1) check (protein >= 0),
--   created_at  timestamptz not null default now()
-- );
-- create index if not exists meals_user_eaten_idx on public.meals (user_id, eaten_at desc);
-- select public.apply_standard_rls('public.meals');

-- create table if not exists public.steps (
--   id          uuid primary key default gen_random_uuid(),
--   user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
--   day         date not null default current_date,
--   steps       integer not null check (steps >= 0),
--   created_at  timestamptz not null default now(),
--   unique (user_id, day)
-- );
-- select public.apply_standard_rls('public.steps');

-- create table if not exists public.challenges (
--   id          uuid primary key default gen_random_uuid(),
--   user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade, -- Ersteller
--   title       text not null,
--   metric      text not null check (metric in ('workouts', 'steps', 'weight', 'protein')),
--   target      numeric,
--   starts_on   date not null,
--   ends_on     date not null,
--   created_at  timestamptz not null default now(),
--   check (ends_on >= starts_on)
-- );
-- select public.apply_standard_rls('public.challenges');
