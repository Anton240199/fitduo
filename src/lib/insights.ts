// Phase 7 – Auswertungen: reine Logik (ohne Supabase), getestet in phase7.test.ts.
// Alles wird beim Öffnen aus den vorhandenen Daten berechnet, nichts gespeichert.
// Datumswerte sind Berliner Kalendertage (YYYY-MM-DD).
import { addDaysB, daysBetween, isoWeekday, mondayOf, type Habit, type HabitLog } from './habits';
import { dayStreak } from './streaks';
import { addToBests, bestsOf, berlinDateOf, e1rm, isWorking, newPRs, type Bests, type PrKind, type WorkoutLike } from './strength';
import { isRun } from './running';
import { activeSteps, isRoutineDay, routineProgress, type Routine, type RoutineStep, type StepContext } from './routines';
import { WALK_TYPE, goalStatus, sourceTotals, type DailyMetric, type GoalSource } from './together';
import type { Checkin } from './checkins';
import { plural } from './text';

// ---------- Datensatz ----------

export interface ActLite {
  id: string;
  user_id: string;
  type: string;
  activity_date: string;
  duration_min: number;
  distance_km: number | string | null;
  shared_event_id?: string | null;
}

export interface GoalLite {
  id: string;
  title: string;
  source: GoalSource;
  target: number | string;
  start_date: string;
  end_date: string;
  status: string;
  completed_at: string | null;
}

export interface ChallengeLite {
  id: string;
  user_id: string;
  opponent: string | null;
  mode: string;
  title: string;
  status: string;
  ended_at: string | null;
  result: { winner?: string | null; reached?: boolean } | null;
}

export interface Dataset {
  me: string;
  partner: string | null;
  today: string;
  /** Tageszahlen beider Personen (aus daily_metrics) */
  metrics: DailyMetric[];
  /** Aktivitäten beider Personen */
  activities: ActLite[];
  /** Eigene abgeschlossene Workouts mit Sätzen (auch vor dem Zeitraum – für Rekorde) */
  workouts: WorkoutLike[];
  checkins: Checkin[];
  /** Tage mit geplantem Training im Kalender (eigene) */
  plannedTrainings: string[];
  /** Ziel aus dem Profil: Trainings pro Woche */
  trainingGoal: number | null;
  habits: Habit[];
  habitLogs: HabitLog[];
  routines: Routine[];
  routineSteps: RoutineStep[];
  ctx: StepContext;
  goals: GoalLite[];
  challenges: ChallengeLite[];
}

// ---------- kleine Helfer ----------

const num = (v: number | string | null | undefined) => (v === null || v === undefined ? 0 : Number(v) || 0);
const round1 = (n: number) => Math.round(n * 10) / 10;
export const fmtInt = (n: number) => Math.round(n).toLocaleString('de-DE');
export const fmt1 = (n: number) => round1(n).toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
const minDate = (a: string, b: string) => (a < b ? a : b);
const maxDate = (a: string, b: string) => (a > b ? a : b);

/** ISO-Kalenderwoche (Woche mit dem Donnerstag gehört zu dessen Jahr) */
export function isoWeekNo(date: string): number {
  const thu = addDaysB(mondayOf(date), 3);
  const jan1 = `${thu.slice(0, 4)}-01-01`;
  return Math.floor(daysBetween(jan1, thu) / 7) + 1;
}

export function formatMinutes(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}\u00a0min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}\u00a0h ${r}\u00a0min` : `${h}\u00a0h`;
}

const isTraining = (a: ActLite) => a.type !== WALK_TYPE;

export function metricsOf(ds: Dataset, user: string, from: string, to: string): DailyMetric[] {
  return ds.metrics.filter((m) => m.user_id === user && m.day >= from && m.day <= to);
}

export function activitiesOf(ds: Dataset, users: string[], from: string, to: string): ActLite[] {
  return ds.activities.filter((a) => users.includes(a.user_id) && a.activity_date >= from && a.activity_date <= to);
}

/** Aktivitäten zählen; Einträge aus demselben gemeinsamen Termin nur einmal */
export function uniqueCount(list: ActLite[]): number {
  const keys = new Set(list.map((a) => (a.shared_event_id ? `e:${a.shared_event_id}` : `a:${a.id}`)));
  return keys.size;
}

/** Kilometer aller Läufe; gemeinsame Termine einmal */
export function runKmOf(list: ActLite[]): number {
  const groups = new Map<string, number>();
  for (const a of list) {
    if (!isRun(a)) continue;
    const k = a.shared_event_id ? `e:${a.shared_event_id}` : `a:${a.id}`;
    groups.set(k, Math.max(groups.get(k) ?? 0, num(a.distance_km)));
  }
  let s = 0;
  for (const v of groups.values()) s += v;
  return round1(s);
}

// ---------- Schritte, Wasser, Gewohnheiten ----------

export interface StepsSummary {
  total: number;
  /** Tage mit eingetragenen Schritten */
  days: number;
  avg: number | null;
  goalDays: number;
  goal: number;
  best: { day: string; steps: number } | null;
}

export function stepsSummary(rows: DailyMetric[]): StepsSummary {
  const withData = rows.filter((r) => num(r.steps) > 0);
  const total = withData.reduce((s, r) => s + num(r.steps), 0);
  const best = withData.reduce<{ day: string; steps: number } | null>((b, r) => (!b || num(r.steps) > b.steps ? { day: r.day, steps: num(r.steps) } : b), null);
  return {
    total,
    days: withData.length,
    avg: withData.length ? Math.round(total / withData.length) : null,
    goalDays: withData.filter((r) => num(r.steps) >= num(r.steps_goal)).length,
    goal: num(rows[rows.length - 1]?.steps_goal) || 8000,
    best,
  };
}

export function waterSummary(rows: DailyMetric[]) {
  const withData = rows.filter((r) => num(r.water_ml) > 0);
  return {
    days: withData.length,
    goalDays: withData.filter((r) => num(r.water_ml) >= num(r.water_goal)).length,
    goal: num(rows[rows.length - 1]?.water_goal) || 2000,
    avg: withData.length ? Math.round(withData.reduce((s, r) => s + num(r.water_ml), 0) / withData.length) : null,
  };
}

/**
 * Gewohnheitsquote im Zeitraum: Tages-Gewohnheiten pro geplantem Tag,
 * Wochenziele mit ihrem Zielwert (Erledigungen darüber zählen nicht extra).
 */
export function habitQuota(rows: DailyMetric[]): { done: number; planned: number; pct: number | null } {
  let planned = 0;
  let done = 0;
  const weeks = new Map<string, { done: number; times: number }>();
  for (const r of rows) {
    planned += num(r.habits_planned);
    done += Math.min(num(r.habits_done), num(r.habits_planned));
    const mon = mondayOf(r.day);
    const w = weeks.get(mon) ?? { done: 0, times: 0 };
    w.done += num(r.weekly_done);
    w.times = Math.max(w.times, num(r.weekly_times));
    weeks.set(mon, w);
  }
  for (const w of weeks.values()) {
    planned += w.times;
    done += Math.min(w.done, w.times);
  }
  return { done, planned, pct: planned ? Math.round((done / planned) * 100) : null };
}

/** Quote einer Gewohnheit (nur Tages-Rhythmus) zwischen from und to */
export function habitRate(h: Habit, logs: HabitLog[], from: string, to: string) {
  if (h.schedule.kind !== 'days') return { done: 0, planned: 0 };
  const days = h.schedule.days;
  const doneSet = new Set(logs.filter((l) => l.habit_id === h.id && l.done).map((l) => l.date));
  let planned = 0;
  let done = 0;
  for (let d = maxDate(from, h.start_date); d <= to; d = addDaysB(d, 1)) {
    if (!days.includes(isoWeekday(d))) continue;
    planned++;
    if (doneSet.has(d)) done++;
  }
  return { done, planned };
}

/** Längste Serie einer Tages-Gewohnheit innerhalb [from, to] */
export function habitLongestIn(h: Habit, logs: HabitLog[], from: string, to: string): number {
  if (h.schedule.kind !== 'days') return 0;
  const days = h.schedule.days;
  const doneSet = new Set(logs.filter((l) => l.habit_id === h.id && l.done).map((l) => l.date));
  return dayStreak({
    start: maxDate(from, h.start_date),
    today: to,
    planned: (d) => days.includes(isoWeekday(d)),
    done: (d) => doneSet.has(d),
  }).longest;
}

/** Routinen: komplette Tage / geplante Tage (nur Tage mit Schritten) */
export function routineDays(ds: Dataset, from: string, to: string) {
  const per = ds.routines
    .filter((r) => !r.archived)
    .map((r) => {
      let planned = 0;
      let done = 0;
      for (let d = maxDate(from, r.start_date); d <= to; d = addDaysB(d, 1)) {
        if (!isRoutineDay(r, d) || !activeSteps(ds.routineSteps, r.id, d).length) continue;
        planned++;
        if (routineProgress(r, ds.routineSteps, d, ds.ctx).complete) done++;
      }
      return { routine: r, planned, done };
    })
    .filter((x) => x.planned > 0);
  const planned = per.reduce((s, x) => s + x.planned, 0);
  const done = per.reduce((s, x) => s + x.done, 0);
  return { per, planned, done, pct: planned ? Math.round((done / planned) * 100) : null };
}

// ---------- Rekorde ----------

export interface PrEvent {
  date: string;
  exercise: string;
  kinds: PrKind[];
  weight: number | null;
  reps: number;
}

/**
 * Neue Rekorde mit Datum in [from, to]. Die Workouts davor bilden die
 * Bestwerte (beim ersten Mal einer Übung gibt es keinen Rekord). Pro Übung
 * und Workout ein Eintrag mit dem besten Satz.
 */
export function prsInRange(workouts: WorkoutLike[], from: string, to: string): PrEvent[] {
  const sorted = workouts.filter((w) => w.finished_at).sort((a, b) => a.started_at.localeCompare(b.started_at));
  const bests = new Map<string, Bests>();
  const out: PrEvent[] = [];
  for (const w of sorted) {
    const date = berlinDateOf(w.started_at);
    if (date > to) break;
    const found = new Map<string, PrEvent>();
    for (const s of w.sets ?? []) {
      if (!isWorking(s)) continue;
      const prev = bests.get(s.exercise_name) ?? bestsOf([]);
      const kinds = date >= from ? newPRs(prev, s) : [];
      if (kinds.length) {
        const e = found.get(s.exercise_name);
        const better = !e || (s.weight ?? 0) * s.reps > (e.weight ?? 0) * e.reps;
        const merged = [...new Set([...(e?.kinds ?? []), ...kinds])];
        found.set(s.exercise_name, better ? { date, exercise: s.exercise_name, kinds: merged, weight: s.weight, reps: s.reps } : { ...e!, kinds: merged });
      }
      bests.set(s.exercise_name, addToBests(prev, s));
    }
    out.push(...found.values());
  }
  return out;
}

export const prText = (p: PrEvent) => (p.weight ? `${p.exercise}: ${fmt1(p.weight)}\u00a0kg × ${p.reps}` : `${p.exercise}: ${p.reps}\u00a0Wdh.`);

/** Übung mit dem besten geschätzten 1RM im Zeitraum (+ Zuwachs zur Zeit davor) */
export function strongestExercise(workouts: WorkoutLike[], from: string, to: string) {
  const inRange = new Map<string, number>();
  const before = new Map<string, number>();
  for (const w of workouts) {
    if (!w.finished_at) continue;
    const date = berlinDateOf(w.started_at);
    if (date > to) continue;
    for (const s of w.sets ?? []) {
      if (!isWorking(s)) continue;
      const est = e1rm(s.weight, s.reps);
      if (est === null) continue;
      const m = date >= from ? inRange : before;
      m.set(s.exercise_name, Math.max(m.get(s.exercise_name) ?? 0, est));
    }
  }
  let best: { exercise: string; e1rm: number; gain: number | null } | null = null;
  for (const [exercise, v] of inRange) {
    if (!best || v > best.e1rm) {
      const b = before.get(exercise);
      best = { exercise, e1rm: v, gain: b ? round1(v - b) : null };
    }
  }
  return best;
}

// ---------- Smart Insights ----------

export type RuleId =
  | 'neue-rekorde'
  | 'comeback'
  | 'training-konstanz'
  | 'schritte-trend'
  | 'ziel-im-plan'
  | 'challenge-geschafft'
  | 'gewohnheit-top'
  | 'lauf-monat'
  | 'schrittziel-tage'
  | 'routine-stabil'
  | 'trinkziel-serie'
  | 'schlaf-energie'
  | 'bewegung-stimmung';

export interface Insight {
  /** eindeutig pro Regel und Zeitraum – zum Ausblenden */
  key: string;
  rule: RuleId;
  emoji: string;
  title: string;
  text: string;
  /** Relevanz, höher = wichtiger */
  score: number;
}

interface Rule {
  id: RuleId;
  /** Mindestdatenmenge, in Worten (für Doku und Tests) */
  needs: string;
  run: (ds: Dataset) => Insight | null;
}

/** Zeitfenster: die 7 abgeschlossenen Tage bis gestern und die 7 davor */
const windows = (today: string) => ({ a: [addDaysB(today, -7), addDaysB(today, -1)] as const, b: [addDaysB(today, -14), addDaysB(today, -8)] as const });

function avgBy<T>(list: T[], v: (x: T) => number) {
  return list.length ? list.reduce((s, x) => s + v(x), 0) / list.length : 0;
}

/** Vergleich zweier Gruppen von Check-in-Werten (nur mit genug Einträgen pro Gruppe) */
function groupDiff(a: number[], b: number[], minEach = 5, minDiff = 0.5) {
  if (a.length < minEach || b.length < minEach) return null;
  const ma = round1(avgBy(a, (x) => x));
  const mb = round1(avgBy(b, (x) => x));
  return ma - mb >= minDiff ? { ma, mb, n: a.length + b.length } : null;
}

export const RULES: Rule[] = [
  {
    id: 'neue-rekorde',
    needs: 'mind. 1 Rekord in den letzten 7 Tagen (Rekord erst ab dem zweiten Mal einer Übung)',
    run: (ds) => {
      const prs = prsInRange(ds.workouts, addDaysB(ds.today, -6), ds.today);
      if (!prs.length) return null;
      const top = [...prs].sort((a, b) => (b.weight ?? 0) * b.reps - (a.weight ?? 0) * a.reps)[0];
      return {
        key: `neue-rekorde:${prs.map((p) => p.date).sort().pop()}`,
        rule: 'neue-rekorde',
        emoji: '🏆',
        title: prs.length === 1 ? 'Neuer Rekord' : `${prs.length} neue Rekorde`,
        text: `In den letzten 7 Tagen${prs.length > 1 ? ', z. B.' : ':'} ${prText(top)}.`,
        score: 90,
      };
    },
  },
  {
    id: 'comeback',
    needs: 'mind. 3 Aktivitäten insgesamt, letzte heute/gestern, davor ≥ 10 Tage Pause',
    run: (ds) => {
      const own = ds.activities.filter((a) => a.user_id === ds.me).map((a) => a.activity_date).sort();
      const days = [...new Set(own)];
      if (own.length < 3 || days.length < 2) return null;
      const last = days[days.length - 1];
      const prev = days[days.length - 2];
      const gap = daysBetween(prev, last);
      if (last < addDaysB(ds.today, -1) || gap < 10) return null;
      return {
        key: `comeback:${last}`,
        rule: 'comeback',
        emoji: '🌱',
        title: 'Schön, dass du wieder dabei bist',
        text: `Deine erste Einheit nach ${gap - 1} Tagen Pause – jeder Neustart zählt.`,
        score: 75,
      };
    },
  },
  {
    id: 'training-konstanz',
    needs: 'Trainingsziel im Profil und mind. 2 abgeschlossene Wochen in Folge erreicht',
    run: (ds) => {
      const goal = ds.trainingGoal;
      if (!goal || goal < 1) return null;
      const thisMon = mondayOf(ds.today);
      let weeks = 0;
      for (let mon = addDaysB(thisMon, -7); weeks < 52; mon = addDaysB(mon, -7)) {
        const n = uniqueCount(activitiesOf(ds, [ds.me], mon, addDaysB(mon, 6)).filter(isTraining));
        if (n >= goal) weeks++;
        else break;
      }
      if (weeks < 2) return null;
      return {
        key: `training-konstanz:${thisMon}`,
        rule: 'training-konstanz',
        emoji: '💪',
        title: `${weeks} Wochen in Folge im Plan`,
        text: `${weeks} Wochen hintereinander hast du dein Ziel von ${goal} ${goal === 1 ? 'Training' : 'Trainings'} pro Woche erreicht.`,
        score: 70 + Math.min(10, weeks),
      };
    },
  },
  {
    id: 'schritte-trend',
    needs: 'je mind. 5 Tage mit Schritten in den letzten 7 und den 7 Tagen davor; +10\u00a0% und +500 Schritte',
    run: (ds) => {
      const { a, b } = windows(ds.today);
      const ra = metricsOf(ds, ds.me, a[0], a[1]).filter((r) => num(r.steps) > 0);
      const rb = metricsOf(ds, ds.me, b[0], b[1]).filter((r) => num(r.steps) > 0);
      if (ra.length < 5 || rb.length < 5) return null;
      const ma = avgBy(ra, (r) => num(r.steps));
      const mb = avgBy(rb, (r) => num(r.steps));
      if (ma < mb * 1.1 || ma - mb < 500) return null;
      const pct = Math.round((ma / mb - 1) * 100);
      return {
        key: `schritte-trend:${a[1]}`,
        rule: 'schritte-trend',
        emoji: '👟',
        title: 'Mehr Schritte',
        text: `Ø ${fmtInt(ma)} Schritte pro Tag in den letzten 7 Tagen – ${pct}\u00a0% mehr als in den 7 Tagen davor (Ø ${fmtInt(mb)}).`,
        score: 60 + Math.min(20, pct / 2),
      };
    },
  },
  {
    id: 'ziel-im-plan',
    needs: 'laufendes gemeinsames Ziel, ≥ 20\u00a0% der Zeit vergangen, Fortschritt ≥ 5 Punkte vor der Zeit',
    run: (ds) => {
      if (!ds.partner) return null;
      const users = [ds.me, ds.partner];
      let best: Insight | null = null;
      for (const g of ds.goals) {
        if (g.status !== 'aktiv' || g.source === 'gerichte' || g.start_date > ds.today || g.end_date < ds.today) continue;
        const t = sourceTotals(g.source, { activities: ds.activities, meals: [], metrics: ds.metrics }, users, g.start_date, ds.today);
        const st = goalStatus(t.total, num(g.target), g.start_date, g.end_date, ds.today);
        if (st.reached || st.timePct < 20 || st.pct < st.timePct + 5) continue;
        const ins: Insight = {
          key: `ziel-im-plan:${g.id}:${mondayOf(ds.today)}`,
          rule: 'ziel-im-plan',
          emoji: '🎯',
          title: 'Ihr liegt vor dem Plan',
          text: `„${g.title}“: ${fmt1(st.pct)}\u00a0% geschafft, dabei sind erst ${st.timePct}\u00a0% der Zeit um.`,
          score: 62,
        };
        if (!best) best = ins;
      }
      return best;
    },
  },
  {
    id: 'challenge-geschafft',
    needs: 'Challenge in den letzten 7 Tagen beendet und gewonnen bzw. Ziel erreicht',
    run: (ds) => {
      const since = addDaysB(ds.today, -6);
      const c = ds.challenges.find((x) => {
        if (x.status !== 'beendet' || !x.ended_at) return false;
        const end = berlinDateOf(x.ended_at);
        if (end < since) return false;
        const mine = x.user_id === ds.me || x.opponent === ds.me;
        return mine && (x.result?.reached === true || x.result?.winner === ds.me);
      });
      if (!c) return null;
      return {
        key: `challenge-geschafft:${c.id}`,
        rule: 'challenge-geschafft',
        emoji: '🥇',
        title: 'Challenge geschafft',
        text: c.result?.winner === ds.me ? `Du hast „${c.title}“ gewonnen.` : `„${c.title}“ ist erreicht – stark durchgezogen.`,
        score: 72,
      };
    },
  },
  {
    id: 'gewohnheit-top',
    needs: 'Tages-Gewohnheit mit mind. 10 geplanten Tagen in den letzten 28 Tagen und ≥ 80\u00a0% erledigt',
    run: (ds) => {
      const to = addDaysB(ds.today, -1);
      const from = addDaysB(ds.today, -28);
      let best: { h: Habit; done: number; planned: number } | null = null;
      for (const h of ds.habits) {
        if (h.archived) continue;
        const r = habitRate(h, ds.habitLogs, from, to);
        if (r.planned < 10 || r.done / r.planned < 0.8) continue;
        if (!best || r.done / r.planned > best.done / best.planned) best = { h, ...r };
      }
      if (!best) return null;
      return {
        key: `gewohnheit-top:${best.h.id}:${mondayOf(ds.today)}`,
        rule: 'gewohnheit-top',
        emoji: best.h.emoji || '✅',
        title: 'Deine beständigste Gewohnheit',
        text: `${best.h.name}: an ${best.done} von ${best.planned} geplanten Tagen der letzten 4 Wochen geschafft.`,
        score: 55 + Math.round(((best.done / best.planned) - 0.8) * 50),
      };
    },
  },
  {
    id: 'lauf-monat',
    needs: 'je mind. 2 Läufe seit Monatsbeginn und im gleichen Zeitraum des Vormonats; mehr km',
    run: (ds) => {
      const day = Number(ds.today.slice(8));
      const start = `${ds.today.slice(0, 7)}-01`;
      const prevStart = addDaysB(start, -1).slice(0, 7) + '-01';
      const prevEnd = minDate(addDaysB(prevStart, day - 1), addDaysB(start, -1));
      const now = activitiesOf(ds, [ds.me], start, ds.today).filter(isRun);
      const prev = activitiesOf(ds, [ds.me], prevStart, prevEnd).filter(isRun);
      if (now.length < 2 || prev.length < 2) return null;
      const a = runKmOf(now);
      const b = runKmOf(prev);
      if (a <= b) return null;
      return {
        key: `lauf-monat:${start}:${Math.floor(a)}`,
        rule: 'lauf-monat',
        emoji: '🏃',
        title: 'Mehr Kilometer als im Vormonat',
        text: `${fmt1(a)}\u00a0km gelaufen seit Monatsbeginn – ${fmt1(a - b)}\u00a0km mehr als im gleichen Zeitraum des Vormonats.`,
        score: 58,
      };
    },
  },
  {
    id: 'schrittziel-tage',
    needs: 'mind. 5 der letzten 7 Tage Schrittziel erreicht',
    run: (ds) => {
      const { a } = windows(ds.today);
      const s = stepsSummary(metricsOf(ds, ds.me, a[0], a[1]));
      if (s.goalDays < 5) return null;
      return {
        key: `schrittziel-tage:${a[1]}`,
        rule: 'schrittziel-tage',
        emoji: '✅',
        title: 'Schrittziel im Griff',
        text: `An ${s.goalDays} der letzten 7 Tage hast du dein Ziel von ${fmtInt(s.goal)} Schritten erreicht.`,
        score: 50 + s.goalDays,
      };
    },
  },
  {
    id: 'routine-stabil',
    needs: 'Routine mit mind. 5 geplanten Tagen in den letzten 14 Tagen und ≥ 80\u00a0% komplett',
    run: (ds) => {
      const r = routineDays(ds, addDaysB(ds.today, -14), addDaysB(ds.today, -1));
      const best = r.per.filter((x) => x.planned >= 5 && x.done / x.planned >= 0.8).sort((x, y) => y.done / y.planned - x.done / x.planned)[0];
      if (!best) return null;
      return {
        key: `routine-stabil:${best.routine.id}:${mondayOf(ds.today)}`,
        rule: 'routine-stabil',
        emoji: best.routine.emoji || '✨',
        title: 'Routine sitzt',
        text: `${best.routine.name}: an ${best.done} von ${best.planned} geplanten Tagen komplett (letzte 14 Tage).`,
        score: 52,
      };
    },
  },
  {
    id: 'trinkziel-serie',
    needs: 'Trinkziel mind. 3 Tage in Folge (bis gestern oder heute)',
    run: (ds) => {
      const rows = new Map(metricsOf(ds, ds.me, addDaysB(ds.today, -60), ds.today).map((r) => [r.day, r]));
      const ok = (d: string) => {
        const r = rows.get(d);
        return !!r && num(r.water_ml) > 0 && num(r.water_ml) >= num(r.water_goal);
      };
      let d = ok(ds.today) ? ds.today : addDaysB(ds.today, -1);
      let n = 0;
      while (ok(d) && n < 60) {
        n++;
        d = addDaysB(d, -1);
      }
      if (n < 3) return null;
      const goal = num(rows.get(ds.today)?.water_goal ?? rows.get(addDaysB(ds.today, -1))?.water_goal) || 2000;
      return {
        key: `trinkziel-serie:${addDaysB(d, 1)}`,
        rule: 'trinkziel-serie',
        emoji: '💧',
        title: `${n} Tage Trinkziel in Folge`,
        text: `Seit ${n} Tagen erreichst du jeden Tag dein Trinkziel von ${fmt1(goal / 1000)}\u00a0l.`,
        score: 45 + Math.min(15, n),
      };
    },
  },
  {
    id: 'schlaf-energie',
    needs: 'in den letzten 60 Tagen je mind. 5 Check-ins mit und ohne erholsamen Schlaf (4–5); Unterschied ≥ 0,5',
    run: (ds) => {
      const list = ds.checkins.filter((c) => c.date >= addDaysB(ds.today, -60) && c.sleep_quality != null && c.energy != null);
      const d = groupDiff(
        list.filter((c) => c.sleep_quality! >= 4).map((c) => c.energy!),
        list.filter((c) => c.sleep_quality! < 4).map((c) => c.energy!),
      );
      if (!d) return null;
      return {
        key: `schlaf-energie:${mondayOf(ds.today)}`,
        rule: 'schlaf-energie',
        emoji: '😴',
        title: 'Schlaf und Energie',
        text: `An Tagen mit erholsamem Schlaf lag deine Energie im Schnitt bei ${fmt1(d.ma)} statt ${fmt1(d.mb)} (${d.n} Check-ins, letzte 60 Tage). Ein Zusammenhang in deinen Daten – kein Beweis für eine Ursache.`,
        score: 40,
      };
    },
  },
  {
    id: 'bewegung-stimmung',
    needs: 'in den letzten 60 Tagen je mind. 5 Check-ins an Tagen mit und ohne Aktivität; Unterschied ≥ 0,5',
    run: (ds) => {
      const active = new Set(ds.activities.filter((a) => a.user_id === ds.me).map((a) => a.activity_date));
      const list = ds.checkins.filter((c) => c.date >= addDaysB(ds.today, -60) && c.date < ds.today && c.mood != null);
      const d = groupDiff(
        list.filter((c) => active.has(c.date)).map((c) => c.mood!),
        list.filter((c) => !active.has(c.date)).map((c) => c.mood!),
      );
      if (!d) return null;
      return {
        key: `bewegung-stimmung:${mondayOf(ds.today)}`,
        rule: 'bewegung-stimmung',
        emoji: '🙂',
        title: 'Bewegung und Stimmung',
        text: `An Tagen mit Aktivität lag deine Stimmung im Schnitt bei ${fmt1(d.ma)} statt ${fmt1(d.mb)} (${d.n} Check-ins, letzte 60 Tage). Ein Zusammenhang in deinen Daten – kein Beweis für eine Ursache.`,
        score: 38,
      };
    },
  },
];

/** Alle zutreffenden Insights, nach Relevanz sortiert, ausgeblendete entfernt, eine pro Regel */
export function insights(ds: Dataset, dismissed: Set<string> = new Set()): Insight[] {
  const out: Insight[] = [];
  for (const r of RULES) {
    const i = r.run(ds);
    if (i && !dismissed.has(i.key)) out.push(i);
  }
  return out.sort((a, b) => b.score - a.score);
}

// ---------- Wochenreport ----------

export interface Comparison {
  label: string;
  now: string;
  prev: string;
  /** positiv = mehr als in der Vorwoche */
  diff: number;
}

export interface WeekReport {
  monday: string;
  sunday: string;
  /** letzter ausgewerteter Tag (bei der laufenden Woche: heute) */
  until: string;
  partial: boolean;
  trainings: { done: number; planned: number | null; plannedFrom: 'kalender' | 'ziel' | null };
  minutes: number;
  runKm: number;
  runs: number;
  steps: StepsSummary;
  water: ReturnType<typeof waterSummary>;
  habits: ReturnType<typeof habitQuota>;
  routines: { done: number; planned: number; pct: number | null };
  prs: PrEvent[];
  checkin: { count: number; sleep: number | null; energy: number | null; mood: number | null; stress: number | null };
  goals: { title: string; pct: number; reached: boolean }[];
  positives: string[];
  potential: string | null;
  compare: Comparison[];
  highlight: string | null;
  hasData: boolean;
}

function avgField(list: Checkin[], k: 'sleep_quality' | 'energy' | 'mood' | 'stress') {
  const v = list.map((c) => c[k]).filter((x): x is number => x != null);
  return v.length ? round1(v.reduce((s, x) => s + x, 0) / v.length) : null;
}

function rawWeek(ds: Dataset, monday: string) {
  const sunday = addDaysB(monday, 6);
  const until = minDate(sunday, ds.today);
  const acts = activitiesOf(ds, [ds.me], monday, until);
  const rows = metricsOf(ds, ds.me, monday, until);
  return {
    sunday,
    until,
    acts,
    trainings: uniqueCount(acts.filter(isTraining)),
    minutes: acts.reduce((s, a) => s + num(a.duration_min), 0),
    runs: acts.filter(isRun).length,
    runKm: runKmOf(acts),
    steps: stepsSummary(rows),
    water: waterSummary(rows),
    habits: habitQuota(rows),
  };
}

export function weekReport(ds: Dataset, monday: string): WeekReport {
  const w = rawWeek(ds, monday);
  const { sunday, until } = w;
  const partial = sunday > ds.today;

  const kal = ds.plannedTrainings.filter((d) => d >= monday && d <= sunday).length;
  const planned = kal > 0 ? kal : ds.trainingGoal ?? null;
  const plannedFrom = kal > 0 ? 'kalender' : ds.trainingGoal ? 'ziel' : null;

  const routines = routineDays(ds, monday, until);
  const prs = prsInRange(ds.workouts, monday, until);
  const ci = ds.checkins.filter((c) => c.date >= monday && c.date <= until);
  const checkin = { count: ci.length, sleep: avgField(ci, 'sleep_quality'), energy: avgField(ci, 'energy'), mood: avgField(ci, 'mood'), stress: avgField(ci, 'stress') };

  const goals = ds.partner
    ? ds.goals
        .filter((g) => g.source !== 'gerichte' && g.start_date <= until && g.end_date >= monday && g.status !== 'abgebrochen')
        .map((g) => {
          const t = sourceTotals(g.source, { activities: ds.activities, meals: [], metrics: ds.metrics }, [ds.me, ds.partner!], g.start_date, minDate(until, g.end_date));
          const st = goalStatus(t.total, num(g.target), g.start_date, g.end_date, until);
          return { title: g.title, pct: st.pct, reached: st.reached };
        })
    : [];

  // Positives (nur mit echten Werten)
  const positives: string[] = [];
  const goalText = planned
    ? w.trainings > planned
      ? `${w.trainings} Trainings – Ziel von ${planned} übertroffen`
      : `Alle ${planned} geplanten Trainings geschafft`
    : '';
  if (planned && w.trainings >= planned) positives.push(goalText);
  else if (w.trainings > 0) positives.push(`${w.trainings} ${w.trainings === 1 ? 'Training' : 'Trainings'} mit zusammen ${formatMinutes(w.minutes)}`);
  if (prs.length) positives.push(`${prs.length} ${prs.length === 1 ? 'neuer Rekord' : 'neue Rekorde'}`);
  if (w.habits.pct !== null && w.habits.pct >= 80) positives.push(`Gewohnheiten zu ${w.habits.pct}\u00a0% erledigt`);
  if (w.steps.goalDays >= 4) positives.push(`Schrittziel an ${w.steps.goalDays} Tagen erreicht`);
  if (w.water.goalDays >= 4) positives.push(`Trinkziel an ${w.water.goalDays} Tagen erreicht`);
  if (routines.pct !== null && routines.pct >= 80) positives.push(`Routinen an ${routines.done} von ${routines.planned} ${plural(routines.planned, 'Tag', 'Tagen')} komplett`);
  if (w.runKm > 0) positives.push(`${fmt1(w.runKm)}\u00a0km gelaufen`);

  // Verbesserungspotenzial: ein freundlicher Hinweis zum schwächsten Bereich mit Daten
  const days = daysBetween(monday, until) + 1;
  const candidates: { score: number; text: string }[] = [];
  if (planned && w.trainings < planned && !partial) candidates.push({ score: w.trainings / planned, text: `${w.trainings} von ${planned} geplanten Trainings – plane nächste Woche feste Zeiten im Kalender ein.` });
  if (w.water.days >= 3 && w.water.goalDays / days < 0.5) candidates.push({ score: w.water.goalDays / days, text: `Trinkziel an ${w.water.goalDays} von ${days} Tagen erreicht – eine Flasche in Sichtweite kann helfen.` });
  if (w.steps.days >= 3 && w.steps.goalDays / days < 0.5) candidates.push({ score: w.steps.goalDays / days, text: `Schrittziel an ${w.steps.goalDays} von ${days} Tagen – ein kurzer Spaziergang nach dem Essen bringt schnell ein paar Tausend Schritte.` });
  if (w.habits.pct !== null && w.habits.planned >= 5 && w.habits.pct < 60) candidates.push({ score: w.habits.pct / 100, text: `Gewohnheiten zu ${w.habits.pct}\u00a0% erledigt – lieber wenige, die gut passen, als viele auf einmal.` });
  const potential = candidates.sort((a, b) => a.score - b.score)[0]?.text ?? null;

  // Vergleich zur Vorwoche nur für abgeschlossene Wochen und bei genug Daten
  const compare: Comparison[] = [];
  if (!partial) {
    const p = rawWeek(ds, addDaysB(monday, -7));
    if (w.trainings + p.trainings >= 2 && (w.acts.length || p.acts.length)) {
      compare.push({ label: 'Trainings', now: String(w.trainings), prev: String(p.trainings), diff: w.trainings - p.trainings });
      compare.push({ label: 'Aktive Zeit', now: formatMinutes(w.minutes), prev: formatMinutes(p.minutes), diff: w.minutes - p.minutes });
    }
    if (w.runs >= 1 && p.runs >= 1) compare.push({ label: 'Laufen', now: `${fmt1(w.runKm)}\u00a0km`, prev: `${fmt1(p.runKm)}\u00a0km`, diff: w.runKm - p.runKm });
    if (w.steps.days >= 4 && p.steps.days >= 4 && w.steps.avg !== null && p.steps.avg !== null)
      compare.push({ label: 'Ø Schritte', now: fmtInt(w.steps.avg), prev: fmtInt(p.steps.avg), diff: w.steps.avg - p.steps.avg });
    if (w.habits.planned >= 5 && p.habits.planned >= 5 && w.habits.pct !== null && p.habits.pct !== null)
      compare.push({ label: 'Gewohnheiten', now: `${w.habits.pct}\u00a0%`, prev: `${p.habits.pct}\u00a0%`, diff: w.habits.pct - p.habits.pct });
  }

  // Wochenhighlight
  let highlight: string | null = null;
  if (prs.length) highlight = `🏆 Rekord: ${prText([...prs].sort((a, b) => (b.weight ?? 0) * b.reps - (a.weight ?? 0) * a.reps)[0])}`;
  else if (planned && w.trainings >= planned) highlight = `💪 ${goalText}`;
  else if (w.steps.best && w.steps.best.steps >= w.steps.goal) highlight = `👟 Bester Tag: ${fmtInt(w.steps.best.steps)} Schritte`;
  else if (w.acts.length) {
    const longest = [...w.acts].sort((a, b) => num(b.duration_min) - num(a.duration_min))[0];
    highlight = `⏱️ Längste Einheit: ${longest.type}, ${formatMinutes(num(longest.duration_min))}`;
  }

  const hasData = w.acts.length > 0 || w.steps.days > 0 || w.water.days > 0 || w.habits.planned > 0 || routines.planned > 0 || ci.length > 0;

  return {
    monday,
    sunday,
    until,
    partial,
    trainings: { done: w.trainings, planned, plannedFrom },
    minutes: w.minutes,
    runKm: w.runKm,
    runs: w.runs,
    steps: w.steps,
    water: w.water,
    habits: w.habits,
    routines: { done: routines.done, planned: routines.planned, pct: routines.pct },
    prs,
    checkin,
    goals,
    positives,
    potential,
    compare,
    highlight,
    hasData,
  };
}

/** Kurzzeile für die Historie */
export function weekLine(r: WeekReport): string {
  const parts: string[] = [];
  if (r.trainings.done) parts.push(`${r.trainings.done} Training${r.trainings.done === 1 ? '' : 's'}`);
  if (r.runKm) parts.push(`${fmt1(r.runKm)}\u00a0km`);
  if (r.steps.avg !== null) parts.push(`Ø ${fmtInt(r.steps.avg)} Schritte`);
  if (r.habits.pct !== null) parts.push(`Gewohnheiten ${r.habits.pct}\u00a0%`);
  return parts.join(' · ') || 'Wenig eingetragen';
}
