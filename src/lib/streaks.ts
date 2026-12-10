// Allgemeine Streak- und Quotenberechnung über Kalendertage (YYYY-MM-DD, Berlin).
// Wird von Routinen und Supplements genutzt; die Gewohnheiten haben ihre
// eigene, gleich arbeitende Variante in habits.ts.
import { addDaysB } from './habits';

export interface DayStreakInput {
  /** erster Tag, ab dem gezählt wird */
  start: string;
  today: string;
  /** Ist der Tag geplant? Nicht geplante Tage werden übersprungen (kein Fehltag). */
  planned: (date: string) => boolean;
  /** Ist der Tag vollständig erledigt? */
  done: (date: string) => boolean;
}

export interface DayStreak {
  current: number;
  longest: number;
}

/**
 * Aufeinanderfolgende erledigte, geplante Tage. Der heutige Tag bricht den
 * Streak nicht, solange er noch nicht erledigt ist (er läuft ja noch).
 */
export function dayStreak({ start, today, planned, done }: DayStreakInput): DayStreak {
  let current = 0;
  for (let d = today; d >= start; d = addDaysB(d, -1)) {
    if (!planned(d)) continue;
    if (done(d)) current++;
    else if (d === today) continue;
    else break;
  }
  let longest = 0;
  let run = 0;
  for (let d = start; d <= today; d = addDaysB(d, 1)) {
    if (!planned(d)) continue;
    if (done(d)) longest = Math.max(longest, ++run);
    else if (d !== today) run = 0;
  }
  return { current, longest };
}

/** Datum des Monatsersten */
export const firstOfMonth = (date: string) => `${date.slice(0, 7)}-01`;

/** Alle Tage von from bis to (inklusive) */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDaysB(d, 1)) out.push(d);
  return out;
}

export const maxDate = (a: string, b: string) => (a > b ? a : b);
