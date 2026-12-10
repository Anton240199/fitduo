// Daily Check-in (ab Migration 005): Skala 1–5, alle Werte optional.
// Fehlende Werte zählen nicht in Durchschnitte und gelten nicht als "schlecht".
import { mondayOf } from './habits';
import { firstOfMonth } from './streaks';

export type CheckinField = 'sleep_quality' | 'energy' | 'mood' | 'stress' | 'soreness';

export interface Checkin {
  id: string;
  user_id: string;
  date: string;
  sleep_quality: number | null;
  sleep_hours: number | null;
  energy: number | null;
  mood: number | null;
  stress: number | null;
  soreness: number | null;
  note: string | null;
  updated_at?: string;
}

/** Felder mit Beschriftung der Skalenenden (neutral formuliert, keine Bewertung) */
export const CHECKIN_FIELDS: { key: CheckinField; label: string; emoji: string; low: string; high: string }[] = [
  { key: 'sleep_quality', label: 'Schlaf', emoji: '😴', low: 'unruhig', high: 'erholsam' },
  { key: 'energy', label: 'Energie', emoji: '⚡', low: 'wenig', high: 'viel' },
  { key: 'mood', label: 'Stimmung', emoji: '🙂', low: 'gedrückt', high: 'gut' },
  { key: 'stress', label: 'Stress', emoji: '🌪️', low: 'wenig', high: 'viel' },
  { key: 'soreness', label: 'Muskelkater', emoji: '💪', low: 'keiner', high: 'stark' },
];

export const CHECKIN_KEYS = CHECKIN_FIELDS.map((f) => f.key);

/** Hat der Eintrag mindestens einen Wert? */
export const hasAnyValue = (c: Partial<Checkin>) =>
  CHECKIN_KEYS.some((k) => c[k] != null) || c.sleep_hours != null || Boolean(c.note?.trim());

export interface Average {
  value: number | null; // null = keine Daten
  count: number;
}

/** Durchschnitt je Feld über Einträge mit from <= date <= to; fehlende Werte werden ignoriert. */
export function averages(list: Checkin[], from: string, to: string): Record<CheckinField | 'sleep_hours', Average> {
  const keys = [...CHECKIN_KEYS, 'sleep_hours'] as const;
  const out = {} as Record<CheckinField | 'sleep_hours', Average>;
  for (const k of keys) {
    let sum = 0;
    let count = 0;
    for (const c of list) {
      if (c.date < from || c.date > to) continue;
      const v = c[k];
      if (v == null) continue;
      sum += Number(v);
      count++;
    }
    out[k] = { value: count ? Math.round((sum / count) * 10) / 10 : null, count };
  }
  return out;
}

/** Durchschnitte der laufenden ISO-Woche und des laufenden Monats */
export function periodAverages(list: Checkin[], today: string) {
  return {
    week: averages(list, mondayOf(today), today),
    month: averages(list, firstOfMonth(today), today),
  };
}

export const formatAvg = (a: Average, digits = 1) =>
  a.value === null ? '–' : a.value.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
