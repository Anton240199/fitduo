// Morgen-/Abendroutinen (ab Migration 005).
// Ein verknüpfter Schritt hat keinen eigenen Log: Er gilt als erledigt, wenn
// die Quelle (Gewohnheit, Supplement-Einnahme, Wasser, Check-in) erledigt ist.
import { isoWeekday } from './habits';
import { dayStreak } from './streaks';

export type RoutineKind = 'morgen' | 'abend' | 'sonstige';
export type StepLink = 'none' | 'habit' | 'supplement' | 'water' | 'checkin';

export interface Routine {
  id: string;
  user_id: string;
  name: string;
  emoji: string;
  kind: RoutineKind;
  days: number[];
  start_date: string;
  archived: boolean;
  position: number;
  created_at: string;
}

export interface RoutineStep {
  id: string;
  routine_id: string;
  user_id: string;
  title: string;
  duration_min: number | null;
  position: number;
  link_kind: StepLink;
  habit_id: string | null;
  supplement_id: string | null;
  supplement_slot: number | null;
  water_ml: number | null;
  created_on: string;
  archived_on: string | null;
}

export const KIND_LABELS: Record<RoutineKind, string> = { morgen: 'Morgenroutine', abend: 'Abendroutine', sonstige: 'Routine' };
export const KIND_EMOJI: Record<RoutineKind, string> = { morgen: '☀️', abend: '🌙', sonstige: '✨' };

export const LINK_LABELS: Record<StepLink, string> = {
  none: 'Einfach abhaken',
  habit: 'Gewohnheit',
  supplement: 'Supplement',
  water: 'Wasser',
  checkin: 'Check-in',
};

/** Vorlagen zum schnellen Anlegen. Verknüpfungen setzt man danach selbst. */
export const ROUTINE_TEMPLATES: { kind: RoutineKind; name: string; steps: { title: string; duration_min?: number; link?: StepLink; water_ml?: number }[] }[] = [
  {
    kind: 'morgen',
    name: 'Morgenroutine',
    steps: [
      { title: 'Ein Glas Wasser', link: 'water', water_ml: 250 },
      { title: 'Check-in ausfüllen', link: 'checkin' },
      { title: 'Dehnen', duration_min: 5 },
      { title: 'Frühstück mit Eiweiß' },
    ],
  },
  {
    kind: 'abend',
    name: 'Abendroutine',
    steps: [
      { title: 'Tasche für morgen packen' },
      { title: 'Handy weglegen' },
      { title: 'Lesen', duration_min: 10 },
      { title: 'Licht aus zur festen Zeit' },
    ],
  },
];

/** Gilt der Schritt an diesem Tag? (created_on <= Tag < archived_on) */
export const stepActiveOn = (s: RoutineStep, date: string) =>
  s.created_on <= date && (s.archived_on === null || date < s.archived_on);

export function activeSteps(steps: RoutineStep[], routineId: string, date: string): RoutineStep[] {
  return steps
    .filter((s) => s.routine_id === routineId && stepActiveOn(s, date))
    .sort((a, b) => a.position - b.position || a.created_on.localeCompare(b.created_on));
}

export const isRoutineDay = (r: Routine, date: string) => date >= r.start_date && r.days.includes(isoWeekday(date));

/** Alles, was nötig ist, um zu entscheiden, ob ein Schritt erledigt ist */
export interface StepContext {
  /** habit_id:date → done (aus habit_logs) */
  habitLogs: Map<string, boolean>;
  /** supplement_id:date:slot */
  supplementLogs: Set<string>;
  /** routine_step_id:date (water_logs mit routine_step_id) */
  waterSteps: Set<string>;
  /** Tage mit Check-in */
  checkinDates: Set<string>;
  /** step_id:date (routine_step_logs) */
  stepLogs: Set<string>;
}

export const emptyContext = (): StepContext => ({
  habitLogs: new Map(),
  supplementLogs: new Set(),
  waterSteps: new Set(),
  checkinDates: new Set(),
  stepLogs: new Set(),
});

/** Tatsächlich wirksame Verknüpfung (fehlt das Ziel, wird es ein normaler Schritt) */
export function effectiveLink(s: RoutineStep): StepLink {
  if (s.link_kind === 'habit' && !s.habit_id) return 'none';
  if (s.link_kind === 'supplement' && !s.supplement_id) return 'none';
  if (s.link_kind === 'water' && !s.water_ml) return 'none';
  return s.link_kind;
}

export function stepDone(s: RoutineStep, date: string, ctx: StepContext): boolean {
  switch (effectiveLink(s)) {
    case 'habit':
      return ctx.habitLogs.get(`${s.habit_id}:${date}`) === true;
    case 'supplement':
      return ctx.supplementLogs.has(`${s.supplement_id}:${date}:${s.supplement_slot ?? 0}`);
    case 'water':
      return ctx.waterSteps.has(`${s.id}:${date}`);
    case 'checkin':
      return ctx.checkinDates.has(date);
    default:
      return ctx.stepLogs.has(`${s.id}:${date}`);
  }
}

export function routineProgress(r: Routine, steps: RoutineStep[], date: string, ctx: StepContext) {
  const list = activeSteps(steps, r.id, date);
  const done = list.filter((s) => stepDone(s, date, ctx)).length;
  return { done, total: list.length, complete: list.length > 0 && done === list.length };
}

/** Tage in Folge, an denen die Routine komplett war (nur geplante Tage mit Schritten zählen) */
export function routineStreak(r: Routine, steps: RoutineStep[], ctx: StepContext, today: string) {
  return dayStreak({
    start: r.start_date,
    today,
    planned: (d) => isRoutineDay(r, d) && activeSteps(steps, r.id, d).length > 0,
    done: (d) => routineProgress(r, steps, d, ctx).complete,
  });
}

/**
 * Schritt in der Reihenfolge nach oben (-1) oder unten (+1) verschieben.
 * Gibt die neue Reihenfolge mit fortlaufenden Positionen zurück.
 */
export function moveStep<T extends { id: string; position: number }>(list: T[], id: string, dir: -1 | 1): T[] {
  const sorted = [...list].sort((a, b) => a.position - b.position);
  const i = sorted.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sorted.length) return sorted.map((s, k) => ({ ...s, position: k }));
  [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  return sorted.map((s, k) => ({ ...s, position: k }));
}

/** Routinen für heute in sinnvoller Reihenfolge: morgens, sonstige, abends */
export function todaysRoutines(list: Routine[], date: string): Routine[] {
  const order: Record<RoutineKind, number> = { morgen: 0, sonstige: 1, abend: 2 };
  return list
    .filter((r) => !r.archived && isRoutineDay(r, date))
    .sort((a, b) => order[a.kind] - order[b.kind] || a.position - b.position);
}
