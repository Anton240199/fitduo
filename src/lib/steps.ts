// Schritte: Auswertung der Tageswerte aus `steps` (Berliner Kalendertage).
import { addDaysB } from './habits';
import { dayStreak } from './streaks';

export interface StepsEntry {
  day: string;
  steps: number;
}

export interface StepsDayPoint {
  day: string;
  /** null = kein Eintrag (nicht dasselbe wie 0 Schritte) */
  steps: number | null;
}

/** Die letzten n Tage bis heute, älteste zuerst */
export function stepsSeries(entries: StepsEntry[], days: number, today: string): StepsDayPoint[] {
  const map = new Map(entries.map((e) => [e.day, e.steps]));
  const out: StepsDayPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDaysB(today, -i);
    out.push({ day, steps: map.has(day) ? map.get(day)! : null });
  }
  return out;
}

export interface StepsStats {
  /** Durchschnitt über Tage mit Eintrag (null ohne Einträge) */
  avg: number | null;
  total: number;
  daysWithEntry: number;
  goalDays: number;
  best: StepsEntry | null;
  /** Tage in Folge mit erreichtem Ziel; heute bricht nicht, solange offen */
  streak: number;
  longestStreak: number;
}

export function stepsStats(entries: StepsEntry[], goal: number, days: number, today: string): StepsStats {
  const series = stepsSeries(entries, days, today);
  const withEntry = series.filter((p) => p.steps !== null) as StepsEntry[];
  const total = withEntry.reduce((s, p) => s + p.steps, 0);
  const best = withEntry.reduce<StepsEntry | null>((b, p) => (!b || p.steps > b.steps ? p : b), null);
  const reached = new Set(entries.filter((e) => e.steps >= goal).map((e) => e.day));
  const first = entries.reduce((m, e) => (e.day < m ? e.day : m), today);
  const streak = dayStreak({ start: first, today, planned: () => true, done: (d) => reached.has(d) });
  return {
    avg: withEntry.length ? Math.round(total / withEntry.length) : null,
    total,
    daysWithEntry: withEntry.length,
    goalDays: withEntry.filter((p) => p.steps >= goal).length,
    best,
    streak: streak.current,
    longestStreak: streak.longest,
  };
}

/** Schritte als Zahl lesen: „7.500“, „7500“, „7 500“ → 7500; sonst null */
export function parseSteps(input: string): number | null {
  const s = input.trim().replace(/[.\s']/g, '');
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n >= 0 && n <= 200000 ? n : null;
}

/** Standard-Schrittziel ohne eigenes Ziel (wie daily_metrics in der Datenbank) */
export const DEFAULT_STEPS_GOAL = 8000;
