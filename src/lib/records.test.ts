import { describe, expect, it } from 'vitest';
import { enduranceRecords, isFresh, seenKey, sortRecords, strengthRecords, toCelebrate } from './records';
import type { WorkoutLike } from './strength';
import type { RunLike } from './running';

const wo = (id: string, date: string, sets: [string, number | null, number][]): WorkoutLike => ({
  id,
  started_at: `${date}T10:00:00Z`,
  finished_at: `${date}T11:00:00Z`,
  sets: sets.map(([exercise_name, weight, reps]) => ({ exercise_name, weight, reps, is_warmup: false })),
});
const run = (id: string, date: string, km: number, min: number, type = 'Joggen'): RunLike => ({ id, type, activity_date: date, duration_min: min, distance_km: km });

const TODAY = '2026-12-21';

describe('Kraft-Rekorde', () => {
  it('zeigt je Übung den schwersten Satz mit seinem Datum', () => {
    const list = strengthRecords(
      [
        wo('1', '2026-12-01', [['Bankdrücken', 60, 8], ['Klimmzüge', null, 6]]),
        wo('2', '2026-12-10', [['Bankdrücken', 70, 5], ['Bankdrücken', 70, 6], ['Klimmzüge', null, 8]]),
        wo('3', '2026-12-18', [['Bankdrücken', 65, 8]]),
      ],
    );
    const bank = list.find((r) => r.title === 'Bankdrücken')!;
    expect(bank.value).toBe('70\u00a0kg × 6');
    expect(bank.detail).toBe('geschätztes Maximum ca. 84\u00a0kg');
    // 65 × 8 am 18.12. ist leichter – der schwerste Satz bleibt vom 10.12.
    expect(bank.date).toBe('2026-12-10');
    expect(bank.first).toBe(false);
    const klimm = list.find((r) => r.title === 'Klimmzüge')!;
    expect(klimm.value).toBe('8\u00a0Wdh.');
  });

  it('markiert das erste Training als Startwert, nicht als Rekord', () => {
    const [r] = strengthRecords([wo('1', '2026-12-20', [['Kniebeuge', 80, 5]])]);
    expect(r.first).toBe(true);
    expect(toCelebrate([r], null, TODAY)).toEqual([]);
    // Ein späteres leichteres Training ändert daran nichts
    const [r2] = strengthRecords([wo('1', '2026-12-10', [['Kniebeuge', 80, 5]]), wo('2', '2026-12-20', [['Kniebeuge', 70, 5]])]);
    expect(r2.first).toBe(true);
    // Ein schwererer Satz ist ein echter Rekord
    const [r3] = strengthRecords([wo('1', '2026-12-10', [['Kniebeuge', 80, 5]]), wo('2', '2026-12-20', [['Kniebeuge', 85, 3]])]);
    expect(r3).toMatchObject({ first: false, date: '2026-12-20', value: '85\u00a0kg × 3' });
    expect(toCelebrate([r3], null, TODAY)).toHaveLength(1);
  });

  it('ignoriert Aufwärmsätze und offene Workouts', () => {
    const w = wo('1', '2026-12-01', [['Kreuzheben', 100, 5]]);
    const warm: WorkoutLike = { ...wo('2', '2026-12-05', []), sets: [{ exercise_name: 'Kreuzheben', weight: 140, reps: 3, is_warmup: true }] };
    const open: WorkoutLike = { ...wo('3', '2026-12-06', [['Kreuzheben', 150, 1]]), finished_at: null };
    const [r] = strengthRecords([w, warm, open]);
    expect(r.value).toBe('100\u00a0kg × 5');
  });
});

describe('Ausdauer-Rekorde', () => {
  it('sammelt Laufen, Schritte und längste Einheit', () => {
    const list = enduranceRecords({
      activities: [run('1', '2026-12-01', 5, 30), run('2', '2026-12-15', 10, 55), { ...run('3', '2026-12-12', 0, 120), type: 'Radfahren', distance_km: null }],
      bestSteps: { day: '2026-12-19', steps: 18500 },
      stepDays: 30,
    });
    const by = (k: string) => list.find((r) => r.key === k)!;
    expect(by('lauf:laengster').value).toBe('10\u00a0km');
    expect(by('lauf:pace').value).toBe('ca. 5:30 /km');
    expect(by('lauf:5k').value).toBe('ca. 30:00');
    expect(by('schritte').value).toBe('18.500');
    expect(by('dauer')).toMatchObject({ value: '2\u00a0h', detail: 'Radfahren', date: '2026-12-12' });
  });

  it('der erste Lauf ist ein Startwert', () => {
    const list = enduranceRecords({ activities: [run('1', '2026-12-20', 5, 30)], bestSteps: null, stepDays: 0 });
    expect(list.every((r) => r.first)).toBe(true);
  });
});

describe('Feiern und Sortierung', () => {
  const recs = enduranceRecords({
    activities: [run('1', '2026-11-01', 5, 30), run('2', '2026-12-20', 8, 44)],
    bestSteps: { day: '2026-12-02', steps: 12000 },
    stepDays: 10,
  });

  it('feiert beim ersten Öffnen nur Rekorde der letzten 3 Tage', () => {
    expect(toCelebrate(recs, null, TODAY).map((r) => r.key)).toEqual(['lauf:laengster', 'lauf:pace', 'dauer']);
  });

  it('feiert nichts doppelt', () => {
    const seen = new Set(recs.map(seenKey));
    expect(toCelebrate(recs, seen, TODAY)).toEqual([]);
  });

  it('feiert einen verbesserten Rekord nach dem letzten Besuch (bis 14 Tage)', () => {
    const seen = new Set(recs.filter((r) => r.key !== 'schritte').map(seenKey));
    expect(toCelebrate(recs, seen, '2026-12-15').map((r) => r.key)).toEqual(['schritte']);
    expect(toCelebrate(recs, seen, '2026-12-30')).toEqual([]);
  });

  it('markiert Rekorde der letzten 7 Tage als neu und sortiert die neuesten nach oben', () => {
    const sorted = sortRecords(recs);
    expect(sorted[0].date).toBe('2026-12-20');
    expect(isFresh(sorted[0], TODAY)).toBe(true);
    expect(isFresh(recs.find((r) => r.key === 'schritte')!, TODAY)).toBe(false);
  });
});
