// Die vier persönlichen Tagesziele: Schritte, Trainingsdauer, Eiweiß, Trinken.
// Wichtig ist die Trennung:
//   own        – von der Person selbst festgelegt (gespeichert)
//   suggestion – Vorschlag zum Übernehmen, nie automatisch gespeichert
//   counted    – womit die Ringe rechnen: eigenes Ziel, sonst der Startwert
// Die Startwerte (8.000 Schritte, 2 l) entsprechen denen der Datenbankfunktionen.
import type { Profile } from './types';
import { guidelines, parseSetupState, setupSupported, withStatus } from './setup';
import { ACTIVE_GOAL_MIN, suggestProtein } from './rings';
import { DEFAULT_STEPS_GOAL } from './steps';
import { DEFAULT_WATER_GOAL, formatMl } from './water';
import { ACTIVE_MIN_LIMITS, resolvePrefs, withPrefs } from './prefs';

export type GoalId = 'schritte' | 'training' | 'eiweiss' | 'wasser';

export interface GoalInfo {
  id: GoalId;
  label: string;
  emoji: string;
  unit: string;
  step: number;
  min: number;
  max: number;
}

/** Eine Stelle für Beschriftung, Einheit und Grenzen aller Eingabefelder */
export const GOALS: Record<GoalId, GoalInfo> = {
  schritte: { id: 'schritte', label: 'Schrittziel', emoji: '👟', unit: 'Schritte', step: 500, min: 1000, max: 100000 },
  training: { id: 'training', label: 'Trainingsdauer', emoji: '🏋️', unit: 'min', step: 5, min: ACTIVE_MIN_LIMITS[0], max: ACTIVE_MIN_LIMITS[1] },
  eiweiss: { id: 'eiweiss', label: 'Eiweißziel', emoji: '🥗', unit: 'g', step: 5, min: 20, max: 400 },
  wasser: { id: 'wasser', label: 'Trinkziel', emoji: '💧', unit: 'ml', step: 250, min: 500, max: 8000 },
};
export const GOAL_ORDER: GoalId[] = ['schritte', 'training', 'eiweiss', 'wasser'];

const nf = (n: number) => n.toLocaleString('de-DE');
export const formatGoal = (id: GoalId, n: number) => (id === 'wasser' ? formatMl(n) : `${nf(n)}\u00a0${GOALS[id].unit}`);

/** Ganze Zahl aus der Eingabe; „8.000“ und „8000“ sind dasselbe */
export function parseGoal(id: GoalId, text: string): number | null {
  const t = text.trim().replace(/[.\s]/g, '');
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= GOALS[id].min && n <= GOALS[id].max ? n : null;
}
export const goalRangeText = (id: GoalId) => `${GOALS[id].label}: Bitte eine Zahl zwischen ${nf(GOALS[id].min)} und ${nf(GOALS[id].max)}\u00a0${GOALS[id].unit} eingeben.`;

export interface DayGoal extends GoalInfo {
  own: number | null;
  suggestion: number;
  why: string;
  counted: number;
}

export function ownGoal(profile: Profile, id: GoalId): number | null {
  const v = { schritte: profile.steps_goal, training: resolvePrefs(profile.dashboard_layout).activeMin, eiweiss: profile.protein_goal, wasser: profile.water_goal_ml }[id];
  return v && v > 0 ? v : null;
}

export function dayGoals(profile: Profile, weightKg: number | null): DayGoal[] {
  const g = guidelines({
    weightKg,
    heightCm: profile.height_cm,
    birthYear: profile.birth_year,
    sex: profile.sex,
    level: profile.fitness_level,
    trainingDays: profile.training_days_per_week,
    goal: profile.goal,
  });
  const sug: Record<GoalId, { value: number; why: string; start: number }> = {
    schritte: { ...g.steps, start: DEFAULT_STEPS_GOAL },
    training: { value: ACTIVE_GOAL_MIN, why: 'Ein machbarer Anfang. Ein abgeschlossenes Workout zählt immer als geschafft, auch wenn es kürzer war.', start: ACTIVE_GOAL_MIN },
    eiweiss: { ...g.protein, start: suggestProtein(weightKg) },
    wasser: { ...g.water, start: DEFAULT_WATER_GOAL },
  };
  return GOAL_ORDER.map((id) => {
    const own = ownGoal(profile, id);
    return { ...GOALS[id], own, suggestion: sug[id].value, why: sug[id].why, counted: own ?? sug[id].start };
  });
}

export const openGoals = (profile: Profile): GoalId[] => GOAL_ORDER.filter((id) => ownGoal(profile, id) === null);

/** Nur die genannten Ziele speichern (null = eigenes Ziel entfernen); alles andere bleibt */
export function goalPatch(profile: Profile, change: Partial<Record<GoalId, number | null>>): Partial<Profile> {
  const out: Partial<Profile> = {};
  if (change.schritte !== undefined) out.steps_goal = change.schritte;
  if (change.wasser !== undefined) out.water_goal_ml = change.wasser;
  if (change.eiweiss !== undefined) out.protein_goal = change.eiweiss;
  if (change.training !== undefined) out.dashboard_layout = withPrefs(profile.dashboard_layout, { activeMin: change.training });
  // Einrichtungsassistent: hier festgelegte Ziele müssen dort nicht noch einmal abgefragt werden
  if (setupSupported(profile) && (change.schritte || change.wasser)) {
    let s = parseSetupState(profile.setup_state);
    if (change.schritte) s = withStatus(s, 'schritte', 'erledigt');
    if (change.wasser) s = withStatus(s, 'wasser', 'erledigt');
    out.setup_state = s;
  }
  return out;
}
