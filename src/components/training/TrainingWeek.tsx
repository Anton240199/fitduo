// Wochenüberblick im Tab „Training“ (auf „Heute“ kommen dieselben Daten aus useRingData)
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { Profile } from '../../lib/types';
import { addDaysB, berlinToday, mondayOf } from '../../lib/habits';
import { weekOverview, type WeekActivity, type WeekEvent, type WeekWorkout } from '../../lib/week';
import WeekOverview from '../WeekOverview';

interface Rows {
  events: WeekEvent[];
  workouts: WeekWorkout[];
  activities: WeekActivity[];
}

export default function TrainingWeek({ userId, profile, onGoal, onCalendar }: { userId: string; profile: Profile; onGoal?: (days: number) => Promise<string | null>; onCalendar: () => void }) {
  const [rows, setRows] = useState<Rows | null>(null);
  const [failed, setFailed] = useState(false);
  const today = berlinToday();

  useEffect(() => {
    let alive = true;
    const monday = mondayOf(today);
    Promise.all([
      supabase.from('calendar_events').select('event_date, kind, title').eq('user_id', userId).gte('event_date', monday).lte('event_date', addDaysB(monday, 6)),
      // Ein Tag Puffer: finished_at ist UTC, gezählt wird nach Berliner Datum
      supabase.from('workouts').select('id, finished_at, plan_name').eq('user_id', userId).not('finished_at', 'is', null).gte('finished_at', `${addDaysB(monday, -1)}T00:00:00Z`),
      supabase.from('activities').select('activity_date, duration_min, type, workout_id').eq('user_id', userId).gte('activity_date', monday),
    ]).then(([e, w, a]) => {
      if (!alive) return;
      if (e.error || w.error || a.error) return setFailed(true);
      setRows({ events: e.data as WeekEvent[], workouts: w.data as WeekWorkout[], activities: a.data as WeekActivity[] });
    });
    return () => {
      alive = false;
    };
  }, [userId, today]);

  const data = useMemo(
    () => rows && weekOverview(today, { ...rows, weekdays: profile.training_weekdays, daysPerWeek: profile.training_days_per_week }),
    [rows, today, profile.training_weekdays, profile.training_days_per_week],
  );
  // Nur ein Überblick: bei einem Ladefehler bleiben Pläne und Kalender normal nutzbar
  if (failed) return null;
  if (!data) return <div className="skel-block" aria-busy="true" />;
  return <WeekOverview data={data} onGoal={onGoal} onCalendar={onCalendar} />;
}
