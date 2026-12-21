// Fokus-Durchgang: persönliche Ziele, Einstellungen im Layout-Feld, Wochenüberblick
import { describe, expect, it } from 'vitest';
import type { Profile } from './types';
import { dayGoals, formatGoal, goalPatch, openGoals, parseGoal } from './goals';
import { resolvePrefs, withPrefs } from './prefs';
import { arrangeToday, defaultLayout, resolveLayout, serializeLayout } from './dashboard';
import { resolveHero, trainingRing } from './rings';
import { formatLiters, formatMl } from './water';
import { weekOverview } from './week';

const base = { id: 'u', name: 'Alex', steps_goal: null, water_goal_ml: null, protein_goal: null, dashboard_layout: null } as unknown as Profile;
const noHabits = { planned: 0, done: 0, any: false };

describe('Persönliche Ziele', () => {
  it('Ohne Festlegung ist nichts ein eigenes Ziel; gerechnet wird mit Startwerten', () => {
    const goals = dayGoals(base, 80);
    expect(goals.map((g) => g.own)).toEqual([null, null, null, null]);
    expect(openGoals(base)).toEqual(['schritte', 'training', 'eiweiss', 'wasser']);
    // 8.000 Schritte und 2 l rechnet auch die Datenbank
    expect(goals.find((g) => g.id === 'schritte')!.counted).toBe(8000);
    expect(goals.find((g) => g.id === 'wasser')!.counted).toBe(2000);
    expect(goals.find((g) => g.id === 'training')!.counted).toBe(30);
  });

  it('Ein eigenes Ziel zählt, der Vorschlag bleibt davon getrennt', () => {
    const g = dayGoals({ ...base, water_goal_ml: 3000 }, 80).find((x) => x.id === 'wasser')!;
    expect([g.own, g.counted]).toEqual([3000, 3000]);
    expect(g.suggestion).not.toBe(3000);
    expect(openGoals({ ...base, water_goal_ml: 3000 })).not.toContain('wasser');
  });

  it('Gespeichert wird nur, was geändert wurde', () => {
    expect(goalPatch(base, { wasser: 2500 })).toEqual({ water_goal_ml: 2500 });
    expect(goalPatch(base, { eiweiss: null })).toEqual({ protein_goal: null });
    expect(goalPatch(base, {})).toEqual({});
  });

  it('Trainingsdauer lässt Karten und Ringe unberührt', () => {
    const stored = serializeLayout([{ id: 'wasser', visible: false }], ['wasser', 'bewegung', 'training']);
    const patch = goalPatch({ ...base, dashboard_layout: stored } as unknown as Profile, { training: 45 });
    expect(resolvePrefs(patch.dashboard_layout).activeMin).toBe(45);
    expect(resolveHero(patch.dashboard_layout)).toEqual(['wasser', 'bewegung', 'training', 'ernaehrung']);
    expect(resolveLayout(patch.dashboard_layout).find((l) => l.id === 'wasser')!.visible).toBe(false);
  });

  it('Mit Einrichtungsassistent gelten Schritte und Trinken dort als erledigt', () => {
    const p = goalPatch({ ...base, setup_state: {} } as unknown as Profile, { schritte: 9000 });
    expect(p.steps_goal).toBe(9000);
    expect((p.setup_state as { steps: Record<string, string> }).steps).toMatchObject({ schritte: 'erledigt' });
  });

  it('Eingaben: Tausenderpunkt, Grenzen, Unsinn', () => {
    expect(parseGoal('schritte', '8.500')).toBe(8500);
    expect(parseGoal('schritte', '500')).toBeNull();
    expect(parseGoal('wasser', '8000')).toBe(8000);
    expect(parseGoal('wasser', '8001')).toBeNull();
    expect(parseGoal('training', '2,5')).toBeNull();
    expect(parseGoal('eiweiss', '')).toBeNull();
    expect(formatGoal('wasser', 2750)).toBe('2,75 l');
  });

  it('Training-Ring: eigenes Ziel, Startwert gekennzeichnet, Workout schließt immer', () => {
    const start = trainingRing('geplant', 20, false, noHabits);
    expect(start).toMatchObject({ goal: 30, goalSource: 'vorschlag' });
    expect(start.aria).toContain('Startwert');
    const own = trainingRing('geplant', 45, false, noHabits, 60);
    expect(own).toMatchObject({ goal: 60, goalSource: 'profil' });
    expect(own.status).not.toBe('geschlossen');
    expect(trainingRing('geplant', 20, true, noHabits, 60).status).toBe('geschlossen');
  });
});

describe('Einstellungen im Layout-Feld', () => {
  it('Standard: Gemeinsames sichtbar, kein Minutenziel', () => {
    for (const v of [null, undefined, [], 'kaputt', [{ prefs: null }], [{ prefs: { solo: 'ja', activeMin: -3 } }]])
      expect(resolvePrefs(v)).toEqual({ solo: false, activeMin: null, goalsLater: false });
  });

  it('Nur Einstellungen gespeichert: Layout bleibt Standard', () => {
    const stored = withPrefs(null, { solo: true });
    expect(resolveLayout(stored)).toEqual(defaultLayout());
    expect(resolvePrefs(stored).solo).toBe(true);
  });

  it('Änderungen erhalten die übrigen Einstellungen, es bleibt bei einem Eintrag', () => {
    const s = withPrefs(withPrefs(null, { activeMin: 45 }), { solo: true });
    expect(resolvePrefs(s)).toEqual({ solo: true, activeMin: 45, goalsLater: false });
    expect(s).toHaveLength(1);
  });

  it('Dashboard speichern verliert keine Einstellung', () => {
    const s = serializeLayout(defaultLayout(), resolveHero(null), withPrefs(null, { solo: true, activeMin: 20 }));
    expect(resolvePrefs(s)).toMatchObject({ solo: true, activeMin: 20 });
  });
});

const ids = (l: ReturnType<typeof defaultLayout>) => l.filter((x) => x.visible).map((x) => x.id);

describe('Heute', () => {
  it('„Deine Woche“ steht ohne Aufklappen da, auch wenn viel offen ist', () => {
    const a = arrangeToday(ids(defaultLayout()), () => 'offen');
    expect(a.cards).toHaveLength(5);
    expect(a.cards[a.cards.length - 1]).toBe('wochenblick');
  });
  it('Ausgeblendet bleibt ausgeblendet', () => {
    const l = defaultLayout().map((x) => (x.id === 'wochenblick' ? { ...x, visible: false } : x));
    const a = arrangeToday(ids(l), () => 'offen');
    expect([...a.cards, ...a.more, ...a.done]).not.toContain('wochenblick');
  });
});

describe('Wasser: eine Schreibweise', () => {
  it('Liter überall mit denselben Nachkommastellen', () => {
    expect(formatLiters(1250)).toBe('1,25 l');
    expect(formatMl(1250)).toBe(formatLiters(1250));
    expect(formatMl(250)).toBe('250 ml');
  });
});

describe('Wochenüberblick', () => {
  // Mittwoch, 16.12.2026; Woche 14.–20.12.
  const today = '2026-12-16';
  const empty = { events: [], workouts: [], activities: [] };
  const at = (w: ReturnType<typeof weekOverview>, d: string) => w.days.find((x) => x.date === d)!;

  it('Leere Woche', () => {
    const w = weekOverview(today, empty);
    expect(w).toMatchObject({ empty: true, doneDays: 0, goal: null, reached: false, next: null });
    expect(w.days.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('Geplant, erledigt, nicht gemacht und Ruhetag', () => {
    const w = weekOverview(today, {
      ...empty,
      events: [
        { event_date: '2026-12-14', kind: 'training', title: 'Push' },
        { event_date: '2026-12-15', kind: 'training', title: 'Pull' },
        { event_date: '2026-12-17', kind: 'ruhetag', title: null },
        { event_date: '2026-12-18', kind: 'training', title: 'Beine' },
        { event_date: '2026-12-22', kind: 'training', title: 'nächste Woche' },
      ],
      workouts: [{ id: 'w1', finished_at: '2026-12-14T18:00:00Z', plan_name: 'Push' }],
      daysPerWeek: 3,
    });
    expect(at(w, '2026-12-14').state).toBe('erledigt');
    expect(at(w, '2026-12-15').state).toBe('offen');
    expect(at(w, '2026-12-17').state).toBe('ruhetag');
    expect(at(w, '2026-12-18')).toMatchObject({ state: 'geplant', planned: ['Beine'] });
    expect(w).toMatchObject({ doneDays: 1, goal: 3, reached: false, next: { date: '2026-12-18', title: 'Beine' } });
  });

  it('Feste Trainingstage gelten nur, wenn im Kalender nichts geplant ist', () => {
    expect(at(weekOverview(today, { ...empty, weekdays: [5] }), '2026-12-18').state).toBe('geplant');
    const w = weekOverview(today, { ...empty, weekdays: [5], events: [{ event_date: '2026-12-19', kind: 'training', title: 'Lauf' }] });
    expect(at(w, '2026-12-18').state).toBe('frei');
    expect(at(w, '2026-12-19').state).toBe('geplant');
  });

  it('Workout und seine Aktivität zählen einmal, zwei Trainings am Tag sind ein Trainingstag', () => {
    const w = weekOverview(today, {
      ...empty,
      workouts: [{ id: 'w1', finished_at: '2026-12-15T18:00:00Z', plan_name: 'Pull' }],
      activities: [
        { activity_date: '2026-12-15', duration_min: 50, type: 'Krafttraining', workout_id: 'w1' },
        { activity_date: '2026-12-15', duration_min: 20, type: 'Joggen' },
      ],
      daysPerWeek: 1,
    });
    expect(at(w, '2026-12-15').done).toEqual(['Pull', 'Joggen, 20 min']);
    expect(w).toMatchObject({ doneDays: 1, reached: true });
  });

  it('Spätes Workout zählt zum Berliner Tag', () => {
    const w = weekOverview(today, { ...empty, workouts: [{ id: 'w', finished_at: '2026-12-14T23:30:00Z', plan_name: null }] });
    expect(at(w, '2026-12-15').done).toEqual(['Workout']);
  });

  it('Andere Termine sind kein Training', () => {
    const w = weekOverview(today, { ...empty, events: [{ event_date: '2026-12-16', kind: 'termin', title: 'Zahnarzt' }] });
    expect(at(w, '2026-12-16')).toMatchObject({ state: 'frei', other: ['Zahnarzt'] });
    expect(w.empty).toBe(false);
  });
});
