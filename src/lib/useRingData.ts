// Zusatzdaten für das Ringe-Dashboard, die useHealth nicht schon lädt:
// Aktivitäten, Workouts, Kalender (Training/Ruhetag), Speiseplan mit Eiweiß,
// letztes Gewicht (für den Eiweiß-Vorschlag) und die Daten des Partners.
// Kein Polling: neu geladen wird beim Öffnen, nach eigenen Einträgen und
// wenn die App wieder in den Vordergrund kommt.
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, errorText } from './supabase';
import { addDaysB, berlinToday, isMissingTable, mondayOf } from './habits';
import type { DailyMetric } from './together';
import { RING_WINDOW_DAYS, type ActivityRow, type CalEvent, type MealRow, type WorkoutRow } from './rings';

export interface CalEventFull extends CalEvent {
  title: string | null;
  plan_id: string | null;
}

export interface PartnerRaw {
  metrics: DailyMetric[];
  events: CalEvent[];
  activities: ActivityRow[];
  workouts: WorkoutRow[];
  meals: MealRow[];
}

export interface RingRaw {
  activities: ActivityRow[];
  workouts: (WorkoutRow & { plan_name: string | null })[];
  events: CalEventFull[];
  meals: MealRow[];
  protein: Map<string, number | null>;
  weightKg: number | null;
  partner: PartnerRaw | null;
}

type Res = { data: unknown; error: { code?: string; message: string } | null };
/** Fehlende Tabelle (Migration noch nicht ausgeführt) = einfach keine Daten */
const rows = <T,>(r: Res): T[] => (r.error && isMissingTable(r.error.code) ? [] : ((r.data ?? []) as T[]));
const realError = (list: Res[]) => list.find((r) => r.error && !isMissingTable(r.error.code))?.error ?? null;

export function useRingData(userId: string, partnerId: string | undefined, needWeight: boolean) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState<RingRaw | null>(null);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    const today = berlinToday();
    const from = addDaysB(today, -RING_WINDOW_DAYS);
    const monday = mondayOf(today);
    const own = await Promise.all([
      supabase.from('activities').select('activity_date, duration_min, workout_id, type').eq('user_id', userId).gte('activity_date', from),
      supabase.from('workouts').select('id, started_at, finished_at, plan_name').eq('user_id', userId).not('finished_at', 'is', null).gte('finished_at', `${from}T00:00:00Z`),
      supabase.from('calendar_events').select('event_date, kind, title, plan_id').eq('user_id', userId).gte('event_date', from).lte('event_date', addDaysB(today, 14)).order('event_date'),
      supabase.from('meal_plan').select('plan_date, recipe_id, user_recipe_id').eq('user_id', userId).gte('plan_date', from).lte('plan_date', today),
      supabase.from('recipes').select('id, protein_g'),
      supabase.from('user_recipes').select('id, protein_g'),
      needWeight
        ? supabase.from('body_measurements').select('weight').eq('user_id', userId).not('weight', 'is', null).order('measured_on', { ascending: false }).limit(1)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const partner = partnerId
      ? await Promise.all([
          supabase.rpc('daily_metrics', { p_from: monday, p_to: today }),
          supabase.from('calendar_events').select('event_date, kind').eq('user_id', partnerId).gte('event_date', monday).lte('event_date', today),
          supabase.from('activities').select('activity_date, duration_min, workout_id').eq('user_id', partnerId).eq('activity_date', today),
          supabase.from('workouts').select('id, started_at, finished_at').eq('user_id', partnerId).not('finished_at', 'is', null).gte('finished_at', `${addDaysB(today, -1)}T00:00:00Z`),
          supabase.from('meal_plan').select('plan_date, recipe_id, user_recipe_id').eq('user_id', partnerId).eq('plan_date', today),
        ])
      : null;
    const err = realError([...own, ...(partner ?? [])] as Res[]);
    if (err) {
      // Partnerdaten sind nett, aber nicht nötig: dann eben ohne Partner-Ringe
      const ownErr = realError(own as Res[]);
      if (ownErr) {
        setError(errorText(ownErr));
        setStatus('error');
        return;
      }
    }
    const [a, w, e, m, r, ur, bw] = own as Res[];
    const protein = new Map<string, number | null>();
    for (const x of rows<{ id: string; protein_g: number | null }>(r)) protein.set(x.id, x.protein_g);
    for (const x of rows<{ id: string; protein_g: number | null }>(ur)) protein.set(`u:${x.id}`, x.protein_g);
    let partnerRaw: PartnerRaw | null = null;
    if (partner && !realError(partner as Res[])) {
      const [pm, pe, pa, pw, pml] = partner as Res[];
      partnerRaw = {
        metrics: rows<DailyMetric>(pm).filter((x) => x.user_id === partnerId),
        events: rows<CalEvent>(pe),
        activities: rows<ActivityRow>(pa),
        workouts: rows<WorkoutRow>(pw),
        meals: rows<MealRow>(pml),
      };
    }
    setRaw({
      activities: rows<ActivityRow>(a),
      workouts: rows<WorkoutRow & { plan_name: string | null }>(w),
      events: rows<CalEventFull>(e),
      meals: rows<MealRow>(m),
      protein,
      weightKg: Number(rows<{ weight: number | string }>(bw)[0]?.weight) || null,
      partner: partnerRaw,
    });
    setError(null);
    loaded.current = true;
    setStatus('ready');
  }, [userId, partnerId, needWeight]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && loaded.current) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  return { status, error, raw, reload: load };
}
