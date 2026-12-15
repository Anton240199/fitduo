// Datenzugriff für Phase 5 (Gemeinsam). Gemeinsame Ziele, Challenges und
// Bingo rechnen alle mit denselben Quellen – keine parallele Erfassung.
import { errorText, supabase } from './supabase';
import { METRIC_DAYS, fetchAll, fetchRange } from './fetchAll';
import { berlinToday, isMissingTable } from './habits';
import type { ActivityLite, DailyMetric, MealLite, SourceData } from './together';

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  missing: boolean;
}

/** Aktivitäten, Speiseplan und Tageszahlen beider Personen im Zeitraum */
export async function loadSourceData(from: string, to: string): Promise<Loaded<SourceData>> {
  const today = berlinToday();
  const end = to > today ? today : to;
  if (end < from) return { data: { activities: [], meals: [], metrics: [] }, error: null, missing: false };
  const [a, m, d] = await Promise.all([
    fetchAll<ActivityLite>((x, y) =>
      supabase
        .from('activities')
        .select('id, user_id, type, activity_date, distance_km, shared_event_id', { count: 'exact' })
        .gte('activity_date', from)
        .lte('activity_date', end)
        .order('activity_date')
        .order('id')
        .range(x, y),
    ),
    fetchAll<MealLite>((x, y) =>
      supabase
        .from('meal_plan')
        .select('user_id, plan_date, recipe_id, user_recipe_id', { count: 'exact' })
        .gte('plan_date', from)
        .lte('plan_date', end)
        .order('plan_date')
        .order('id')
        .range(x, y),
    ),
    fetchRange<DailyMetric>(from, end, METRIC_DAYS, (x, y) => supabase.rpc('daily_metrics', { p_from: x, p_to: y })),
  ]);
  const err = a.error ?? d.error;
  if (err) return { data: null, error: errorText(err), missing: isMissingTable(err.code) || err.code === 'PGRST202' || err.code === '42703' };
  return {
    data: {
      activities: a.data ?? [],
      // Speiseplan erst ab Migration 008 – fehlt er, zählen Gerichte einfach 0
      meals: m.data ?? [],
      metrics: d.data ?? [],
    },
    error: null,
    missing: false,
  };
}

/** Aktuelle Uhrzeit in Berlin als "HH:MM" */
export function berlinNowTime(now = new Date()): string {
  return new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
}

/** Eine Feier nur einmal pro Gerät und Anlass zeigen */
export function firstTime(key: string): boolean {
  try {
    const k = `feier:${key}`;
    if (localStorage.getItem(k)) return false;
    localStorage.setItem(k, '1');
    return true;
  } catch {
    return false;
  }
}

export const MISSING_009 = 'Diese Funktion braucht Migration 009 (siehe README).';
