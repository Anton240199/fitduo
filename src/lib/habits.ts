// Gewohnheiten (ab Migration 004): Typen, Berliner Kalender und Streak-Berechnung.
// Streaks werden nie gespeichert, sondern immer aus den Logs berechnet.

export type HabitType = 'do' | 'avoid';

export type HabitSchedule =
  | { kind: 'days'; days: number[] } // 1 = Mo … 7 = So; alle 7 = täglich
  | { kind: 'weekly'; times: number }; // X-mal pro Woche (Mo–So)

export interface Habit {
  id: string;
  user_id: string;
  name: string;
  emoji: string;
  type: HabitType;
  schedule: HabitSchedule;
  start_date: string; // YYYY-MM-DD
  note: string | null;
  archived: boolean;
  shared_with_partner: boolean;
  created_at: string;
}

export interface HabitLog {
  habit_id: string;
  user_id: string;
  date: string; // YYYY-MM-DD
  done: boolean;
}

export const TYPE_LABELS: Record<HabitType, string> = { do: 'Tun', avoid: 'Lassen' };
export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const MILESTONES = [3, 7, 14, 30, 60, 100];
export const DAILY: HabitSchedule = { kind: 'days', days: [1, 2, 3, 4, 5, 6, 7] };

export const SUGGESTIONS: { name: string; emoji: string; type: HabitType }[] = [
  { name: 'Keine Süßigkeiten', emoji: '🍬', type: 'avoid' },
  { name: 'Kein Alkohol', emoji: '🍷', type: 'avoid' },
  { name: 'Genug Wasser trinken', emoji: '💧', type: 'do' },
  { name: '10.000 Schritte', emoji: '👟', type: 'do' },
  { name: 'Früh schlafen gehen', emoji: '😴', type: 'do' },
  { name: 'Kein Handy nach 22\u00a0Uhr', emoji: '📵', type: 'avoid' },
  { name: 'Dehnen', emoji: '🧘', type: 'do' },
];

export const EMOJI_CHOICES = ['✅', '💧', '🧘', '👟', '😴', '🍬', '🍷', '📵', '🥗', '📖', '🚭', '☕', '🏃', '💪', '🍎', '🌿'];

// ---------- Kalender (Europe/Berlin, Datumsstrings YYYY-MM-DD) ----------
// Gerechnet wird mit UTC-Mitternacht, damit Sommer-/Winterzeit nichts verschiebt.

const berlinFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Heutiges Datum in Berlin, unabhängig von der Zeitzone des Geräts */
export const berlinToday = (now = new Date()) => berlinFmt.format(now);

const toUTC = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const fromUTC = (t: number) => new Date(t).toISOString().slice(0, 10);

export const addDaysB = (s: string, n: number) => fromUTC(toUTC(s) + n * 86400000);
/** 1 = Mo … 7 = So */
export const isoWeekday = (s: string) => ((new Date(toUTC(s)).getUTCDay() + 6) % 7) + 1;
export const mondayOf = (s: string) => addDaysB(s, 1 - isoWeekday(s));
export const daysBetween = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 86400000);

export function formatDateB(s: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  return new Date(toUTC(s)).toLocaleDateString('de-DE', { ...opts, timeZone: 'UTC' });
}

// ---------- Rhythmus ----------

export function scheduleText(s: HabitSchedule): string {
  if (s.kind === 'weekly') return `${s.times}× pro Woche`;
  if (s.days.length === 7) return 'Täglich';
  const d = [...s.days].sort();
  if (d.join() === '1,2,3,4,5') return 'Mo–Fr';
  if (d.join() === '6,7') return 'Wochenende';
  return d.map((x) => WEEKDAYS[x - 1]).join(', ');
}

export const isScheduledDay = (h: Habit, date: string) =>
  date >= h.start_date && (h.schedule.kind === 'weekly' || h.schedule.days.includes(isoWeekday(date)));

export const unit = (h: Habit, n: number) =>
  h.schedule.kind === 'weekly' ? (n === 1 ? 'Woche' : 'Wochen') : n === 1 ? 'Tag' : 'Tage';

/** Logs einer Gewohnheit als Map Datum → done */
export function logMap(logs: HabitLog[], habitId: string): Map<string, boolean> {
  const m = new Map<string, boolean>();
  for (const l of logs) if (l.habit_id === habitId) m.set(l.date, l.done);
  return m;
}

/** Wie oft in der Woche (ab Montag) erledigt */
export function weekCount(map: Map<string, boolean>, monday: string): number {
  let n = 0;
  for (let i = 0; i < 7; i++) if (map.get(addDaysB(monday, i)) === true) n++;
  return n;
}

// ---------- Streaks ----------

export interface StreakInfo {
  current: number;
  longest: number;
  /** "Lassen"-Gewohnheit mit Rückfall heute → freundlicher Neustart */
  freshStart: boolean;
  /** Erfolgsquote der letzten 30 Tage in Prozent, null = noch keine geplanten Tage */
  rate30: number | null;
}

/**
 * Tages-Gewohnheiten: Zählt aufeinanderfolgende geplante Tage, die erledigt sind.
 * Nicht geplante Tage werden übersprungen (kein Fehltag). Der heutige Tag
 * bricht den Streak nicht, solange er noch offen ist.
 * Wochenziel: Zählt aufeinanderfolgende Wochen mit erreichtem Ziel; die
 * laufende Woche zählt erst, wenn das Ziel erreicht ist.
 */
export function streakInfo(h: Habit, map: Map<string, boolean>, today = berlinToday()): StreakInfo {
  if (h.schedule.kind === 'weekly') {
    const target = h.schedule.times;
    const thisMonday = mondayOf(today);
    const firstMonday = mondayOf(h.start_date);
    const reached = (mon: string) => weekCount(map, mon) >= target;

    let current = 0;
    let mon = reached(thisMonday) ? thisMonday : addDaysB(thisMonday, -7);
    while (mon >= firstMonday && reached(mon)) {
      current++;
      mon = addDaysB(mon, -7);
    }
    let longest = 0;
    let run = 0;
    for (let m = firstMonday; m <= thisMonday; m = addDaysB(m, 7)) {
      if (reached(m)) longest = Math.max(longest, ++run);
      else if (m < thisMonday) run = 0;
    }
    // Quote: erledigte Tage in 30 Tagen im Verhältnis zum anteiligen Wochenziel
    const from = maxDate(h.start_date, addDaysB(today, -29));
    const span = daysBetween(from, today) + 1;
    let done = 0;
    for (let d = from; d <= today; d = addDaysB(d, 1)) if (map.get(d) === true) done++;
    const expected = (target * span) / 7;
    const rate30 = span <= 0 ? null : Math.min(100, Math.round((done / Math.max(expected, 1)) * 100));
    return { current, longest: Math.max(longest, current), freshStart: false, rate30 };
  }

  const freshStart = h.type === 'avoid' && map.get(today) === false;
  // aktueller Streak, rückwärts ab heute
  let current = 0;
  for (let d = today; d >= h.start_date; d = addDaysB(d, -1)) {
    if (!isScheduledDay(h, d)) continue;
    const v = map.get(d);
    if (v === true) current++;
    else if (d === today && v === undefined) continue; // heute noch offen
    else break;
  }
  // längster Streak, vorwärts
  let longest = 0;
  let run = 0;
  for (let d = h.start_date; d <= today; d = addDaysB(d, 1)) {
    if (!isScheduledDay(h, d)) continue;
    const v = map.get(d);
    if (v === true) longest = Math.max(longest, ++run);
    else if (!(d === today && v === undefined)) run = 0;
  }
  // Quote 30 Tage: erledigte / geplante Tage (heute nur, wenn schon entschieden)
  let planned = 0;
  let done = 0;
  for (let d = maxDate(h.start_date, addDaysB(today, -29)); d <= today; d = addDaysB(d, 1)) {
    if (!isScheduledDay(h, d)) continue;
    const v = map.get(d);
    if (d === today && v === undefined) continue;
    planned++;
    if (v === true) done++;
  }
  return { current, longest, freshStart, rate30: planned ? Math.round((done / planned) * 100) : null };
}

const maxDate = (a: string, b: string) => (a > b ? a : b);

/** Erreichte Meilensteine im Verlauf (für den Partner-Feed) */
export function milestoneEvents(h: Habit, map: Map<string, boolean>, today = berlinToday()): { date: string; value: number }[] {
  const out: { date: string; value: number }[] = [];
  if (h.schedule.kind === 'weekly') {
    const target = h.schedule.times;
    let run = 0;
    for (let m = mondayOf(h.start_date); m <= mondayOf(today); m = addDaysB(m, 7)) {
      let count = 0;
      let reachedOn: string | null = null;
      for (let i = 0; i < 7; i++) {
        const d = addDaysB(m, i);
        if (map.get(d) === true && ++count === target) reachedOn = d;
      }
      if (reachedOn) {
        run++;
        if (MILESTONES.includes(run)) out.push({ date: reachedOn, value: run });
      } else if (m < mondayOf(today)) run = 0;
    }
    return out;
  }
  let run = 0;
  for (let d = h.start_date; d <= today; d = addDaysB(d, 1)) {
    if (!isScheduledDay(h, d)) continue;
    const v = map.get(d);
    if (v === true) {
      run++;
      if (MILESTONES.includes(run)) out.push({ date: d, value: run });
    } else if (!(d === today && v === undefined)) run = 0;
  }
  return out;
}

/** "7 Tage ohne Süßigkeiten!" bzw. "7 Tage Dehnen in Folge!" */
export function milestoneText(h: Habit, n: number): string {
  const u = unit(h, n);
  const m = h.name.match(/^kein(e|en|er)?\s+(.+)$/i);
  if (h.type === 'avoid' && m) return `${n} ${u} ohne ${m[2]}!`;
  if (h.type === 'avoid') return `${n} ${u} durchgehalten: ${h.name}!`;
  return `${n} ${u} in Folge: ${h.name}!`;
}

/**
 * Zählt eine Gewohnheit am Tag `date` in "x von y geschafft"?
 * Tage-Rhythmus: nur an geplanten Tagen. Wochenziel: solange das Ziel der
 * Woche offen ist oder sie an diesem Tag erledigt wurde.
 */
export function countsOn(h: Habit, map: Map<string, boolean>, date: string): boolean {
  if (date < h.start_date) return false;
  if (h.schedule.kind === 'days') return h.schedule.days.includes(isoWeekday(date));
  return map.get(date) === true || weekCount(map, mondayOf(date)) < h.schedule.times;
}

/** Fehlercode für "Tabelle fehlt" (Migration nicht ausgeführt) */
export const isMissingTable = (code?: string) => code === '42P01' || code === 'PGRST205';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
