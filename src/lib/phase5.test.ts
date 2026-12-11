import { describe, expect, it } from 'vitest';
import {
  bingoFull,
  bingoLines,
  bingoValue,
  compareScores,
  defaultBingoCells,
  duelScore,
  eventState,
  goalStatus,
  monthEnd,
  monthStart,
  newLines,
  reactionAction,
  reminderDue,
  seriesDates,
  sourceTotals,
  togetherStreak,
  validBingoCells,
  type ActivityLite,
  type DailyMetric,
  type SourceData,
} from './together';

const A = 'a';
const B = 'b';
const act = (id: string, user: string, date: string, type = 'Joggen', km: number | null = null, ev: string | null = null): ActivityLite => ({
  id,
  user_id: user,
  type,
  activity_date: date,
  distance_km: km,
  shared_event_id: ev,
});
const metric = (user: string, day: string, p: Partial<DailyMetric> = {}): DailyMetric => ({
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
  ...p,
});
const empty: SourceData = { activities: [], meals: [], metrics: [] };

describe('Ziele: Summen ohne Doppelzählung', () => {
  it('gemeinsamer Termin zählt in der Summe nur einmal, aber bei beiden als Beitrag', () => {
    const data: SourceData = {
      ...empty,
      activities: [
        act('1', A, '2026-12-01', 'Joggen', 5, 'ev1'),
        act('2', B, '2026-12-01', 'Joggen', 5, 'ev1'),
        act('3', A, '2026-12-02', 'Krafttraining'),
        act('4', B, '2026-12-03', 'Spazieren/Wandern', 3),
      ],
    };
    expect(sourceTotals('workouts', data, [A, B], '2026-12-01', '2026-12-31')).toEqual({ total: 2, perUser: { a: 2, b: 1 } });
    expect(sourceTotals('km', data, [A, B], '2026-12-01', '2026-12-31')).toEqual({ total: 8, perUser: { a: 5, b: 8 } });
    expect(sourceTotals('spaziergaenge', data, [A, B], '2026-12-01', '2026-12-31').total).toBe(1);
  });

  it('beachtet den Zeitraum und zählt Schritte, Gerichte, Gewohnheiten', () => {
    const data: SourceData = {
      activities: [act('1', A, '2026-11-30')],
      meals: [
        { user_id: A, plan_date: '2026-12-02', recipe_id: 'x', user_recipe_id: null },
        { user_id: B, plan_date: '2026-12-02', recipe_id: null, user_recipe_id: null }, // Freitext zählt nicht
      ],
      metrics: [metric(A, '2026-12-01', { steps: 5000, habits_done: 2, weekly_done: 1 }), metric(B, '2026-12-01', { steps: 7000 })],
    };
    expect(sourceTotals('workouts', data, [A, B], '2026-12-01', '2026-12-31').total).toBe(0);
    expect(sourceTotals('schritte', data, [A, B], '2026-12-01', '2026-12-31')).toEqual({ total: 12000, perUser: { a: 5000, b: 7000 } });
    expect(sourceTotals('gerichte', data, [A, B], '2026-12-01', '2026-12-31').total).toBe(1);
    expect(sourceTotals('gewohnheiten', data, [A], '2026-12-01', '2026-12-31').total).toBe(3);
  });

  it('Status: Prozent gedeckelt, Restzeit, Meilensteine', () => {
    const s = goalStatus(60, 100, '2026-12-01', '2026-12-10', '2026-12-05');
    expect(s).toMatchObject({ pct: 60, reached: false, daysLeft: 6, timePct: 50, milestones: [25, 50], ended: false });
    expect(goalStatus(150, 100, '2026-12-01', '2026-12-10', '2026-12-11')).toMatchObject({ pct: 100, reached: true, daysLeft: 0, ended: true });
  });
});

describe('Gemeinsamer Streak', () => {
  const ok = (days: string[]) => (d: string) => days.includes(d);

  it('zählt Tage, an denen beide erfüllt haben; offener heutiger Tag bricht nicht', () => {
    const s = togetherStreak(ok(['2026-12-07', '2026-12-08', '2026-12-09']), new Set(), '2026-12-01', '2026-12-10');
    expect(s.current).toBe(3);
    expect(s.todayOpen).toBe(true);
    expect(s.longest).toBe(3);
  });

  it('verpasster Tag beendet die Serie, Historie bleibt', () => {
    const s = togetherStreak(ok(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06']), new Set(), '2026-12-01', '2026-12-08');
    expect(s.current).toBe(0);
    expect(s.longest).toBe(3);
    expect(s.runs.map((r) => r.length)).toEqual([2, 3]);
  });

  it('Pausentage zählen nicht und brechen nicht', () => {
    const s = togetherStreak(ok(['2026-12-05', '2026-12-07', '2026-12-08']), new Set(['2026-12-06', '2026-12-09']), '2026-12-05', '2026-12-10');
    expect(s.current).toBe(3);
  });

  it('heute erfüllt zählt sofort', () => {
    const s = togetherStreak(ok(['2026-12-09', '2026-12-10']), new Set(), '2026-12-01', '2026-12-10');
    expect(s).toMatchObject({ current: 2, todayDone: true, todayOpen: false });
  });
});

describe('Duell: normalisierte Zielerreichung', () => {
  it('Schrittziel erreicht = 100\u00a0% für beide, egal wie hoch das Ziel ist', () => {
    const me = [metric(A, 'd1', { steps: 12000, steps_goal: 10000 }), metric(A, 'd2', { steps: 10000, steps_goal: 10000 })];
    const partner = [metric(B, 'd1', { steps: 6000, steps_goal: 6000 }), metric(B, 'd2', { steps: 7000, steps_goal: 6000 })];
    expect(duelScore('schritte', me)).toBe(100);
    expect(duelScore('schritte', partner)).toBe(100);
    expect(compareScores(100, 100)).toBe('draw');
  });

  it('Trinkziel als Tagesdurchschnitt', () => {
    expect(duelScore('wasser', [metric(A, 'd1', { water_ml: 1000 }), metric(A, 'd2', { water_ml: 2500 })])).toBe(75);
  });

  it('Trainingskonstanz nach eigenen Trainingstagen', () => {
    const rows = Array.from({ length: 7 }, (_, i) => metric(A, `d${i}`, { active: i < 2 }));
    expect(duelScore('training', rows, { trainingDaysPerWeek: 4 })).toBe(50);
    expect(duelScore('training', rows, { trainingDaysPerWeek: 2 })).toBe(100);
  });

  it('Gewohnheiten, Laufen, Wochenziele; ohne Grundlage null', () => {
    expect(duelScore('gewohnheiten', [metric(A, 'd1', { habits_planned: 4, habits_done: 3 })])).toBe(75);
    expect(duelScore('gewohnheiten', [metric(A, 'd1')])).toBeNull();
    expect(duelScore('laufen', [metric(A, 'd1', { run_km: 5 }), metric(A, 'd2', { run_km: '2.5' })], { runTarget: 10 })).toBe(75);
    expect(duelScore('laufen', [metric(A, 'd1')], {})).toBeNull();
    const week = Array.from({ length: 7 }, (_, i) => metric(A, `d${i}`, { weekly_times: 3, weekly_done: i < 3 ? 1 : 0 }));
    expect(duelScore('wochenziele', week)).toBe(100);
    expect(compareScores(80, null)).toBe('me');
  });
});

describe('Fitness-Bingo', () => {
  const done = (idx: number[]) => Array.from({ length: 16 }, (_, i) => idx.includes(i));

  it('erkennt Zeilen, Spalten und Diagonalen', () => {
    expect(bingoLines(done([4, 5, 6, 7]))).toEqual([[4, 5, 6, 7]]);
    expect(bingoLines(done([1, 5, 9, 13]))).toEqual([[1, 5, 9, 13]]);
    expect(bingoLines(done([3, 6, 9, 12]))).toEqual([[3, 6, 9, 12]]);
    expect(bingoLines(done([0, 1, 2]))).toEqual([]);
    expect(bingoFull(done(Array.from({ length: 16 }, (_, i) => i)))).toBe(true);
  });

  it('meldet nur neue Linien', () => {
    expect(newLines(done([0, 1, 2, 3]), done([0, 1, 2, 3, 4, 8, 12]))).toEqual([[0, 4, 8, 12]]);
  });

  it('Standardkarte: 16 gültige, moderate Felder; gemeinsam doppelte Ziele', () => {
    const p = defaultBingoCells('persoenlich');
    const g = defaultBingoCells('gemeinsam');
    expect(validBingoCells(p)).toBe(true);
    expect(p.filter((c) => c.kind === 'auto').length).toBe(8);
    expect(g[0].target).toBe(2 * p[0].target!);
    expect(validBingoCells([...p.slice(0, 15)])).toBe(false);
  });

  it('Tage mit Schrittziel werden gezählt', () => {
    const data = { ...empty, metrics: [metric(A, '2026-12-01', { steps: 9000 }), metric(A, '2026-12-02', { steps: 100 }), metric(B, '2026-12-01', { steps: 9000 })] };
    expect(bingoValue('schritt_tage', data, [A], '2026-12-01', '2026-12-31')).toBe(1);
    expect(bingoValue('schritt_tage', data, [A, B], '2026-12-01', '2026-12-31')).toBe(2);
  });

  it('Monatsgrenzen', () => {
    expect(monthStart('2026-12-10')).toBe('2026-12-01');
    expect(monthEnd('2026-12-10')).toBe('2026-12-31');
    expect(monthEnd('2028-02-03')).toBe('2028-02-29');
  });
});

describe('Reaktionen und Kalender', () => {
  it('ein Tap: anlegen, ändern, entfernen', () => {
    expect(reactionAction(null, '🔥')).toBe('insert');
    expect(reactionAction('🔥', '❤️')).toBe('update');
    expect(reactionAction('🔥', '🔥')).toBe('delete');
  });

  it('wöchentliche Wiederholung, höchstens 12', () => {
    expect(seriesDates('2026-12-28', 3)).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']);
    expect(seriesDates('2026-12-01', 50)).toHaveLength(12);
  });

  it('Erinnerung und Status', () => {
    const e = { event_date: '2026-12-11', start_time: '18:00', remind_min: 60, done_at: null, invite_status: 'angenommen' };
    expect(reminderDue(e, '2026-12-11', '16:30')).toBe(false);
    expect(reminderDue(e, '2026-12-11', '17:10')).toBe(true);
    expect(reminderDue({ ...e, remind_min: 1440 }, '2026-12-10', '18:30')).toBe(true);
    expect(reminderDue({ ...e, remind_min: null }, '2026-12-11', '17:10')).toBe(false);
    expect(eventState(e, '2026-12-12')).toBe('nachtragen');
    expect(eventState({ ...e, invite_status: 'offen' }, '2026-12-10')).toBe('offen');
    expect(eventState({ ...e, done_at: 'x' }, '2026-12-12')).toBe('erledigt');
  });
});
