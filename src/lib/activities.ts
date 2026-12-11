import type { Activity } from './types';
import { addDays, todayISO, weekKey } from './format';

export const DEFAULT_ACTIVITY_TYPES = [
  'Krafttraining',
  'Pilates',
  'Reformer Pilates',
  'Joggen',
  'Radfahren',
  'Schwimmen',
  'Yoga',
  'Spazieren/Wandern',
  'Sonstiges',
];

/** Typen, bei denen eine Distanz sinnvoll ist */
export const DISTANCE_TYPES = ['Joggen', 'Radfahren', 'Schwimmen', 'Spazieren/Wandern'];

export const DURATION_PRESETS = [20, 30, 45, 60, 90];

type Slim = Pick<Activity, 'activity_date' | 'duration_min'> & { distance_km?: number | string | null };

/** Aktivitäten der letzten n Tage inkl. heute */
export function inLastDays<T extends Slim>(list: T[], days: number): T[] {
  const from = addDays(todayISO(), -(days - 1));
  return list.filter((a) => a.activity_date >= from);
}

export const totalMinutes = (list: Slim[]) => list.reduce((s, a) => s + a.duration_min, 0);

/** Tage in Folge mit mindestens einer Aktivität (endet heute oder gestern) */
export function dayStreak(list: Slim[]): number {
  const days = new Set(list.map((a) => a.activity_date));
  let d = todayISO();
  if (!days.has(d)) d = addDays(d, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Wochen in Folge, in denen die Zahl der Trainingstage erreicht wurde.
 *  Die laufende Woche zählt mit, sobald das Ziel erreicht ist. */
export function weekStreak(list: Slim[], targetDays: number | null | undefined): number {
  if (!targetDays) return 0;
  const daysPerWeek = new Map<string, Set<string>>();
  for (const a of list) {
    const k = weekKey(a.activity_date);
    if (!daysPerWeek.has(k)) daysPerWeek.set(k, new Set());
    daysPerWeek.get(k)!.add(a.activity_date);
  }
  const reached = (k: string) => (daysPerWeek.get(k)?.size ?? 0) >= targetDays;
  let k = weekKey(todayISO());
  let n = 0;
  if (reached(k)) n++;
  k = addDays(k, -7);
  while (reached(k)) {
    n++;
    k = addDays(k, -7);
  }
  return n;
}

export type ChallengeMetric = 'trainings' | 'minuten' | 'km';

export function metricValue(list: Slim[], metric: ChallengeMetric): number {
  if (metric === 'km') return Math.round(list.reduce((s, a) => s + (Number(a.distance_km) || 0), 0) * 10) / 10;
  return metric === 'trainings' ? list.length : totalMinutes(list);
}

export interface WeekResult {
  week: string; // Montag
  me: number;
  partner: number;
  winner: 'me' | 'partner' | 'draw';
}

/** Ergebnisse aller abgeschlossenen Wochen seit der ersten gemeinsamen Aktivität */
export function weeklyResults(mine: Slim[], theirs: Slim[], metric: ChallengeMetric): WeekResult[] {
  const all = [...mine, ...theirs];
  if (all.length === 0) return [];
  const first = weekKey(all.reduce((min, a) => (a.activity_date < min ? a.activity_date : min), all[0].activity_date));
  const current = weekKey(todayISO());
  const results: WeekResult[] = [];
  for (let w = first; w < current; w = addDays(w, 7)) {
    const end = addDays(w, 7);
    const inWeek = (a: Slim) => a.activity_date >= w && a.activity_date < end;
    const me = metricValue(mine.filter(inWeek), metric);
    const partner = metricValue(theirs.filter(inWeek), metric);
    if (me === 0 && partner === 0) continue;
    results.push({ week: w, me, partner, winner: me > partner ? 'me' : partner > me ? 'partner' : 'draw' });
  }
  return results;
}

export function thisWeek<T extends Slim>(list: T[]): T[] {
  const w = weekKey(todayISO());
  return list.filter((a) => a.activity_date >= w);
}
