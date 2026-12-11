import { describe, expect, it } from 'vitest';
import { addDaysB } from './habits';
import type { Habit, HabitLog } from './habits';
import { emptyContext, type Routine, type RoutineStep } from './routines';
import type { DailyMetric } from './together';
import type { WorkoutLike } from './strength';
import type { Checkin } from './checkins';
import {
  RULES,
  formatMinutes,
  habitQuota,
  insights,
  isoWeekNo,
  prsInRange,
  routineDays,
  runKmOf,
  uniqueCount,
  weekLine,
  weekReport,
  type ActLite,
  type Dataset,
} from './insights';
import { monthStory, nextMonth, prevMonth, storyMonths } from './story';

// 2026-03-16 ist ein Montag; am 29.03.2026 beginnt die Sommerzeit
const ME = 'me';
const PA = 'pa';
const TODAY = '2026-03-25'; // Mittwoch

const ds = (extra: Partial<Dataset> = {}): Dataset => ({
  me: ME,
  partner: PA,
  today: TODAY,
  metrics: [],
  activities: [],
  workouts: [],
  checkins: [],
  plannedTrainings: [],
  trainingGoal: null,
  habits: [],
  habitLogs: [],
  routines: [],
  routineSteps: [],
  ctx: emptyContext(),
  goals: [],
  challenges: [],
  ...extra,
});

const metric = (day: string, m: Partial<DailyMetric> = {}, user = ME): DailyMetric => ({
  user_id: user,
  day,
  steps: 0,
  steps_goal: 8000,
  water_ml: 0,
  water_goal: 2000,
  active: false,
  run_km: 0,
  habits_planned: 0,
  habits_done: 0,
  weekly_done: 0,
  weekly_times: 0,
  ...m,
});

let n = 0;
const act = (date: string, type = 'Krafttraining', extra: Partial<ActLite> = {}): ActLite => ({
  id: `a${++n}`,
  user_id: ME,
  type,
  activity_date: date,
  duration_min: 45,
  distance_km: null,
  shared_event_id: null,
  ...extra,
});

const workout = (date: string, sets: [string, number, number][]): WorkoutLike => ({
  id: `w${++n}`,
  started_at: `${date}T10:00:00Z`,
  finished_at: `${date}T11:00:00Z`,
  sets: sets.map(([exercise_name, weight, reps]) => ({ exercise_name, weight, reps, is_warmup: false })),
});

const range = (from: string, days: number) => Array.from({ length: days }, (_, i) => addDaysB(from, i));

describe('Phase 7: Helfer', () => {
  it('zählt gemeinsame Termine einmal und Laufkilometer pro Termin einmal', () => {
    const list = [
      act('2026-03-20', 'Joggen', { distance_km: 5, shared_event_id: 'e1' }),
      act('2026-03-20', 'Joggen', { distance_km: 5, shared_event_id: 'e1', user_id: PA }),
      act('2026-03-21', 'Joggen', { distance_km: '3.5' }),
    ];
    expect(uniqueCount(list)).toBe(2);
    expect(runKmOf(list)).toBe(8.5);
  });

  it('Gewohnheitsquote: Tagesziele plus Wochenziel (Mehrerledigungen zählen nicht)', () => {
    const rows = range('2026-03-16', 7).map((d, i) => metric(d, { habits_planned: 2, habits_done: i < 5 ? 2 : 1, weekly_done: 1, weekly_times: 3 }));
    // Tage: 14 geplant, 12 erledigt; Woche: 7 erledigt, Ziel 3 → 3 von 3
    expect(habitQuota(rows)).toEqual({ done: 15, planned: 17, pct: 88 });
  });

  it('ISO-Kalenderwoche auch am Jahreswechsel', () => {
    expect(isoWeekNo('2026-03-16')).toBe(12);
    expect(isoWeekNo('2026-01-01')).toBe(1); // Donnerstag
    expect(isoWeekNo('2027-01-01')).toBe(53); // Freitag → KW 53 von 2026
    expect(isoWeekNo('2024-12-30')).toBe(1); // Montag → KW 1 von 2025
  });

  it('Minuten lesbar formatieren', () => {
    expect(formatMinutes(45)).toBe('45\u00a0min');
    expect(formatMinutes(120)).toBe('2\u00a0h');
    expect(formatMinutes(135)).toBe('2\u00a0h 15\u00a0min');
  });
});

describe('Phase 7: Rekorde', () => {
  it('erst ab dem zweiten Mal, nur im Zeitraum, ein Eintrag pro Übung und Workout', () => {
    const w = [
      workout('2026-03-01', [['Kniebeuge', 80, 5]]),
      workout('2026-03-10', [['Kniebeuge', 85, 5], ['Bankdrücken', 60, 8]]),
      workout('2026-03-20', [['Kniebeuge', 90, 5], ['Kniebeuge', 90, 6], ['Bankdrücken', 62.5, 8]]),
    ];
    const prs = prsInRange(w, '2026-03-16', '2026-03-22');
    expect(prs.map((p) => p.exercise).sort()).toEqual(['Bankdrücken', 'Kniebeuge']);
    expect(prs.find((p) => p.exercise === 'Kniebeuge')).toMatchObject({ weight: 90, reps: 6 });
    // Im März 1–15 gibt es nur den Kniebeugen-Rekord vom 10. (Bankdrücken war das erste Mal)
    expect(prsInRange(w, '2026-03-01', '2026-03-15').map((p) => p.exercise)).toEqual(['Kniebeuge']);
  });
});

describe('Phase 7: Smart Insights', () => {
  it('ohne Daten keine Insights', () => {
    expect(insights(ds())).toEqual([]);
  });

  it('Schritte-Trend braucht genug Tage in beiden Wochen', () => {
    const prev = range(addDaysB(TODAY, -14), 7).map((d) => metric(d, { steps: 6000 }));
    const now = range(addDaysB(TODAY, -7), 7).map((d) => metric(d, { steps: 7500 }));
    const all = insights(ds({ metrics: [...prev, ...now] }));
    const trend = all.find((i) => i.rule === 'schritte-trend');
    expect(trend?.text).toContain('7.500');
    expect(trend?.text).toContain('25\u00a0%');
    // Nur 4 Tage in der Vorwoche → keine Aussage
    expect(insights(ds({ metrics: [...prev.slice(0, 4), ...now] })).some((i) => i.rule === 'schritte-trend')).toBe(false);
  });

  it('Trinkziel-Serie zählt bis gestern, wenn heute noch offen ist', () => {
    const rows = [...range(addDaysB(TODAY, -4), 4).map((d) => metric(d, { water_ml: 2100 })), metric(TODAY, { water_ml: 500 })];
    const s = insights(ds({ metrics: rows })).find((i) => i.rule === 'trinkziel-serie');
    expect(s?.title).toBe('4 Tage Trinkziel in Folge');
  });

  it('Korrelation nur mit genug Check-ins und vorsichtig formuliert', () => {
    const c = (date: string, sleep: number, energy: number): Checkin => ({ id: date, user_id: ME, date, sleep_quality: sleep, sleep_hours: null, energy, mood: null, stress: null, soreness: null, note: null });
    const good = range('2026-03-01', 5).map((d) => c(d, 5, 4));
    const bad = range('2026-03-10', 5).map((d) => c(d, 2, 3));
    const i = insights(ds({ checkins: [...good, ...bad] })).find((x) => x.rule === 'schlaf-energie');
    expect(i?.text).toContain('4 statt 3');
    expect(i?.text).toContain('kein Beweis');
    expect(insights(ds({ checkins: [...good, ...bad.slice(0, 4)] })).some((x) => x.rule === 'schlaf-energie')).toBe(false);
  });

  it('Trainingskonstanz über abgeschlossene Wochen', () => {
    const acts = ['2026-03-02', '2026-03-04', '2026-03-09', '2026-03-12', '2026-03-17', '2026-03-19'].map((d) => act(d));
    const i = insights(ds({ activities: acts, trainingGoal: 2 })).find((x) => x.rule === 'training-konstanz');
    expect(i?.title).toBe('3 Wochen in Folge im Plan');
    // Spaziergänge zählen nicht als Training
    const walks = acts.map((a) => ({ ...a, type: 'Spazieren/Wandern' }));
    expect(insights(ds({ activities: walks, trainingGoal: 2 })).some((x) => x.rule === 'training-konstanz')).toBe(false);
  });

  it('sortiert nach Relevanz, eine pro Regel, ausgeblendete fehlen', () => {
    const w = [workout('2026-03-01', [['Kreuzheben', 100, 5]]), workout('2026-03-24', [['Kreuzheben', 105, 5]])];
    const rows = [...range(addDaysB(TODAY, -4), 4).map((d) => metric(d, { water_ml: 2500 }))];
    const all = insights(ds({ workouts: w, metrics: rows }));
    expect(all[0].rule).toBe('neue-rekorde');
    expect(new Set(all.map((i) => i.rule)).size).toBe(all.length);
    const hidden = insights(ds({ workouts: w, metrics: rows }), new Set([all[0].key]));
    expect(hidden.some((i) => i.rule === 'neue-rekorde')).toBe(false);
  });

  it('jede Regel beschreibt ihre Mindestdatenmenge', () => {
    for (const r of RULES) expect(r.needs.length).toBeGreaterThan(10);
  });

  it('Comeback nach langer Pause', () => {
    const acts = [act('2026-02-20'), act('2026-03-01'), act('2026-03-24')];
    const i = insights(ds({ activities: acts })).find((x) => x.rule === 'comeback');
    expect(i?.text).toContain('22 Tagen');
  });
});

describe('Phase 7: Wochenreport', () => {
  const mon = '2026-03-16';
  it('geplant gegen erledigt, Vergleich zur Vorwoche nur bei abgeschlossener Woche', () => {
    const acts = [act('2026-03-09'), act('2026-03-16'), act('2026-03-18'), act('2026-03-20', 'Joggen', { distance_km: 6, duration_min: 35 })];
    const rows = [...range('2026-03-09', 7).map((d) => metric(d, { steps: 6000 })), ...range(mon, 7).map((d) => metric(d, { steps: 9000 }))];
    const r = weekReport(ds({ activities: acts, metrics: rows, plannedTrainings: ['2026-03-16', '2026-03-18', '2026-03-20'] }), mon);
    expect(r.partial).toBe(false);
    expect(r.trainings).toEqual({ done: 3, planned: 3, plannedFrom: 'kalender' });
    expect(r.runKm).toBe(6);
    expect(r.minutes).toBe(125);
    expect(r.steps.goalDays).toBe(7);
    expect(r.positives[0]).toBe('Alle 3 geplanten Trainings geschafft');
    expect(r.compare.find((c) => c.label === 'Ø Schritte')).toMatchObject({ now: '9.000', prev: '6.000' });
    expect(r.highlight).toContain('Alle 3');
    // Laufende Woche: kein Vergleich
    const cur = weekReport(ds({ activities: acts, metrics: rows }), '2026-03-23');
    expect(cur.partial).toBe(true);
    expect(cur.compare).toEqual([]);
  });

  it('Ziel aus dem Profil, wenn nichts im Kalender steht; freundlicher Hinweis', () => {
    const r = weekReport(ds({ activities: [act('2026-03-17')], trainingGoal: 3 }), mon);
    expect(r.trainings.plannedFrom).toBe('ziel');
    expect(r.potential).toContain('1 von 3');
    expect(weekLine(r)).toBe('1 Training');
  });

  it('Woche ohne Einträge', () => {
    const r = weekReport(ds(), mon);
    expect(r.hasData).toBe(false);
    expect(r.highlight).toBeNull();
    expect(weekLine(r)).toBe('Wenig eingetragen');
  });

  it('Routinen zählen nur geplante Tage mit Schritten', () => {
    const routine: Routine = { id: 'r', user_id: ME, name: 'Abend', emoji: '🌙', kind: 'abend', days: [1, 3, 5], start_date: '2026-03-01', archived: false, position: 0, created_at: '' };
    const step: RoutineStep = { id: 's', routine_id: 'r', user_id: ME, title: 'Licht aus', duration_min: null, position: 0, link_kind: 'none', habit_id: null, supplement_id: null, supplement_slot: null, water_ml: null, created_on: '2026-03-01', archived_on: null };
    const ctx = emptyContext();
    ctx.stepLogs.add('s:2026-03-16');
    ctx.stepLogs.add('s:2026-03-18');
    const r = routineDays(ds({ routines: [routine], routineSteps: [step], ctx }), mon, '2026-03-22');
    expect(r).toMatchObject({ planned: 3, done: 2, pct: 67 });
  });
});

describe('Phase 7: Monatsrückblick', () => {
  const habit: Habit = { id: 'h', user_id: ME, name: 'Dehnen', emoji: '🧘', type: 'do', schedule: { kind: 'days', days: [1, 2, 3, 4, 5, 6, 7] }, start_date: '2026-01-01', note: null, archived: false, shared_with_partner: false, created_at: '' };
  const logs: HabitLog[] = range('2026-02-01', 20).map((date) => ({ habit_id: 'h', user_id: ME, date, done: true }));

  it('nur Seiten mit echten Daten', () => {
    const acts = [act('2026-02-03'), act('2026-02-10', 'Joggen', { distance_km: 8, duration_min: 50 }), act('2026-01-15')];
    const pages = monthStory(ds({ activities: acts, habits: [habit], habitLogs: logs }), '2026-02', 'persoenlich', { me: 'Alex', partner: 'Sam' });
    const ids = pages.map((p) => p.id);
    expect(ids[0]).toBe('willkommen');
    expect(ids).toContain('workouts');
    expect(ids).toContain('laufen');
    expect(ids).toContain('gewohnheit');
    expect(ids).toContain('streak');
    expect(ids).not.toContain('schritte');
    expect(ids).not.toContain('rekorde');
    expect(ids[ids.length - 1]).toBe('ausblick');
    expect(pages.find((p) => p.id === 'streak')?.big).toBe('20 Tage');
    expect(pages.find((p) => p.id === 'workouts')?.lines).toContain('1 mehr als im Januar');
  });

  it('leerer Monat ergibt keine Story; gemeinsamer Modus ohne private Werte', () => {
    expect(monthStory(ds(), '2026-02', 'persoenlich', { me: 'Alex', partner: null })).toEqual([]);
    const acts = [act('2026-02-03'), act('2026-02-04', 'Krafttraining', { user_id: PA })];
    const pages = monthStory(ds({ activities: acts, habits: [habit], habitLogs: logs }), '2026-02', 'gemeinsam', { me: 'Alex', partner: 'Sam' });
    expect(pages[0].title).toBe('Euer Februar');
    expect(pages.find((p) => p.id === 'workouts')?.big).toBe('2');
    expect(pages.some((p) => p.id === 'gewohnheit' || p.id === 'streak')).toBe(false);
  });

  it('Monatsliste und Monatswechsel', () => {
    expect(prevMonth('2026-01')).toBe('2025-12');
    expect(nextMonth('2025-12')).toBe('2026-01');
    expect(storyMonths('2025-11-20', '2026-03-25')).toEqual(['2026-02', '2026-01', '2025-12', '2025-11']);
    expect(storyMonths(null, TODAY)).toEqual([]);
  });
});
