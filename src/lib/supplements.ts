// Supplements (ab Migration 005). Keine Dosierungsempfehlungen: Dosierung ist
// immer Freitext der Nutzerin bzw. des Nutzers.
import { addDaysB, isoWeekday } from './habits';
import { dayStreak, maxDate } from './streaks';

export interface Supplement {
  id: string;
  user_id: string;
  name: string;
  brand: string | null;
  dosage: string | null;
  times: string[]; // Einnahmezeiten, Anzahl = wie oft pro Tag
  days: number[]; // 1 = Mo … 7 = So
  start_date: string;
  note: string | null;
  archived: boolean;
  position: number;
  created_at: string;
}

export interface SupplementLog {
  supplement_id: string;
  user_id: string;
  date: string;
  slot: number;
}

/** Vorlagen ohne Dosierung – die trägt man selbst ein (z. B. laut Packung oder ärztlicher Empfehlung). */
export const SUPPLEMENT_TEMPLATES: { name: string; times: string[] }[] = [
  { name: 'Vitamin D3 + K2', times: ['Morgens'] },
  { name: 'Omega-3', times: ['Mittags'] },
  { name: 'Magnesium', times: ['Abends'] },
  { name: 'Zink', times: ['Abends'] },
  { name: 'Kreatin', times: ['Morgens'] },
  { name: 'Ashwagandha', times: ['Abends'] },
];

export const TIME_CHOICES = ['Morgens', 'Mittags', 'Abends', 'Zur Nacht', 'Vor dem Training', 'Nach dem Training'];

export const logKey = (supplementId: string, date: string, slot: number) => `${supplementId}:${date}:${slot}`;

export function logSet(logs: SupplementLog[]): Set<string> {
  return new Set(logs.map((l) => logKey(l.supplement_id, l.date, l.slot)));
}

export const isPlannedDay = (s: Supplement, date: string) => date >= s.start_date && s.days.includes(isoWeekday(date));

/** Wie viele Einnahmen an diesem Tag schon abgehakt sind */
export function takenCount(s: Supplement, set: Set<string>, date: string): number {
  let n = 0;
  for (let i = 0; i < s.times.length; i++) if (set.has(logKey(s.id, date, i))) n++;
  return n;
}

export interface Adherence {
  taken: number;
  planned: number;
  /** Prozent, null = noch keine geplanten Einnahmen */
  pct: number | null;
}

/**
 * Einnahmequote der letzten `days` Tage. Heute zählt nur mit den bereits
 * abgehakten Einnahmen, damit ein laufender Tag die Quote nicht drückt.
 */
export function adherence(s: Supplement, set: Set<string>, today: string, days = 30): Adherence {
  let taken = 0;
  let planned = 0;
  for (let d = maxDate(s.start_date, addDaysB(today, -(days - 1))); d <= today; d = addDaysB(d, 1)) {
    if (!isPlannedDay(s, d)) continue;
    const t = takenCount(s, set, d);
    taken += t;
    planned += d === today ? t : s.times.length;
  }
  return { taken, planned, pct: planned ? Math.round((taken / planned) * 100) : null };
}

/** Tage in Folge, an denen alle Einnahmen abgehakt wurden */
export const supplementStreak = (s: Supplement, set: Set<string>, today: string) =>
  dayStreak({
    start: s.start_date,
    today,
    planned: (d) => isPlannedDay(s, d),
    done: (d) => takenCount(s, set, d) >= s.times.length,
  });

/**
 * Rang einer Einnahmezeit im Tagesablauf (für die Sortierung).
 * Feste Begriffe in TIME_CHOICES-Reihenfolge, Uhrzeiten "HH:MM" nach Stunde, Rest ans Ende.
 */
export function timeRank(t: string): number {
  const i = TIME_CHOICES.indexOf(t);
  if (i === 0 || i === 1 || i === 2 || i === 3) return i;
  const m = t.match(/^(\d{1,2})[:.](\d{2})/);
  if (m) {
    const h = Number(m[1]) + Number(m[2]) / 60;
    return h < 11 ? 0.5 : h < 15 ? 1.5 : h < 20 ? 2.5 : 3.5;
  }
  return i >= 0 ? 10 + i : 99; // Vor/Nach dem Training, eigene Begriffe
}

/** Einnahmen, die heute anstehen, nach Tageszeit sortiert (Slots bleiben unverändert) */
export function todaysIntakes(list: Supplement[], date: string) {
  const out: { supplement: Supplement; slot: number; time: string }[] = [];
  for (const s of list) {
    if (s.archived || !isPlannedDay(s, date)) continue;
    s.times.forEach((time, slot) => out.push({ supplement: s, slot, time }));
  }
  return out.map((x, i) => ({ x, i })).sort((a, b) => timeRank(a.x.time) - timeRank(b.x.time) || a.i - b.i).map((y) => y.x);
}
