// Krafttraining-Logik (ab Phase 2): 1RM, Rekorde, Progression, Pausen,
// Muskelvolumen, Wochenanalyse, Plan-Generator. Alles regelbasiert und lokal.

import {
  CATALOG,
  exerciseMeta,
  weightStep,
  type CatalogExercise,
  type CustomExerciseMeta,
  type Level,
  type Muscle,
  type Pattern,
  MUSCLES,
} from './exerciseCatalog';
import { addDaysB, berlinToday, isoWeekday, mondayOf } from './habits';

export interface SetLike {
  exercise_name: string;
  weight: number | null;
  reps: number;
  is_warmup?: boolean | null;
  rpe?: number | null;
}

export const isWorking = (s: { is_warmup?: boolean | null }) => !s.is_warmup;

/** Bewegtes Gewicht: Σ Gewicht × Wdh. der Arbeitssätze */
export const tonnage = (sets: Pick<SetLike, 'weight' | 'reps' | 'is_warmup'>[]) =>
  sets.filter(isWorking).reduce((t, s) => t + Number(s.weight ?? 0) * s.reps, 0);

const round = (n: number, step = 0.5) => Math.round(n / step) * step;

// ---------------------------------------------------------------------
// Geschätztes 1RM (Epley). Nur bis 12 Wiederholungen aussagekräftig.
// ---------------------------------------------------------------------
export function e1rm(weight: number | null, reps: number): number | null {
  if (weight === null || weight <= 0 || reps < 1 || reps > 12) return null;
  if (reps === 1) return weight;
  return round(weight * (1 + reps / 30));
}

// ---------------------------------------------------------------------
// Rekorde
// ---------------------------------------------------------------------
export interface Bests {
  count: number; // Anzahl Arbeitssätze
  maxWeight: number | null;
  maxE1rm: number | null;
  maxSetVolume: number | null; // Gewicht × Wdh. in einem Satz
  repsAtWeight: Map<number, number>; // Gewicht (0 = ohne) → meiste Wdh.
}

export function bestsOf(sets: SetLike[]): Bests {
  const b: Bests = { count: 0, maxWeight: null, maxE1rm: null, maxSetVolume: null, repsAtWeight: new Map() };
  for (const s of sets) {
    if (!isWorking(s)) continue;
    b.count++;
    const w = s.weight ?? 0;
    if (s.weight !== null && s.weight > 0) {
      b.maxWeight = Math.max(b.maxWeight ?? 0, s.weight);
      b.maxSetVolume = Math.max(b.maxSetVolume ?? 0, s.weight * s.reps);
    }
    const est = e1rm(s.weight, s.reps);
    if (est !== null) b.maxE1rm = Math.max(b.maxE1rm ?? 0, est);
    b.repsAtWeight.set(w, Math.max(b.repsAtWeight.get(w) ?? 0, s.reps));
  }
  return b;
}

export type PrKind = 'gewicht' | 'e1rm' | 'wdh' | 'volumen';
export const PR_LABELS: Record<PrKind, string> = {
  gewicht: 'Schwerstes Gewicht',
  e1rm: 'Bestes geschätztes 1RM',
  wdh: 'Meiste Wiederholungen mit diesem Gewicht',
  volumen: 'Bester Satz (Gewicht × Wdh.)',
};

/**
 * Welche Rekorde bricht dieser Satz gegenüber den bisherigen Bestwerten?
 * Beim allerersten Mal gibt es keinen Rekord (nur einen Startwert).
 * Aufwärmsätze zählen nie.
 */
export function newPRs(prev: Bests, set: SetLike): PrKind[] {
  if (!isWorking(set) || prev.count === 0) return [];
  const out: PrKind[] = [];
  const w = set.weight ?? 0;
  if (set.weight !== null && set.weight > 0 && prev.maxWeight !== null && set.weight > prev.maxWeight) out.push('gewicht');
  const est = e1rm(set.weight, set.reps);
  if (est !== null && prev.maxE1rm !== null && est > prev.maxE1rm) out.push('e1rm');
  const prevReps = prev.repsAtWeight.get(w);
  if (prevReps !== undefined && set.reps > prevReps) out.push('wdh');
  if (set.weight !== null && set.weight > 0 && prev.maxSetVolume !== null && set.weight * set.reps > prev.maxSetVolume && !out.includes('gewicht'))
    out.push('volumen');
  return out;
}

/** Bestwerte um einen Satz erweitern (für mehrere Rekorde in einem Workout). */
export function addToBests(b: Bests, s: SetLike): Bests {
  const next = bestsOf([s]);
  const repsAtWeight = new Map(b.repsAtWeight);
  for (const [w, r] of next.repsAtWeight) repsAtWeight.set(w, Math.max(repsAtWeight.get(w) ?? 0, r));
  const max = (a: number | null, c: number | null) => (a === null ? c : c === null ? a : Math.max(a, c));
  return {
    count: b.count + next.count,
    maxWeight: max(b.maxWeight, next.maxWeight),
    maxE1rm: max(b.maxE1rm, next.maxE1rm),
    maxSetVolume: max(b.maxSetVolume, next.maxSetVolume),
    repsAtWeight,
  };
}

// ---------------------------------------------------------------------
// Progressive Overload: doppelte Progression im Wiederholungsbereich
// ---------------------------------------------------------------------
export interface Suggestion {
  kind: 'start' | 'steigern' | 'halten' | 'reduzieren';
  weight: number | null;
  reps: number;
  reason: string;
}

export interface ProgressionInput {
  repMin: number;
  repMax: number;
  step: number;
  last: SetLike[]; // Arbeitssätze der letzten Einheit
  before?: SetLike[]; // Arbeitssätze der Einheit davor
}

const fmtKg = (n: number) => `${n.toLocaleString('de-DE', { maximumFractionDigits: 2 })}\u00a0kg`;

export function suggestProgression({ repMin, repMax, step, last, before = [] }: ProgressionInput): Suggestion {
  const work = last.filter(isWorking);
  if (work.length === 0) {
    return {
      kind: 'start',
      weight: null,
      reps: repMin,
      reason: `Noch keine Werte. Wähle ein Gewicht, mit dem du ${repMin}–${repMax} saubere Wiederholungen schaffst.`,
    };
  }

  const weights = work.map((s) => s.weight ?? 0);
  const top = Math.max(...weights);
  const atTop = work.filter((s) => (s.weight ?? 0) === top);
  const minReps = Math.min(...atTop.map((s) => s.reps));
  const allReached = atTop.every((s) => s.reps >= repMax);
  const maxRpe = Math.max(0, ...atTop.map((s) => s.rpe ?? 0));

  if (top === 0) {
    // Körpergewicht: mehr Wiederholungen, dann schwerere Variante
    if (allReached)
      return {
        kind: 'steigern',
        weight: null,
        reps: repMax,
        reason: `Alle Sätze mit ${repMax}+ Wiederholungen. Nimm Zusatzgewicht oder eine schwerere Variante.`,
      };
    return {
      kind: 'halten',
      weight: null,
      reps: Math.min(repMax, minReps + 1),
      reason: `Ziel: eine Wiederholung mehr pro Satz, bis ${repMax} erreicht sind.`,
    };
  }

  if (allReached && maxRpe < 10) {
    return {
      kind: 'steigern',
      weight: round(top + step, 0.25),
      reps: repMin,
      reason: `Letztes Mal ${atTop.length === 1 ? 'den Satz' : `alle ${atTop.length} Sätze`} mit ${fmtKg(top)} auf ${repMax}+ Wiederholungen. Nächste Stufe: +${fmtKg(step)}.`,
    };
  }
  if (allReached) {
    return {
      kind: 'halten',
      weight: top,
      reps: repMax,
      reason: `Ziel erreicht, aber mit RPE 10 (Maximum). Erst sicherer werden, dann steigern.`,
    };
  }

  const missedNow = minReps < repMin;
  const beforeAtTop = before.filter(isWorking).filter((s) => (s.weight ?? 0) === top);
  const missedBefore = beforeAtTop.length > 0 && Math.min(...beforeAtTop.map((s) => s.reps)) < repMin;
  if (missedNow && missedBefore) {
    const lower = Math.max(step, Math.floor((top * 0.9) / step) * step);
    return {
      kind: 'reduzieren',
      weight: round(lower, 0.25),
      reps: repMin,
      reason: `Zweimal in Folge unter ${repMin} Wiederholungen mit ${fmtKg(top)}. Etwa 10\u00a0% leichter und wieder aufbauen.`,
    };
  }

  return {
    kind: 'halten',
    weight: top,
    reps: Math.min(repMax, Math.max(repMin, minReps + 1)),
    reason: missedNow
      ? `Letztes Mal unter ${repMin} Wiederholungen. Gleiches Gewicht, sauber in den Bereich kommen.`
      : `Gleiches Gewicht, Ziel: eine Wiederholung mehr (bis ${repMax}).`,
  };
}

// ---------------------------------------------------------------------
// Satzpause (Timestamp-basiert, überlebt Neuladen und Sperrbildschirm)
// ---------------------------------------------------------------------
export const restLeft = (endAt: number, now = Date.now()) => Math.max(0, Math.ceil((endAt - now) / 1000));

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------
// Muskelvolumen (Arbeitssätze; Hauptmuskel 1, Nebenmuskel 0,5)
// ---------------------------------------------------------------------
export type MuscleSets = Record<Muscle, number>;

export const emptyMuscleSets = (): MuscleSets => Object.fromEntries(MUSCLES.map((m) => [m, 0])) as MuscleSets;

export function muscleSets(sets: SetLike[], custom: CustomExerciseMeta[] = []): { sets: MuscleSets; unknown: string[] } {
  const out = emptyMuscleSets();
  const unknown = new Set<string>();
  const cache = new Map<string, ReturnType<typeof exerciseMeta>>();
  for (const s of sets) {
    if (!isWorking(s)) continue;
    if (!cache.has(s.exercise_name)) cache.set(s.exercise_name, exerciseMeta(s.exercise_name, custom));
    const meta = cache.get(s.exercise_name);
    if (!meta) {
      unknown.add(s.exercise_name);
      continue;
    }
    for (const m of meta.primary) out[m] += 1;
    for (const m of meta.secondary) out[m] += 0.5;
  }
  return { sets: out, unknown: [...unknown].sort() };
}

/**
 * Stufe 0–4 für die Heatmap, bezogen auf Sätze pro Woche.
 * Orientierung: ca. 10–20 Arbeitssätze pro Muskel und Woche.
 */
export function muscleLevel(setsPerWeek: number): 0 | 1 | 2 | 3 | 4 {
  if (setsPerWeek <= 0) return 0;
  if (setsPerWeek < 5) return 1;
  if (setsPerWeek < 10) return 2;
  if (setsPerWeek <= 20) return 3;
  return 4;
}

export const LEVEL_TEXT = ['nicht trainiert', 'wenig', 'mittel', 'im Zielbereich', 'sehr viel'] as const;

// ---------------------------------------------------------------------
// Wochenanalyse
// ---------------------------------------------------------------------
export interface WorkoutLike {
  id: string;
  started_at: string;
  finished_at: string | null;
  sets?: (SetLike & { created_at?: string })[];
}

/** Kalendertag in Berlin für einen Zeitstempel */
export const berlinDateOf = (iso: string) => berlinToday(new Date(iso));

export interface WeekStat {
  monday: string;
  workouts: number;
  sets: number;
  tonnage: number; // Σ Gewicht × Wdh. der Arbeitssätze
  minutes: number;
}

export function weeklyStats(workouts: WorkoutLike[], weeks: number, today = berlinToday()): WeekStat[] {
  const thisMonday = mondayOf(today);
  const list: WeekStat[] = [];
  for (let i = weeks - 1; i >= 0; i--) list.push({ monday: addDaysB(thisMonday, -7 * i), workouts: 0, sets: 0, tonnage: 0, minutes: 0 });
  const idx = new Map(list.map((w, i) => [w.monday, i]));
  for (const w of workouts) {
    if (!w.finished_at) continue;
    const i = idx.get(mondayOf(berlinDateOf(w.started_at)));
    if (i === undefined) continue;
    const st = list[i];
    st.workouts++;
    st.minutes += Math.max(1, Math.round((new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 60000));
    st.sets += (w.sets ?? []).filter(isWorking).length;
    st.tonnage += tonnage(w.sets ?? []);
  }
  return list;
}

export interface ExercisePoint {
  date: string;
  workoutId: string;
  bestE1rm: number | null;
  topWeight: number | null;
  topReps: number;
  sets: number;
}

/** Verlauf einer Übung: pro Workout der beste Satz. Älteste zuerst. */
export function exerciseHistory(workouts: WorkoutLike[], name: string): ExercisePoint[] {
  const out: ExercisePoint[] = [];
  for (const w of workouts) {
    if (!w.finished_at) continue;
    const mine = (w.sets ?? []).filter((s) => s.exercise_name === name && isWorking(s));
    if (!mine.length) continue;
    const best = bestsOf(mine);
    const top = [...mine].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0) || b.reps - a.reps)[0];
    out.push({ date: berlinDateOf(w.started_at), workoutId: w.id, bestE1rm: best.maxE1rm, topWeight: top.weight, topReps: top.reps, sets: mine.length });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------
// Plan-Generator (Vorlagen + eingebaute Übungsliste)
// ---------------------------------------------------------------------
export type GenGoal = 'muskelaufbau' | 'kraft' | 'fitness';
export const GEN_GOAL_LABELS: Record<GenGoal, string> = {
  muskelaufbau: 'Muskelaufbau',
  kraft: 'Kraft',
  fitness: 'Fitness / Definition',
};

export interface GenInput {
  days: 2 | 3 | 4 | 5;
  location: 'studio' | 'zuhause';
  level: Level;
  goal: GenGoal;
}

export interface GenExercise {
  name: string;
  sets: number;
  reps: number;
  rep_min: number;
  rep_max: number;
  rest_seconds: number;
}

export interface GenPlan {
  name: string;
  exercises: GenExercise[];
}

interface Slot {
  p: Pattern | 'iso';
  m?: Muscle;
  v?: number; // Variante (0 = erste Wahl)
}

const T: Record<string, Slot[]> = {
  gkA: [{ p: 'kniebeuge' }, { p: 'druecken_h' }, { p: 'ziehen_h' }, { p: 'hueftstreckung', m: 'beinbeuger' }, { p: 'druecken_v' }, { p: 'rumpf' }],
  gkB: [{ p: 'hueftstreckung', m: 'gesaess' }, { p: 'ziehen_v' }, { p: 'druecken_h', v: 1 }, { p: 'einbeinig' }, { p: 'iso', m: 'schultern' }, { p: 'rumpf', v: 1 }],
  gkC: [{ p: 'kniebeuge', v: 1 }, { p: 'ziehen_h', v: 1 }, { p: 'druecken_v', v: 1 }, { p: 'hueftstreckung', m: 'beinbeuger', v: 1 }, { p: 'iso', m: 'bizeps' }, { p: 'iso', m: 'trizeps' }],
  okA: [{ p: 'druecken_h' }, { p: 'ziehen_h' }, { p: 'druecken_v' }, { p: 'ziehen_v' }, { p: 'iso', m: 'bizeps' }, { p: 'iso', m: 'trizeps' }],
  okB: [{ p: 'druecken_h', v: 1 }, { p: 'ziehen_v', v: 1 }, { p: 'iso', m: 'schultern' }, { p: 'ziehen_h', v: 1 }, { p: 'iso', m: 'trizeps', v: 1 }, { p: 'iso', m: 'bizeps', v: 1 }],
  ukA: [{ p: 'kniebeuge' }, { p: 'hueftstreckung', m: 'beinbeuger' }, { p: 'einbeinig' }, { p: 'iso', m: 'waden' }, { p: 'rumpf' }],
  ukB: [{ p: 'hueftstreckung', m: 'gesaess' }, { p: 'kniebeuge', v: 1 }, { p: 'einbeinig', v: 1 }, { p: 'iso', m: 'beinbeuger' }, { p: 'rumpf', v: 1 }],
  push: [{ p: 'druecken_h' }, { p: 'druecken_v' }, { p: 'druecken_h', v: 1 }, { p: 'iso', m: 'schultern' }, { p: 'iso', m: 'trizeps' }],
  pull: [{ p: 'ziehen_v' }, { p: 'ziehen_h' }, { p: 'ziehen_h', v: 1 }, { p: 'iso', m: 'oberer_ruecken' }, { p: 'iso', m: 'bizeps' }],
  beine: [{ p: 'kniebeuge' }, { p: 'hueftstreckung', m: 'beinbeuger' }, { p: 'einbeinig' }, { p: 'iso', m: 'quadrizeps' }, { p: 'iso', m: 'waden' }],
};

const SPLITS: Record<GenInput['days'], [string, string][]> = {
  2: [['Ganzkörper A', 'gkA'], ['Ganzkörper B', 'gkB']],
  3: [['Ganzkörper A', 'gkA'], ['Ganzkörper B', 'gkB'], ['Ganzkörper C', 'gkC']],
  4: [['Oberkörper A', 'okA'], ['Unterkörper A', 'ukA'], ['Oberkörper B', 'okB'], ['Unterkörper B', 'ukB']],
  5: [['Push', 'push'], ['Pull', 'pull'], ['Beine', 'beine'], ['Oberkörper', 'okB'], ['Unterkörper', 'ukB']],
};

/** Vorschlag für Trainingstage (1 = Mo … 7 = So) mit Pausen dazwischen */
export const GEN_WEEKDAYS: Record<GenInput['days'], number[]> = {
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
};

const STUDIO_PREF = ['langhantel', 'maschine', 'kabel', 'kurzhantel', 'koerpergewicht', 'kettlebell', 'band', 'sonstiges'];
const HOME_PREF = ['kurzhantel', 'koerpergewicht', 'kettlebell', 'band', 'langhantel', 'maschine', 'kabel', 'sonstiges'];

function candidates(slot: Slot, input: GenInput): CatalogExercise[] {
  const pref = input.location === 'studio' ? STUDIO_PREF : HOME_PREF;
  const fits = (c: CatalogExercise, withMuscle: boolean) =>
    (c.location === 'beide' || c.location === input.location) &&
    c.level <= input.level &&
    (slot.p === 'iso' ? c.pattern === 'isolation' : c.pattern === slot.p) &&
    (!withMuscle || !slot.m || c.primary.includes(slot.m));
  let list = CATALOG.filter((c) => fits(c, true));
  if (!list.length && slot.p !== 'iso') list = CATALOG.filter((c) => fits(c, false));
  return list.sort((a, b) => pref.indexOf(a.equipment) - pref.indexOf(b.equipment) || b.level - a.level || a.name.localeCompare(b.name));
}

function dose(goal: GenGoal, compound: boolean): Omit<GenExercise, 'name'> {
  if (goal === 'kraft' && compound) return { sets: 4, reps: 5, rep_min: 4, rep_max: 6, rest_seconds: 150 };
  if (goal === 'kraft') return { sets: 3, reps: 8, rep_min: 8, rep_max: 12, rest_seconds: 75 };
  if (goal === 'fitness') return { sets: 3, reps: 12, rep_min: 10, rep_max: 15, rest_seconds: compound ? 75 : 45 };
  return { sets: 3, reps: 8, rep_min: 8, rep_max: 12, rest_seconds: compound ? 120 : 60 };
}

export function generatePlans(input: GenInput): GenPlan[] {
  const usedOverall = new Set<string>();
  return SPLITS[input.days].map(([name, key]) => {
    const used = new Set<string>();
    const exercises: GenExercise[] = [];
    for (const slot of T[key]) {
      const list = candidates(slot, input).filter((c) => !used.has(c.id));
      if (!list.length) continue;
      // Variante wählen, bereits in anderen Plänen genutzte Übungen nach hinten
      const fresh = list.filter((c) => !usedOverall.has(c.id));
      const pool = fresh.length ? fresh : list;
      const pick = pool[Math.min(slot.v ?? 0, pool.length - 1)] ?? list[0];
      used.add(pick.id);
      usedOverall.add(pick.id);
      const compound = pick.pattern !== 'isolation' && pick.pattern !== 'rumpf';
      const d = pick.pattern === 'rumpf' ? { sets: 3, reps: 12, rep_min: 10, rep_max: 15, rest_seconds: 45 } : dose(input.goal, compound);
      exercises.push({ name: pick.name, ...d });
    }
    return { name, exercises };
  });
}

/** Termine für die nächsten Wochen (ab morgen) nach den Wochentagen, Pläne im Wechsel */
export function scheduleDates(weekdays: number[], weeks: number, from = berlinToday()): string[] {
  const out: string[] = [];
  for (let i = 1; i <= weeks * 7; i++) {
    const d = addDaysB(from, i);
    if (weekdays.includes(isoWeekday(d))) out.push(d);
  }
  return out;
}

/** Gewichtssprung für eine Übung (Katalog/eigene Übung) */
export function stepFor(name: string, custom: CustomExerciseMeta[] = [], own?: number | null): number {
  const meta = exerciseMeta(name, custom);
  // Eigener Schritt aus der Einrichtung: für Langhantel-Übungen und unbekannte Übungen
  if (own && (!meta || meta.equipment === 'langhantel')) return own;
  return weightStep(meta?.equipment ?? null, meta?.pattern === 'isolation');
}
