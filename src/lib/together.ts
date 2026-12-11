// Phase 5 – Gemeinsam: reine Logik (ohne Supabase), getestet in phase5.test.ts.
// Datumswerte sind Berliner Kalendertage im Format YYYY-MM-DD.
import { addDaysB, daysBetween } from './habits';

// ---------- Datenquellen für Ziele, Challenges und Bingo ----------

export type GoalSource = 'workouts' | 'km' | 'schritte' | 'gerichte' | 'spaziergaenge' | 'gewohnheiten';

export const GOAL_SOURCES: Record<GoalSource, { label: string; unit: string; emoji: string; hint: string }> = {
  workouts: { label: 'Trainings', unit: 'Trainings', emoji: '💪', hint: 'Alle eingetragenen Aktivitäten außer Spaziergängen' },
  km: { label: 'Kilometer', unit: 'km', emoji: '🏃', hint: 'Distanz aller Aktivitäten (Laufen, Rad, Wandern …)' },
  schritte: { label: 'Schritte', unit: 'Schritte', emoji: '👟', hint: 'Summe der Tagesschritte' },
  gerichte: { label: 'Gerichte', unit: 'Gerichte', emoji: '🍳', hint: 'Rezepte aus dem Wochenplan bis heute' },
  spaziergaenge: { label: 'Spaziergänge', unit: 'Spaziergänge', emoji: '🚶', hint: 'Aktivitäten „Spazieren/Wandern“' },
  gewohnheiten: { label: 'Gewohnheiten', unit: '× erledigt', emoji: '✅', hint: 'Abgehakte Gewohnheiten (auch private, nur als Zahl)' },
};

export const WALK_TYPE = 'Spazieren/Wandern';

export interface ActivityLite {
  id: string;
  user_id: string;
  type: string;
  activity_date: string;
  distance_km: number | string | null;
  shared_event_id?: string | null;
}

export interface MealLite {
  user_id: string;
  plan_date: string;
  recipe_id: string | null;
  user_recipe_id: string | null;
}

export interface DailyMetric {
  user_id: string;
  day: string;
  steps: number;
  steps_goal: number;
  water_ml: number;
  water_goal: number;
  active: boolean;
  run_km: number | string;
  habits_planned: number;
  habits_done: number;
  weekly_done: number;
  weekly_times: number;
}

export interface SourceData {
  activities: ActivityLite[];
  meals: MealLite[];
  metrics: DailyMetric[];
}

export interface Totals {
  /** Gemeinsame Summe – gemeinsame Termine zählen nur einmal */
  total: number;
  /** Beitrag pro Person (ein gemeinsamer Termin zählt bei beiden) */
  perUser: Record<string, number>;
}

const num = (v: number | string | null | undefined) => (v === null || v === undefined ? 0 : Number(v) || 0);
const inRange = (d: string, from: string, to: string) => d >= from && d <= to;
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Summen einer Datenquelle im Zeitraum [from, to] (to = höchstens heute).
 * Aktivitäten aus demselben gemeinsamen Termin gehen nur einmal in die Summe.
 */
export function sourceTotals(source: GoalSource, data: SourceData, users: string[], from: string, to: string): Totals {
  const perUser: Record<string, number> = Object.fromEntries(users.map((u) => [u, 0]));
  const mine = (uid: string) => users.includes(uid);

  if (source === 'workouts' || source === 'spaziergaenge' || source === 'km') {
    const acts = data.activities.filter(
      (a) =>
        mine(a.user_id) &&
        inRange(a.activity_date, from, to) &&
        (source === 'km' ? true : source === 'spaziergaenge' ? a.type === WALK_TYPE : a.type !== WALK_TYPE),
    );
    const value = (a: ActivityLite) => (source === 'km' ? num(a.distance_km) : 1);
    const groups = new Map<string, number>();
    for (const a of acts) {
      perUser[a.user_id] += value(a);
      const key = a.shared_event_id ? `e:${a.shared_event_id}` : `a:${a.id}`;
      groups.set(key, Math.max(groups.get(key) ?? 0, value(a)));
    }
    let total = 0;
    for (const v of groups.values()) total += v;
    return { total: round1(total), perUser: roundAll(perUser) };
  }

  if (source === 'gerichte') {
    for (const m of data.meals) {
      if (mine(m.user_id) && inRange(m.plan_date, from, to) && (m.recipe_id || m.user_recipe_id)) perUser[m.user_id] += 1;
    }
  } else {
    for (const r of data.metrics) {
      if (!mine(r.user_id) || !inRange(r.day, from, to)) continue;
      perUser[r.user_id] += source === 'schritte' ? num(r.steps) : num(r.habits_done) + num(r.weekly_done);
    }
  }
  const total = Object.values(perUser).reduce((s, v) => s + v, 0);
  return { total: round1(total), perUser: roundAll(perUser) };
}

function roundAll(o: Record<string, number>) {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round1(v)]));
}

export const MILESTONES_PCT = [25, 50, 75, 100];

export interface GoalStatus {
  pct: number; // 0–100 (gedeckelt)
  reached: boolean;
  daysLeft: number; // inkl. heute; 0 = vorbei
  /** Anteil der verstrichenen Zeit in % – zum Vergleich „im Plan?“ */
  timePct: number;
  milestones: number[]; // erreichte Meilensteine
  ended: boolean;
}

export function goalStatus(total: number, target: number, start: string, end: string, today: string): GoalStatus {
  const pct = target > 0 ? Math.min(100, Math.round((total / target) * 1000) / 10) : 0;
  const length = daysBetween(start, end) + 1;
  const elapsed = today < start ? 0 : today > end ? length : daysBetween(start, today) + 1;
  return {
    pct,
    reached: total >= target,
    daysLeft: today > end ? 0 : today < start ? length : daysBetween(today, end) + 1,
    timePct: Math.round((elapsed / length) * 100),
    milestones: MILESTONES_PCT.filter((m) => pct >= m),
    ended: today > end,
  };
}

export function formatAmount(n: number, source: GoalSource | string): string {
  const v = source === 'km' ? round1(n) : Math.round(n);
  return v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
}

// ---------- Gemeinsamer Streak ----------

export interface StreakRun {
  start: string;
  end: string;
  length: number;
}

export interface TogetherStreak {
  current: number;
  longest: number;
  /** heute noch offen (zählt nicht als verpasst) */
  todayOpen: boolean;
  todayDone: boolean;
  runs: StreakRun[]; // abgeschlossene und laufende Serien, neueste zuerst
}

export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365];

/**
 * Ein Tag zählt, wenn beide alle eigenen Anforderungen erfüllt haben.
 * Pausentage zählen weder mit noch brechen sie die Serie. Der heutige Tag
 * bricht die Serie nicht, solange er offen ist.
 * dayOk(d) → true (beide erfüllt) | false (mindestens einer nicht)
 */
export function togetherStreak(dayOk: (d: string) => boolean, pauses: Set<string>, start: string, today: string): TogetherStreak {
  const runs: StreakRun[] = [];
  let cur: StreakRun | null = null;
  let todayDone = false;
  for (let d = start; d <= today; d = addDaysB(d, 1)) {
    if (pauses.has(d)) continue;
    const ok = dayOk(d);
    if (d === today) todayDone = ok;
    if (ok) {
      if (cur) {
        cur.end = d;
        cur.length++;
      } else cur = { start: d, end: d, length: 1 };
    } else if (d !== today) {
      if (cur) runs.push(cur);
      cur = null;
    }
  }
  if (cur) runs.push(cur);
  // Läuft die letzte Serie bis gestern/heute (Pausentage übersprungen)?
  let current = 0;
  const last = runs[runs.length - 1];
  if (last) {
    let d = addDaysB(last.end, 1);
    while (d < today && pauses.has(d)) d = addDaysB(d, 1);
    if (last.end === today || d >= today) current = last.length;
  }
  const longest = runs.reduce((m, r) => Math.max(m, r.length), 0);
  return { current, longest, todayOpen: !todayDone && !pauses.has(today), todayDone, runs: [...runs].reverse() };
}

export function streakRestartText(longest: number): string {
  if (longest === 0) return 'Heute ist ein guter Tag für den ersten gemeinsamen Tag.';
  return `Neuer Anlauf – euer Rekord liegt bei ${longest} ${longest === 1 ? 'Tag' : 'Tagen'}. Jeder Tag zählt wieder.`;
}

// ---------- Duell (normalisierte Zielerreichung) ----------

export type DuelMetric = 'schritte' | 'training' | 'gewohnheiten' | 'laufen' | 'wasser' | 'wochenziele';

export const DUEL_METRICS: Record<DuelMetric, { label: string; rule: string; emoji: string }> = {
  schritte: { label: 'Schrittziel', emoji: '👟', rule: 'Pro Tag zählt der Anteil am eigenen Schrittziel (max. 100\u00a0%). Wertung = Durchschnitt aller Tage.' },
  training: { label: 'Trainingskonstanz', emoji: '💪', rule: 'Tage mit Aktivität im Verhältnis zu den eigenen Trainingstagen pro Woche (max. 100\u00a0%).' },
  gewohnheiten: { label: 'Gewohnheitsquote', emoji: '✅', rule: 'Erledigte geplante Tages-Gewohnheiten geteilt durch geplante (max. 100\u00a0%).' },
  laufen: { label: 'Laufen', emoji: '🏃', rule: 'Gelaufene Kilometer im Verhältnis zum eigenen Laufziel für den Zeitraum (max. 100\u00a0%).' },
  wasser: { label: 'Trinkziel', emoji: '💧', rule: 'Pro Tag zählt der Anteil am eigenen Trinkziel (max. 100\u00a0%). Wertung = Durchschnitt aller Tage.' },
  wochenziele: { label: 'Wochenziele', emoji: '📅', rule: 'Erledigte „X-mal pro Woche“-Gewohnheiten im Verhältnis zum anteiligen Wochenziel (max. 100\u00a0%).' },
};

export const DUEL_DAYS = [3, 7, 14, 30];

export interface DuelOpts {
  trainingDaysPerWeek?: number | null;
  runTarget?: number | null;
}

/**
 * Zielerreichung 0–100 % einer Person. rows = Tageswerte der Person vom
 * Start bis heute bzw. Ende. Ziel erreicht = 100 % – für beide gleich viel.
 * null = für diese Person nicht berechenbar (z. B. keine Gewohnheiten).
 */
export function duelScore(metric: DuelMetric, rows: DailyMetric[], opts: DuelOpts = {}): number | null {
  const n = rows.length;
  if (n === 0) return 0;
  const cap = (x: number) => Math.min(1, Math.max(0, x));
  let v: number | null;
  switch (metric) {
    case 'schritte':
      v = rows.reduce((s, r) => s + cap(num(r.steps) / Math.max(1, num(r.steps_goal))), 0) / n;
      break;
    case 'wasser':
      v = rows.reduce((s, r) => s + cap(num(r.water_ml) / Math.max(1, num(r.water_goal))), 0) / n;
      break;
    case 'training': {
      const perWeek = opts.trainingDaysPerWeek && opts.trainingDaysPerWeek > 0 ? opts.trainingDaysPerWeek : 3;
      const expected = Math.max(1, (perWeek * n) / 7);
      v = cap(rows.filter((r) => r.active).length / expected);
      break;
    }
    case 'gewohnheiten': {
      const planned = rows.reduce((s, r) => s + num(r.habits_planned), 0);
      v = planned === 0 ? null : cap(rows.reduce((s, r) => s + Math.min(num(r.habits_done), num(r.habits_planned)), 0) / planned);
      break;
    }
    case 'laufen': {
      const target = num(opts.runTarget);
      v = target <= 0 ? null : cap(rows.reduce((s, r) => s + num(r.run_km), 0) / target);
      break;
    }
    case 'wochenziele': {
      const times = rows.reduce((s, r) => s + num(r.weekly_times), 0) / 7;
      v = times === 0 ? null : cap(rows.reduce((s, r) => s + num(r.weekly_done), 0) / times);
      break;
    }
  }
  return v === null ? null : Math.round(v * 1000) / 10;
}

export type Outcome = 'me' | 'partner' | 'draw';

export function compareScores(me: number | null, partner: number | null): Outcome {
  const a = me ?? 0;
  const b = partner ?? 0;
  return a === b ? 'draw' : a > b ? 'me' : 'partner';
}

/** Zeitraum eines Duells: Start + Tage − 1 */
export const periodEnd = (start: string, days: number) => addDaysB(start, days - 1);

// ---------- Fitness-Bingo ----------

export type BingoSource = GoalSource | 'schritt_tage' | 'wasser_tage';

export interface BingoCell {
  label: string;
  kind: 'auto' | 'manual';
  source?: BingoSource;
  target?: number;
}

export const BINGO_SOURCE_LABELS: Record<BingoSource, string> = {
  ...Object.fromEntries(Object.entries(GOAL_SOURCES).map(([k, v]) => [k, v.label])) as Record<GoalSource, string>,
  schritt_tage: 'Tage mit Schrittziel',
  wasser_tage: 'Tage mit Trinkziel',
};

/** 4 Zeilen, 4 Spalten, 2 Diagonalen */
export const BINGO_LINES: number[][] = [
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [8, 9, 10, 11],
  [12, 13, 14, 15],
  [0, 4, 8, 12],
  [1, 5, 9, 13],
  [2, 6, 10, 14],
  [3, 7, 11, 15],
  [0, 5, 10, 15],
  [3, 6, 9, 12],
];

export function bingoLines(done: boolean[]): number[][] {
  return BINGO_LINES.filter((line) => line.every((i) => done[i]));
}

export const bingoFull = (done: boolean[]) => done.length === 16 && done.every(Boolean);

/** Neu hinzugekommene Linien (für die Animation) */
export function newLines(before: boolean[], after: boolean[]): number[][] {
  const had = new Set(bingoLines(before).map((l) => l.join()));
  return bingoLines(after).filter((l) => !had.has(l.join()));
}

/** Moderate Standardaufgaben – keine Extremziele */
export function defaultBingoCells(mode: 'persoenlich' | 'gemeinsam'): BingoCell[] {
  const f = mode === 'gemeinsam' ? 2 : 1;
  return [
    { label: `${8 * f} Trainings`, kind: 'auto', source: 'workouts', target: 8 * f },
    { label: 'Neues Rezept ausprobieren', kind: 'manual' },
    { label: `${4 * f} Spaziergänge`, kind: 'auto', source: 'spaziergaenge', target: 4 * f },
    { label: '10\u00a0Minuten dehnen', kind: 'manual' },
    { label: `An ${10 * f} Tagen Schrittziel`, kind: 'auto', source: 'schritt_tage', target: 10 * f },
    { label: 'Handyfreier Abend', kind: 'manual' },
    { label: `${15 * f}\u00a0km unterwegs`, kind: 'auto', source: 'km', target: 15 * f },
    { label: 'Neue Sportart testen', kind: 'manual' },
    { label: `${6 * f} Gerichte aus dem Plan`, kind: 'auto', source: 'gerichte', target: 6 * f },
    { label: mode === 'gemeinsam' ? 'Zusammen kochen' : 'Gemüse zu jeder Mahlzeit', kind: 'manual' },
    { label: `An ${10 * f} Tagen Trinkziel`, kind: 'auto', source: 'wasser_tage', target: 10 * f },
    { label: '3× vor 23\u00a0Uhr schlafen', kind: 'manual' },
    { label: `${20 * f}× Gewohnheiten`, kind: 'auto', source: 'gewohnheiten', target: 20 * f },
    { label: mode === 'gemeinsam' ? 'Gemeinsamer Ausflug' : 'Draußen frühstücken', kind: 'manual' },
    { label: `${(50000 * f).toLocaleString('de-DE')} Schritte`, kind: 'auto', source: 'schritte', target: 50000 * f },
    { label: 'Einen Ruhetag bewusst genießen', kind: 'manual' },
  ];
}

export function bingoValue(source: BingoSource, data: SourceData, users: string[], from: string, to: string): number {
  if (source === 'schritt_tage' || source === 'wasser_tage') {
    return data.metrics.filter(
      (r) =>
        users.includes(r.user_id) &&
        inRange(r.day, from, to) &&
        (source === 'schritt_tage' ? num(r.steps) >= num(r.steps_goal) : num(r.water_ml) >= num(r.water_goal)),
    ).length;
  }
  return sourceTotals(source, data, users, from, to).total;
}

export function validBingoCells(cells: unknown): cells is BingoCell[] {
  return (
    Array.isArray(cells) &&
    cells.length === 16 &&
    cells.every(
      (c) =>
        c &&
        typeof c === 'object' &&
        typeof (c as BingoCell).label === 'string' &&
        (c as BingoCell).label.trim().length > 0 &&
        ((c as BingoCell).kind === 'manual' ||
          ((c as BingoCell).kind === 'auto' && typeof (c as BingoCell).target === 'number' && (c as BingoCell).target! > 0 && !!(c as BingoCell).source)),
    )
  );
}

export const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
export function monthEnd(d: string): string {
  const y = +d.slice(0, 4);
  const m = +d.slice(5, 7);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return addDaysB(next, -1);
}

// ---------- Reaktionen ----------

export const REACTIONS = ['❤️', '🔥', '👏', '💪', '🎉'] as const;
export type Reaction = (typeof REACTIONS)[number];

/** Ein Tap: gleiche Reaktion → entfernen, andere → ändern, keine → anlegen */
export function reactionAction(current: Reaction | null, tapped: Reaction): 'insert' | 'update' | 'delete' {
  if (current === null) return 'insert';
  return current === tapped ? 'delete' : 'update';
}

// ---------- Gemeinsamer Kalender ----------

export type SharedActivityType = 'workout' | 'spaziergang' | 'wanderung' | 'laufen' | 'tennis' | 'radfahren' | 'kochen' | 'regeneration' | 'sonstiges';

export const SHARED_TYPES: Record<SharedActivityType, { label: string; emoji: string; distance: boolean }> = {
  workout: { label: 'Workout', emoji: '🏋️', distance: false },
  spaziergang: { label: 'Spaziergang', emoji: '🚶', distance: true },
  wanderung: { label: 'Wanderung', emoji: '🥾', distance: true },
  laufen: { label: 'Laufen', emoji: '🏃', distance: true },
  tennis: { label: 'Tennis', emoji: '🎾', distance: false },
  radfahren: { label: 'Radfahren', emoji: '🚴', distance: true },
  kochen: { label: 'Kochen', emoji: '🍳', distance: false },
  regeneration: { label: 'Regeneration', emoji: '🧖', distance: false },
  sonstiges: { label: 'Sonstiges', emoji: '✨', distance: false },
};

export const REMIND_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Keine' },
  { value: 0, label: 'Zur Startzeit' },
  { value: 30, label: '30\u00a0Minuten vorher' },
  { value: 60, label: '1\u00a0Stunde vorher' },
  { value: 1440, label: '1 Tag vorher' },
];

/** Termine einer Wiederholung: wöchentlich, count Termine ab date */
export function seriesDates(date: string, count: number): string[] {
  const n = Math.max(1, Math.min(12, Math.floor(count)));
  return Array.from({ length: n }, (_, i) => addDaysB(date, i * 7));
}

export interface SharedEventLite {
  event_date: string;
  start_time: string | null;
  remind_min: number | null;
  done_at: string | null;
  invite_status: string | null;
}

/** Erinnerung fällig? now = Berliner Datum + Uhrzeit "HH:MM" */
export function reminderDue(e: SharedEventLite, today: string, nowTime: string): boolean {
  if (e.done_at || e.remind_min === null || e.invite_status === 'abgelehnt') return false;
  const startMin = e.start_time ? toMin(e.start_time) : 9 * 60;
  const eventAbs = daysBetween(today, e.event_date) * 1440 + startMin;
  const nowAbs = toMin(nowTime);
  return nowAbs >= eventAbs - e.remind_min && nowAbs <= eventAbs + 120;
}

const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);

export function eventState(e: SharedEventLite, today: string): 'erledigt' | 'abgelehnt' | 'offen' | 'geplant' | 'nachtragen' {
  if (e.done_at) return 'erledigt';
  if (e.invite_status === 'abgelehnt') return 'abgelehnt';
  if (e.event_date < today) return 'nachtragen';
  if (e.invite_status === 'offen') return 'offen';
  return 'geplant';
}
