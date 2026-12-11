-- =====================================================================
-- FitDuo – Migration 009: Gemeinsam
-- (gemeinsame Ziele, Challenges und Duelle, gemeinsamer Streak,
--  Reaktionen im Feed, Fitness-Bingo, gemeinsamer Aktivitätskalender)
--
-- Im Supabase SQL Editor komplett ausführen. Kann gefahrlos erneut
-- ausgeführt werden. Rein additiv: neue Tabellen, neue Spalten mit
-- Standardwerten, neue Funktionen. Bestehende Daten bleiben unverändert.
--
-- Sichtbarkeit:
--   * shared_goals, bingo (gemeinsam): beide lesen und bearbeiten
--   * challenges: beide lesen; Statuswechsel nur nach festen Regeln
--   * streak_requirements, streak_pauses, feed_reactions: beide lesen,
--     jeder schreibt nur eigene
--   * daily_metrics() / together_status(): liefern vom Partner nur
--     Tageszahlen bzw. erfüllt ja/nein – keine Namen privater
--     Gewohnheiten, keine Check-in-Inhalte
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Gemeinsamer Aktivitätskalender (erweitert calendar_events aus 006)
-- ---------------------------------------------------------------------
alter table public.calendar_events
  add column if not exists activity_type text
    check (activity_type is null or activity_type in
      ('workout', 'spaziergang', 'wanderung', 'laufen', 'tennis', 'radfahren', 'kochen', 'regeneration', 'sonstiges')),
  add column if not exists start_time time,
  add column if not exists duration_min smallint check (duration_min is null or duration_min between 5 and 600),
  add column if not exists location text check (location is null or length(location) <= 80),
  add column if not exists invitee uuid references public.profiles (id) on delete set null,
  add column if not exists invite_status text check (invite_status is null or invite_status in ('offen', 'angenommen', 'abgelehnt')),
  add column if not exists done_at timestamptz,
  add column if not exists series_id uuid,
  add column if not exists remind_min smallint check (remind_min is null or remind_min in (0, 15, 30, 60, 120, 1440));

-- Neue Art „gemeinsam“ zulassen (alte Check-Regel ersetzen, Werte bleiben gültig)
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.calendar_events'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%kind%' and pg_get_constraintdef(oid) like '%ruhetag%'
  loop
    execute format('alter table public.calendar_events drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.calendar_events
  add constraint calendar_events_kind_check check (kind in ('training', 'ruhetag', 'termin', 'gemeinsam'));
alter table public.calendar_events drop constraint if exists calendar_events_gemeinsam_type;
alter table public.calendar_events
  add constraint calendar_events_gemeinsam_type check (kind <> 'gemeinsam' or activity_type is not null);
alter table public.calendar_events drop constraint if exists calendar_events_invitee_other;
alter table public.calendar_events
  add constraint calendar_events_invitee_other check (invitee is null or invitee <> user_id);
create index if not exists calendar_events_invitee_idx on public.calendar_events (invitee, event_date) where invitee is not null;

-- Einladungsstatus und „erledigt“ ändern nur die Funktionen unten.
-- Wird ein Termin verschoben, muss der Partner neu zusagen.
create or replace function public.calendar_events_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('fitduo.trusted', true) = '1' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.invite_status := case when new.invitee is null then null else 'offen' end;
    new.done_at := null;
    return new;
  end if;
  new.user_id := old.user_id;
  new.created_at := old.created_at;
  new.done_at := old.done_at;
  if new.invitee is distinct from old.invitee
     or new.event_date is distinct from old.event_date
     or new.start_time is distinct from old.start_time then
    new.invite_status := case when new.invitee is null then null else 'offen' end;
  else
    new.invite_status := old.invite_status;
  end if;
  return new;
end;
$$;
drop trigger if exists calendar_events_guard on public.calendar_events;
create trigger calendar_events_guard
  before insert or update on public.calendar_events
  for each row execute function public.calendar_events_guard();

-- Aktivitäten aus gemeinsamen Terminen tragen die Termin-ID:
-- in gemeinsamen Zielen zählt so ein Termin nur einmal.
alter table public.activities
  add column if not exists shared_event_id uuid references public.calendar_events (id) on delete set null;
create index if not exists activities_shared_event_idx on public.activities (shared_event_id) where shared_event_id is not null;

-- Einladung annehmen oder ablehnen (nur die eingeladene Person)
create or replace function public.respond_calendar_invite(p_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('fitduo.trusted', '1', true);
  update public.calendar_events
     set invite_status = case when p_accept then 'angenommen' else 'abgelehnt' end
   where id = p_id and invitee = auth.uid() and done_at is null;
  if not found then
    raise exception 'Einladung nicht gefunden';
  end if;
  perform set_config('fitduo.trusted', '', true);
end;
$$;

-- Termin abschließen: legt für jede teilnehmende Person eine Aktivität an
-- (außer bei „Kochen“). Nur Besitzer oder zugesagte Person, nicht in der Zukunft.
create or replace function public.complete_shared_event(p_id uuid, p_duration integer, p_distance numeric)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.calendar_events;
  t text;
  n integer := 0;
  dur integer;
begin
  select * into e from public.calendar_events where id = p_id for update;
  if not found or e.done_at is not null
     or not (e.user_id = auth.uid() or (e.invitee = auth.uid() and e.invite_status = 'angenommen')) then
    raise exception 'Termin kann nicht abgeschlossen werden';
  end if;
  if e.event_date > public.berlin_today() then
    raise exception 'Termin liegt in der Zukunft';
  end if;
  if p_distance is not null and (p_distance < 0 or p_distance > 1000) then
    raise exception 'Distanz ungültig';
  end if;
  dur := least(1440, greatest(1, coalesce(p_duration, e.duration_min, 30)));
  t := case e.activity_type
         when 'workout' then 'Krafttraining'
         when 'spaziergang' then 'Spazieren/Wandern'
         when 'wanderung' then 'Spazieren/Wandern'
         when 'laufen' then 'Joggen'
         when 'tennis' then 'Tennis'
         when 'radfahren' then 'Radfahren'
         when 'regeneration' then 'Regeneration'
         when 'sonstiges' then 'Sonstiges'
         else null
       end;
  perform set_config('fitduo.trusted', '1', true);
  update public.calendar_events set done_at = now(), duration_min = least(600, greatest(5, dur)) where id = p_id;
  if t is not null then
    insert into public.activities (user_id, type, activity_date, duration_min, distance_km, note, shared_event_id)
    values (e.user_id, t, e.event_date, dur, p_distance, left(coalesce(e.title, 'Gemeinsam'), 300), e.id);
    n := 1;
    if e.invitee is not null and e.invite_status = 'angenommen' then
      insert into public.activities (user_id, type, activity_date, duration_min, distance_km, note, shared_event_id)
      values (e.invitee, t, e.event_date, dur, p_distance, left(coalesce(e.title, 'Gemeinsam'), 300), e.id);
      n := 2;
    end if;
  end if;
  perform set_config('fitduo.trusted', '', true);
  return n;
end;
$$;

-- Abschluss zurücknehmen (z. B. versehentlich): entfernt die erzeugten Aktivitäten
create or replace function public.reopen_shared_event(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.calendar_events
    where id = p_id and done_at is not null
      and (user_id = auth.uid() or (invitee = auth.uid() and invite_status = 'angenommen'))
  ) then
    raise exception 'Termin nicht gefunden';
  end if;
  perform set_config('fitduo.trusted', '1', true);
  delete from public.activities where shared_event_id = p_id;
  update public.calendar_events set done_at = null where id = p_id;
  perform set_config('fitduo.trusted', '', true);
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Gemeinsame Ziele
-- ---------------------------------------------------------------------
create table if not exists public.shared_goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title         text not null check (length(trim(title)) between 1 and 80),
  source        text not null check (source in ('workouts', 'km', 'schritte', 'gerichte', 'spaziergaenge', 'gewohnheiten')),
  target        numeric(12,1) not null check (target > 0 and target <= 100000000),
  start_date    date not null,
  end_date      date not null,
  reward        text check (reward is null or length(reward) <= 120),
  status        text not null default 'aktiv' check (status in ('aktiv', 'erreicht', 'beendet', 'abgebrochen')),
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  check (start_date >= date '2020-01-01' and end_date >= start_date and end_date - start_date <= 366)
);
create index if not exists shared_goals_status_idx on public.shared_goals (status, end_date);

grant select, insert, update, delete on public.shared_goals to authenticated;
alter table public.shared_goals enable row level security;
drop policy if exists "read_all_authenticated" on public.shared_goals;
drop policy if exists "insert_own" on public.shared_goals;
drop policy if exists "update_shared" on public.shared_goals;
drop policy if exists "delete_own" on public.shared_goals;
create policy "read_all_authenticated" on public.shared_goals for select to authenticated using (true);
create policy "insert_own" on public.shared_goals for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update_shared" on public.shared_goals for update to authenticated using (true) with check (true);
create policy "delete_own" on public.shared_goals for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.keep_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.user_id := old.user_id;
  new.created_at := old.created_at;
  return new;
end;
$$;
drop trigger if exists shared_goals_keep_owner on public.shared_goals;
create trigger shared_goals_keep_owner before update on public.shared_goals
  for each row execute function public.keep_owner();

-- ---------------------------------------------------------------------
-- 3. Challenges und Duelle
--    persoenlich: nur ich; gemeinsam/wettbewerb/duell: mit Einladung
-- ---------------------------------------------------------------------
create table if not exists public.challenges (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  opponent        uuid references public.profiles (id) on delete cascade,
  mode            text not null check (mode in ('persoenlich', 'gemeinsam', 'wettbewerb', 'duell')),
  title           text not null check (length(trim(title)) between 1 and 80),
  metric          text not null,
  target          numeric(12,1) check (target is null or (target > 0 and target <= 100000000)),
  target_opponent numeric(12,1) check (target_opponent is null or (target_opponent > 0 and target_opponent <= 100000)),
  start_date      date not null,
  end_date        date not null,
  reward          text check (reward is null or length(reward) <= 120),
  status          text not null default 'aktiv' check (status in ('eingeladen', 'aktiv', 'abgelehnt', 'abgebrochen', 'beendet')),
  result          jsonb,
  cancelled_by    uuid references public.profiles (id) on delete set null,
  ended_at        timestamptz,
  created_at      timestamptz not null default now(),
  check (start_date >= date '2020-01-01' and end_date >= start_date and end_date - start_date <= 366),
  check ((mode = 'persoenlich') = (opponent is null)),
  check (opponent is null or opponent <> user_id),
  check (
    (mode = 'duell' and metric in ('schritte', 'training', 'gewohnheiten', 'laufen', 'wasser', 'wochenziele') and end_date - start_date <= 59)
    or (mode <> 'duell' and metric in ('workouts', 'km', 'schritte', 'gerichte', 'spaziergaenge', 'gewohnheiten') and target is not null)
  ),
  check (mode <> 'duell' or metric <> 'laufen' or target is not null)
);
create index if not exists challenges_status_idx on public.challenges (status, end_date);

grant select, insert, update on public.challenges to authenticated;
revoke delete on public.challenges from authenticated; -- Historie bleibt
alter table public.challenges enable row level security;
drop policy if exists "read_all_authenticated" on public.challenges;
drop policy if exists "insert_own" on public.challenges;
drop policy if exists "update_participants" on public.challenges;
create policy "read_all_authenticated" on public.challenges for select to authenticated using (true);
create policy "insert_own" on public.challenges for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "update_participants" on public.challenges for update to authenticated
  using ((select auth.uid()) in (user_id, opponent))
  with check ((select auth.uid()) in (user_id, opponent));

-- Feste Regeln für Statuswechsel; Inhalt ist nach dem Anlegen unveränderlich
create or replace function public.challenges_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    new.status := case when new.opponent is null then 'aktiv' else 'eingeladen' end;
    new.result := null; new.cancelled_by := null; new.ended_at := null; new.target_opponent := null;
    return new;
  end if;
  -- unveränderlich
  new.user_id := old.user_id; new.opponent := old.opponent; new.mode := old.mode; new.title := old.title;
  new.metric := old.metric; new.target := old.target; new.start_date := old.start_date;
  new.end_date := old.end_date; new.reward := old.reward; new.created_at := old.created_at;
  if new.status = old.status then
    new.result := old.result; new.cancelled_by := old.cancelled_by; new.ended_at := old.ended_at;
    new.target_opponent := old.target_opponent;
    return new;
  end if;
  if old.status = 'eingeladen' and new.status in ('aktiv', 'abgelehnt') and me = old.opponent then
    if new.status = 'abgelehnt' then new.target_opponent := old.target_opponent; end if;
    if old.mode = 'duell' and old.metric = 'laufen' and new.status = 'aktiv' and new.target_opponent is null then
      raise exception 'Bitte ein eigenes Laufziel angeben';
    end if;
    new.result := null; new.cancelled_by := null; new.ended_at := null;
    return new;
  end if;
  if old.status = 'eingeladen' and new.status = 'abgebrochen' and me = old.user_id then
    new.cancelled_by := me; new.ended_at := now(); new.result := null; new.target_opponent := old.target_opponent;
    return new;
  end if;
  if old.status = 'aktiv' and new.status = 'abgebrochen' then
    new.cancelled_by := me; new.ended_at := now(); new.target_opponent := old.target_opponent;
    return new;
  end if;
  if old.status = 'aktiv' and new.status = 'beendet' then
    new.cancelled_by := null; new.ended_at := now(); new.target_opponent := old.target_opponent;
    return new;
  end if;
  raise exception 'Statuswechsel nicht erlaubt';
end;
$$;
drop trigger if exists challenges_guard on public.challenges;
create trigger challenges_guard before insert or update on public.challenges
  for each row execute function public.challenges_guard();

-- ---------------------------------------------------------------------
-- 4. Gemeinsamer Streak: eigene Tagesanforderungen + Pausentage
-- ---------------------------------------------------------------------
create table if not exists public.streak_requirements (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('schritte', 'wasser', 'training', 'checkin', 'routine', 'gewohnheit')),
  ref_id      uuid,
  label       text not null check (length(trim(label)) between 1 and 60),
  created_at  timestamptz not null default now(),
  check ((kind in ('routine', 'gewohnheit')) = (ref_id is not null))
);
create unique index if not exists streak_requirements_unique
  on public.streak_requirements (user_id, kind, coalesce(ref_id, '00000000-0000-0000-0000-000000000000'::uuid));
select public.apply_standard_rls('public.streak_requirements');

create or replace function public.streak_requirements_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.streak_requirements where user_id = new.user_id) >= 3 then
    raise exception 'Höchstens 3 Anforderungen pro Person';
  end if;
  if new.kind = 'gewohnheit' and not exists (
       select 1 from public.habits where id = new.ref_id and user_id = new.user_id and schedule ->> 'kind' = 'days') then
    raise exception 'Gewohnheit nicht gefunden';
  end if;
  if new.kind = 'routine' and not exists (select 1 from public.routines where id = new.ref_id and user_id = new.user_id) then
    raise exception 'Routine nicht gefunden';
  end if;
  return new;
end;
$$;
drop trigger if exists streak_requirements_limit on public.streak_requirements;
create trigger streak_requirements_limit before insert on public.streak_requirements
  for each row execute function public.streak_requirements_limit();
revoke update on public.streak_requirements from authenticated;

create table if not exists public.streak_pauses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day         date not null unique,
  created_at  timestamptz not null default now()
);
select public.apply_standard_rls('public.streak_pauses');
revoke update on public.streak_pauses from authenticated;
drop policy if exists "insert_own" on public.streak_pauses;
create policy "insert_own" on public.streak_pauses for insert to authenticated
  with check (user_id = (select auth.uid()) and day between public.berlin_today() and public.berlin_today() + 60);
drop policy if exists "delete_own" on public.streak_pauses;
create policy "delete_own" on public.streak_pauses for delete to authenticated
  using (user_id = (select auth.uid()) and day >= public.berlin_today());

-- Höchstens 4 Pausentage pro Kalendermonat (zusammen)
create or replace function public.streak_pauses_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.streak_pauses
      where date_trunc('month', day) = date_trunc('month', new.day)) >= 4 then
    raise exception 'Höchstens 4 Pausentage pro Monat';
  end if;
  return new;
end;
$$;
drop trigger if exists streak_pauses_limit on public.streak_pauses;
create trigger streak_pauses_limit before insert on public.streak_pauses
  for each row execute function public.streak_pauses_limit();

-- Pro Tag und Anforderung: erfüllt ja/nein (für beide, ohne Details)
create or replace function public.together_status(p_from date, p_to date)
returns table (user_id uuid, day date, requirement_id uuid, fulfilled boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with days as (
    select d::date as day
    from generate_series(greatest(p_from, p_to - 400), p_to, interval '1 day') d
  )
  select r.user_id, days.day, r.id,
    case r.kind
      when 'schritte' then coalesce((select s.steps from public.steps s where s.user_id = r.user_id and s.day = days.day), 0)
                           >= coalesce(p.steps_goal, 8000)
      when 'wasser' then coalesce((select sum(w.amount_ml) from public.water_logs w where w.user_id = r.user_id and w.date = days.day), 0)
                         >= coalesce(p.water_goal_ml, 2000)
      when 'training' then exists (select 1 from public.activities a where a.user_id = r.user_id and a.activity_date = days.day)
      when 'checkin' then exists (select 1 from public.checkins c where c.user_id = r.user_id and c.date = days.day)
      when 'gewohnheit' then
        exists (select 1 from public.habit_logs l where l.habit_id = r.ref_id and l.date = days.day and l.done)
        or not exists (
          select 1 from public.habits h
          where h.id = r.ref_id and h.start_date <= days.day
            and (h.schedule -> 'days') @> to_jsonb(extract(isodow from days.day)::int))
      when 'routine' then
        exists (
          select 1 from public.routines ro
          where ro.id = r.ref_id and ro.start_date <= days.day
            and extract(isodow from days.day)::smallint = any (ro.days))
        and not exists (
          select 1 from public.routine_steps st
          where st.routine_id = r.ref_id and st.created_on <= days.day
            and (st.archived_on is null or st.archived_on > days.day)
            and not exists (select 1 from public.routine_step_logs sl where sl.step_id = st.id and sl.date = days.day))
        or not exists (
          select 1 from public.routines ro
          where ro.id = r.ref_id and ro.start_date <= days.day
            and extract(isodow from days.day)::smallint = any (ro.days))
      else false
    end
  from public.streak_requirements r
  join public.profiles p on p.id = r.user_id
  cross join days;
$$;
revoke execute on function public.together_status(date, date) from public, anon;
grant execute on function public.together_status(date, date) to authenticated;

-- Tageszahlen für Duelle, Bingo und Ziele (nur Zahlen, keine Namen)
create or replace function public.daily_metrics(p_from date, p_to date)
returns table (
  user_id uuid, day date, steps integer, steps_goal integer, water_ml integer, water_goal integer,
  active boolean, run_km numeric, habits_planned integer, habits_done integer,
  weekly_done integer, weekly_times integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with days as (
    select d::date as day
    from generate_series(greatest(p_from, p_to - 400), p_to, interval '1 day') d
  )
  select p.id, days.day,
    coalesce((select s.steps from public.steps s where s.user_id = p.id and s.day = days.day), 0),
    coalesce(p.steps_goal, 8000),
    coalesce((select sum(w.amount_ml) from public.water_logs w where w.user_id = p.id and w.date = days.day), 0)::integer,
    coalesce(p.water_goal_ml, 2000),
    exists (select 1 from public.activities a where a.user_id = p.id and a.activity_date = days.day),
    coalesce((select sum(a.distance_km) from public.activities a
              where a.user_id = p.id and a.activity_date = days.day and a.type = 'Joggen'), 0),
    (select count(*) from public.habits h
      where h.user_id = p.id and not h.archived and h.start_date <= days.day and h.schedule ->> 'kind' = 'days'
        and (h.schedule -> 'days') @> to_jsonb(extract(isodow from days.day)::int))::integer,
    (select count(*) from public.habit_logs l join public.habits h on h.id = l.habit_id
      where l.user_id = p.id and l.date = days.day and l.done and not h.archived and h.schedule ->> 'kind' = 'days'
        and (h.schedule -> 'days') @> to_jsonb(extract(isodow from days.day)::int))::integer,
    (select count(*) from public.habit_logs l join public.habits h on h.id = l.habit_id
      where l.user_id = p.id and l.date = days.day and l.done and not h.archived and h.schedule ->> 'kind' = 'weekly')::integer,
    coalesce((select sum((h.schedule ->> 'times')::int) from public.habits h
      where h.user_id = p.id and not h.archived and h.start_date <= days.day and h.schedule ->> 'kind' = 'weekly'), 0)::integer
  from public.profiles p
  cross join days;
$$;
revoke execute on function public.daily_metrics(date, date) from public, anon;
grant execute on function public.daily_metrics(date, date) to authenticated;

revoke execute on function public.respond_calendar_invite(uuid, boolean) from public, anon;
grant execute on function public.respond_calendar_invite(uuid, boolean) to authenticated;
revoke execute on function public.complete_shared_event(uuid, integer, numeric) from public, anon;
grant execute on function public.complete_shared_event(uuid, integer, numeric) to authenticated;
revoke execute on function public.reopen_shared_event(uuid) from public, anon;
grant execute on function public.reopen_shared_event(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Reaktionen im Feed (eine pro Person und Eintrag, änderbar)
-- ---------------------------------------------------------------------
create table if not exists public.feed_reactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_key    text not null check (length(target_key) between 3 and 120),
  target_owner  uuid not null references public.profiles (id) on delete cascade,
  emoji         text not null check (emoji in ('❤️', '🔥', '👏', '💪', '🎉')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint feed_reactions_unique unique (user_id, target_key)
);
create index if not exists feed_reactions_owner_idx on public.feed_reactions (target_owner, created_at desc);
drop trigger if exists feed_reactions_updated_at on public.feed_reactions;
create trigger feed_reactions_updated_at before update on public.feed_reactions
  for each row execute function public.set_updated_at();
select public.apply_standard_rls('public.feed_reactions');

-- ---------------------------------------------------------------------
-- 6. Fitness-Bingo: 4×4 pro Monat, persönlich oder gemeinsam
-- ---------------------------------------------------------------------
create table if not exists public.bingo_cards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  month       date not null check (extract(day from month) = 1 and month >= date '2020-01-01'),
  mode        text not null check (mode in ('persoenlich', 'gemeinsam')),
  cells       jsonb not null check (jsonb_typeof(cells) = 'array' and jsonb_array_length(cells) = 16),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists bingo_cards_personal_unique on public.bingo_cards (user_id, month) where mode = 'persoenlich';
create unique index if not exists bingo_cards_shared_unique on public.bingo_cards (month) where mode = 'gemeinsam';
drop trigger if exists bingo_cards_updated_at on public.bingo_cards;
create trigger bingo_cards_updated_at before update on public.bingo_cards
  for each row execute function public.set_updated_at();
drop trigger if exists bingo_cards_keep_owner on public.bingo_cards;
create trigger bingo_cards_keep_owner before update on public.bingo_cards
  for each row execute function public.keep_owner();

grant select, insert, update, delete on public.bingo_cards to authenticated;
alter table public.bingo_cards enable row level security;
drop policy if exists "read_all_authenticated" on public.bingo_cards;
drop policy if exists "insert_own" on public.bingo_cards;
drop policy if exists "update_own_or_shared" on public.bingo_cards;
drop policy if exists "delete_own" on public.bingo_cards;
create policy "read_all_authenticated" on public.bingo_cards for select to authenticated using (true);
create policy "insert_own" on public.bingo_cards for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update_own_or_shared" on public.bingo_cards for update to authenticated
  using (user_id = (select auth.uid()) or mode = 'gemeinsam')
  with check (user_id = (select auth.uid()) or mode = 'gemeinsam');
create policy "delete_own" on public.bingo_cards for delete to authenticated using (user_id = (select auth.uid()));

-- Von Hand bestätigte Felder
create table if not exists public.bingo_marks (
  card_id     uuid not null references public.bingo_cards (id) on delete cascade,
  cell        smallint not null check (cell between 0 and 15),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (card_id, cell)
);
grant select, insert, delete on public.bingo_marks to authenticated;
alter table public.bingo_marks enable row level security;
drop policy if exists "read_all_authenticated" on public.bingo_marks;
drop policy if exists "insert_allowed" on public.bingo_marks;
drop policy if exists "delete_allowed" on public.bingo_marks;
create policy "read_all_authenticated" on public.bingo_marks for select to authenticated using (true);
create policy "insert_allowed" on public.bingo_marks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.bingo_cards c where c.id = card_id and (c.user_id = (select auth.uid()) or c.mode = 'gemeinsam'))
  );
create policy "delete_allowed" on public.bingo_marks for delete to authenticated
  using (exists (select 1 from public.bingo_cards c where c.id = card_id and (c.user_id = (select auth.uid()) or c.mode = 'gemeinsam')));

-- Kontrolle
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'calendar_events'
     and column_name in ('activity_type','start_time','duration_min','location','invitee','invite_status','done_at','series_id','remind_min')) as calendar_cols,
  (select count(*) from pg_policies where schemaname = 'public' and tablename in
     ('shared_goals','challenges','streak_requirements','streak_pauses','feed_reactions','bingo_cards','bingo_marks')) as policies,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in
     ('respond_calendar_invite','complete_shared_event','reopen_shared_event','together_status','daily_metrics')) as functions;
