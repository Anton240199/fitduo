-- =====================================================================
-- FitDuo – Migration 015: Kurzes Feedback nach dem Training
-- Rein additiv: drei optionale Spalten an „workouts“. Bestehende Daten und
-- Rechte bleiben unverändert – die vorhandenen RLS-Regeln für „workouts“
-- (eigene Zeilen schreiben, Partner lesen) gelten automatisch mit.
-- Ohne diese Migration blendet die App die Feedback-Frage einfach aus.
-- Mehrfach ausführbar.
-- =====================================================================

alter table public.workouts add column if not exists effort   smallint;
alter table public.workouts add column if not exists day_form smallint;
alter table public.workouts add column if not exists feeling  text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'workouts_effort_range') then
    alter table public.workouts add constraint workouts_effort_range check (effort is null or effort between 1 and 5);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'workouts_day_form_range') then
    alter table public.workouts add constraint workouts_day_form_range check (day_form is null or day_form between 1 and 5);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'workouts_feeling_len') then
    alter table public.workouts add constraint workouts_feeling_len check (feeling is null or char_length(feeling) <= 200);
  end if;
end $$;

comment on column public.workouts.effort   is 'Wie anstrengend (1 = locker … 5 = am Limit), optional';
comment on column public.workouts.day_form is 'Tagesform (1 = schwach … 5 = top), optional';
comment on column public.workouts.feeling  is 'Wie fühlst du dich danach? (kurzer Text, optional)';
