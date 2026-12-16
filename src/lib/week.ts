// Wochenüberblick (Mo–So): verbindet Kalender, feste Trainingstage, erledigte
// Workouts/Aktivitäten und das selbst gesetzte Wochenziel. Reine Berechnung,
// nichts wird zusätzlich gespeichert. Tagesgrenze ist Europe/Berlin.
import { addDaysB, isoWeekday, mondayOf } from './habits';
import { berlinDateOf } from './rings';

export interface WeekEvent {
  event_date: string;
  kind: string;
  title: string | null;
}
export interface WeekWorkout {
  id: string;
  finished_at: string | null;
  plan_name: string | null;
}
export interface WeekActivity {
  activity_date: string;
  duration_min: number;
  type?: string | null;
  workout_id?: string | null;
}

/** erledigt · geplant (heute oder später) · offen (geplant, aber nicht gemacht) · ruhetag · frei */
export type WeekState = 'erledigt' | 'geplant' | 'offen' | 'ruhetag' | 'frei';

export interface WeekDayPlan {
  date: string;
  weekday: number;
  today: boolean;
  state: WeekState;
  planned: string[];
  done: string[];
  /** Termine und gemeinsame Aktivitäten (zählen nicht als Training) */
  other: string[];
}

export interface WeekOverviewData {
  days: WeekDayPlan[];
  doneDays: number;
  /** Trainingstage pro Woche aus dem Profil; null = nicht festgelegt */
  goal: number | null;
  reached: boolean;
  /** Gibt es in dieser Woche überhaupt etwas Geplantes oder Erledigtes? */
  empty: boolean;
  next: { date: string; title: string } | null;
}

export function weekOverview(
  today: string,
  src: { events: WeekEvent[]; workouts: WeekWorkout[]; activities: WeekActivity[]; weekdays?: number[] | null; daysPerWeek?: number | null },
): WeekOverviewData {
  const monday = mondayOf(today);
  const sunday = addDaysB(monday, 6);
  const inWeek = (d: string) => d >= monday && d <= sunday;
  // Wie beim Training-Ring: Ein Plan im Kalender hat Vorrang vor den festen Wochentagen
  const calendar = src.events.some((e) => e.kind === 'training' && inWeek(e.event_date));
  const weekdays = calendar ? [] : src.weekdays ?? [];
  const finished = new Set(src.workouts.filter((w) => w.finished_at).map((w) => w.id));

  const days = Array.from({ length: 7 }, (_, i): WeekDayPlan => {
    const date = addDaysB(monday, i);
    const weekday = isoWeekday(date);
    const ev = src.events.filter((e) => e.event_date === date);
    const planned = ev.filter((e) => e.kind === 'training').map((e) => e.title || 'Training');
    if (!planned.length && weekdays.includes(weekday) && !ev.some((e) => e.kind === 'ruhetag')) planned.push('Training');
    const done = [
      ...src.workouts.filter((w) => w.finished_at && berlinDateOf(w.finished_at) === date).map((w) => w.plan_name || 'Workout'),
      // Aktivitäten aus Workouts stehen schon als Workout da
      ...src.activities.filter((a) => a.activity_date === date && !(a.workout_id && finished.has(a.workout_id))).map((a) => `${a.type || 'Aktivität'}, ${a.duration_min}\u00a0min`),
    ];
    const other = ev.filter((e) => e.kind !== 'training' && e.kind !== 'ruhetag').map((e) => e.title || 'Termin');
    const state: WeekState = done.length ? 'erledigt' : planned.length ? (date < today ? 'offen' : 'geplant') : ev.some((e) => e.kind === 'ruhetag') ? 'ruhetag' : 'frei';
    return { date, weekday, today: date === today, state, planned, done, other };
  });

  const doneDays = days.filter((d) => d.done.length).length;
  const goal = src.daysPerWeek && src.daysPerWeek > 0 ? src.daysPerWeek : null;
  const next = days.find((d) => d.state === 'geplant');
  return {
    days,
    doneDays,
    goal,
    reached: goal !== null && doneDays >= goal,
    empty: days.every((d) => d.state === 'frei' && !d.other.length),
    next: next ? { date: next.date, title: next.planned[0] } : null,
  };
}

export const WEEK_STATE_TEXT: Record<WeekState, string> = {
  erledigt: 'erledigt',
  geplant: 'geplant',
  offen: 'geplant, nicht gemacht',
  ruhetag: 'Ruhetag',
  frei: 'nichts geplant',
};
