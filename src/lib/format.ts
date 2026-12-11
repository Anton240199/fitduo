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

/** Zahl → Eingabetext mit Komma ("62,5"), null → "" */
export const numToInput = (n: number | null | undefined) =>
  n === null || n === undefined ? '' : String(n).replace('.', ',');

export const setLabel = (weight: number | null, reps: number) =>
  weight === null ? `${reps} Wdh.` : `${formatNumber(weight)} kg × ${reps}`;

// ---------- Kalendertage (lokale Zeit, Format YYYY-MM-DD) ----------

export function toISODate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const todayISO = () => toISODate(new Date());

/** "2026-12-10" → Date (lokal, 00:00) */
export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, days: number): string {
  const d = fromISODate(s);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Montag der Woche als YYYY-MM-DD */
export const weekKey = (s: string) => toISODate(startOfWeek(fromISODate(s)));

export function formatDay(s: string): string {
  const today = todayISO();
  if (s === today) return 'Heute';
  if (s === addDays(today, -1)) return 'Gestern';
  return fromISODate(s).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

export const formatShortDate = (s: string) =>
  fromISODate(s).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });

export function relativeTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'gerade eben';
  if (diff < 3600) return `vor ${Math.floor(diff / 60)} Min.`;
  if (diff < 86400) return `vor ${Math.floor(diff / 3600)} Std.`;
  const days = Math.floor(diff / 86400);
  return days === 1 ? 'gestern' : `vor ${days} Tagen`;
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function formatPercent(p: number | null | undefined): string {
  if (p === null || p === undefined) return '–';
  const s = p.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${p > 0 ? '+' : ''}${s} %`;
}

// Weiche Trennstellen für lange Wörter in schmalen Umschaltern (320 px)
const SOFT: Record<string, string> = {
  Muskelaufbau: 'Muskel­aufbau',
  Fortgeschritten: 'Fort­geschritten',
  Definition: 'Defini­tion',
  Abnehmen: 'Ab­nehmen',
};
export const softHyphen = (s: string) => SOFT[s] ?? s;
