-- =====================================================================
-- FitDuo – Migration 010: Glow-up-Modus
-- (Programme über 14/30/90 Tage oder individuell, Tagesaufgaben aus
--  eigenen Aufgaben, Gewohnheiten, Routinen und vorhandenen Daten,
--  Pausen, Wochenreflexion, Vorher-/Nachher-Fotos)
--
-- Im Supabase SQL Editor komplett ausführen. Kann gefahrlos erneut
-- ausgeführt werden. Rein additiv: neue Tabellen und Funktionen.
-- Zusätzlich wird together_status() aus 009 korrigiert: Routinen mit
-- verknüpften Schritten (Gewohnheit, Supplement, Wasser, Check-in)
-- zählen jetzt richtig als erledigt.
--
-- Sichtbarkeit: alles privat (nur die eigene Person liest und schreibt).
-- Es werden keine Statistiken gespeichert – Fortschritt, Streak und
-- Abschlussübersicht werden aus den Einträgen berechnet.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Hilfsfunktion: Ist eine Routine an einem Tag komplett?
--    Gleiche Regeln wie in der App (src/lib/routines.ts): Schritte mit
--    Verknüpfung gelten als erledigt, wenn die Quelle erledigt ist.
-- ---------------------------------------------------------------------
create or replace function public.routine_complete(p_routine uuid, p_day date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
      select 1 from public.routine_steps st
      where st.routine_id = p_routine and st.created_on <= p_day
        and (st.archived_on is null or st.archived_on > p_day))
    and not exists (
      select 1 from public.routine_steps st
      where st.routine_id = p_routine and st.created_on <= p_day
        and (st.archived_on is null or st.archived_on > p_day)
        and not (
          case
            when st.link_kind = 'habit' and st.habit_id is not null then
              exists (select 1 from public.habit_logs l where l.habit_id = st.habit_id and l.date = p_day and l.done)
            when st.link_kind = 'supplement' and st.supplement_id is not null then
              exists (select 1 from public.supplement_logs sl
                      where sl.supplement_id = st.supplement_id and sl.date = p_day and sl.slot = coalesce(st.supplement_slot, 0))
            when st.link_kind = 'water' and st.water_ml is not null then
              exists (select 1 from public.water_logs w where w.routine_step_id = st.id and w.date = p_day)
            when st.link_kind = 'checkin' then
              exists (select 1 from public.checkins c where c.user_id = st.user_id and c.date = p_day)
            else
              exists (select 1 from public.routine_step_logs rl where rl.step_id = st.id and rl.date = p_day)
          end))
$$;
revoke execute on function public.routine_complete(uuid, date) from public, anon;
grant execute on function public.routine_complete(uuid, date) to authenticated;

-- together_status (aus 009) mit korrigierter Routinen-Regel, sonst unverändert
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
        public.routine_complete(r.ref_id, days.day)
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

-- ---------------------------------------------------------------------
-- 2. Programme
--    Höchstens ein laufendes Programm pro Person. Pausen verlängern das
--    Programm (gezählt werden nur Tage ohne Pause).
-- ---------------------------------------------------------------------
create table if not exists public.glowup_programs (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title            text not null check (length(trim(title)) between 1 and 60),
  emoji            text not null default '✨' check (length(emoji) between 1 and 16),
  length_days      smallint not null check (length_days between 7 and 180),
  start_date       date not null,
  areas            text[] not null check (
                     cardinality(areas) between 1 and 9
                     and areas <@ array['fitness', 'ernaehrung', 'hautpflege', 'schlaf', 'lesen', 'bewegung',
                                        'regeneration', 'entwicklung', 'wohlbefinden']),
  goals            text[] not null default '{}' check (cardinality(goals) <= 3),
  status           text not null default 'aktiv' check (status in ('aktiv', 'beendet', 'abgeschlossen')),
  ended_on         date,
  before_photo_id  uuid references public.progress_photos (id) on delete set null,
  after_photo_id   uuid references public.progress_photos (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index if not exists glowup_programs_one_active on public.glowup_programs (user_id) where status = 'aktiv';
create index if not exists glowup_programs_user_idx on public.glowup_programs (user_id, start_date desc);
drop trigger if exists glowup_programs_updated_at on public.glowup_programs;
create trigger glowup_programs_updated_at before update on public.glowup_programs
  for each row execute function public.set_updated_at();
select public.apply_private_rls('public.glowup_programs');

create or replace function public.glowup_programs_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare g text;
begin
  if tg_op = 'INSERT' then
    if new.start_date not between public.berlin_today() - 30 and public.berlin_today() + 60 then
      raise exception 'Start höchstens 30 Tage zurück oder 60 Tage voraus';
    end if;
    new.status := 'aktiv';
    new.ended_on := null;
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    -- Länge und Start bleiben fest, sobald das Programm läuft
    if old.start_date <= public.berlin_today() then
      new.start_date := old.start_date;
      new.length_days := old.length_days;
    end if;
    if old.status <> 'aktiv' and new.status = 'aktiv' and old.status <> new.status then
      -- Wiederaufnehmen nur direkt nach versehentlichem Beenden (Rückgängig am selben Tag)
      if old.ended_on is distinct from public.berlin_today() then
        raise exception 'Ein beendetes Programm kann nicht wieder gestartet werden';
      end if;
      new.ended_on := null;
    elsif new.status <> 'aktiv' and old.status = 'aktiv' then
      new.ended_on := public.berlin_today();
    end if;
  end if;
  foreach g in array new.goals loop
    if length(trim(g)) not between 1 and 80 then
      raise exception 'Ziele: je 1 bis 80 Zeichen';
    end if;
  end loop;
  if new.before_photo_id is not null and not exists (
       select 1 from public.progress_photos p where p.id = new.before_photo_id and p.user_id = new.user_id) then
    raise exception 'Foto nicht gefunden';
  end if;
  if new.after_photo_id is not null and not exists (
       select 1 from public.progress_photos p where p.id = new.after_photo_id and p.user_id = new.user_id) then
    raise exception 'Foto nicht gefunden';
  end if;
  return new;
end;
$$;
drop trigger if exists glowup_programs_guard on public.glowup_programs;
create trigger glowup_programs_guard before insert or update on public.glowup_programs
  for each row execute function public.glowup_programs_guard();

-- ---------------------------------------------------------------------
-- 3. Pausen (end_date null = Pause läuft noch)
-- ---------------------------------------------------------------------
create table if not exists public.glowup_pauses (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references public.glowup_programs (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  start_date  date not null,
  end_date    date,
  created_at  timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create unique index if not exists glowup_pauses_one_open on public.glowup_pauses (program_id) where end_date is null;
select public.apply_private_rls('public.glowup_pauses');

create or replace function public.glowup_pauses_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.glowup_programs p
                   where p.id = new.program_id and p.user_id = new.user_id and p.status = 'aktiv') then
      raise exception 'Programm nicht gefunden';
    end if;
    -- Pausieren nur ab heute (Vergangenheit bleibt, wie sie war)
    new.start_date := public.berlin_today();
    new.end_date := null;
  else
    new.program_id := old.program_id;
    new.user_id := old.user_id;
    new.start_date := old.start_date;
    if old.end_date is not null then
      raise exception 'Diese Pause ist schon vorbei';
    end if;
    -- Fortsetzen: Pause endet gestern (heute zählt wieder)
    if new.end_date is not null and new.end_date <> public.berlin_today() - 1 then
      raise exception 'Fortsetzen nur ab heute';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists glowup_pauses_guard on public.glowup_pauses;
create trigger glowup_pauses_guard before insert or update on public.glowup_pauses
  for each row execute function public.glowup_pauses_guard();
-- Löschen nur für eine heute begonnene Pause (Fortsetzen am selben Tag)
drop policy if exists "delete_own" on public.glowup_pauses;
create policy "delete_own" on public.glowup_pauses for delete to authenticated
  using (user_id = (select auth.uid()) and start_date = public.berlin_today());

-- ---------------------------------------------------------------------
-- 4. Aufgaben
--    eigen       → per Tipp abhaken (glowup_task_logs)
--    gewohnheit  → erledigt, wenn die verknüpfte Gewohnheit erledigt ist
--    routine     → erledigt, wenn die Routine komplett ist
--    aktivitaet  → mindestens eine Aktivität an dem Tag
--    schritte    → Schrittziel erreicht
--    wasser      → Trinkziel erreicht
--    checkin     → Check-in ausgefüllt
--    created_on / archived_on: Eine Aufgabe zählt an Tagen mit
--    created_on <= Tag < archived_on – vergangene Tage bleiben unverändert.
-- ---------------------------------------------------------------------
create table if not exists public.glowup_tasks (
  id           uuid primary key default gen_random_uuid(),
  program_id   uuid not null references public.glowup_programs (id) on delete cascade,
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title        text not null check (length(trim(title)) between 1 and 60),
  emoji        text not null default '✅' check (length(emoji) between 1 and 16),
  area         text not null check (area in ('fitness', 'ernaehrung', 'hautpflege', 'schlaf', 'lesen', 'bewegung',
                                             'regeneration', 'entwicklung', 'wohlbefinden')),
  kind         text not null check (kind in ('eigen', 'gewohnheit', 'routine', 'aktivitaet', 'schritte', 'wasser', 'checkin')),
  ref_id       uuid,
  days         smallint[] not null default '{1,2,3,4,5,6,7}' check (
                 cardinality(days) between 1 and 7 and days <@ '{1,2,3,4,5,6,7}'::smallint[]),
  position     integer not null default 0,
  created_on   date not null default public.berlin_today(),
  archived_on  date,
  created_at   timestamptz not null default now(),
  check ((kind in ('gewohnheit', 'routine')) = (ref_id is not null)),
  check (archived_on is null or archived_on >= created_on)
);
create index if not exists glowup_tasks_program_idx on public.glowup_tasks (program_id, position);
select public.apply_private_rls('public.glowup_tasks');

create or replace function public.glowup_tasks_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare prog record;
begin
  if tg_op = 'UPDATE' then
    -- Art, Verknüpfung und Beginn bleiben fest; ändern lassen sich Titel, Symbol, Tage, Reihenfolge, Archiv
    new.program_id := old.program_id;
    new.user_id := old.user_id;
    new.kind := old.kind;
    new.ref_id := old.ref_id;
    new.created_on := old.created_on;
    new.created_at := old.created_at;
    return new;
  end if;
  select * into prog from public.glowup_programs p where p.id = new.program_id and p.user_id = new.user_id;
  if not found or prog.status <> 'aktiv' then
    raise exception 'Programm nicht gefunden';
  end if;
  -- Startaufgaben gelten ab Programmstart (die App setzt später hinzugefügte auf heute)
  new.created_on := greatest(new.created_on, prog.start_date);
  if (select count(*) from public.glowup_tasks t
      where t.program_id = new.program_id and t.archived_on is null) >= 12 then
    raise exception 'Höchstens 12 Aufgaben pro Programm';
  end if;
  if new.kind = 'gewohnheit' and not exists (
       select 1 from public.habits h where h.id = new.ref_id and h.user_id = new.user_id and h.schedule ->> 'kind' = 'days') then
    raise exception 'Gewohnheit nicht gefunden';
  end if;
  if new.kind = 'routine' and not exists (
       select 1 from public.routines r where r.id = new.ref_id and r.user_id = new.user_id) then
    raise exception 'Routine nicht gefunden';
  end if;
  return new;
end;
$$;
drop trigger if exists glowup_tasks_guard on public.glowup_tasks;
create trigger glowup_tasks_guard before insert or update on public.glowup_tasks
  for each row execute function public.glowup_tasks_guard();

-- ---------------------------------------------------------------------
-- 5. Abhaken eigener Aufgaben (heute und gestern, wie bei Gewohnheiten)
-- ---------------------------------------------------------------------
create table if not exists public.glowup_task_logs (
  task_id     uuid not null references public.glowup_tasks (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date        date not null,
  created_at  timestamptz not null default now(),
  primary key (task_id, date)
);
create index if not exists glowup_task_logs_user_idx on public.glowup_task_logs (user_id, date desc);
select public.apply_private_rls('public.glowup_task_logs');
revoke update on public.glowup_task_logs from authenticated;
drop policy if exists "update_own" on public.glowup_task_logs;
drop policy if exists "insert_own" on public.glowup_task_logs;
create policy "insert_own" on public.glowup_task_logs for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and date between public.berlin_today() - 1 and public.berlin_today()
    and exists (select 1 from public.glowup_tasks t
                where t.id = task_id and t.user_id = (select auth.uid()) and t.kind = 'eigen'
                  and t.created_on <= date and (t.archived_on is null or t.archived_on > date))
  );
drop policy if exists "delete_own" on public.glowup_task_logs;
create policy "delete_own" on public.glowup_task_logs for delete to authenticated
  using (user_id = (select auth.uid()) and date >= public.berlin_today() - 1);

-- ---------------------------------------------------------------------
-- 6. Wöchentliche Reflexion (eine pro Programmwoche)
-- ---------------------------------------------------------------------
create table if not exists public.glowup_reflections (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references public.glowup_programs (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  week_no     smallint not null check (week_no between 1 and 26),
  mood        smallint check (mood between 1 and 5),
  good        text check (good is null or length(good) <= 500),
  hard        text check (hard is null or length(hard) <= 500),
  next_focus  text check (next_focus is null or length(next_focus) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (program_id, week_no)
);
drop trigger if exists glowup_reflections_updated_at on public.glowup_reflections;
create trigger glowup_reflections_updated_at before update on public.glowup_reflections
  for each row execute function public.set_updated_at();
select public.apply_private_rls('public.glowup_reflections');

create or replace function public.glowup_reflections_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.program_id := old.program_id;
    new.user_id := old.user_id;
    new.week_no := old.week_no;
    new.created_at := old.created_at;
  elsif not exists (select 1 from public.glowup_programs p where p.id = new.program_id and p.user_id = new.user_id) then
    raise exception 'Programm nicht gefunden';
  end if;
  return new;
end;
$$;
drop trigger if exists glowup_reflections_guard on public.glowup_reflections;
create trigger glowup_reflections_guard before insert or update on public.glowup_reflections
  for each row execute function public.glowup_reflections_guard();

-- ---------------------------------------------------------------------
-- 7. Automatisch erfüllte Aufgaben eines Programms (nur erfüllte Tage)
--    security invoker: liest nur, was die eigene Person ohnehin sehen darf
-- ---------------------------------------------------------------------
create or replace function public.glowup_status(p_program uuid, p_from date, p_to date)
returns table (task_id uuid, day date)
language sql
stable
set search_path = ''
as $$
  with days as (
    select d::date as day
    from generate_series(greatest(p_from, p_to - 200), least(p_to, public.berlin_today()), interval '1 day') d
  )
  select t.id, days.day
  from public.glowup_tasks t
  join public.profiles p on p.id = t.user_id
  cross join days
  where t.program_id = p_program
    and t.user_id = (select auth.uid())
    and t.kind <> 'eigen'
    and t.created_on <= days.day
    and (t.archived_on is null or t.archived_on > days.day)
    and case t.kind
      when 'gewohnheit' then exists (select 1 from public.habit_logs l where l.habit_id = t.ref_id and l.date = days.day and l.done)
      when 'routine' then public.routine_complete(t.ref_id, days.day)
      when 'aktivitaet' then exists (select 1 from public.activities a where a.user_id = t.user_id and a.activity_date = days.day)
      when 'schritte' then coalesce((select s.steps from public.steps s where s.user_id = t.user_id and s.day = days.day), 0)
                           >= coalesce(p.steps_goal, 8000)
      when 'wasser' then coalesce((select sum(w.amount_ml) from public.water_logs w where w.user_id = t.user_id and w.date = days.day), 0)
                         >= coalesce(p.water_goal_ml, 2000)
      when 'checkin' then exists (select 1 from public.checkins c where c.user_id = t.user_id and c.date = days.day)
      else false
    end;
$$;
revoke execute on function public.glowup_status(uuid, date, date) from public, anon;
grant execute on function public.glowup_status(uuid, date, date) to authenticated;

-- Kontrolle
select
  (select count(*) from pg_policy where polrelid in (
     'public.glowup_programs'::regclass, 'public.glowup_pauses'::regclass, 'public.glowup_tasks'::regclass,
     'public.glowup_task_logs'::regclass, 'public.glowup_reflections'::regclass)) as policies,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in
     ('routine_complete', 'glowup_status', 'glowup_programs_guard', 'glowup_pauses_guard',
      'glowup_tasks_guard', 'glowup_reflections_guard')) as functions;
