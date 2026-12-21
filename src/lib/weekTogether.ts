// Gemeinsamer Wochenrückblick (Wir): reine Logik, getestet in weekTogether.test.ts.
// Rechnet aus Aktivitäten beider Personen und – falls vorhanden – den
// Tageszahlen (Schritte, Wasser, Gewohnheiten). Nichts wird gespeichert.
import { addDaysB, isoWeekday, mondayOf } from './habits';
import { isRun } from './running';
import { WALK_TYPE, type DailyMetric } from './together';

export interface WeekAct {
  id: string;
  user_id: string;
  type: string;
  activity_date: string;
  duration_min: number;
  distance_km: number | string | null;
  shared_event_id?: string | null;
}

export interface PersonWeek {
  trainings: number;
  minutes: number;
  runKm: number;
  /** Ø Schritte an Tagen mit Schritten (null = keine Daten) */
  stepsAvg: number | null;
  stepGoalDays: number;
  waterGoalDays: number;
  /** Gewohnheiten in % (null = nichts geplant) */
  habitsPct: number | null;
}

export interface WeekTogether {
  monday: string;
  sunday: string;
  until: string;
  partial: boolean;
  me: PersonWeek;
  partner: PersonWeek;
  /** Einheiten, die ihr zusammen gemacht habt (gemeinsame Termine) */
  shared: number;
  totalMinutes: number;
  totalTrainings: number;
  totalKm: number;
  /** Tage, an denen beide ihr Trinkziel erreicht haben */
  bothWaterDays: number;
  /** Aktive Minuten beider zusammen in der Vorwoche (gleich viele Tage) */
  prevMinutes: number;
  highlights: string[];
  hasData: boolean;
  hasMetrics: boolean;
}

const num = (v: number | string | null | undefined) => (v === null || v === undefined ? 0 : Number(v) || 0);
const round1 = (n: number) => Math.round(n * 10) / 10;
const fmtInt = (n: number) => Math.round(n).toLocaleString('de-DE');
const fmt1 = (n: number) => round1(n).toLocaleString('de-DE', { maximumFractionDigits: 1 });

export function formatMin(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}\u00a0min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}\u00a0h ${r}\u00a0min` : `${h}\u00a0h`;
}

/** Welche Woche zeigt der Rückblick zuerst? Sonntags die laufende, sonst die letzte. */
export function defaultReviewWeek(today: string): 'diese' | 'letzte' {
  return isoWeekday(today) === 7 ? 'diese' : 'letzte';
}

export const reviewMonday = (today: string, which: 'diese' | 'letzte') => (which === 'diese' ? mondayOf(today) : addDaysB(mondayOf(today), -7));

const inRange = (d: string, from: string, to: string) => d >= from && d <= to;
const isTraining = (a: WeekAct) => a.type !== WALK_TYPE;

function person(acts: WeekAct[], rows: DailyMetric[]): PersonWeek {
  const withSteps = rows.filter((r) => num(r.steps) > 0);
  let planned = 0;
  let done = 0;
  const weekly = { done: 0, times: 0 };
  for (const r of rows) {
    planned += num(r.habits_planned);
    done += Math.min(num(r.habits_done), num(r.habits_planned));
    weekly.done += num(r.weekly_done);
    weekly.times = Math.max(weekly.times, num(r.weekly_times));
  }
  planned += weekly.times;
  done += Math.min(weekly.done, weekly.times);
  return {
    trainings: acts.filter(isTraining).length,
    minutes: acts.reduce((s, a) => s + num(a.duration_min), 0),
    runKm: round1(acts.filter(isRun).reduce((s, a) => s + num(a.distance_km), 0)),
    stepsAvg: withSteps.length ? Math.round(withSteps.reduce((s, r) => s + num(r.steps), 0) / withSteps.length) : null,
    stepGoalDays: withSteps.filter((r) => num(r.steps) >= num(r.steps_goal)).length,
    waterGoalDays: rows.filter((r) => num(r.water_ml) > 0 && num(r.water_ml) >= num(r.water_goal)).length,
    habitsPct: planned ? Math.round((done / planned) * 100) : null,
  };
}

export interface WeekInput {
  me: string;
  partner: string;
  meName: string;
  partnerName: string;
  activities: WeekAct[];
  /** Tageszahlen beider (leer, wenn Migration 009 fehlt) */
  metrics: DailyMetric[];
  monday: string;
  today: string;
}

export function weekTogether(i: WeekInput): WeekTogether {
  const sunday = addDaysB(i.monday, 6);
  const until = sunday < i.today ? sunday : i.today;
  const days = Math.max(0, Math.round((Date.parse(until) - Date.parse(i.monday)) / 86400000)) + 1;
  const acts = i.activities.filter((a) => inRange(a.activity_date, i.monday, until));
  const mineActs = acts.filter((a) => a.user_id === i.me);
  const theirActs = acts.filter((a) => a.user_id === i.partner);
  const rows = i.metrics.filter((m) => inRange(m.day, i.monday, until));
  const myRows = rows.filter((m) => m.user_id === i.me);
  const theirRows = rows.filter((m) => m.user_id === i.partner);
  const me = person(mineActs, myRows);
  const partner = person(theirActs, theirRows);

  // Gemeinsame Einheiten: Termin-ID, bei der beide eine Aktivität haben
  const byEvent = new Map<string, Set<string>>();
  for (const a of acts) if (a.shared_event_id) byEvent.set(a.shared_event_id, (byEvent.get(a.shared_event_id) ?? new Set()).add(a.user_id));
  const shared = [...byEvent.values()].filter((s) => s.size >= 2).length;

  const waterOk = (r: DailyMetric) => num(r.water_ml) > 0 && num(r.water_ml) >= num(r.water_goal);
  const myWater = new Set(myRows.filter(waterOk).map((r) => r.day));
  const bothWaterDays = theirRows.filter((r) => waterOk(r) && myWater.has(r.day)).length;

  const prevFrom = addDaysB(i.monday, -7);
  const prevTo = addDaysB(prevFrom, days - 1);
  const prevMinutes = i.activities.filter((a) => inRange(a.activity_date, prevFrom, prevTo)).reduce((s, a) => s + num(a.duration_min), 0);

  const totalMinutes = me.minutes + partner.minutes;
  const totalTrainings = me.trainings + partner.trainings;
  const totalKm = round1(me.runKm + partner.runKm);
  const name = (u: string) => (u === i.me ? i.meName : i.partnerName);

  const highlights: string[] = [];
  if (shared > 0) highlights.push(`${shared} ${shared === 1 ? 'Einheit' : 'Einheiten'} zusammen gemacht`);
  if (totalMinutes > 0 && prevMinutes > 0 && totalMinutes > prevMinutes)
    highlights.push(`${formatMin(totalMinutes - prevMinutes)} mehr Bewegung als in der Woche davor`);
  if (bothWaterDays > 0) highlights.push(`An ${bothWaterDays} ${bothWaterDays === 1 ? 'Tag' : 'Tagen'} habt ihr beide euer Trinkziel geschafft`);
  const bestSteps = rows.reduce<DailyMetric | null>((b, r) => (num(r.steps) > num(b?.steps) ? r : b), null);
  if (bestSteps && num(bestSteps.steps) >= num(bestSteps.steps_goal))
    highlights.push(`Bester Schritte-Tag: ${name(bestSteps.user_id)} mit ${fmtInt(num(bestSteps.steps))} Schritten`);
  const longest = [...acts].sort((a, b) => num(b.duration_min) - num(a.duration_min))[0];
  if (longest && num(longest.duration_min) >= 30)
    highlights.push(`Längste Einheit: ${name(longest.user_id)}, ${longest.type} (${formatMin(num(longest.duration_min))})`);
  if (totalKm > 0) highlights.push(`Zusammen ${fmt1(totalKm)}\u00a0km gelaufen`);

  return {
    monday: i.monday,
    sunday,
    until,
    partial: sunday > i.today,
    me,
    partner,
    shared,
    totalMinutes,
    totalTrainings,
    totalKm,
    bothWaterDays,
    prevMinutes,
    highlights: highlights.slice(0, 4),
    hasData: acts.length > 0 || rows.some((r) => num(r.steps) > 0 || num(r.water_ml) > 0 || num(r.habits_planned) > 0),
    hasMetrics: rows.length > 0,
  };
}

/** Kurzer Satz über der Karte */
export function weekHeadline(w: WeekTogether): string {
  if (!w.hasData) return w.partial ? 'Die Woche hat gerade erst angefangen.' : 'In dieser Woche wurde nichts eingetragen.';
  if (w.totalTrainings === 0) return `Zusammen ${formatMin(w.totalMinutes)} aktiv.`;
  return `Zusammen ${w.totalTrainings} ${w.totalTrainings === 1 ? 'Training' : 'Trainings'} und ${formatMin(w.totalMinutes)} aktiv.`;
}

export { fmt1 as formatKmShort, fmtInt as formatSteps };
