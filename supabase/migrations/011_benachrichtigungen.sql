-- =====================================================================
-- FitDuo – Migration 011: Benachrichtigungen
-- (In-App-Mitteilungen, Web Push pro Gerät, Einstellungen mit Kategorien,
--  Uhrzeiten, Wochentagen, Ruhezeiten (Berlin) und Tageslimit)
--
-- Im Supabase SQL Editor komplett ausführen. Kann gefahrlos erneut
-- ausgeführt werden. Rein additiv: neue Tabellen, Funktionen, Trigger.
--
-- Ablauf:
--   * Ereignisse (Anstupser, Reaktion, Match, Einladungen, erreichte Ziele)
--     legen per Trigger eine Mitteilung an.
--   * queue_due_notifications() legt fällige Erinnerungen an (Training,
--     Gewohnheiten, Routinen, Supplements, Wasser, Termine, Wochenreport,
--     Monatsrückblick) – idempotent über dedupe_key.
--   * Die Edge Function „push-dispatch“ läuft jede Minute (pg_cron + pg_net),
--     ruft queue_due_notifications() auf und verschickt offene Mitteilungen
--     als Web Push (Ruhezeiten, Tageslimit, abgelaufene Geräte).
--   * Die VAPID-Schlüssel erzeugt die Edge Function selbst beim ersten Lauf
--     und legt sie in push_keys ab – die Tabelle ist für App-Nutzer gesperrt,
--     nur der öffentliche Schlüssel ist über push_public_key() lesbar.
-- =====================================================================

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- Kategorien (auch in src/lib/notify.ts)
create or replace function public.notification_categories()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['training', 'gewohnheiten', 'routinen', 'supplements', 'wasser', 'gemeinsam', 'anstupser',
               'reaktion', 'match', 'challenge', 'meilenstein', 'wochenreport', 'monatsrueckblick', 'test']
$$;

-- ---------------------------------------------------------------------
-- 1. Einstellungen (eine Zeile pro Person; fehlt sie, gelten Standards)
-- ---------------------------------------------------------------------
create table if not exists public.notification_settings (
  user_id      uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  categories   jsonb not null default '{}'::jsonb check (jsonb_typeof(categories) = 'object' and length(categories::text) <= 2000),
  times        jsonb not null default '{}'::jsonb check (jsonb_typeof(times) = 'object' and length(times::text) <= 1000),
  days         smallint[] not null default '{1,2,3,4,5,6,7}' check (cardinality(days) between 0 and 7 and days <@ '{1,2,3,4,5,6,7}'::smallint[]),
  quiet_from   time not null default '22:00',
  quiet_to     time not null default '07:00',
  daily_limit  smallint not null default 5 check (daily_limit between 1 and 20),
  updated_at   timestamptz not null default now()
);
drop trigger if exists notification_settings_updated_at on public.notification_settings;
create trigger notification_settings_updated_at before update on public.notification_settings
  for each row execute function public.set_updated_at();
select public.apply_private_rls('public.notification_settings');

-- ---------------------------------------------------------------------
-- 2. Push-Abos pro Gerät (Anlegen nur über save_push_subscription)
-- ---------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  endpoint         text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh           text not null check (length(p256dh) between 40 and 200),
  auth             text not null check (length(auth) between 10 and 60),
  label            text check (label is null or length(label) <= 60),
  created_at       timestamptz not null default now(),
  last_success_at  timestamptz,
  failures         smallint not null default 0
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
select public.apply_private_rls('public.push_subscriptions');
drop policy if exists "insert_own" on public.push_subscriptions;
drop policy if exists "update_own" on public.push_subscriptions;
revoke insert, update on public.push_subscriptions from authenticated;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_label text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  if (select count(*) from public.push_subscriptions where user_id = auth.uid() and endpoint <> p_endpoint) >= 10 then
    raise exception 'Höchstens 10 Geräte';
  end if;
  -- Gleiches Gerät mit anderem Konto: das Abo wandert zum aktuellen Konto
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, label)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, nullif(left(trim(coalesce(p_label, '')), 60), ''))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        label = excluded.label, failures = 0
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Mitteilungen (In-App-Übersicht + Push-Warteschlange)
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  category     text not null check (category = any (public.notification_categories())),
  title        text not null check (length(title) between 1 and 80),
  body         text check (body is null or length(body) <= 240),
  url          text not null default '' check (url = '' or (url ~ '^\?[a-z0-9=&_-]+$' and length(url) <= 120)),
  dedupe_key   text not null check (length(dedupe_key) between 1 and 160),
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  push_status  text not null default 'pending' check (push_status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  push_note    text check (push_note is null or length(push_note) <= 200),
  sent_at      timestamptz,
  constraint notifications_dedupe unique (user_id, dedupe_key)
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_pending_idx on public.notifications (created_at) where push_status in ('pending', 'sending');
select public.apply_private_rls('public.notifications');
drop policy if exists "insert_own" on public.notifications;
revoke insert on public.notifications from authenticated;

-- Nutzer dürfen nur read_at ändern
create or replace function public.notifications_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id; new.user_id := old.user_id; new.category := old.category; new.title := old.title;
    new.body := old.body; new.url := old.url; new.dedupe_key := old.dedupe_key; new.created_at := old.created_at;
    new.push_status := old.push_status; new.push_note := old.push_note; new.sent_at := old.sent_at;
  end if;
  return new;
end;
$$;
drop trigger if exists notifications_guard on public.notifications;
create trigger notifications_guard before update on public.notifications
  for each row execute function public.notifications_guard();

-- ---------------------------------------------------------------------
-- 4. VAPID-Schlüssel (nur Edge Function mit service_role)
-- ---------------------------------------------------------------------
create table if not exists public.push_keys (
  id           smallint primary key default 1 check (id = 1),
  public_key   text not null,
  private_jwk  jsonb not null,
  created_at   timestamptz not null default now()
);
alter table public.push_keys enable row level security;
revoke all on public.push_keys from anon, authenticated;

create or replace function public.push_public_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public_key from public.push_keys where id = 1
$$;
revoke execute on function public.push_public_key() from public, anon;
grant execute on function public.push_public_key() to authenticated;

-- ---------------------------------------------------------------------
-- 5. Mitteilung anlegen (respektiert die Kategorie-Einstellung)
-- ---------------------------------------------------------------------
create or replace function public.notify(p_user uuid, p_category text, p_title text, p_body text, p_url text, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null then return; end if;
  if p_category <> 'test' and not coalesce(
      (select (s.categories ->> p_category)::boolean from public.notification_settings s where s.user_id = p_user), true) then
    return;
  end if;
  insert into public.notifications (user_id, category, title, body, url, dedupe_key)
  values (p_user, p_category, left(p_title, 80), left(p_body, 240), coalesce(p_url, ''), left(p_key, 160))
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;
revoke execute on function public.notify(uuid, text, text, text, text, text) from public, anon, authenticated;

create or replace function public.display_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(trim(name), ''), 'Dein Partner') from public.profiles where id = p_user
$$;
revoke execute on function public.display_name(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Ereignisse → Mitteilungen
-- ---------------------------------------------------------------------
create or replace function public.notify_on_nudge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(new.to_user_id, 'anstupser', public.display_name(new.user_id) || ' stupst dich an 👋',
    new.message, '?tab=heute', 'anstupser:' || new.id);
  return new;
end; $$;
drop trigger if exists notify_on_nudge on public.nudges;
create trigger notify_on_nudge after insert on public.nudges for each row execute function public.notify_on_nudge();

create or replace function public.notify_on_reaction()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.target_owner <> new.user_id and (tg_op = 'INSERT' or old.emoji is distinct from new.emoji) then
    perform public.notify(new.target_owner, 'reaktion', public.display_name(new.user_id) || ' hat reagiert ' || new.emoji,
      'auf deinen Eintrag im Feed', '?tab=wir&bereich=uebersicht', 'reaktion:' || new.id || ':' || new.emoji);
  end if;
  return new;
end; $$;
drop trigger if exists notify_on_reaction on public.feed_reactions;
create trigger notify_on_reaction after insert or update on public.feed_reactions for each row execute function public.notify_on_reaction();

create or replace function public.notify_on_swipe()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_other uuid;
  v_title text;
begin
  if not new.liked or (tg_op = 'UPDATE' and old.liked) then return new; end if;
  select s.user_id into v_other from public.recipe_swipes s
   where s.ref = new.ref and s.user_id <> new.user_id and s.liked limit 1;
  if v_other is null then return new; end if;
  v_title := coalesce((select r.title from public.recipes r where r.id = new.recipe_id),
                      (select u.title from public.user_recipes u where u.id = new.user_recipe_id), 'ein Rezept');
  perform public.notify(new.user_id, 'match', 'Neues Match 💚', 'Ihr wollt beide „' || v_title || '“ kochen.', '?tab=rezepte&bereich=matching', 'match:' || new.ref);
  perform public.notify(v_other, 'match', 'Neues Match 💚', 'Ihr wollt beide „' || v_title || '“ kochen.', '?tab=rezepte&bereich=matching', 'match:' || new.ref);
  return new;
end; $$;
drop trigger if exists notify_on_swipe on public.recipe_swipes;
create trigger notify_on_swipe after insert or update on public.recipe_swipes for each row execute function public.notify_on_swipe();

create or replace function public.notify_on_challenge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.opponent is null then return new; end if;
  if tg_op = 'INSERT' and new.status = 'eingeladen' then
    perform public.notify(new.opponent, 'challenge', public.display_name(new.user_id) || ' fordert dich heraus ⚔️',
      new.title, '?tab=wir&bereich=challenges', 'challenge:' || new.id);
  elsif tg_op = 'UPDATE' and old.status = 'eingeladen' and new.status in ('aktiv', 'abgelehnt') then
    perform public.notify(new.user_id, 'challenge',
      public.display_name(new.opponent) || case when new.status = 'aktiv' then ' ist dabei 💪' else ' hat abgelehnt' end,
      new.title, '?tab=wir&bereich=challenges', 'challenge:' || new.id || ':' || new.status);
  end if;
  return new;
end; $$;
drop trigger if exists notify_on_challenge on public.challenges;
create trigger notify_on_challenge after insert or update on public.challenges for each row execute function public.notify_on_challenge();

create or replace function public.notify_on_invite()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_when text;
begin
  if new.invitee is null then return new; end if;
  v_when := to_char(new.event_date, 'DD.MM.') || coalesce(' ' || to_char(new.start_time, 'HH24:MI'), '');
  if new.invite_status = 'offen' and (tg_op = 'INSERT' or old.invitee is distinct from new.invitee
      or old.invite_status is distinct from new.invite_status or old.event_date <> new.event_date
      or old.start_time is distinct from new.start_time) then
    perform public.notify(new.invitee, 'gemeinsam', 'Einladung von ' || public.display_name(new.user_id),
      coalesce(new.title, 'Gemeinsame Aktivität') || ' · ' || v_when, '?tab=wir&bereich=kalender',
      'einladung:' || new.id || ':' || v_when);
  elsif tg_op = 'UPDATE' and old.invite_status = 'offen' and new.invite_status in ('angenommen', 'abgelehnt') then
    perform public.notify(new.user_id, 'gemeinsam',
      public.display_name(new.invitee) || case when new.invite_status = 'angenommen' then ' hat zugesagt' else ' hat abgesagt' end,
      coalesce(new.title, 'Gemeinsame Aktivität') || ' · ' || v_when, '?tab=wir&bereich=kalender',
      'antwort:' || new.id || ':' || new.invite_status || ':' || v_when);
  end if;
  return new;
end; $$;
drop trigger if exists notify_on_invite on public.calendar_events;
create trigger notify_on_invite after insert or update on public.calendar_events for each row execute function public.notify_on_invite();

create or replace function public.notify_on_goal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p record;
begin
  if new.status = 'erreicht' and old.status is distinct from 'erreicht' then
    for p in select id from public.profiles loop
      perform public.notify(p.id, 'meilenstein', 'Gemeinsames Ziel erreicht 🎉', new.title, '?tab=wir&bereich=ziele', 'ziel:' || new.id);
    end loop;
  end if;
  return new;
end; $$;
drop trigger if exists notify_on_goal on public.shared_goals;
create trigger notify_on_goal after update on public.shared_goals for each row execute function public.notify_on_goal();

create or replace function public.notify_on_glowup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'abgeschlossen' and old.status = 'aktiv' then
    perform public.notify(new.user_id, 'meilenstein', 'Glow-up geschafft ✨', new.title || ' ist abgeschlossen – schau dir deine Übersicht an.',
      '?tab=fortschritt&bereich=glowup', 'glowup:' || new.id);
  end if;
  return new;
end; $$;
drop trigger if exists notify_on_glowup on public.glowup_programs;
create trigger notify_on_glowup after update on public.glowup_programs for each row execute function public.notify_on_glowup();

-- ---------------------------------------------------------------------
-- 7. Fällige Erinnerungen anlegen (Berliner Zeit, idempotent)
--    Eine Erinnerung gilt ab ihrer Uhrzeit für 2 Stunden als fällig; danach
--    wird sie nicht mehr nachgeholt. Gilt nur an gewählten Wochentagen.
-- ---------------------------------------------------------------------
-- Ist eine Erinnerung um p_at (HH:MM) jetzt fällig? Ungültige Werte → nein.
create or replace function public.notify_due(p_now timestamp, p_at text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_at timestamp;
begin
  if p_at is null or p_at !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return false; end if;
  v_at := p_now::date + p_at::time;
  return p_now >= v_at and p_now < v_at + interval '2 hours';
end;
$$;
revoke execute on function public.notify_due(timestamp, text) from public, anon;

create or replace function public.queue_due_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now    timestamp := (now() at time zone 'Europe/Berlin');
  v_today  date := (now() at time zone 'Europe/Berlin')::date;
  v_time   time := (now() at time zone 'Europe/Berlin')::time;
  v_dow    smallint := extract(isodow from (now() at time zone 'Europe/Berlin'))::smallint;
  v_before integer;
  u        record;
  e        record;
  v_n      integer;
  v_total  integer;

  -- Standard-Uhrzeiten
  d_times  jsonb := '{"training":"17:00","gewohnheiten":"20:00","routinen":"07:30","supplements":"08:00","wasser":"15:00","wochenreport":"09:00","monatsrueckblick":"10:00"}';
begin
  select count(*) into v_before from public.notifications;

  for u in
    select p.id, p.water_goal_ml,
           coalesce(s.categories, '{}'::jsonb) as cats,
           d_times || coalesce(s.times, '{}'::jsonb) as times,
           coalesce(s.days, '{1,2,3,4,5,6,7}'::smallint[]) as days
    from public.profiles p
    left join public.notification_settings s on s.user_id = p.id
  loop
    -- Helfer inline: Kategorie an, Wochentag gewählt, Uhrzeit erreicht (max. 2 h zu spät)
    -- Training: geplantes Training heute, noch keine Aktivität
    if coalesce((u.cats ->> 'training')::boolean, true) and v_dow = any (u.days)
       and public.notify_due(v_now, u.times ->> 'training')
       and exists (select 1 from public.calendar_events c where c.user_id = u.id and c.kind = 'training' and c.event_date = v_today)
       and not exists (select 1 from public.activities a where a.user_id = u.id and a.activity_date = v_today) then
      perform public.notify(u.id, 'training', 'Heute steht Training an 💪', 'Im Kalender ist für heute ein Training geplant.',
        '?tab=training&bereich=kalender', 'training:' || v_today);
    end if;

    -- Gewohnheiten: noch offene Tages-Gewohnheiten
    if coalesce((u.cats ->> 'gewohnheiten')::boolean, true) and v_dow = any (u.days)
       and public.notify_due(v_now, u.times ->> 'gewohnheiten') then
      select count(*) into v_n from public.habits h
       where h.user_id = u.id and not h.archived and h.start_date <= v_today and h.schedule ->> 'kind' = 'days'
         and (h.schedule -> 'days') @> to_jsonb(v_dow::int)
         and not exists (select 1 from public.habit_logs l where l.habit_id = h.id and l.date = v_today and l.done);
      if v_n > 0 then
        perform public.notify(u.id, 'gewohnheiten', case when v_n = 1 then '1 Gewohnheit ist noch offen' else v_n || ' Gewohnheiten sind noch offen' end,
          'Abhaken für heute geht notfalls auch noch morgen.', '?tab=heute', 'gewohnheiten:' || v_today);
      end if;
    end if;

    -- Routinen: heute geplant und noch nicht komplett
    if coalesce((u.cats ->> 'routinen')::boolean, true) and v_dow = any (u.days)
       and public.notify_due(v_now, u.times ->> 'routinen') then
      select count(*) into v_n from public.routines r
       where r.user_id = u.id and not r.archived and r.start_date <= v_today and v_dow = any (r.days)
         and exists (select 1 from public.routine_steps st where st.routine_id = r.id and st.created_on <= v_today
                       and (st.archived_on is null or st.archived_on > v_today))
         and not public.routine_complete(r.id, v_today);
      if v_n > 0 then
        perform public.notify(u.id, 'routinen', 'Zeit für deine Routine ✨',
          case when v_n = 1 then 'Eine Routine wartet heute noch auf dich.' else v_n || ' Routinen warten heute noch auf dich.' end,
          '?tab=heute', 'routinen:' || v_today);
      end if;
    end if;

    -- Supplements: geplante Einnahmen ohne Eintrag
    if coalesce((u.cats ->> 'supplements')::boolean, true) and v_dow = any (u.days)
       and public.notify_due(v_now, u.times ->> 'supplements') then
      select count(*) into v_n
        from public.supplements sp
        cross join lateral generate_series(0, cardinality(sp.times) - 1) as g(s)
       where sp.user_id = u.id and not sp.archived and sp.start_date <= v_today and v_dow = any (sp.days)
         and not exists (select 1 from public.supplement_logs sl where sl.supplement_id = sp.id and sl.date = v_today and sl.slot = g.s);
      if v_n > 0 then
        perform public.notify(u.id, 'supplements', 'Supplements für heute', v_n || ' Einnahme' || case when v_n = 1 then ' ist' else 'n sind' end || ' noch nicht abgehakt.',
          '?tab=heute', 'supplements:' || v_today);
      end if;
    end if;

    -- Wasser: unter der Hälfte des Tagesziels
    if coalesce((u.cats ->> 'wasser')::boolean, true) and v_dow = any (u.days)
       and public.notify_due(v_now, u.times ->> 'wasser')
       and coalesce((select sum(w.amount_ml) from public.water_logs w where w.user_id = u.id and w.date = v_today), 0)
           < coalesce(u.water_goal_ml, 2000) / 2 then
      perform public.notify(u.id, 'wasser', 'Ein Glas Wasser? 💧', 'Du bist heute noch unter der Hälfte deines Trinkziels.', '?tab=heute', 'wasser:' || v_today);
    end if;

    -- Wochenreport: montags, wenn es letzte Woche Einträge gab
    if coalesce((u.cats ->> 'wochenreport')::boolean, true) and v_dow = 1
       and public.notify_due(v_now, u.times ->> 'wochenreport')
       and (exists (select 1 from public.activities a where a.user_id = u.id and a.activity_date between v_today - 7 and v_today - 1)
            or exists (select 1 from public.steps st where st.user_id = u.id and st.day between v_today - 7 and v_today - 1 and st.steps > 0)) then
      perform public.notify(u.id, 'wochenreport', 'Dein Wochenreport ist da 📅', 'KW ' || extract(week from v_today - 7) || ': Was lief gut, was kommt als Nächstes?',
        '?tab=fortschritt&bereich=auswertung', 'wochenreport:' || v_today);
    end if;

    -- Monatsrückblick: am 1., wenn es im Vormonat Aktivitäten gab
    if coalesce((u.cats ->> 'monatsrueckblick')::boolean, true) and extract(day from v_today) = 1
       and public.notify_due(v_now, u.times ->> 'monatsrueckblick')
       and exists (select 1 from public.activities a where a.user_id = u.id
                     and a.activity_date >= (v_today - interval '1 month')::date and a.activity_date < v_today) then
      perform public.notify(u.id, 'monatsrueckblick', 'Dein Monatsrückblick ist fertig 🎞️', 'Schau dir deinen Monat als Story an.',
        '?tab=fortschritt&bereich=auswertung', 'monat:' || to_char(v_today - 1, 'YYYY-MM'));
    end if;
  end loop;

  -- Termin-Erinnerungen (eingestellte Minuten vor Beginn), für Ersteller und Zusagen
  for e in
    select c.*, (c.start_time - make_interval(mins => c.remind_min)) as remind_at
    from public.calendar_events c
    where c.event_date = v_today and c.start_time is not null and c.remind_min is not null and c.done_at is null
      and v_time >= c.start_time - make_interval(mins => c.remind_min) and v_time < c.start_time
  loop
    perform public.notify(e.user_id, 'gemeinsam', 'Gleich: ' || coalesce(e.title, 'Termin'), 'Um ' || to_char(e.start_time, 'HH24:MI') || coalesce(' · ' || e.location, ''),
      '?tab=wir&bereich=kalender', 'termin:' || e.id || ':' || v_today);
    if e.invitee is not null and e.invite_status = 'angenommen' then
      perform public.notify(e.invitee, 'gemeinsam', 'Gleich: ' || coalesce(e.title, 'Termin'), 'Um ' || to_char(e.start_time, 'HH24:MI') || coalesce(' · ' || e.location, ''),
        '?tab=wir&bereich=kalender', 'termin:' || e.id || ':' || v_today);
    end if;
  end loop;

  -- Aufräumen: alte Mitteilungen und dauerhaft fehlerhafte Geräte
  delete from public.notifications where created_at < now() - interval '90 days';
  delete from public.push_subscriptions where failures >= 5;

  select count(*) - v_before into v_total from public.notifications;
  return greatest(v_total, 0);
end;
$$;
revoke execute on function public.queue_due_notifications() from public, anon, authenticated;
grant execute on function public.queue_due_notifications() to service_role;

-- Offene Mitteilungen für den Versand reservieren (parallel sicher)
create or replace function public.claim_notifications(p_limit integer default 100)
returns setof public.notifications
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- hängengebliebene Versuche nach 10 Minuten wieder freigeben
  update public.notifications set push_status = 'pending'
   where push_status = 'sending' and created_at < now() - interval '10 minutes';
  return query
    update public.notifications n set push_status = 'sending'
     where n.id in (select id from public.notifications
                     where push_status = 'pending'
                     order by created_at
                     limit least(greatest(p_limit, 1), 500)
                     for update skip locked)
    returning n.*;
end;
$$;
revoke execute on function public.claim_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_notifications(integer) to service_role;

-- Testmitteilung (höchstens eine pro Minute)
create or replace function public.request_test_notification()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  perform public.notify(auth.uid(), 'test', 'Test von FitDuo 🔔', 'So sehen deine Benachrichtigungen aus.', '?tab=profil',
    'test:' || to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM-DD HH24:MI'));
end;
$$;
revoke execute on function public.request_test_notification() from public, anon;
grant execute on function public.request_test_notification() to authenticated;

-- ---------------------------------------------------------------------
-- 8. Minütlicher Aufruf der Edge Function (pg_cron + pg_net)
--    Die App ruft ensure_push_cron() mit ihrem öffentlichen anon-Key auf,
--    damit kein Schlüssel in dieser Datei stehen muss.
-- ---------------------------------------------------------------------
create or replace function public.ensure_push_cron(p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cmd text;
  v_old text;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  -- nur ein JWT aus Base64url-Zeichen (kein Einschleusen von SQL möglich)
  if p_key !~ '^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' or length(p_key) > 1000 then
    raise exception 'Ungültiger Schlüssel';
  end if;
  v_cmd := format(
    $c$select net.http_post(url := %L, headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', %L), body := '{}'::jsonb, timeout_milliseconds := 30000)$c$,
    'https://hgkcconpbhdjrihagkaz.supabase.co/functions/v1/push-dispatch', 'Bearer ' || p_key);
  select command into v_old from cron.job where jobname = 'fitduo-push';
  if v_old is not distinct from v_cmd then return false; end if;
  perform cron.schedule('fitduo-push', '* * * * *', v_cmd);
  return true;
end;
$$;
revoke execute on function public.ensure_push_cron(text) from public, anon;
grant execute on function public.ensure_push_cron(text) to authenticated;

-- ---------------------------------------------------------------------
-- 9. Rechte für die Edge Function (service_role erhält hier nicht
--    automatisch Tabellenrechte)
-- ---------------------------------------------------------------------
grant select, insert on public.push_keys to service_role;
grant select, update on public.notifications to service_role;
grant select, update, delete on public.push_subscriptions to service_role;
grant select on public.notification_settings to service_role;

-- Kontrolle
select
  (select count(*) from pg_policies where schemaname = 'public'
     and tablename in ('notification_settings', 'push_subscriptions', 'notifications', 'push_keys')) as policies,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in (
     'notification_categories', 'save_push_subscription', 'notifications_guard', 'push_public_key', 'notify', 'display_name',
     'notify_on_nudge', 'notify_on_reaction', 'notify_on_swipe', 'notify_on_challenge', 'notify_on_invite', 'notify_on_goal',
     'notify_on_glowup', 'notify_due', 'queue_due_notifications', 'claim_notifications', 'request_test_notification', 'ensure_push_cron')) as functions,
  (select count(*) from pg_extension where extname in ('pg_cron', 'pg_net')) as extensions;
