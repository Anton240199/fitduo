-- =====================================================================
-- FitDuo – Migration 012: Indizes für Fremdschlüssel (QA-Durchgang)
-- Rein additiv: keine Daten- oder Rechteänderung, die App braucht sie nicht
-- zwingend. Beschleunigt Löschungen (ON DELETE CASCADE/SET NULL) und Abfragen
-- nach Besitzer/Partner. Mehrfach ausführbar.
-- =====================================================================

create index if not exists workouts_plan_id_idx            on public.workouts (plan_id);
create index if not exists sets_plan_exercise_id_idx       on public.sets (plan_exercise_id);
create index if not exists nudges_user_id_idx              on public.nudges (user_id);
create index if not exists recipe_favorites_recipe_id_idx  on public.recipe_favorites (recipe_id);
create index if not exists routine_steps_user_id_idx       on public.routine_steps (user_id);
create index if not exists routine_steps_habit_id_idx      on public.routine_steps (habit_id);
create index if not exists routine_steps_supplement_id_idx on public.routine_steps (supplement_id);
create index if not exists calendar_events_plan_id_idx     on public.calendar_events (plan_id);
create index if not exists meal_plan_recipe_id_idx         on public.meal_plan (recipe_id);
create index if not exists meal_plan_user_recipe_id_idx    on public.meal_plan (user_recipe_id);
create index if not exists shopping_items_user_id_idx      on public.shopping_items (user_id);
create index if not exists shopping_items_checked_by_idx   on public.shopping_items (checked_by);
create index if not exists recipe_swipes_recipe_id_idx     on public.recipe_swipes (recipe_id);
create index if not exists recipe_swipes_user_recipe_id_idx on public.recipe_swipes (user_recipe_id);
create index if not exists shared_goals_user_id_idx        on public.shared_goals (user_id);
create index if not exists challenges_user_id_idx          on public.challenges (user_id);
create index if not exists challenges_opponent_idx         on public.challenges (opponent);
create index if not exists challenges_cancelled_by_idx     on public.challenges (cancelled_by);
create index if not exists streak_pauses_user_id_idx       on public.streak_pauses (user_id);
create index if not exists bingo_marks_user_id_idx         on public.bingo_marks (user_id);
create index if not exists glowup_programs_before_photo_idx on public.glowup_programs (before_photo_id);
create index if not exists glowup_programs_after_photo_idx on public.glowup_programs (after_photo_id);
create index if not exists glowup_pauses_user_id_idx       on public.glowup_pauses (user_id);
create index if not exists glowup_tasks_user_id_idx        on public.glowup_tasks (user_id);
create index if not exists glowup_reflections_user_id_idx  on public.glowup_reflections (user_id);

-- Kontrolle: Fremdschlüssel ohne passenden Index (erwartet: 0)
select count(*) as fk_ohne_index
from pg_constraint con
where con.contype = 'f' and con.connamespace = 'public'::regnamespace
  and not exists (
    select 1 from pg_index i
    where i.indrelid = con.conrelid
      and (i.indkey::int2[])[0:array_length(con.conkey, 1) - 1] @> con.conkey::int2[]
  );
