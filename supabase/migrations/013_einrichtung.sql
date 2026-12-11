-- =====================================================================
-- 013 – Einrichtungsassistent
-- Neue, optionale Profilfelder für die geführte Einrichtung und der
-- Fortschritt des Assistenten pro Person. Rein additiv: bestehende Werte
-- bleiben unverändert, alle neuen Spalten sind optional (null = nicht gesetzt).
-- Zusätzlich erlaubt das Ziel jetzt auch "fitness" (Fitness halten).
-- Gefahrlos erneut ausführbar.
-- =====================================================================

alter table public.profiles
  add column if not exists birth_year          smallint check (birth_year between 1920 and 2015),
  add column if not exists sex                 text check (sex in ('m', 'w', 'd')),
  add column if not exists carb_goal           integer check (carb_goal between 20 and 1000),
  add column if not exists fat_goal            integer check (fat_goal between 10 and 400),
  add column if not exists water_quick         smallint[] check (cardinality(water_quick) between 1 and 4 and 50 <= all (water_quick) and 2000 >= all (water_quick)),
  add column if not exists water_glass_ml      smallint check (water_glass_ml between 50 and 2000),
  add column if not exists training_weekdays   smallint[] check (cardinality(training_weekdays) <= 7 and training_weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]),
  add column if not exists training_place      text check (training_place in ('studio', 'zuhause', 'draussen')),
  add column if not exists equipment           text[] check (cardinality(equipment) <= 12),
  add column if not exists rest_seconds_default smallint check (rest_seconds_default between 30 and 600),
  add column if not exists weight_step         numeric(4,2) check (weight_step in (0.5, 1, 1.25, 2, 2.5, 5)),
  add column if not exists rep_min_default     smallint check (rep_min_default between 1 and 50),
  add column if not exists rep_max_default     smallint check (rep_max_default between 1 and 50),
  add column if not exists setup_state         jsonb not null default '{}'::jsonb
    check (jsonb_typeof(setup_state) = 'object' and length(setup_state::text) <= 4000);

-- Ziel "Fitness halten" zulassen (Check aus schema.sql ersetzen)
alter table public.profiles drop constraint if exists profiles_goal_check;
alter table public.profiles add constraint profiles_goal_check
  check (goal in ('muskelaufbau', 'abnehmen', 'definition', 'fitness'));

-- Wiederholungsbereich nur sinnvoll von klein nach groß
alter table public.profiles drop constraint if exists profiles_rep_range_check;
alter table public.profiles add constraint profiles_rep_range_check
  check (rep_min_default is null or rep_max_default is null or rep_min_default <= rep_max_default);

-- Kontrolle: sollte 15 ergeben (neue Spalten + goal)
select count(*) as einrichtung_spalten
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
  and column_name in ('birth_year', 'sex', 'carb_goal', 'fat_goal', 'water_quick', 'water_glass_ml', 'training_weekdays',
                      'training_place', 'equipment', 'rest_seconds_default', 'weight_step', 'rep_min_default',
                      'rep_max_default', 'setup_state', 'goal');
