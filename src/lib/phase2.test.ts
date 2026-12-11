import { describe, expect, it } from 'vitest';
import { CATALOG, MUSCLES, alternatives, exerciseMeta, findCatalog, normalizeName } from './exerciseCatalog';
import {
  addToBests,
  bestsOf,
  e1rm,
  exerciseHistory,
  formatClock,
  generatePlans,
  muscleLevel,
  muscleSets,
  newPRs,
  restLeft,
  scheduleDates,
  stepFor,
  suggestProgression,
  weeklyStats,
  type SetLike,
} from './strength';

const s = (weight: number | null, reps: number, extra: Partial<SetLike> = {}): SetLike => ({ exercise_name: 'Bankdrücken', weight, reps, ...extra });

describe('Übungskatalog', () => {
  it('hat eindeutige IDs und nur gültige Muskeln', () => {
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length);
    for (const c of CATALOG) {
      expect(c.primary.length).toBeGreaterThan(0);
      for (const m of [...c.primary, ...c.secondary]) expect(MUSCLES).toContain(m);
    }
  });

  it('findet Übungen unabhängig von Schreibweise und über Aliase', () => {
    expect(normalizeName('  Bankdrücken ')).toBe('bankdrucken');
    expect(findCatalog('bankdrücken')?.id).toBe('bankdruecken');
    expect(findCatalog('Bench Press')?.id).toBe('bankdruecken');
    expect(findCatalog('Rückenstrecker')?.id).toBe('rueckenstrecker');
    expect(findCatalog('Fantasieübung')).toBeUndefined();
  });

  it('eigene Übung mit Muskeln hat Vorrang vor dem Katalog', () => {
    const custom = [{ name: 'Bankdrücken', primary_muscles: ['trizeps'], secondary_muscles: [] }];
    expect(exerciseMeta('Bankdrücken', custom)?.primary).toEqual(['trizeps']);
    expect(exerciseMeta('Bankdrücken', [{ name: 'Bankdrücken', primary_muscles: [] }])?.primary).toEqual(['brust']);
  });

  it('Alternativen: gleiche Muskeln/Bewegung, nach Ort gefiltert, ohne die Übung selbst', () => {
    const alt = alternatives('Kniebeuge', { location: 'zuhause' });
    expect(alt.length).toBeGreaterThan(0);
    expect(alt.map((a) => a.id)).not.toContain('kniebeuge');
    expect(alt.every((a) => a.location !== 'studio')).toBe(true);
    expect(alt[0].pattern).toBe('kniebeuge');
    expect(alternatives('Squat').map((a) => a.id)).not.toContain('kniebeuge');
    expect(alternatives('Unbekannt')).toEqual([]);
  });
});

describe('1RM und Rekorde', () => {
  it('schätzt das 1RM nach Epley, nur bis 12 Wiederholungen', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 5)).toBe(116.5);
    expect(e1rm(60, 10)).toBe(80);
    expect(e1rm(60, 13)).toBeNull();
    expect(e1rm(null, 5)).toBeNull();
    expect(e1rm(0, 5)).toBeNull();
  });

  it('erstes Mal ist kein Rekord, Aufwärmsätze zählen nie', () => {
    expect(newPRs(bestsOf([]), s(100, 5))).toEqual([]);
    const prev = bestsOf([s(80, 8), s(120, 1, { is_warmup: true })]);
    expect(prev.maxWeight).toBe(80);
    expect(newPRs(prev, s(200, 1, { is_warmup: true }))).toEqual([]);
  });

  it('erkennt Gewicht, 1RM, Wiederholungen und Satzvolumen', () => {
    const prev = bestsOf([s(80, 8), s(70, 10)]);
    expect(newPRs(prev, s(85, 6))).toEqual(['gewicht', 'e1rm']); // 1RM 102 > 101,5
    expect(newPRs(prev, s(82.5, 6))).toEqual(['gewicht']); // 1RM 99 < 101,5
    expect(newPRs(prev, s(80, 9))).toEqual(['e1rm', 'wdh', 'volumen']);
    expect(newPRs(prev, s(70, 11))).toEqual(['wdh', 'volumen']); // 770 > 640
    expect(newPRs(prev, s(70, 9))).toEqual([]);
    expect(newPRs(prev, s(60, 10))).toEqual([]); // 600 < 640, 1RM 80 < 101,5
  });

  it('Körpergewicht: mehr Wiederholungen ist ein Rekord', () => {
    const prev = bestsOf([s(null, 8)]);
    expect(newPRs(prev, s(null, 9))).toEqual(['wdh']);
    expect(newPRs(prev, s(null, 8))).toEqual([]);
  });

  it('addToBests verhindert doppelte Rekorde im selben Workout', () => {
    let b = bestsOf([s(80, 8)]);
    expect(newPRs(b, s(85, 5))).toContain('gewicht');
    b = addToBests(b, s(85, 5));
    expect(newPRs(b, s(85, 5))).toEqual([]);
    expect(b.count).toBe(2);
  });
});

describe('Progression', () => {
  const base = { repMin: 8, repMax: 12, step: 2.5 };

  it('ohne Daten: Startempfehlung', () => {
    const r = suggestProgression({ ...base, last: [] });
    expect(r.kind).toBe('start');
    expect(r.weight).toBeNull();
  });

  it('alle Sätze am oberen Ende → steigern um den Schritt', () => {
    const r = suggestProgression({ ...base, last: [s(60, 12), s(60, 12), s(60, 13)] });
    expect(r).toMatchObject({ kind: 'steigern', weight: 62.5, reps: 8 });
    expect(r.reason).toContain('60\u00a0kg');
  });

  it('RPE 10 bremst die Steigerung', () => {
    expect(suggestProgression({ ...base, last: [s(60, 12), s(60, 12, { rpe: 10 })] }).kind).toBe('halten');
  });

  it('im Bereich → gleiches Gewicht, eine Wiederholung mehr', () => {
    expect(suggestProgression({ ...base, last: [s(60, 10), s(60, 9)] })).toMatchObject({ kind: 'halten', weight: 60, reps: 10 });
  });

  it('Aufwärmsätze werden ignoriert', () => {
    const r = suggestProgression({ ...base, last: [s(100, 3, { is_warmup: true }), s(60, 12), s(60, 12)] });
    expect(r).toMatchObject({ kind: 'steigern', weight: 62.5 });
  });

  it('zweimal unter dem Bereich → reduzieren um ca. 10\u00a0%', () => {
    const r = suggestProgression({ ...base, last: [s(60, 6)], before: [s(60, 7)] });
    expect(r.kind).toBe('reduzieren');
    expect(r.weight).toBe(52.5);
    expect(suggestProgression({ ...base, last: [s(60, 6)] }).kind).toBe('halten');
  });

  it('Körpergewicht: Wiederholungen statt Gewicht', () => {
    expect(suggestProgression({ ...base, last: [s(null, 12), s(null, 12)] }).kind).toBe('steigern');
    expect(suggestProgression({ ...base, last: [s(null, 9)] })).toMatchObject({ kind: 'halten', reps: 10, weight: null });
  });

  it('Gewichtssprünge je Equipment', () => {
    expect(stepFor('Bankdrücken')).toBe(2.5);
    expect(stepFor('Seitheben')).toBe(1);
    expect(stepFor('Beinpresse')).toBe(5);
    expect(stepFor('Unbekannt')).toBe(2.5);
  });
});

describe('Pausentimer', () => {
  it('rechnet mit Zeitstempeln, nie negativ', () => {
    expect(restLeft(10_000, 0)).toBe(10);
    expect(restLeft(10_000, 9_001)).toBe(1);
    expect(restLeft(10_000, 12_000)).toBe(0);
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(0)).toBe('0:00');
  });
});

describe('Muskelvolumen', () => {
  it('Hauptmuskel 1, Nebenmuskel 0,5, Aufwärmsätze und Unbekanntes getrennt', () => {
    const r = muscleSets([
      s(80, 8),
      s(80, 8),
      s(40, 10, { is_warmup: true }),
      { exercise_name: 'Geheimübung', weight: 10, reps: 10 },
    ]);
    expect(r.sets.brust).toBe(2);
    expect(r.sets.trizeps).toBe(1);
    expect(r.sets.schultern).toBe(1);
    expect(r.sets.quadrizeps).toBe(0);
    expect(r.unknown).toEqual(['Geheimübung']);
  });

  it('Stufen für die Heatmap', () => {
    expect([0, 3, 7, 12, 25].map(muscleLevel)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('Wochenanalyse', () => {
  const w = (id: string, start: string, sets: SetLike[], minutes = 60) => ({
    id,
    started_at: start,
    finished_at: new Date(new Date(start).getTime() + minutes * 60000).toISOString(),
    sets,
  });

  it('ordnet Workouts nach Berliner Wochen (Sonntag spät = noch dieselbe Woche)', () => {
    // So, 13.12.2026 23:30 Berlin = 22:30 UTC
    const stats = weeklyStats([w('a', '2026-12-13T22:30:00Z', [s(50, 10)]), w('b', '2026-12-14T08:00:00Z', [s(50, 10), s(20, 10, { is_warmup: true })])], 2, '2026-12-15');
    expect(stats.map((x) => x.monday)).toEqual(['2026-12-07', '2026-12-14']);
    expect(stats[0]).toMatchObject({ workouts: 1, sets: 1, tonnage: 500 });
    expect(stats[1]).toMatchObject({ workouts: 1, sets: 1, tonnage: 500, minutes: 60 });
  });

  it('Übungsverlauf: bester Satz je Workout, älteste zuerst', () => {
    const hist = exerciseHistory(
      [w('2', '2026-12-08T10:00:00Z', [s(82.5, 5), s(80, 8)]), w('1', '2026-12-01T10:00:00Z', [s(80, 6)]), { id: 'x', started_at: '2026-12-09T10:00:00Z', finished_at: null, sets: [s(200, 1)] }],
      'Bankdrücken',
    );
    expect(hist.map((h) => h.workoutId)).toEqual(['1', '2']);
    expect(hist[1]).toMatchObject({ topWeight: 82.5, topReps: 5, bestE1rm: 101.5, sets: 2 });
  });
});

describe('Plan-Generator', () => {
  it('erzeugt je nach Tagen die passenden Pläne ohne doppelte Übungen pro Plan', () => {
    for (const days of [2, 3, 4, 5] as const) {
      const plans = generatePlans({ days, location: 'studio', level: 2, goal: 'muskelaufbau' });
      expect(plans.length).toBe(days);
      for (const p of plans) {
        expect(p.exercises.length).toBeGreaterThanOrEqual(4);
        expect(new Set(p.exercises.map((e) => e.name)).size).toBe(p.exercises.length);
        for (const e of p.exercises) expect(findCatalog(e.name)).toBeDefined();
      }
    }
  });

  it('Ganzkörper-Pläne wiederholen keine Übung, solange es Alternativen gibt', () => {
    for (const location of ['studio', 'zuhause'] as const) {
      const all = generatePlans({ days: 3, location, level: 2, goal: 'muskelaufbau' }).flatMap((p) => p.exercises.map((e) => e.name));
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('Zuhause nur Übungen, die dort gehen; Einsteiger keine Level-3-Übungen', () => {
    const plans = generatePlans({ days: 3, location: 'zuhause', level: 1, goal: 'fitness' });
    for (const e of plans.flatMap((p) => p.exercises)) {
      const c = findCatalog(e.name)!;
      expect(c.location).not.toBe('studio');
      expect(c.level).toBe(1);
      expect(e.rep_min).toBeLessThanOrEqual(e.rep_max);
    }
  });

  it('Kraft-Ziel: schwere Grundübungen mit langen Pausen', () => {
    const plans = generatePlans({ days: 4, location: 'studio', level: 3, goal: 'kraft' });
    const first = plans[0].exercises[0];
    expect(first).toMatchObject({ sets: 4, rep_min: 4, rep_max: 6, rest_seconds: 150 });
  });

  it('Termine: nur an den gewählten Wochentagen, ab morgen', () => {
    const d = scheduleDates([1, 4], 2, '2026-12-10'); // Do
    expect(d).toEqual(['2026-12-14', '2026-12-17', '2026-12-21', '2026-12-24']);
  });
});
