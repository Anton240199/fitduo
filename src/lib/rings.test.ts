import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog } from './habits';
import {
  berlinDateOf,
  bewegungRing,
  dayResult,
  dayRings,
  ernaehrungRing,
  gewohnheitenRing,
  nextStep,
  proteinByDay,
  resolveHero,
  ringFor,
  ringStreak,
  statusOf,
  suggestProtein,
  sumByDay,
  trainingByDay,
  trainingDayKind,
  trainingRing,
  wasserRing,
  weekRings,
  type RingSource,
} from './rings';

const habit = (id: string, days = [1, 2, 3, 4, 5, 6, 7], extra: Partial<Habit> = {}): Habit => ({
  id,
  user_id: 'u',
  name: id,
  emoji: '✅',
  type: 'do',
  schedule: { kind: 'days', days },
  start_date: '2026-01-01',
  note: null,
  archived: false,
  shared_with_partner: false,
  created_at: '2026-01-01T00:00:00Z',
  ...extra,
});
const log = (habit_id: string, date: string): HabitLog => ({ habit_id, user_id: 'u', date, done: true });

function source(p: Partial<RingSource> = {}): RingSource {
  return {
    stepsByDay: new Map(),
    stepsGoal: 10000,
    waterByDay: new Map(),
    waterGoal: 2000,
    proteinByDay: new Map(),
    proteinGoal: 120,
    minutesByDay: new Map(),
    workoutDays: new Set(),
    activeDays: new Set(),
    events: [],
    trainingDaysPerWeek: null,
    habits: [],
    habitLogs: [],
    ...p,
  };
}

// 2026-12-09 ist ein Mittwoch
const WED = '2026-12-09';

describe('Ringstatus', () => {
  it('offen, geschlossen, übererfüllt, nicht geplant', () => {
    expect(statusOf(5, 10)).toBe('offen');
    expect(statusOf(10, 10)).toBe('geschlossen');
    expect(statusOf(11, 10)).toBe('uebererfuellt');
    expect(statusOf(0, 0)).toBe('nicht_geplant');
  });

  it('Bewegung: Fortschritt, zweite Runde und Vorlesetext', () => {
    const r = bewegungRing(6200, 10000);
    expect(r.progress).toBeCloseTo(0.62);
    expect(r.status).toBe('offen');
    expect(r.aria).toBe('Schritte: 6.200 von 10.000, 62 Prozent');
    expect(r.text).toBe('6.200 / 10.000');
    const over = bewegungRing(13500, 10000);
    expect(over.status).toBe('uebererfuellt');
    expect(over.progress).toBeCloseTo(1.35);
    expect(bewegungRing(10000, 10000).status).toBe('geschlossen');
  });

  it('fehlendes Ziel: Standardwert als Vorschlag', () => {
    const steps = bewegungRing(4000, null);
    expect(steps.goal).toBe(8000);
    expect(steps.goalSource).toBe('vorschlag');
    expect(wasserRing(500, null).goal).toBe(2000);
    expect(suggestProtein(70)).toBe(110);
    expect(suggestProtein(null)).toBe(100);
    const p = ernaehrungRing(55, null, 80);
    expect(p.goal).toBe(130);
    expect(p.goalSource).toBe('vorschlag');
    expect(ernaehrungRing(55, 120).goalSource).toBe('profil');
  });

  it('Wasser mit Dezimalkomma', () => {
    const r = wasserRing(1250, 2000);
    expect(r.text).toBe('1,25\u00a0l / 2\u00a0l');
    expect(r.aria).toContain('1,25 Liter von 2 Liter, 63 Prozent');
  });
});

describe('Training und Ruhetage', () => {
  it('Kalender: geplantes Training, Ruhetag, ungeplanter Tag in einer Planungswoche', () => {
    const events = [
      { event_date: '2026-12-07', kind: 'training' },
      { event_date: '2026-12-08', kind: 'ruhetag' },
    ];
    expect(trainingDayKind('2026-12-07', events, new Set(), null)).toBe('geplant');
    expect(trainingDayKind('2026-12-08', events, new Set(), null)).toBe('ruhetag');
    expect(trainingDayKind(WED, events, new Set(), null)).toBe('ruhetag');
    // wer trotzdem trainiert, bekommt den Training-Ring
    expect(trainingDayKind(WED, events, new Set([WED]), null)).toBe('frei');
    // nächste Woche ohne Planung → normaler Tag
    expect(trainingDayKind('2026-12-16', events, new Set(), null)).toBe('frei');
  });

  it('Wochenziel aus dem Profil erreicht → Ruhetag', () => {
    const active = new Set(['2026-12-07', '2026-12-08']);
    expect(trainingDayKind(WED, [], active, 2)).toBe('ruhetag');
    expect(trainingDayKind(WED, [], active, 3)).toBe('frei');
  });

  it('Ruhetag zählt Gewohnheiten, ohne Gewohnheiten nicht geplant', () => {
    const rest = trainingRing('ruhetag', 0, false, { planned: 3, done: 1, any: true });
    expect(rest.restDay).toBe(true);
    expect(rest.status).toBe('offen');
    expect(rest.label).toBe('Ruhetag');
    const empty = trainingRing('ruhetag', 0, false, { planned: 0, done: 0, any: false });
    expect(empty.status).toBe('nicht_geplant');
    expect(dayResult([empty, bewegungRing(10000, 10000)])).toBe('geschlossen');
  });

  it('geplanter Tag: erledigtes Workout schließt den Ring', () => {
    expect(trainingRing('geplant', 0, true, { planned: 0, done: 0, any: false }).status).toBe('geschlossen');
    expect(trainingRing('geplant', 20, false, { planned: 0, done: 0, any: false }).status).toBe('offen');
    expect(trainingRing('frei', 45, false, { planned: 0, done: 0, any: false }).status).toBe('uebererfuellt');
  });

  it('Workouts mit eigener Aktivität zählen nicht doppelt', () => {
    const t = trainingByDay(
      [{ activity_date: WED, duration_min: 40, workout_id: 'w1' }],
      [
        { id: 'w1', started_at: '2026-12-09T17:00:00Z', finished_at: '2026-12-09T17:45:00Z' },
        { id: 'w2', started_at: '2026-12-09T08:00:00Z', finished_at: '2026-12-09T08:25:00Z' },
      ],
    );
    expect(t.minutes.get(WED)).toBe(65);
    expect(t.workoutDays.has(WED)).toBe(true);
  });
});

describe('Tagesgrenze Europe/Berlin', () => {
  it('Mitternacht: Winterzeit (UTC+1) und Sommerzeit (UTC+2)', () => {
    expect(berlinDateOf('2026-12-09T22:59:00Z')).toBe('2026-12-09');
    expect(berlinDateOf('2026-12-09T23:00:00Z')).toBe('2026-12-10');
    expect(berlinDateOf('2026-07-01T21:59:00Z')).toBe('2026-07-01');
    expect(berlinDateOf('2026-07-01T22:00:00Z')).toBe('2026-07-02');
  });

  it('Workout über die Zeitumstellung: Minuten aus echter Dauer, Tag nach Berliner Zeit', () => {
    // 29.03.2026: 02:00 → 03:00. 00:30Z = 01:30 Uhr, 01:30Z = 03:30 Uhr – trotzdem 60 Minuten
    const t = trainingByDay([], [{ id: 'w', started_at: '2026-03-29T00:30:00Z', finished_at: '2026-03-29T01:30:00Z' }]);
    expect(t.minutes.get('2026-03-29')).toBe(60);
    // 25.10.2026: Workout endet 00:30 Uhr Sommerzeit → zählt für den 25.
    const late = trainingByDay([], [{ id: 'x', started_at: '2026-10-24T21:45:00Z', finished_at: '2026-10-24T22:30:00Z' }]);
    expect([...late.workoutDays]).toEqual(['2026-10-25']);
  });

  it('Ringe gehören zum Berliner Tag: Eintrag von gestern zählt heute nicht', () => {
    const src = source({ stepsByDay: new Map([['2026-12-08', 12000]]) });
    expect(ringFor('bewegung', '2026-12-08', src)!.status).toBe('uebererfuellt');
    expect(ringFor('bewegung', WED, src)!.status).toBe('offen');
  });
});

describe('Gewohnheiten', () => {
  it('nur heute fällige zählen, nicht geplante sind nicht offen', () => {
    const habits = [habit('a'), habit('b', [1]), habit('c', [3], { archived: true })];
    const r = gewohnheitenRing(habits, [log('a', WED)], WED);
    expect(r.goal).toBe(1);
    expect(r.status).toBe('geschlossen');
    expect(gewohnheitenRing([habit('b', [1])], [], WED).status).toBe('nicht_geplant');
    expect(gewohnheitenRing([], [], WED).status).toBe('einrichten');
  });

  it('X-mal pro Woche: erledigt zählt, erfülltes Wochenziel ist nicht mehr offen', () => {
    const weekly = habit('w', [], { schedule: { kind: 'weekly', times: 1 } });
    expect(gewohnheitenRing([weekly], [], WED).status).toBe('offen');
    expect(gewohnheitenRing([weekly], [log('w', '2026-12-07')], WED).status).toBe('nicht_geplant');
  });
});

describe('Rückgängig machen', () => {
  it('Eintrag weg → Ring wieder offen', () => {
    const logs = [{ date: WED, amount_ml: 1500 }, { date: WED, amount_ml: 500 }];
    const water = (rows: typeof logs) => sumByDay(rows, (r) => r.date, (r) => r.amount_ml);
    expect(ringFor('wasser', WED, source({ waterByDay: water(logs) }))!.status).toBe('geschlossen');
    expect(ringFor('wasser', WED, source({ waterByDay: water(logs.slice(0, 1)) }))!.status).toBe('offen');
    expect(gewohnheitenRing([habit('a')], [], WED).status).toBe('offen');
  });

  it('Eiweiß aus dem Speiseplan, unbekannte Rezepte zählen nicht', () => {
    const m = proteinByDay(
      [
        { plan_date: WED, recipe_id: 'r1', user_recipe_id: null },
        { plan_date: WED, recipe_id: null, user_recipe_id: 'x' },
        { plan_date: WED, recipe_id: null, user_recipe_id: null },
      ],
      new Map([['r1', 35], ['u:x', 20]]),
    );
    expect(m.get(WED)).toBe(55);
  });
});

describe('Tag, Streak und Woche', () => {
  const closed = (d: string) => [d, 10000] as const;
  const base = () =>
    source({
      stepsByDay: new Map([closed('2026-12-07'), closed('2026-12-08'), ['2026-12-09', 3000]]),
      proteinByDay: new Map([['2026-12-07', 120], ['2026-12-08', 130], ['2026-12-09', 10]]),
      minutesByDay: new Map([['2026-12-07', 30], ['2026-12-08', 60]]),
      activeDays: new Set(['2026-12-07', '2026-12-08']),
    });

  it('laufender Tag bricht den Streak nicht', () => {
    const s = ringStreak(base(), ['bewegung', 'training', 'ernaehrung'], WED, 10);
    expect(s.current).toBe(2);
  });

  it('vergangener offener Tag bricht den Streak', () => {
    const src = base();
    src.stepsByDay.set('2026-12-07', 100);
    expect(ringStreak(src, ['bewegung', 'training', 'ernaehrung'], WED, 10).current).toBe(1);
  });

  it('Woche: vergangene offene Tage sind verpasst, heute nie', () => {
    const src = base();
    src.stepsByDay.set('2026-12-07', 100);
    const w = weekRings(src, ['bewegung', 'training', 'ernaehrung'], WED);
    expect(w.map((d) => d.result)).toEqual(['offen', 'geschlossen', 'offen', 'zukunft', 'zukunft', 'zukunft', 'zukunft']);
    expect(w.map((d) => d.missed)).toEqual([true, false, false, false, false, false, false]);
  });

  it('kleine Ringe: nur mit Ziel oder Aufgabe, sonst "Einrichten"', () => {
    const src = source({ routines: [], routineSteps: [], supplements: [], checkinDays: new Set([WED]), habits: [habit('a', [1])] });
    const { big, chips } = dayRings(WED, src, ['bewegung', 'training', 'ernaehrung']);
    expect(big).toHaveLength(3);
    expect(chips.map((c) => `${c.id}:${c.status}`)).toEqual(['wasser:offen', 'routine_morgen:einrichten', 'checkin:geschlossen', 'supplements:einrichten']);
  });
});

describe('Als Nächstes', () => {
  it('mittags zuerst Wasser mit +250\u00a0ml', () => {
    const rings = [wasserRing(800, 2000), bewegungRing(2000, 8000)];
    const n = nextStep(rings, 14)!;
    expect(n.title).toBe('Noch 1,2\u00a0l Wasser');
    expect(n.action).toBe('wasser250');
  });
  it('alles zu → nichts', () => {
    expect(nextStep([wasserRing(2000, 2000)], 9)).toBeNull();
  });
});

describe('Auswahl der großen Ringe', () => {
  it('Standard, gültige Auswahl, ungültige fällt zurück', () => {
    expect(resolveHero(null)).toEqual(['bewegung', 'training', 'ernaehrung', 'wasser']);
    expect(resolveHero([{ id: 'wasser', visible: true }, { hero: ['gewohnheiten', 'wasser', 'bewegung', 'training'] }])).toEqual(['gewohnheiten', 'wasser', 'bewegung', 'training']);
    expect(resolveHero([{ hero: ['wasser', 'wasser', 'bewegung'] }])).toEqual(['bewegung', 'training', 'ernaehrung', 'wasser']);
  });
  it('Gespeicherte Auswahl mit drei Ringen bekommt den Trinkring dazu', () => {
    expect(resolveHero([{ hero: ['training', 'bewegung', 'gewohnheiten'] }])).toEqual(['training', 'bewegung', 'gewohnheiten', 'wasser']);
    expect(resolveHero([{ hero: ['wasser', 'bewegung', 'gewohnheiten'] }])).toEqual(['wasser', 'bewegung', 'gewohnheiten', 'training']);
  });
});
