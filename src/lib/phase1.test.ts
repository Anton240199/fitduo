import { describe, expect, it } from 'vitest';
import { addDaysB, berlinToday, isoWeekday, mondayOf, streakInfo, type Habit } from './habits';
import { dateRange, dayStreak, firstOfMonth } from './streaks';
import { averages, hasAnyValue, periodAverages, type Checkin } from './checkins';
import { dayTotals, lastEntry, monthStats, periodStats, weekStats, type WaterLog } from './water';
import { adherence, logSet, supplementStreak, takenCount, todaysIntakes, type Supplement } from './supplements';
import {
  activeSteps,
  effectiveLink,
  emptyContext,
  moveStep,
  routineProgress,
  routineStreak,
  todaysRoutines,
  type Routine,
  type RoutineStep,
} from './routines';
import { defaultLayout, moveWidget, resolveLayout, toggleWidget, WIDGETS } from './dashboard';

// ---------- Zeitzone, Sommerzeit, ISO-Wochen ----------

describe('Berliner Kalender', () => {
  it('nimmt Mitternacht in Berlin als Tagesgrenze (Winter, UTC+1)', () => {
    expect(berlinToday(new Date('2026-12-09T22:59:00Z'))).toBe('2026-12-09');
    expect(berlinToday(new Date('2026-12-09T23:00:00Z'))).toBe('2026-12-10');
  });
  it('nimmt Mitternacht in Berlin als Tagesgrenze (Sommer, UTC+2)', () => {
    expect(berlinToday(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
    expect(berlinToday(new Date('2026-07-01T22:00:00Z'))).toBe('2026-07-02');
  });
  it('zählt über die Zeitumstellung genau einen Tag weiter', () => {
    expect(addDaysB('2026-03-28', 1)).toBe('2026-03-29'); // Umstellung auf Sommerzeit
    expect(addDaysB('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDaysB('2026-10-24', 2)).toBe('2026-10-26'); // Umstellung auf Winterzeit
  });
  it('rechnet ISO-Wochen über den Jahreswechsel', () => {
    expect(isoWeekday('2026-12-31')).toBe(4); // Donnerstag
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
    expect(mondayOf('2026-12-28')).toBe('2026-12-28');
  });
  it('kennt Monatsanfang und Schaltjahr', () => {
    expect(firstOfMonth('2028-02-29')).toBe('2028-02-01');
    expect(addDaysB('2028-02-28', 1)).toBe('2028-02-29');
    expect(dateRange('2026-02-27', '2026-03-02')).toEqual(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);
  });
});

// ---------- Streaks ----------

describe('dayStreak', () => {
  const today = '2026-12-10';
  it('lässt den offenen heutigen Tag den Streak nicht brechen', () => {
    const done = new Set(['2026-12-08', '2026-12-09']);
    const r = dayStreak({ start: '2026-12-01', today, planned: () => true, done: (d) => done.has(d) });
    expect(r).toEqual({ current: 2, longest: 2 });
  });
  it('bricht bei einem verpassten geplanten Tag', () => {
    const done = new Set(['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-09', '2026-12-10']);
    const r = dayStreak({ start: '2026-12-01', today, planned: () => true, done: (d) => done.has(d) });
    expect(r).toEqual({ current: 2, longest: 3 });
  });
  it('überspringt nicht geplante Tage', () => {
    // nur Mo/Mi/Fr geplant; 2026-12-07 Mo, 09 Mi, 04 Fr
    const planned = (d: string) => [1, 3, 5].includes(isoWeekday(d));
    const done = new Set(['2026-12-04', '2026-12-07', '2026-12-09']);
    const r = dayStreak({ start: '2026-12-01', today, planned, done: (d) => done.has(d) });
    expect(r.current).toBe(3);
  });
  it('stimmt mit der Gewohnheitslogik überein', () => {
    const h: Habit = {
      id: 'h', user_id: 'u', name: 'Test', emoji: '✅', type: 'do',
      schedule: { kind: 'days', days: [1, 2, 3, 4, 5, 6, 7] }, start_date: '2026-12-01',
      note: null, archived: false, shared_with_partner: false, created_at: '',
    };
    const map = new Map<string, boolean>([['2026-12-07', true], ['2026-12-08', true], ['2026-12-09', true]]);
    const a = streakInfo(h, map, today);
    const b = dayStreak({ start: h.start_date, today, planned: () => true, done: (d) => map.get(d) === true });
    expect([b.current, b.longest]).toEqual([a.current, a.longest]);
  });
});

// ---------- Check-in ----------

const ci = (date: string, v: Partial<Checkin>): Checkin => ({
  id: date, user_id: 'u', date, sleep_quality: null, sleep_hours: null, energy: null, mood: null, stress: null, soreness: null, note: null, ...v,
});

describe('Check-in', () => {
  it('ignoriert fehlende Werte im Durchschnitt', () => {
    const list = [ci('2026-12-07', { energy: 4 }), ci('2026-12-08', { energy: null, mood: 3 }), ci('2026-12-09', { energy: 2 })];
    const a = averages(list, '2026-12-07', '2026-12-09');
    expect(a.energy).toEqual({ value: 3, count: 2 });
    expect(a.mood).toEqual({ value: 3, count: 1 });
    expect(a.stress).toEqual({ value: null, count: 0 });
  });
  it('trennt Woche (ab Montag) und Monat', () => {
    const list = [ci('2026-12-01', { mood: 1 }), ci('2026-12-07', { mood: 5 }), ci('2026-12-10', { mood: 4 })];
    const p = periodAverages(list, '2026-12-10');
    expect(p.week.mood.value).toBe(4.5);
    expect(p.month.mood.value).toBeCloseTo(3.3, 5);
  });
  it('erkennt leere Einträge', () => {
    expect(hasAnyValue({})).toBe(false);
    expect(hasAnyValue({ note: '  ' })).toBe(false);
    expect(hasAnyValue({ sleep_hours: 7 })).toBe(true);
  });
});

// ---------- Wasser ----------

const wl = (date: string, ml: number, at = `${date}T10:00:00Z`): WaterLog => ({
  id: `${date}-${ml}-${at}`, user_id: 'u', date, amount_ml: ml, drink: 'wasser', routine_step_id: null, created_at: at,
});

describe('Wasser', () => {
  const logs = [wl('2026-12-08', 1000), wl('2026-12-08', 1200), wl('2026-12-09', 500), wl('2026-12-10', 250, '2026-12-10T08:00:00Z'), wl('2026-12-10', 500, '2026-12-10T09:00:00Z')];
  const totals = dayTotals(logs);
  it('summiert pro Tag', () => {
    expect(totals.get('2026-12-08')).toBe(2200);
    expect(totals.get('2026-12-10')).toBe(750);
  });
  it('zählt Zieltage und mittelt nur über Tage mit Eintrag', () => {
    const s = periodStats(totals, 2000, '2026-12-07', '2026-12-10');
    expect(s).toEqual({ days: 4, total: 3450, avg: 1150, trackedDays: 3, goalDays: 1 });
  });
  it('Woche und Monat', () => {
    expect(weekStats(totals, 2000, '2026-12-10').days).toBe(4);
    expect(monthStats(totals, 2000, '2026-12-10').days).toBe(10);
  });
  it('findet den letzten Eintrag für Rückgängig', () => {
    expect(lastEntry(logs, '2026-12-10')?.amount_ml).toBe(500);
    expect(lastEntry(logs, '2026-12-01')).toBeNull();
  });
});

// ---------- Supplements ----------

const sup = (v: Partial<Supplement> = {}): Supplement => ({
  id: 's', user_id: 'u', name: 'Magnesium', brand: null, dosage: null, times: ['Morgens', 'Abends'],
  days: [1, 2, 3, 4, 5, 6, 7], start_date: '2026-12-08', note: null, archived: false, position: 0, created_at: '', ...v,
});

describe('Supplements', () => {
  const s = sup();
  const set = logSet([
    { supplement_id: 's', user_id: 'u', date: '2026-12-08', slot: 0 },
    { supplement_id: 's', user_id: 'u', date: '2026-12-08', slot: 1 },
    { supplement_id: 's', user_id: 'u', date: '2026-12-09', slot: 0 },
    { supplement_id: 's', user_id: 'u', date: '2026-12-10', slot: 0 },
  ]);
  it('zählt Einnahmen pro Tag (mehrmals täglich)', () => {
    expect(takenCount(s, set, '2026-12-08')).toBe(2);
    expect(takenCount(s, set, '2026-12-09')).toBe(1);
  });
  it('Quote: heute zählt nur, was schon genommen wurde', () => {
    // 08: 2/2, 09: 1/2, 10 (heute): 1/1 → 4/5
    expect(adherence(s, set, '2026-12-10')).toEqual({ taken: 4, planned: 5, pct: 80 });
  });
  it('Streak nur für vollständige Tage', () => {
    expect(supplementStreak(s, set, '2026-12-10')).toEqual({ current: 0, longest: 1 });
  });
  it('plant nur an gewählten Wochentagen und nicht archivierte', () => {
    const wd = sup({ id: 'w', days: [1], times: ['Morgens'] }); // nur Montag
    const arch = sup({ id: 'a', archived: true });
    // sortiert nach Tageszeit: beide "Morgens" zuerst, dann "Abends"; Slots bleiben erhalten
    expect(todaysIntakes([s, wd, arch], '2026-12-14').map((x) => `${x.supplement.id}${x.slot}`)).toEqual(['s0', 'w0', 's1']);
    expect(todaysIntakes([wd], '2026-12-15')).toEqual([]);
  });
  it('sortiert Einnahmezeiten im Tagesablauf', () => {
    const t = sup({ times: ['Abends', '07:30', 'Morgens', 'Nach dem Training', '13:00'] });
    expect(todaysIntakes([t], '2026-12-10').map((x) => x.time)).toEqual(['Morgens', '07:30', '13:00', 'Abends', 'Nach dem Training']);
  });
});

// ---------- Routinen ----------

const routine: Routine = {
  id: 'r', user_id: 'u', name: 'Morgen', emoji: '☀️', kind: 'morgen', days: [1, 2, 3, 4, 5, 6, 7],
  start_date: '2026-12-01', archived: false, position: 0, created_at: '',
};
const step = (id: string, v: Partial<RoutineStep> = {}): RoutineStep => ({
  id, routine_id: 'r', user_id: 'u', title: id, duration_min: null, position: 0, link_kind: 'none', habit_id: null,
  supplement_id: null, supplement_slot: null, water_ml: null, created_on: '2026-12-01', archived_on: null, ...v,
});

describe('Routinen', () => {
  const steps = [
    step('a', { position: 0 }),
    step('b', { position: 1, link_kind: 'habit', habit_id: 'h1' }),
    step('c', { position: 2, link_kind: 'water', water_ml: 250 }),
    step('d', { position: 3, link_kind: 'checkin' }),
    step('e', { position: 4, link_kind: 'supplement', supplement_id: 's1', supplement_slot: 1 }),
  ];

  it('verknüpfte Schritte lesen die Quelle statt eines eigenen Logs', () => {
    const ctx = emptyContext();
    ctx.stepLogs.add('a:2026-12-10');
    ctx.habitLogs.set('h1:2026-12-10', true);
    ctx.waterSteps.add('c:2026-12-10');
    ctx.checkinDates.add('2026-12-10');
    expect(routineProgress(routine, steps, '2026-12-10', ctx)).toEqual({ done: 4, total: 5, complete: false });
    ctx.supplementLogs.add('s1:2026-12-10:1');
    expect(routineProgress(routine, steps, '2026-12-10', ctx).complete).toBe(true);
    // ein Rückfall bei der Gewohnheit (done=false) erfüllt den Schritt nicht
    ctx.habitLogs.set('h1:2026-12-10', false);
    expect(routineProgress(routine, steps, '2026-12-10', ctx).complete).toBe(false);
  });

  it('archivierte Schritte zählen ab dem Archivtag nicht mehr, vorher schon', () => {
    const list = [step('a'), step('x', { archived_on: '2026-12-10' }), step('n', { created_on: '2026-12-10' })];
    expect(activeSteps(list, 'r', '2026-12-09').map((s) => s.id)).toEqual(['a', 'x']);
    expect(activeSteps(list, 'r', '2026-12-10').map((s) => s.id)).toEqual(['a', 'n']);
  });

  it('Verknüpfung ohne Ziel wird ein normaler Schritt', () => {
    expect(effectiveLink(step('z', { link_kind: 'habit', habit_id: null }))).toBe('none');
    expect(effectiveLink(step('z', { link_kind: 'checkin' }))).toBe('checkin');
  });

  it('Routinen-Streak über komplette Tage, heute offen bricht nicht', () => {
    const one = [step('a')];
    const ctx = emptyContext();
    for (const d of ['2026-12-07', '2026-12-08', '2026-12-09']) ctx.stepLogs.add(`a:${d}`);
    expect(routineStreak({ ...routine, start_date: '2026-12-07' }, one, ctx, '2026-12-10')).toEqual({ current: 3, longest: 3 });
  });

  it('Reihenfolge ändern hält Positionen fortlaufend', () => {
    const list = [step('a', { position: 0 }), step('b', { position: 5 }), step('c', { position: 9 })];
    expect(moveStep(list, 'c', -1).map((s) => `${s.id}${s.position}`)).toEqual(['a0', 'c1', 'b2']);
    expect(moveStep(list, 'a', -1).map((s) => s.id)).toEqual(['a', 'b', 'c']);
  });

  it('sortiert heutige Routinen: morgens vor abends, nur an Routinentagen', () => {
    const abend = { ...routine, id: 'ab', kind: 'abend' as const };
    const wochenende = { ...routine, id: 'we', days: [6, 7] };
    expect(todaysRoutines([abend, routine, wochenende], '2026-12-10').map((r) => r.id)).toEqual(['r', 'ab']);
  });
});

// ---------- Dashboard ----------

describe('Dashboard-Layout', () => {
  it('nutzt das Standardlayout ohne gespeicherte Daten', () => {
    expect(resolveLayout(null)).toEqual(defaultLayout());
    expect(resolveLayout('kaputt')).toEqual(defaultLayout());
  });
  it('behält Reihenfolge, entfernt Unbekanntes und Doppeltes, hängt Neues an', () => {
    const r = resolveLayout([{ id: 'wasser', visible: false }, { id: 'gibtsnicht' }, { id: 'wasser', visible: true }, { id: 'checkin' }, { id: 'streak' }, { hero: ['wasser'] }]);
    expect(r[0]).toEqual({ id: 'wasser', visible: false });
    expect(r[1]).toEqual({ id: 'checkin', visible: true });
    expect(r[2]).toEqual({ id: 'streak', visible: true });
    expect(r).toHaveLength(WIDGETS.length);
    expect(new Set(r.map((x) => x.id)).size).toBe(WIDGETS.length);
  });
  it('altes Layout (vor den Ringen): kompakter Block einmalig nach oben, Sichtbarkeit bleibt', () => {
    const r = resolveLayout([{ id: 'wasser', visible: true }, { id: 'partner', visible: false }, { id: 'workout', visible: true }]);
    expect(r.slice(0, 6)).toEqual([
      { id: 'streak', visible: true },
      { id: 'naechstes', visible: true },
      { id: 'workout', visible: true },
      { id: 'partner', visible: false },
      { id: 'insights', visible: true },
      { id: 'wasser', visible: true },
    ]);
    // einmal gespeichert, bleibt die eigene Reihenfolge
    const saved = resolveLayout([...r.slice(5), ...r.slice(0, 5)]);
    expect(saved[0].id).toBe('wasser');
  });
  it('verschiebt und blendet aus', () => {
    const l = defaultLayout();
    const m = moveWidget(l, l[1].id, -1);
    expect(m[0].id).toBe(l[1].id);
    expect(moveWidget(l, l[0].id, -1)).toBe(l);
    expect(toggleWidget(l, 'wasser').find((x) => x.id === 'wasser')?.visible).toBe(false);
  });
});
