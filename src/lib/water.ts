// Trinktracker (ab Migration 005). Tagessummen werden aus water_logs berechnet.
import { addDaysB, mondayOf } from './habits';
import { dateRange, firstOfMonth, maxDate } from './streaks';

export type Drink = 'wasser' | 'tee' | 'kaffee' | 'schorle' | 'sonstiges';

export interface WaterLog {
  id: string;
  user_id: string;
  date: string;
  amount_ml: number;
  drink: Drink;
  routine_step_id: string | null;
  created_at: string;
}

export const DEFAULT_WATER_GOAL = 2000;
export const QUICK_AMOUNTS = [250, 500, 750];

/** Eigene Schnellmengen aus der Einrichtung (gültig: 1–4 Werte, 50–2000 ml), sonst Standard */
export function quickAmounts(stored?: number[] | null): number[] {
  const ok = (stored ?? []).filter((v) => Number.isInteger(v) && v >= 50 && v <= 2000);
  return ok.length ? [...new Set(ok)].sort((a, b) => a - b).slice(0, 4) : QUICK_AMOUNTS;
}

export const DRINKS: { id: Drink; label: string; emoji: string }[] = [
  { id: 'wasser', label: 'Wasser', emoji: '💧' },
  { id: 'tee', label: 'Tee', emoji: '🍵' },
  { id: 'kaffee', label: 'Kaffee', emoji: '☕' },
  { id: 'schorle', label: 'Schorle', emoji: '🧃' },
  { id: 'sonstiges', label: 'Sonstiges', emoji: '🥤' },
];
export const drinkOf = (id: Drink) => DRINKS.find((d) => d.id === id) ?? DRINKS[0];

/** Datum → Summe in ml */
export function dayTotals(logs: WaterLog[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of logs) m.set(l.date, (m.get(l.date) ?? 0) + l.amount_ml);
  return m;
}

export interface WaterPeriod {
  days: number; // Tage im Zeitraum (bis heute)
  total: number;
  avg: number; // Durchschnitt pro Tag mit Eintrag
  trackedDays: number;
  goalDays: number;
}

/**
 * Kennzahlen für from..to. Der Durchschnitt zählt nur Tage mit Eintrag, damit
 * vergessene Tage nicht als "zu wenig getrunken" erscheinen.
 */
export function periodStats(totals: Map<string, number>, goal: number, from: string, to: string): WaterPeriod {
  const days = dateRange(from, to);
  let total = 0;
  let trackedDays = 0;
  let goalDays = 0;
  for (const d of days) {
    const v = totals.get(d) ?? 0;
    if (v > 0) trackedDays++;
    if (v >= goal) goalDays++;
    total += v;
  }
  return { days: days.length, total, avg: trackedDays ? Math.round(total / trackedDays) : 0, trackedDays, goalDays };
}

export const weekStats = (totals: Map<string, number>, goal: number, today: string) =>
  periodStats(totals, goal, mondayOf(today), today);
export const monthStats = (totals: Map<string, number>, goal: number, today: string) =>
  periodStats(totals, goal, firstOfMonth(today), today);

/** Letzte n Tage (älteste zuerst) mit Summe, für das Balkendiagramm */
export function lastDays(totals: Map<string, number>, today: string, n: number, notBefore?: string) {
  const from = notBefore ? maxDate(addDaysB(today, -(n - 1)), notBefore) : addDaysB(today, -(n - 1));
  return dateRange(from, today).map((d) => ({ date: d, ml: totals.get(d) ?? 0 }));
}

/** Der zuletzt angelegte Eintrag eines Tages (für "Rückgängig") */
export function lastEntry(logs: WaterLog[], date: string): WaterLog | null {
  let last: WaterLog | null = null;
  for (const l of logs) if (l.date === date && (!last || l.created_at > last.created_at)) last = l;
  return last;
}

const liters = (ml: number) => (ml / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 });
/** Immer in Litern, z. B. „0,25 l“ (für Vergleiche wie „0,25 l / 2 l“) */
export const formatLiters = (ml: number) => `${liters(ml)}\u00a0l`;
/** Einzelne Mengen: unter 1 l in ml, darüber in Litern */
export const formatMl = (ml: number) => (ml >= 1000 ? formatLiters(ml) : `${ml}\u00a0ml`);
