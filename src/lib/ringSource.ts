// Baut aus den geladenen Daten die Eingabe für die Ring-Berechnung.
import type { HealthData } from './useHealth';
import type { StepContext } from './routines';
import type { Profile } from './types';
import { hasAnyValue } from './checkins';
import { proteinByDay, sumByDay, trainingByDay, type RingSource } from './rings';
import { resolvePrefs } from './prefs';
import type { PartnerRaw, RingRaw } from './useRingData';

export function ownSource(profile: Profile, health: HealthData, ctx: StepContext, supplementSet: Set<string>, raw: RingRaw): RingSource {
  const t = trainingByDay(raw.activities, raw.workouts);
  return {
    stepsByDay: new Map(health.stepsDays.map((s) => [s.day, s.steps])),
    stepsGoal: profile.steps_goal,
    waterByDay: sumByDay(health.water, (w) => w.date, (w) => w.amount_ml),
    waterGoal: profile.water_goal_ml,
    proteinByDay: proteinByDay(raw.meals, raw.protein),
    proteinGoal: profile.protein_goal,
    weightKg: raw.weightKg,
    minutesByDay: t.minutes,
    activeGoal: resolvePrefs(profile.dashboard_layout).activeMin,
    workoutDays: t.workoutDays,
    activeDays: t.activeDays,
    events: raw.events,
    trainingDaysPerWeek: profile.training_days_per_week,
    trainingWeekdays: profile.training_weekdays,
    habits: health.habits,
    habitLogs: health.habitLogs,
    routines: health.routines,
    routineSteps: health.steps,
    ctx,
    checkinDays: new Set(health.checkins.filter((c) => hasAnyValue(c)).map((c) => c.date)),
    supplements: health.supplements,
    supplementSet,
  };
}

/** Partner: Schritte, Wasser, Gewohnheiten und aktive Tage aus daily_metrics, Rest aus lesbaren Tabellen */
export function partnerSource(partner: Profile, p: PartnerRaw, protein: Map<string, number | null>): RingSource {
  const t = trainingByDay(p.activities, p.workouts);
  for (const m of p.metrics) if (m.active) t.activeDays.add(m.day);
  const today = [...p.metrics].sort((a, b) => a.day.localeCompare(b.day)).pop();
  return {
    stepsByDay: new Map(p.metrics.map((m) => [m.day, m.steps])),
    stepsGoal: today?.steps_goal ?? partner.steps_goal,
    waterByDay: new Map(p.metrics.map((m) => [m.day, m.water_ml])),
    waterGoal: today?.water_goal ?? partner.water_goal_ml,
    proteinByDay: proteinByDay(p.meals, protein),
    proteinGoal: partner.protein_goal,
    minutesByDay: t.minutes,
    activeGoal: resolvePrefs(partner.dashboard_layout).activeMin,
    workoutDays: t.workoutDays,
    activeDays: t.activeDays,
    events: p.events,
    trainingDaysPerWeek: partner.training_days_per_week,
    trainingWeekdays: partner.training_weekdays,
    habits: [],
    habitLogs: [],
    habitTotals: new Map(p.metrics.map((m) => [m.day, { planned: m.habits_planned, done: m.habits_done }])),
  };
}
