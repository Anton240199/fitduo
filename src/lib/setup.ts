// Einrichtungsassistent (ab Migration 013): Richtwerte, Fortschritt, Vorbelegung.
// Reine Logik ohne Supabase, getestet in setup.test.ts.
// Richtwerte sind regelbasierte Orientierung, keine medizinische Empfehlung.
import type { FitnessLevel, Goal, Profile, Sex, TrainingPlace } from './types';
import { berlinToday, daysBetween } from './habits';
import { DEFAULT_STEPS_GOAL } from './steps';
import { DEFAULT_WATER_GOAL } from './water';

// ---------------------------------------------------------------------
// Schritte des Assistenten
// ---------------------------------------------------------------------

export type SetupStepId =
  | 'profil'
  | 'ernaehrung'
  | 'wasser'
  | 'schritte'
  | 'training'
  | 'supplements'
  | 'gewohnheiten'
  | 'routinen'
  | 'dashboard'
  | 'benachrichtigungen'
  | 'partner'
  | 'zusammenfassung';

export const SETUP_STEPS: { id: SetupStepId; title: string; emoji: string; question: string }[] = [
  { id: 'profil', title: 'Profil und Ist-Stand', emoji: '🙂', question: 'Wer bist du und wo willst du hin?' },
  { id: 'ernaehrung', title: 'Ernährungsziele', emoji: '🥗', question: 'Wie viel möchtest du am Tag essen?' },
  { id: 'wasser', title: 'Trinkziel', emoji: '💧', question: 'Wie viel möchtest du am Tag trinken?' },
  { id: 'schritte', title: 'Schrittziel', emoji: '👟', question: 'Wie viele Schritte nimmst du dir vor?' },
  { id: 'training', title: 'Training', emoji: '💪', question: 'Wie und wann trainierst du?' },
  { id: 'supplements', title: 'Supplements', emoji: '💊', question: 'Nimmst du Supplements?' },
  { id: 'gewohnheiten', title: 'Gewohnheiten', emoji: '✅', question: 'Welche Gewohnheiten willst du pflegen?' },
  { id: 'routinen', title: 'Routinen', emoji: '🌅', question: 'Wie sehen dein Morgen und Abend aus?' },
  { id: 'dashboard', title: 'Dashboard', emoji: '🎯', question: 'Was willst du auf „Heute“ sehen?' },
  { id: 'benachrichtigungen', title: 'Erinnerungen', emoji: '🔔', question: 'Woran soll FitDuo dich erinnern?' },
  { id: 'partner', title: 'Zusammen', emoji: '🤝', question: 'Wollt ihr gemeinsam starten?' },
  { id: 'zusammenfassung', title: 'Zusammenfassung', emoji: '🎉', question: 'Alles im Blick' },
];

/** Schritte, die als erledigt/übersprungen zählen (ohne Zusammenfassung) */
export const COUNTED_STEPS = SETUP_STEPS.filter((s) => s.id !== 'zusammenfassung').map((s) => s.id);
export const stepIndex = (id: SetupStepId) => SETUP_STEPS.findIndex((s) => s.id === id);
export const isStepId = (x: unknown): x is SetupStepId => typeof x === 'string' && SETUP_STEPS.some((s) => s.id === x);

/**
 * erledigt: Werte gespeichert
 * uebersprungen: bewusst mit „Überspringen“ ausgelassen (gilt als abgeschlossen)
 * unvollstaendig: mit „Weiter“ ohne Angaben verlassen – bleibt auf der Startseite offen
 */
export type StepStatus = 'erledigt' | 'uebersprungen' | 'unvollstaendig';

export interface SetupState {
  steps: Partial<Record<SetupStepId, StepStatus>>;
  /** Zuletzt geöffneter Schritt – „Später fortsetzen“ macht hier weiter */
  last?: SetupStepId;
  /** Datum (Berlin), an dem „Los geht's“ getippt wurde */
  finished?: string;
}

const STATUSES: StepStatus[] = ['erledigt', 'uebersprungen', 'unvollstaendig'];

/** Gespeicherten JSON-Wert robust lesen – Unbekanntes wird verworfen */
export function parseSetupState(raw: unknown): SetupState {
  const out: SetupState = { steps: {} };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;
  if (r.steps && typeof r.steps === 'object' && !Array.isArray(r.steps)) {
    for (const [k, v] of Object.entries(r.steps as Record<string, unknown>)) {
      if (isStepId(k) && k !== 'zusammenfassung' && STATUSES.includes(v as StepStatus)) out.steps[k] = v as StepStatus;
    }
  }
  if (isStepId(r.last)) out.last = r.last;
  if (typeof r.finished === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.finished)) out.finished = r.finished;
  return out;
}

export function withStatus(state: SetupState, id: SetupStepId, status: StepStatus): SetupState {
  if (id === 'zusammenfassung') return state;
  return { ...state, steps: { ...state.steps, [id]: status } };
}

/** Ein bereits erledigter Schritt wird durch ein späteres „Weiter ohne Angaben“ nicht zurückgestuft */
export function mergeStatus(prev: StepStatus | undefined, next: StepStatus): StepStatus {
  if (prev === 'erledigt' && next === 'unvollstaendig') return 'erledigt';
  return next;
}

export interface SetupProgress {
  total: number;
  done: number;
  skipped: number;
  incomplete: number;
  open: number;
  /** erledigt + bewusst übersprungen */
  handled: number;
  complete: boolean;
  next: SetupStepId | null;
}

export function setupProgress(state: SetupState): SetupProgress {
  let done = 0, skipped = 0, incomplete = 0;
  let next: SetupStepId | null = null;
  for (const id of COUNTED_STEPS) {
    const s = state.steps[id];
    if (s === 'erledigt') done++;
    else if (s === 'uebersprungen') skipped++;
    else {
      if (s === 'unvollstaendig') incomplete++;
      next ??= id;
    }
  }
  const total = COUNTED_STEPS.length;
  const handled = done + skipped;
  return { total, done, skipped, incomplete, open: total - handled, handled, complete: handled === total, next };
}

/** Wo der Assistent beim Öffnen startet */
export function resumeStep(state: SetupState): SetupStepId {
  const p = setupProgress(state);
  if (state.last && state.last !== 'zusammenfassung' && state.steps[state.last] !== 'erledigt' && state.steps[state.last] !== 'uebersprungen') return state.last;
  return p.next ?? 'zusammenfassung';
}

/** Die Einrichtung braucht Migration 013 – vorher gibt es die Spalte nicht im Profil */
export const setupSupported = (p: Profile | null | undefined) => !!p && Object.prototype.hasOwnProperty.call(p, 'setup_state');

// ---------------------------------------------------------------------
// Eingabeprüfung
// ---------------------------------------------------------------------

export const LIMITS = {
  weight: [30, 300],
  height: [120, 230],
  age: [14, 100],
  water: [1000, 6000],
  steps: [1000, 50000],
  calories: [1200, 5000],
  protein: [40, 300],
} as const;

/** Zahl aus Text oder Zahl lesen (Dezimalkomma erlaubt); leer, negativ, NaN → null */
export function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim().replace(/\s/g, '').replace(',', '.'));
  if (String(v).trim() === '' || !Number.isFinite(n) || n <= 0) return null;
  return n;
}

const inRange = (v: number | null, [lo, hi]: readonly [number, number]) => (v !== null && v >= lo && v <= hi ? v : null);
export const roundTo = (v: number, step: number) => Math.round(v / step) * step;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const de = (n: number, digits = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

export function ageFrom(birthYear: number | null | undefined, today = berlinToday()): number | null {
  const y = num(birthYear);
  if (!y || !Number.isInteger(y)) return null;
  return inRange(Number(today.slice(0, 4)) - y, LIMITS.age);
}

// ---------------------------------------------------------------------
// Richtwerte
// ---------------------------------------------------------------------

export interface GuideInput {
  weightKg?: number | string | null;
  heightCm?: number | string | null;
  birthYear?: number | string | null;
  sex?: Sex | null;
  level?: FitnessLevel | null;
  trainingDays?: number | null;
  goal?: Goal | null;
  targetWeight?: number | string | null;
  targetDate?: string | null;
  today?: string;
}

export interface Suggestion {
  value: number;
  /** Ein kurzer Satz, warum dieser Wert */
  why: string;
  /** Rechenweg in Kurzform (nur bei Kalorien) */
  steps?: string[];
}

export interface Guidelines {
  calories: Suggestion | null;
  protein: Suggestion;
  carbs: Suggestion | null;
  fat: Suggestion | null;
  water: Suggestion;
  steps: Suggestion;
  /** Was für einen genaueren Kalorien-Richtwert fehlt */
  missing: string[];
  /** Sanfter Hinweis zum Zieldatum */
  pace: string | null;
}

/** Aktivitätsfaktor nach Trainingstagen pro Woche */
export function activityFactor(days: number | null | undefined): { factor: number; label: string } {
  const d = days ?? 0;
  if (d >= 6) return { factor: 1.725, label: 'sehr aktiv (6–7 Trainingstage)' };
  if (d >= 3) return { factor: 1.55, label: 'mäßig aktiv (3–5 Trainingstage)' };
  if (d >= 1) return { factor: 1.375, label: 'leicht aktiv (1–2 Trainingstage)' };
  return { factor: 1.2, label: 'wenig aktiv (ohne Training)' };
}

/** Defizit/Überschuss je Ziel: Anteil vom Bedarf, gedeckelt */
const GOAL_ADJUST: Record<Goal, { pct: number; cap: number; label: string }> = {
  abnehmen: { pct: -0.2, cap: 500, label: 'Defizit fürs Abnehmen' },
  definition: { pct: -0.1, cap: 300, label: 'leichtes Defizit für Definition' },
  muskelaufbau: { pct: 0.1, cap: 300, label: 'leichter Überschuss für Muskelaufbau' },
  fitness: { pct: 0, cap: 0, label: 'Bedarf halten' },
};

/** Eiweiß in g pro kg Körpergewicht je Ziel */
export const PROTEIN_PER_KG: Record<Goal, number> = { muskelaufbau: 1.8, definition: 2.0, abnehmen: 1.8, fitness: 1.4 };
const FLOOR: Record<Sex, number> = { m: 1500, w: 1200, d: 1350 };
const SEX_CONST: Record<Sex, number> = { m: 5, w: -161, d: -78 };
export const STEPS_BY_LEVEL: Record<FitnessLevel, number> = { anfaenger: 6000, fortgeschritten: 8000, profi: 10000 };
export const WATER_ML_PER_KG = 35;

export function guidelines(input: GuideInput): Guidelines {
  const today = input.today ?? berlinToday();
  const weight = inRange(num(input.weightKg), LIMITS.weight);
  const height = inRange(num(input.heightCm), LIMITS.height);
  const age = ageFrom(num(input.birthYear), today);
  const goal = input.goal ?? null;
  const missing: string[] = [];
  if (weight === null) missing.push('Gewicht');
  if (height === null) missing.push('Größe');
  if (age === null) missing.push('Geburtsjahr');

  // Bezugsgewicht für Eiweiß: bei hohem BMI das Gewicht bei BMI 25, damit nichts ausufert
  let refWeight = weight;
  let refNote = '';
  if (weight !== null && height !== null) {
    const bmi = weight / (height / 100) ** 2;
    if (bmi > 30) {
      refWeight = Math.round(25 * (height / 100) ** 2);
      refNote = ` (bezogen auf ${de(refWeight)}\u00a0kg, weil das bei deiner Größe realistischer ist)`;
    }
  }

  // Kalorien: Mifflin-St Jeor × Aktivitätsfaktor ± Ziel
  let calories: Suggestion | null = null;
  if (weight !== null && height !== null && age !== null) {
    const sex: Sex = input.sex ?? 'd';
    const bmr = 10 * weight + 6.25 * height - 5 * age + SEX_CONST[sex];
    const act = activityFactor(input.trainingDays);
    const tdee = bmr * act.factor;
    const adj = goal ? GOAL_ADJUST[goal] : GOAL_ADJUST.fitness;
    const delta = adj.pct >= 0 ? Math.min(tdee * adj.pct, adj.cap) : Math.max(tdee * adj.pct, -adj.cap);
    const floor = Math.max(FLOOR[sex], Math.round(bmr));
    const raw = tdee + delta;
    const value = clamp(roundTo(Math.max(raw, floor), 50), LIMITS.calories[0], LIMITS.calories[1]);
    const steps = [
      `Grundumsatz (Mifflin-St Jeor${input.sex ? '' : ', ohne Angabe zum Geschlecht gemittelt'}): ${de(Math.round(bmr))}\u00a0kcal`,
      `× ${de(act.factor, 3)} für ${act.label} = ${de(Math.round(tdee))}\u00a0kcal`,
    ];
    if (delta !== 0) steps.push(`${delta > 0 ? '+' : '−'} ${de(Math.round(Math.abs(delta)))}\u00a0kcal ${adj.label} (höchstens ${adj.cap}\u00a0kcal)`);
    if (raw < floor) steps.push(`angehoben auf die Untergrenze von ${de(floor)}\u00a0kcal`);
    calories = { value, why: `Dein geschätzter Tagesbedarf${delta ? ` mit ${adj.label}` : ''}, gerundet auf 50\u00a0kcal.`, steps };
  }

  // Eiweiß
  const perKg = goal ? PROTEIN_PER_KG[goal] : 1.6;
  const protein: Suggestion =
    refWeight !== null
      ? {
          value: clamp(roundTo(refWeight * perKg, 5), LIMITS.protein[0], 250),
          why: `${de(perKg, 1)}\u00a0g pro kg Körpergewicht${goal ? ` – üblich für „${GOAL_TEXT[goal]}“` : ''}${refNote}.`,
        }
      : { value: 100, why: 'Allgemeiner Startwert – mit deinem Gewicht wird der Richtwert genauer.' };

  // Kohlenhydrate und Fett (optional): Fett 30 % der Kalorien, Rest Kohlenhydrate
  let carbs: Suggestion | null = null;
  let fat: Suggestion | null = null;
  if (calories) {
    const fatG = roundTo((calories.value * 0.3) / 9, 5);
    const carbG = roundTo(Math.max(0, calories.value - protein.value * 4 - fatG * 9) / 4, 5);
    fat = { value: Math.max(30, fatG), why: 'Etwa 30\u00a0% deiner Kalorien.' };
    carbs = { value: Math.max(50, carbG), why: 'Der Rest nach Eiweiß und Fett.' };
  }

  // Wasser
  const water: Suggestion =
    weight !== null
      ? {
          value: clamp(roundTo(weight * WATER_ML_PER_KG, 250), 1500, 4000),
          why: `${WATER_ML_PER_KG}\u00a0ml pro kg Körpergewicht, gerundet auf 250\u00a0ml. An Trainingstagen und bei Hitze gern mehr.`,
        }
      : { value: DEFAULT_WATER_GOAL, why: 'Üblicher Startwert für Erwachsene – mit deinem Gewicht wird es genauer.' };

  // Schritte
  const steps: Suggestion = input.level
    ? { value: STEPS_BY_LEVEL[input.level], why: `Passend zu deinem Level „${LEVEL_TEXT[input.level]}“ – lieber erreichbar und später steigern.` }
    : { value: DEFAULT_STEPS_GOAL, why: 'Ein guter Alltagswert für den Anfang.' };

  return { calories, protein, carbs, fat, water, steps, missing, pace: paceHint(weight, num(input.targetWeight), input.targetDate ?? null, goal, today) };
}

const GOAL_TEXT: Record<Goal, string> = { muskelaufbau: 'Muskelaufbau', abnehmen: 'Abnehmen', definition: 'Definition', fitness: 'Fitness halten' };
const LEVEL_TEXT: Record<FitnessLevel, string> = { anfaenger: 'Anfänger', fortgeschritten: 'Fortgeschritten', profi: 'Profi' };

/**
 * Sanfter Hinweis, wenn das Zieldatum sehr ehrgeizig ist:
 * Abnehmen mehr als 1 % des Körpergewichts pro Woche, Zunehmen mehr als 0,5 kg pro Woche.
 */
export function paceHint(weight: number | null, target: number | null, date: string | null, goal: Goal | null, today = berlinToday()): string | null {
  if (weight === null || target === null || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!inRange(target, LIMITS.weight)) return 'Das Zielgewicht wirkt ungewöhnlich – magst du es noch einmal prüfen?';
  const days = daysBetween(today, date);
  if (days <= 0) return 'Das Zieldatum liegt nicht in der Zukunft.';
  const diff = target - weight;
  if (Math.abs(diff) < 0.5) return null;
  if (goal === 'muskelaufbau' && diff < 0) return 'Für Muskelaufbau liegt das Zielgewicht unter deinem jetzigen Gewicht – ist das so gewollt?';
  if ((goal === 'abnehmen' || goal === 'definition') && diff > 0) return 'Fürs Abnehmen liegt das Zielgewicht über deinem jetzigen Gewicht – ist das so gewollt?';
  const perWeek = Math.abs(diff) / (days / 7);
  const max = diff < 0 ? weight * 0.01 : 0.5;
  if (perWeek <= max) return null;
  const weeks = Math.ceil(Math.abs(diff) / max);
  return `Das wären etwa ${de(perWeek, 1)}\u00a0kg pro Woche. Gesünder und nachhaltiger sind höchstens ${de(max, 1)}\u00a0kg – rechne eher mit ${weeks} ${weeks === 1 ? 'Woche' : 'Wochen'}. Du kannst das Datum trotzdem so lassen.`;
}

// ---------------------------------------------------------------------
// Vorbelegung: vorhandene Werte haben Vorrang, nichts wird überschrieben
// ---------------------------------------------------------------------

export interface Prefill<T> {
  /** Wert im Formular: vorhandener Wert oder leer */
  value: T | null;
  /** Vorschlag zum Übernehmen – nur angeboten, wenn er sich vom vorhandenen Wert unterscheidet */
  suggestion: T | null;
  /** Gibt es schon einen gespeicherten Wert? */
  existing: boolean;
}

export function prefill<T>(existing: T | null | undefined, suggestion: T | null | undefined): Prefill<T> {
  const has = existing !== null && existing !== undefined && !(Array.isArray(existing) && existing.length === 0);
  const sug = suggestion ?? null;
  return {
    value: has ? (existing as T) : null,
    suggestion: sug !== null && (!has || JSON.stringify(sug) !== JSON.stringify(existing)) ? sug : null,
    existing: has,
  };
}

/**
 * Nur geänderte Felder speichern. Ein vorhandener Wert wird nie mit leer überschrieben
 * (leeres Feld = „nicht angefasst“), Änderungen nur, wenn sie wirklich anders sind.
 */
export function patchFrom<P extends object>(current: P, form: { [K in keyof P]?: unknown }): Partial<P> {
  const cur = current as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(form)) {
    if (v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    if (JSON.stringify(v) === JSON.stringify(cur[k] ?? null)) continue;
    out[k] = v;
  }
  return out as Partial<P>;
}

// ---------------------------------------------------------------------
// Training
// ---------------------------------------------------------------------

export const PLACE_LABELS: Record<TrainingPlace, string> = { studio: 'Studio', zuhause: 'Zuhause', draussen: 'Draußen' };
export const EQUIPMENT = ['Langhantel', 'Kurzhanteln', 'Kettlebell', 'Maschinen', 'Kabelzug', 'Klimmzugstange', 'Widerstandsbänder', 'Bank', 'Matte', 'Springseil'];
export const WEIGHT_STEPS = [0.5, 1, 1.25, 2, 2.5, 5];
export const REST_CHOICES = [60, 90, 120, 180];

/** Wochentage gleichmäßig verteilt (1 = Mo … 7 = So) */
export function suggestWeekdays(days: number | null | undefined): number[] {
  const map: Record<number, number[]> = { 1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 7] };
  return map[clamp(Math.round(days ?? 3), 1, 7)];
}

/** Wiederholungsbereich und Pause je Ziel */
export function suggestTraining(goal: Goal | null | undefined): { repMin: number; repMax: number; rest: number; why: string } {
  if (goal === 'muskelaufbau') return { repMin: 8, repMax: 12, rest: 90, why: '8–12 Wiederholungen mit 90\u00a0s Pause sind der Klassiker für Muskelaufbau.' };
  if (goal === 'definition' || goal === 'abnehmen') return { repMin: 10, repMax: 15, rest: 60, why: 'Etwas mehr Wiederholungen und kürzere Pausen halten den Puls oben.' };
  return { repMin: 8, repMax: 12, rest: 90, why: 'Ein ausgewogener Bereich für allgemeine Fitness.' };
}

export interface TrainingDefaults {
  rest: number;
  repMin: number;
  repMax: number;
  /** eigener Gewichtsschritt oder null (dann je nach Übung) */
  step: number | null;
}

/** Standardwerte für neue Übungen aus der Einrichtung (sonst die bisherigen 8–12 Wdh., 90 s) */
export function trainingDefaults(p: Profile | null | undefined): TrainingDefaults {
  const lo = p?.rep_min_default ?? null;
  const hi = p?.rep_max_default ?? null;
  const ok = lo !== null && hi !== null && lo <= hi;
  return { rest: p?.rest_seconds_default ?? 90, repMin: ok ? lo : 8, repMax: ok ? hi : 12, step: p?.weight_step ? Number(p.weight_step) : null };
}

/** Schnellmengen fürs Trinken: aufsteigend, ohne Doppelte, 50–2000 ml, höchstens 4 */
export function cleanQuick(values: (number | null)[]): number[] {
  return [...new Set(values.filter((v): v is number => v !== null && Number.isInteger(v) && v >= 50 && v <= 2000))].sort((a, b) => a - b).slice(0, 4);
}

/** Einheitlich formatierte Werte für die Zusammenfassung */
export const fmt = {
  kcal: (v: number) => `${de(v)}\u00a0kcal`,
  g: (v: number) => `${de(v)}\u00a0g`,
  ml: (v: number) => (v >= 1000 ? `${de(v / 1000, 2)}\u00a0l` : `${de(v)}\u00a0ml`),
  steps: (v: number) => `${de(v)} Schritte`,
  kg: (v: number) => `${de(v, 1)}\u00a0kg`,
  cm: (v: number) => `${de(v, 1)}\u00a0cm`,
  rest: (s: number) => (s % 60 === 0 ? `${s / 60}\u00a0min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}\u00a0min`),
};
