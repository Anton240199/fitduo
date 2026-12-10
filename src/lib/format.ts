export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export const formatNumber = (n: number | null | undefined) =>
  n === null || n === undefined ? '–' : n.toLocaleString('de-DE', { maximumFractionDigits: 2 });

export function durationMinutes(startIso: string, endIso: string | null): number | null {
  if (!endIso) return null;
  return Math.max(1, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000));
}

/** Montag 00:00 der aktuellen Woche */
export function startOfWeek(d = new Date()): Date {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7; // Mo = 0
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - day);
  return x;
}

/** "62,5" → 62.5; leer → null */
export function parseDecimal(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const setLabel = (weight: number | null, reps: number) =>
  weight === null ? `${reps} Wdh.` : `${formatNumber(weight)} kg × ${reps}`;
