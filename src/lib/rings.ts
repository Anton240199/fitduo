// Ringe-Dashboard auf "Heute": zentrale, reine Berechnung aller Tagesringe.
// Alle Werte kommen aus bestehenden Daten (Schritte, Aktivitäten, Workouts,
// Kalender, Speiseplan, Wasser, Gewohnheiten, Routinen, Check-in,
// Supplements) – nichts wird doppelt gespeichert. Tagesgrenze ist immer
// Europe/Berlin (berlinToday/berlinDateOf, Sommerzeit inklusive).
import { addDaysB, berlinToday, countsOn, isoWeekday, logMap, mondayOf, type Habit, type HabitLog } from './habits';
import { routineProgress, todaysRoutines, type Routine, type RoutineKind, type RoutineStep, type StepContext } from './routines';
import { takenCount, todaysIntakes, type Supplement } from './supplements';
import { DEFAULT_WATER_GOAL, formatLiters } from './water';
import { DEFAULT_STEPS_GOAL } from './steps';
import { dayStreak } from './streaks';
import { refOf } from './nutrition';
import { plural } from './text';

export type RingId = 'bewegung' | 'training' | 'ernaehrung' | 'wasser' | 'gewohnheiten' | 'routine_morgen' | 'routine_abend' | 'checkin' | 'supplements';
export type RingStatus = 'offen' | 'geschlossen' | 'uebererfuellt' | 'nicht_geplant' | 'einrichten';
export type GoalSource = 'profil' | 'vorschlag' | 'fest';

export interface Ring {
  id: RingId;
  label: string;
  emoji: string;
  value: number;
  goal: number;
  /** 0 … beliebig (über 1 = übererfüllt, zweite Runde) */
  progress: number;
  status: RingStatus;
  /** Einheit für Texte, z. B. "Schritte", "min", "g" */
  unit: string;
  goalSource: GoalSource;
  /** Kurztext unter dem Ring, z. B. "6.200 / 10.000" */
  text: string;
  /** Vorlesetext, z. B. "Schritte: 6.200 von 10.000, 62 Prozent" */
  aria: string;
  /** Vorlesetext ohne Ringnamen (für Knöpfe, deren Name schon sichtbar ist) */
  say: string;
  /** Training-Ring an einem Ruhetag (zählt dann die Gewohnheiten) */
  restDay?: boolean;
  /** Training-Ring an einem im Kalender geplanten Trainingstag */
  plannedWorkout?: boolean;
}

/** Ringe, die als große Ringe oben wählbar sind */
export const HERO_CHOICES: RingId[] = ['bewegung', 'training', 'ernaehrung', 'wasser', 'gewohnheiten'];
/** Vier große Ringe: Trinken gehört fest dazu und muss zum Schließen des Tages mit zu */
export const DEFAULT_HERO: RingId[] = ['bewegung', 'training', 'ernaehrung', 'wasser'];
export const HERO_SIZE = 4;
/** Startwert für Aktivminuten, solange kein eigenes Ziel festgelegt ist */
export const ACTIVE_GOAL_MIN = 30;
export const DEFAULT_PROTEIN_GOAL = 100;
/** Fenster für Streak und Woche (so weit lädt "Heute" zurück) */
export const RING_WINDOW_DAYS = 62;

export const RING_INFO: Record<RingId, { label: string; emoji: string }> = {
  bewegung: { label: 'Bewegung', emoji: '👟' },
  training: { label: 'Training', emoji: '🏋️' },
  ernaehrung: { label: 'Ernährung', emoji: '🥗' },
  wasser: { label: 'Wasser', emoji: '💧' },
  gewohnheiten: { label: 'Gewohnheiten', emoji: '✅' },
  routine_morgen: { label: 'Morgen', emoji: '☀️' },
  routine_abend: { label: 'Abend', emoji: '🌙' },
  checkin: { label: 'Check-in', emoji: '📝' },
  supplements: { label: 'Supplements', emoji: '💊' },
};

const nf = (n: number, digits = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: digits });

export function statusOf(value: number, goal: number): RingStatus {
  if (goal <= 0) return 'nicht_geplant';
  if (value > goal) return 'uebererfuellt';
  if (value >= goal) return 'geschlossen';
  return 'offen';
}

export const isClosed = (s: RingStatus) => s === 'geschlossen' || s === 'uebererfuellt';

function make(
  id: RingId,
  value: number,
  goal: number,
  opts: { unit: string; goalSource?: GoalSource; text?: string; spoken?: (v: string, g: string) => string; label?: string; status?: RingStatus; restDay?: boolean; plannedWorkout?: boolean; digits?: number; ariaName?: string },
): Ring {
  const info = RING_INFO[id];
  const status = opts.status ?? statusOf(value, goal);
  const progress = goal > 0 ? Math.max(0, value / goal) : 0;
  const v = nf(value, opts.digits ?? 0);
  const g = nf(goal, opts.digits ?? 0);
  const label = opts.label ?? info.label;
  const pct = Math.round(progress * 100);
  const text = opts.text ?? `${v} / ${g}`;
  const detail =
    status === 'nicht_geplant'
      ? 'heute nichts geplant'
      : status === 'einrichten'
        ? 'noch nicht eingerichtet'
        : `${opts.spoken ? opts.spoken(v, g) : `${v} von ${g} ${opts.unit}`}, ${pct} Prozent${isClosed(status) ? ', geschlossen' : ''}${opts.goalSource === 'vorschlag' ? ', Startwert, kein eigenes Ziel' : ''}`;
  const named = status === 'nicht_geplant' || status === 'einrichten' ? label : opts.ariaName ?? label;
  const aria = `${named}: ${detail}`;
  const say = opts.ariaName && named === opts.ariaName ? aria : detail;
  return { id, label, emoji: info.emoji, value, goal, progress, status, unit: opts.unit, goalSource: opts.goalSource ?? 'fest', text, aria, say, restDay: opts.restDay, plannedWorkout: opts.plannedWorkout };
}

const setup = (id: RingId, label?: string): Ring => make(id, 0, 0, { unit: '', status: 'einrichten', text: 'Einrichten', label });
const notPlanned = (id: RingId, text = 'heute frei', label?: string): Ring => make(id, 0, 0, { unit: '', status: 'nicht_geplant', text, label });

// ---------------------------------------------------------------------
// Einzelne Ringe
// ---------------------------------------------------------------------

export function bewegungRing(steps: number, goal: number | null | undefined): Ring {
  const g = goal && goal > 0 ? goal : DEFAULT_STEPS_GOAL;
  return make('bewegung', Math.max(0, Math.round(steps)), g, {
    unit: 'Schritte',
    goalSource: goal ? 'profil' : 'vorschlag',
    ariaName: 'Schritte',
    spoken: (v, gg) => `${v} von ${gg}`,
  });
}

export function wasserRing(ml: number, goal: number | null | undefined): Ring {
  const g = goal && goal > 0 ? goal : DEFAULT_WATER_GOAL;
  return make('wasser', Math.max(0, ml), g, {
    unit: 'ml',
    goalSource: goal ? 'profil' : 'vorschlag',
    text: `${formatLiters(ml)} / ${formatLiters(g)}`,
    spoken: () => `${formatLiters(ml).replace(/\s+l$/, ' Liter')} von ${formatLiters(g).replace(/\s+l$/, ' Liter')}`,
  });
}

/** Eiweiß-Vorschlag: 1,6 g pro kg Körpergewicht, auf 5 g gerundet; ohne Gewicht 100 g */
export function suggestProtein(weightKg: number | null | undefined): number {
  if (!weightKg || weightKg < 30 || weightKg > 300) return DEFAULT_PROTEIN_GOAL;
  return Math.round((weightKg * 1.6) / 5) * 5;
}

export function ernaehrungRing(proteinG: number, goal: number | null | undefined, weightKg?: number | null): Ring {
  const g = goal && goal > 0 ? goal : suggestProtein(weightKg);
  return make('ernaehrung', Math.round(Math.max(0, proteinG)), g, {
    unit: 'g Eiweiß',
    goalSource: goal ? 'profil' : 'vorschlag',
    text: `${nf(Math.round(proteinG))} / ${nf(g)}\u00a0g`,
    spoken: (v, gg) => `${v} von ${gg} Gramm Eiweiß`,
  });
}

/** Gewohnheiten des Tages: geplant = heute fällig (inkl. X-mal-pro-Woche, solange offen) */
export function habitCounts(habits: Habit[], logs: HabitLog[], date: string) {
  let planned = 0;
  let done = 0;
  for (const h of habits) {
    if (h.archived) continue;
    const map = logMap(logs, h.id);
    if (!countsOn(h, map, date)) continue;
    planned++;
    if (map.get(date) === true) done++;
  }
  return { planned, done };
}

export function gewohnheitenRing(habits: Habit[], logs: HabitLog[], date: string): Ring {
  if (!habits.some((h) => !h.archived)) return setup('gewohnheiten');
  const { planned, done } = habitCounts(habits, logs, date);
  if (!planned) return notPlanned('gewohnheiten');
  return make('gewohnheiten', done, planned, { unit: 'Gewohnheiten', spoken: (v, g) => `${v} von ${g} erledigt` });
}

// ---------------------------------------------------------------------
// Training: Trainingstag oder Ruhetag?
// ---------------------------------------------------------------------

export interface CalEvent {
  event_date: string;
  kind: string;
}

export type TrainingDayKind = 'geplant' | 'frei' | 'ruhetag';

/**
 * Regeln (in dieser Reihenfolge):
 * 1. Im Kalender als Training geplant → "geplant" (Workout oder Aktivminuten zählen)
 * 2. Im Kalender als Ruhetag eingetragen → "ruhetag"
 * 3. Heute schon aktiv → "frei" (Training zählt, auch wenn ungeplant)
 * 4. Plant die Woche Trainings im Kalender, ist ein ungeplanter Tag ein Ruhetag
 * 5. Feste Trainingstage aus der Einrichtung: an diesen Wochentagen "geplant", sonst "ruhetag"
 * 6. Wochenziel (Trainingstage pro Woche aus dem Profil) schon erreicht → "ruhetag"
 * 7. Sonst "frei": Aktivminuten zählen
 */
export function trainingDayKind(date: string, events: CalEvent[], activeDays: Set<string>, daysPerWeek: number | null | undefined, weekdays?: number[] | null): TrainingDayKind {
  const mine = events.filter((e) => e.event_date === date);
  if (mine.some((e) => e.kind === 'training')) return 'geplant';
  if (mine.some((e) => e.kind === 'ruhetag')) return 'ruhetag';
  if (activeDays.has(date)) return 'frei';
  const monday = mondayOf(date);
  const sunday = addDaysB(monday, 6);
  if (events.some((e) => e.kind === 'training' && e.event_date >= monday && e.event_date <= sunday)) return 'ruhetag';
  if (weekdays?.length) return weekdays.includes(isoWeekday(date)) ? 'geplant' : 'ruhetag';
  if (daysPerWeek && daysPerWeek > 0 && daysPerWeek < 7) {
    let n = 0;
    for (let d = monday; d < date; d = addDaysB(d, 1)) if (activeDays.has(d)) n++;
    if (n >= daysPerWeek) return 'ruhetag';
  }
  return 'frei';
}

export function trainingRing(
  kind: TrainingDayKind,
  minutes: number,
  workoutDone: boolean,
  habits: { planned: number; done: number; any: boolean },
  /** Eigenes Ziel für Aktivminuten (siehe prefs.ts) */
  goalMin?: number | null,
): Ring {
  if (kind === 'ruhetag') {
    if (!habits.planned) return { ...notPlanned('training', 'Ruhetag', 'Ruhetag'), restDay: true };
    return make('training', habits.done, habits.planned, {
      unit: 'Gewohnheiten',
      label: 'Ruhetag',
      restDay: true,
      text: `${habits.done} / ${habits.planned} Gew.`,
      spoken: (v, g) => `Ruhetag, ${v} von ${g} ${plural(habits.planned, 'Gewohnheit', 'Gewohnheiten')} erledigt`,
    });
  }
  const goal = goalMin && goalMin > 0 ? goalMin : ACTIVE_GOAL_MIN;
  const value = workoutDone ? Math.max(minutes, goal) : minutes;
  return make('training', Math.round(value), goal, {
    unit: 'min',
    goalSource: goalMin ? 'profil' : 'vorschlag',
    plannedWorkout: kind === 'geplant',
    text: workoutDone && minutes < goal ? 'Workout ✓' : `${nf(Math.round(value))} / ${goal}\u00a0min`,
    spoken: (v, g) => (workoutDone ? `Workout erledigt, ${v} von ${g} Minuten` : `${v} von ${g} Minuten aktiv`),
  });
}

// ---------------------------------------------------------------------
// Rohdaten → Tageswerte
// ---------------------------------------------------------------------

export interface ActivityRow {
  activity_date: string;
  duration_min: number;
  type?: string | null;
  workout_id?: string | null;
}
export interface WorkoutRow {
  id: string;
  started_at: string;
  finished_at: string | null;
}

/** Berliner Datum eines Zeitstempels (Sommerzeit inklusive) */
export const berlinDateOf = (iso: string) => berlinToday(new Date(iso));

/** Aktivminuten und Workout-Tage. Workouts mit eigener Aktivität zählen nicht doppelt. */
export function trainingByDay(activities: ActivityRow[], workouts: WorkoutRow[]) {
  const minutes = new Map<string, number>();
  const workoutDays = new Set<string>();
  const activeDays = new Set<string>();
  const linked = new Set<string>();
  for (const a of activities) {
    minutes.set(a.activity_date, (minutes.get(a.activity_date) ?? 0) + Math.max(0, a.duration_min || 0));
    activeDays.add(a.activity_date);
    if (a.workout_id) linked.add(a.workout_id);
  }
  for (const w of workouts) {
    if (!w.finished_at) continue;
    const day = berlinDateOf(w.finished_at);
    workoutDays.add(day);
    activeDays.add(day);
    if (linked.has(w.id)) continue;
    const min = Math.round((Date.parse(w.finished_at) - Date.parse(w.started_at)) / 60000);
    if (min > 0) minutes.set(day, (minutes.get(day) ?? 0) + Math.min(min, 240));
  }
  return { minutes, workoutDays, activeDays };
}

export interface MealRow {
  plan_date: string;
  recipe_id: string | null;
  user_recipe_id: string | null;
  servings?: number | null;
}

/** Eiweiß pro Tag aus dem Speiseplan (je Eintrag eine Portion, wie im Wochenplan) */
export function proteinByDay(meals: MealRow[], proteinOf: Map<string, number | null>) {
  const out = new Map<string, number>();
  for (const m of meals) {
    const ref = refOf(m);
    const p = ref ? proteinOf.get(ref) : null;
    if (p == null) continue;
    out.set(m.plan_date, (out.get(m.plan_date) ?? 0) + p);
  }
  return out;
}

export function sumByDay<T>(rows: T[], day: (r: T) => string, value: (r: T) => number) {
  const out = new Map<string, number>();
  for (const r of rows) out.set(day(r), (out.get(day(r)) ?? 0) + value(r));
  return out;
}

// ---------------------------------------------------------------------
// Alle Ringe eines Tages
// ---------------------------------------------------------------------

export interface RingSource {
  stepsByDay: Map<string, number>;
  stepsGoal: number | null | undefined;
  waterByDay: Map<string, number>;
  waterGoal: number | null | undefined;
  proteinByDay: Map<string, number>;
  proteinGoal: number | null | undefined;
  weightKg?: number | null;
  minutesByDay: Map<string, number>;
  /** Eigenes Ziel für Aktivminuten pro Tag */
  activeGoal?: number | null;
  workoutDays: Set<string>;
  activeDays: Set<string>;
  events: CalEvent[];
  trainingDaysPerWeek: number | null | undefined;
  /** Feste Trainingstage (1 = Mo … 7 = So) aus der Einrichtung */
  trainingWeekdays?: number[] | null;
  habits: Habit[];
  habitLogs: HabitLog[];
  routines?: Routine[];
  routineSteps?: RoutineStep[];
  ctx?: StepContext;
  checkinDays?: Set<string>;
  supplements?: Supplement[];
  supplementSet?: Set<string>;
  /** Für den Partner: Gewohnheiten nur als Zahlen (aus daily_metrics) */
  habitTotals?: Map<string, { planned: number; done: number }>;
}

function habitsOf(src: RingSource, date: string) {
  if (src.habitTotals) {
    const t = src.habitTotals.get(date) ?? { planned: 0, done: 0 };
    return { ...t, any: t.planned > 0 };
  }
  return { ...habitCounts(src.habits, src.habitLogs, date), any: src.habits.some((h) => !h.archived) };
}

function routineRing(kind: RoutineKind, src: RingSource, date: string): Ring | null {
  const all = (src.routines ?? []).filter((r) => !r.archived && r.kind === kind);
  if (!all.length) return null;
  const id: RingId = kind === 'morgen' ? 'routine_morgen' : 'routine_abend';
  let done = 0;
  let total = 0;
  for (const r of todaysRoutines(all, date)) {
    const p = routineProgress(r, src.routineSteps ?? [], date, src.ctx!);
    done += p.done;
    total += p.total;
  }
  if (!total) return notPlanned(id);
  return make(id, done, total, { unit: 'Schritte', spoken: (v, g) => `${v} von ${g} Schritten der Routine` });
}

export function ringFor(id: RingId, date: string, src: RingSource): Ring | null {
  switch (id) {
    case 'bewegung':
      return bewegungRing(src.stepsByDay.get(date) ?? 0, src.stepsGoal);
    case 'wasser':
      return wasserRing(src.waterByDay.get(date) ?? 0, src.waterGoal);
    case 'ernaehrung':
      return ernaehrungRing(src.proteinByDay.get(date) ?? 0, src.proteinGoal, src.weightKg);
    case 'gewohnheiten': {
      if (src.habitTotals) {
        const h = habitsOf(src, date);
        return h.planned ? make('gewohnheiten', h.done, h.planned, { unit: 'Gewohnheiten' }) : notPlanned('gewohnheiten');
      }
      return gewohnheitenRing(src.habits, src.habitLogs, date);
    }
    case 'training': {
      const kind = trainingDayKind(date, src.events, src.activeDays, src.trainingDaysPerWeek, src.trainingWeekdays);
      return trainingRing(kind, src.minutesByDay.get(date) ?? 0, src.workoutDays.has(date), habitsOf(src, date), src.activeGoal);
    }
    case 'routine_morgen':
      return routineRing('morgen', src, date);
    case 'routine_abend':
      return routineRing('abend', src, date);
    case 'checkin': {
      if (!src.checkinDays) return null;
      const done = src.checkinDays.has(date) ? 1 : 0;
      return make('checkin', done, 1, { unit: '', text: done ? 'erledigt' : 'offen', spoken: () => (done ? 'erledigt' : 'noch offen') });
    }
    case 'supplements': {
      const list = (src.supplements ?? []).filter((s) => !s.archived);
      if (!list.length) return null;
      const intakes = todaysIntakes(list, date);
      if (!intakes.length) return notPlanned('supplements');
      const set = src.supplementSet ?? new Set<string>();
      const taken = list.reduce((n, s) => n + takenCount(s, set, date), 0);
      return make('supplements', Math.min(taken, intakes.length), intakes.length, { unit: 'Einnahmen', spoken: (v, g) => `${v} von ${g} Einnahmen` });
    }
  }
}

export const CHIP_ORDER: RingId[] = ['wasser', 'gewohnheiten', 'routine_morgen', 'routine_abend', 'checkin', 'supplements', 'bewegung', 'training', 'ernaehrung'];

/** Große Ringe (vier) und kleine Ringe darunter */
export function dayRings(date: string, src: RingSource, hero: RingId[]) {
  const big = hero.map((id) => ringFor(id, date, src)!).filter(Boolean);
  const chips: Ring[] = [];
  const restDayHabits = big.some((r) => r.id === 'training' && r.restDay && r.status !== 'nicht_geplant');
  for (const id of CHIP_ORDER) {
    if (hero.includes(id)) continue;
    if (id === 'gewohnheiten' && restDayHabits) continue; // steckt schon im Training-Ring
    // Ohne jede Routine: ein gemeinsamer "Einrichten"-Chip statt zwei
    const noRoutines = src.routines && !src.routines.some((r) => !r.archived);
    if (noRoutines && id === 'routine_morgen') chips.push(setup('routine_morgen', 'Routinen'));
    if (id === 'supplements' && src.supplements && !src.supplements.some((s) => !s.archived)) chips.push(setup('supplements'));
    const r = ringFor(id, date, src);
    if (!r || r.status === 'nicht_geplant') continue;
    chips.push(r);
  }
  return { big, chips };
}

export type DayResult = 'geschlossen' | 'offen' | 'leer';

/** Tag geschlossen = alle geplanten großen Ringe zu; ohne einen geplanten Ring "leer" */
export function dayResult(rings: Ring[]): DayResult {
  const planned = rings.filter((r) => r.status !== 'nicht_geplant' && r.status !== 'einrichten');
  if (!planned.length) return 'leer';
  return planned.every((r) => isClosed(r.status)) ? 'geschlossen' : 'offen';
}

export const closedCount = (rings: Ring[]) => rings.filter((r) => isClosed(r.status)).length;
export const plannedCount = (rings: Ring[]) => rings.filter((r) => r.status !== 'nicht_geplant' && r.status !== 'einrichten').length;

/** Tagesstreak: Tage in Folge mit allen geplanten großen Ringen geschlossen. Heute bricht nie. */
export function ringStreak(src: RingSource, hero: RingId[], today: string, days = RING_WINDOW_DAYS) {
  const start = addDaysB(today, -(days - 1));
  const cache = new Map<string, DayResult>();
  const res = (d: string) => {
    if (!cache.has(d)) cache.set(d, dayResult(dayRings(d, src, hero).big));
    return cache.get(d)!;
  };
  const s = dayStreak({ start, today, planned: (d) => res(d) !== 'leer', done: (d) => res(d) === 'geschlossen' });
  return { ...s, capped: s.current >= days - 1 };
}

export interface WeekDay {
  date: string;
  weekday: number;
  rings: Ring[];
  result: DayResult | 'zukunft';
  /** Vergangener Tag mit offenen Ringen (der laufende Tag ist nie verpasst) */
  missed: boolean;
}

export function weekRings(src: RingSource, hero: RingId[], today: string): WeekDay[] {
  const monday = mondayOf(today);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysB(monday, i);
    if (date > today) return { date, weekday: i + 1, rings: [], result: 'zukunft' as const, missed: false };
    const rings = dayRings(date, src, hero).big;
    const result = dayResult(rings);
    return { date, weekday: isoWeekday(date), rings, result, missed: date < today && result === 'offen' };
  });
}

// ---------------------------------------------------------------------
// "Als Nächstes": das sinnvollste offene Ziel mit Ein-Tap-Aktion
// ---------------------------------------------------------------------

export type NextAction = 'wasser250' | 'schritte' | 'aktivitaet' | 'workout' | 'mahlzeit' | 'gewohnheiten' | 'checkin' | 'supplements' | 'routine';

export interface NextStep {
  ring: Ring;
  title: string;
  action: NextAction;
  button: string;
}

export function nextStep(rings: Ring[], hour: number, glass = 250): NextStep | null {
  const open = rings.filter((r) => r.status === 'offen');
  const pick = (id: RingId) => open.find((r) => r.id === id);
  const order: RingId[] =
    hour < 11
      ? ['routine_morgen', 'checkin', 'wasser', 'supplements', 'training', 'bewegung', 'gewohnheiten', 'ernaehrung']
      : hour >= 19
        ? ['routine_abend', 'gewohnheiten', 'bewegung', 'wasser', 'training', 'supplements', 'checkin', 'ernaehrung']
        : ['wasser', 'training', 'bewegung', 'gewohnheiten', 'supplements', 'checkin', 'ernaehrung', 'routine_morgen', 'routine_abend'];
  for (const id of order) {
    const r = pick(id);
    if (!r) continue;
    const rest = Math.max(0, r.goal - r.value);
    switch (id) {
      case 'wasser':
        return { ring: r, title: `Noch ${formatLiters(rest)} Wasser`, action: 'wasser250', button: `+${glass.toLocaleString('de-DE')}\u00a0ml` };
      case 'bewegung':
        return { ring: r, title: `Noch ${nf(rest)} ${plural(rest, 'Schritt', 'Schritte')}`, action: 'schritte', button: 'Schritte eintragen' };
      case 'training':
        if (r.restDay) return { ring: r, title: `Ruhetag: noch ${rest} ${rest === 1 ? 'Gewohnheit' : 'Gewohnheiten'}`, action: 'gewohnheiten', button: 'Abhaken' };
        return r.plannedWorkout
          ? { ring: r, title: 'Heute ist Training geplant', action: 'workout', button: 'Workout starten' }
          : { ring: r, title: `Noch ${rest}\u00a0min aktiv`, action: 'aktivitaet', button: 'Aktivität eintragen' };
      case 'ernaehrung':
        return { ring: r, title: `Noch ${nf(rest)}\u00a0g Eiweiß im Speiseplan`, action: 'mahlzeit', button: 'Mahlzeit einplanen' };
      case 'gewohnheiten':
        return { ring: r, title: `Noch ${rest} ${rest === 1 ? 'Gewohnheit' : 'Gewohnheiten'} offen`, action: 'gewohnheiten', button: 'Abhaken' };
      case 'checkin':
        return { ring: r, title: 'Check-in für heute', action: 'checkin', button: 'Check-in machen' };
      case 'supplements':
        return { ring: r, title: `Noch ${rest} ${rest === 1 ? 'Einnahme' : 'Einnahmen'}`, action: 'supplements', button: 'Abhaken' };
      case 'routine_morgen':
      case 'routine_abend':
        return { ring: r, title: `${r.label}routine: noch ${rest} ${rest === 1 ? 'Schritt' : 'Schritte'}`, action: 'routine', button: 'Öffnen' };
    }
  }
  return null;
}

// ---------------------------------------------------------------------
// Auswahl der großen Ringe (gespeichert in profiles.dashboard_layout)
// ---------------------------------------------------------------------

/** Liest die Auswahl aus dem gespeicherten Layout: ein Eintrag { hero: [...] } */
export function resolveHero(stored: unknown): RingId[] {
  if (!Array.isArray(stored)) return DEFAULT_HERO;
  const entry = stored.find((x) => x && typeof x === 'object' && Array.isArray((x as { hero?: unknown }).hero)) as { hero: unknown[] } | undefined;
  if (!entry) return DEFAULT_HERO;
  const ids = [...new Set(entry.hero.filter((x): x is RingId => typeof x === 'string' && (HERO_CHOICES as string[]).includes(x)))];
  if (ids.length === HERO_SIZE) return ids;
  // Ältere Auswahl mit drei Ringen: Reihenfolge bleibt, der Trinkring kommt dazu
  // (oder, wenn er schon dabei ist, der erste fehlende Standardring)
  if (ids.length === 3) return [...ids, (['wasser', ...DEFAULT_HERO, ...HERO_CHOICES] as RingId[]).find((id) => !ids.includes(id))!];
  return DEFAULT_HERO;
}
