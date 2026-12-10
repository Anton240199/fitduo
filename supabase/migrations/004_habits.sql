-- =====================================================================
-- FitDuo – Migration 004: Gewohnheiten (Habit-Tracker)
--
-- Voraussetzung: Migrationen 001–003 wurden ausgeführt.
-- Komplett im Supabase SQL Editor ausführen. Kann gefahrlos erneut
-- ausgeführt werden.
--
-- Sichtbarkeit:
--   * habits: ich sehe meine; der Partner sieht eine Gewohnheit nur, wenn
--     shared_with_partner = true (sonst nicht einmal den Namen)
--   * habit_logs: ich sehe meine; der Partner nur Einträge freigegebener
--     Gewohnheiten
--   * Schreiben: nur eigene Daten. Abhaken nur für heute und gestern
--     (Tagesgrenze Europe/Berlin).
--
-- Streaks werden nicht gespeichert, sondern in der App aus habit_logs
-- berechnet.
-- =====================================================================

-- Heutiges Datum in Berlin (nicht UTC)
create or replace function public.berlin_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Europe/Berlin')::date;
$$;
grant execute on function public.berlin_today() to authenticated;

-- ---------------------------------------------------------------------
-- habits
-- schedule:
--   {"kind": "days",   "days": [1,2,3,4,5,6,7]}  täglich bzw. bestimmte
--                                               Wochentage (1 = Mo, 7 = So)
--   {"kind": "weekly", "times": 3}             X-mal pro Woche (Mo–So)
-- ---------------------------------------------------------------------
create table if not exists public.habits (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name                 text not null check (length(trim(name)) between 1 and 40),
  emoji                text not null default '✅' check (length(emoji) between 1 and 16),
  type                 text not null default 'do' check (type in ('do', 'avoid')),
  schedule             jsonb not null default '{"kind": "days", "days": [1,2,3,4,5,6,7]}'::jsonb,
  start_date           date not null default public.berlin_today(),
  note                 text check (note is null or length(note) <= 300),
  archived             boolean not null default false,
  shared_with_partner  boolean not null default false,
  created_at           timestamptz not null default now(),
  constraint habits_schedule_valid check (
    (schedule ->> 'kind' = 'days'
      and jsonb_typeof(schedule -> 'days') = 'array'
      and jsonb_array_length(schedule -> 'days') between 1 and 7)
    or
    (schedule ->> 'kind' = 'weekly'
      and jsonb_typeof(schedule -> 'times') = 'number'
      and (schedule ->> 'times')::numeric between 1 and 7)
  )
);
create index if not exists habits_user_idx on public.habits (user_id, archived);

grant select, insert, update on public.habits to authenticated;
revoke delete on public.habits from authenticated; -- archivieren statt löschen
alter table public.habits enable row level security;
drop policy if exists "read_own_or_shared" on public.habits;
drop policy if exists "insert_own" on public.habits;
drop policy if exists "update_own" on public.habits;
create policy "read_own_or_shared" on public.habits
  for select to authenticated
  using (user_id = (select auth.uid()) or shared_with_partner);
create policy "insert_own" on public.habits
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "update_own" on public.habits
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- habit_logs: höchstens ein Eintrag pro Gewohnheit und Tag
--   done = true  → "Tun": gemacht / "Lassen": durchgehalten
--   done = false → nur bei "Lassen": Rückfall ("Neuer Start")
--   kein Eintrag → nicht abgehakt
-- ---------------------------------------------------------------------
create table if not exists public.habit_logs (
  habit_id    uuid not null references public.habits (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date        date not null,
  done        boolean not null default true,
  created_at  timestamptz not null default now(),
  primary key (habit_id, date)
);
create index if not exists habit_logs_user_date_idx on public.habit_logs (user_id, date desc);

grant select, insert, update, delete on public.habit_logs to authenticated;
alter table public.habit_logs enable row level security;
drop policy if exists "read_own_or_shared" on public.habit_logs;
drop policy if exists "insert_own" on public.habit_logs;
drop policy if exists "update_own" on public.habit_logs;
drop policy if exists "delete_own" on public.habit_logs;
create policy "read_own_or_shared" on public.habit_logs
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.habits h where h.id = habit_id and h.shared_with_partner)
  );
-- Schreiben nur in eigene Gewohnheiten und nur für heute oder gestern
create policy "insert_own" on public.habit_logs
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and date between public.berlin_today() - 1 and public.berlin_today()
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid()))
  );
create policy "update_own" on public.habit_logs
  for update to authenticated
  using (user_id = (select auth.uid()) and date >= public.berlin_today() - 1)
  with check (
    user_id = (select auth.uid())
    and date between public.berlin_today() - 1 and public.berlin_today()
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid()))
  );
create policy "delete_own" on public.habit_logs
  for delete to authenticated
  using (user_id = (select auth.uid()) and date >= public.berlin_today() - 1);

-- Kontrolle
select
  (select count(*) from pg_policy where polrelid = 'public.habits'::regclass)     as habits_policies,
  (select count(*) from pg_policy where polrelid = 'public.habit_logs'::regclass) as habit_logs_policies;
