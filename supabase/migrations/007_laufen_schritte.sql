-- =====================================================================
-- FitDuo – Migration 007: Laufen und Schritte
-- (Laufdetails an activities, Herkunft der Schritte, Import-Schlüssel
--  für den iPhone-Kurzbefehl)
--
-- Im Supabase SQL Editor komplett ausführen. Kann gefahrlos erneut
-- ausgeführt werden. Ändert keine bestehenden Daten.
--
-- Schritte-Import: Der Kurzbefehl ruft die Funktion import_steps über die
-- normale Supabase-API (öffentlicher anon-Key) auf und schickt einen
-- persönlichen Import-Schlüssel mit. Gespeichert wird nur der SHA-256-Hash
-- des Schlüssels; er lässt sich in der App jederzeit widerrufen.
-- =====================================================================

-- ---------------------------------------------------------------------
-- activities: Laufdetails (alle optional)
-- duration_sec = genaue Zeit (für die Pace); duration_min bleibt gesetzt.
-- ---------------------------------------------------------------------
alter table public.activities
  add column if not exists duration_sec integer,
  add column if not exists run_type     text,
  add column if not exists elevation_m  integer,
  add column if not exists avg_hr       smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'activities_run_details_valid') then
    alter table public.activities add constraint activities_run_details_valid check (
      (duration_sec is null or duration_sec between 1 and 86400)
      and (run_type is null or run_type in ('locker', 'tempo', 'intervall', 'lang', 'wettkampf', 'sonstiges'))
      and (elevation_m is null or elevation_m between 0 and 10000)
      and (avg_hr is null or avg_hr between 30 and 250));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- steps: Herkunft des Tageswerts
-- ---------------------------------------------------------------------
alter table public.steps
  add column if not exists source text not null default 'manuell';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'steps_source_valid') then
    alter table public.steps add constraint steps_source_valid check (source in ('manuell', 'kurzbefehl'));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- import_tokens: persönliche Import-Schlüssel (nur Hash gespeichert)
-- Lesen nur für den Besitzer; anlegen/widerrufen nur über die Funktionen.
-- ---------------------------------------------------------------------
create table if not exists public.import_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  label         text not null default 'iPhone' check (length(trim(label)) between 1 and 40),
  token_hash    text not null unique,
  token_hint    text not null,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);
create index if not exists import_tokens_user_idx on public.import_tokens (user_id);

alter table public.import_tokens enable row level security;
revoke all on public.import_tokens from anon, authenticated;
grant select on public.import_tokens to authenticated;
drop policy if exists "read_own" on public.import_tokens;
create policy "read_own" on public.import_tokens
  for select to authenticated using (user_id = (select auth.uid()));

-- Neuen Schlüssel erzeugen. Der Klartext wird genau einmal zurückgegeben.
create or replace function public.create_import_token(p_label text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  tok text;
begin
  if uid is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;
  if (select count(*) from public.import_tokens where user_id = uid and revoked_at is null) >= 5 then
    raise exception 'Höchstens 5 aktive Import-Schlüssel. Bitte zuerst einen widerrufen.' using errcode = '22023';
  end if;
  tok := 'fd_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.import_tokens (user_id, label, token_hash, token_hint)
  values (uid, coalesce(nullif(left(trim(p_label), 40), ''), 'iPhone'), encode(extensions.digest(tok, 'sha256'), 'hex'), right(tok, 4));
  return tok;
end;
$$;
revoke execute on function public.create_import_token(text) from public, anon;
grant execute on function public.create_import_token(text) to authenticated;

-- Schlüssel widerrufen (nur eigene)
create or replace function public.revoke_import_token(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.import_tokens set revoked_at = now()
  where id = p_id and user_id = auth.uid() and revoked_at is null;
$$;
revoke execute on function public.revoke_import_token(uuid) from public, anon;
grant execute on function public.revoke_import_token(uuid) to authenticated;

-- Schritte per Kurzbefehl melden. Ersetzt den Tageswert (addiert nicht).
-- Erlaubt: heute und die letzten 7 Tage (Berliner Zeit).
create or replace function public.import_steps(p_token text, p_steps numeric, p_day date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
  today date := public.berlin_today();
  d date := coalesce(p_day, public.berlin_today());
  n integer;
begin
  if p_token is null or length(p_token) < 20 or length(p_token) > 100 then
    raise exception 'Ungültiger Import-Schlüssel' using errcode = '28000';
  end if;
  select id, user_id into t from public.import_tokens
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null;
  if not found then
    raise exception 'Ungültiger oder widerrufener Import-Schlüssel' using errcode = '28000';
  end if;
  if p_steps is null or p_steps < 0 or p_steps > 200000 then
    raise exception 'Schritte müssen zwischen 0 und 200000 liegen' using errcode = '22023';
  end if;
  if d > today or d < today - 7 then
    raise exception 'Datum nur für heute und die letzten 7 Tage' using errcode = '22023';
  end if;
  n := round(p_steps);
  insert into public.steps (user_id, day, steps, source)
  values (t.user_id, d, n, 'kurzbefehl')
  on conflict (user_id, day) do update set steps = excluded.steps, source = 'kurzbefehl';
  update public.import_tokens set last_used_at = now() where id = t.id;
  return jsonb_build_object('ok', true, 'tag', d, 'schritte', n);
end;
$$;
revoke execute on function public.import_steps(text, numeric, date) from public;
grant execute on function public.import_steps(text, numeric, date) to anon, authenticated;

-- Kontrolle
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'activities'
     and column_name in ('duration_sec', 'run_type', 'elevation_m', 'avg_hr')) as activity_cols,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'steps'
     and column_name = 'source') as steps_source,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'import_tokens') as token_policies,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in ('create_import_token', 'revoke_import_token', 'import_steps')) as functions;
