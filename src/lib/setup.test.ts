import { describe, expect, it } from 'vitest';
import {
  COUNTED_STEPS,
  ageFrom,
  cleanQuick,
  guidelines,
  mergeStatus,
  num,
  paceHint,
  parseSetupState,
  patchFrom,
  prefill,
  resumeStep,
  setupProgress,
  setupSupported,
  suggestWeekdays,
  withStatus,
} from './setup';
import { trainingDayKind } from './rings';
import type { Profile } from './types';

const TODAY = '2026-12-11';
const base = { weightKg: 80, heightCm: 180, birthYear: 1996, sex: 'm' as const, trainingDays: 3, today: TODAY };

describe('Eingabeprüfung', () => {
  it('liest Dezimalkomma und verwirft leer, negativ und Unsinn', () => {
    expect(num('72,5')).toBe(72.5);
    expect(num(' 80 ')).toBe(80);
    expect(num('')).toBeNull();
    expect(num('-5')).toBeNull();
    expect(num('abc')).toBeNull();
    expect(num(null)).toBeNull();
    expect(num(0)).toBeNull();
  });
  it('Alter nur in einem plausiblen Bereich', () => {
    expect(ageFrom(1996, TODAY)).toBe(30);
    expect(ageFrom(2020, TODAY)).toBeNull();
    expect(ageFrom(1850, TODAY)).toBeNull();
    expect(ageFrom(null, TODAY)).toBeNull();
  });
});

describe('Richtwerte', () => {
  it('Kalorien nach Mifflin-St Jeor mit Aktivitätsfaktor (Fitness halten)', () => {
    const g = guidelines({ ...base, goal: 'fitness' });
    // 10·80 + 6,25·180 − 5·30 + 5 = 1780; × 1,55 = 2759 → 2750
    expect(g.calories?.value).toBe(2750);
    expect(g.calories?.steps?.[0]).toContain('1.780');
    expect(g.missing).toEqual([]);
  });
  it('Defizit und Überschuss sind gedeckelt', () => {
    const lose = guidelines({ ...base, goal: 'abnehmen' });
    expect(lose.calories?.value).toBe(2250); // 2759 − 500 (20 % wären 552)
    const def = guidelines({ ...base, goal: 'definition' });
    expect(def.calories?.value).toBe(2500); // 2759 − 276
    const gain = guidelines({ ...base, goal: 'muskelaufbau' });
    expect(gain.calories?.value).toBe(3050); // 2759 + 276
  });
  it('nie unter die Untergrenze', () => {
    const g = guidelines({ weightKg: 45, heightCm: 150, birthYear: 1950, sex: 'w', trainingDays: 0, goal: 'abnehmen', today: TODAY });
    expect(g.calories!.value).toBeGreaterThanOrEqual(1200);
    expect(g.calories!.steps!.join(' ')).toContain('Untergrenze');
  });
  it('ohne Größe, Gewicht oder Geburtsjahr kein Kalorienwert, aber sinnvolle Startwerte', () => {
    const g = guidelines({ today: TODAY });
    expect(g.calories).toBeNull();
    expect(g.missing).toEqual(['Gewicht', 'Größe', 'Geburtsjahr']);
    expect(g.protein.value).toBe(100);
    expect(g.water.value).toBe(2000);
    expect(g.steps.value).toBe(8000);
  });
  it('Ausreißer werden ignoriert statt hochgerechnet', () => {
    const g = guidelines({ ...base, weightKg: 900, heightCm: 20 });
    expect(g.calories).toBeNull();
    expect(g.missing).toContain('Gewicht');
    expect(g.water.value).toBe(2000);
  });
  it('Eiweiß je Ziel, bei hohem BMI auf ein realistisches Bezugsgewicht', () => {
    expect(guidelines({ ...base, goal: 'muskelaufbau' }).protein.value).toBe(145); // 1,8 × 80
    expect(guidelines({ ...base, goal: 'definition' }).protein.value).toBe(160);
    expect(guidelines({ ...base, goal: 'fitness' }).protein.value).toBe(110);
    const heavy = guidelines({ ...base, weightKg: 140, goal: 'abnehmen' });
    expect(heavy.protein.value).toBe(145); // 81 kg × 1,8
    expect(heavy.protein.why).toContain('81\u00a0kg');
  });
  it('Wasser 35 ml/kg auf 250\u00a0ml gerundet und begrenzt', () => {
    expect(guidelines({ ...base, weightKg: 80 }).water.value).toBe(2750);
    expect(guidelines({ ...base, weightKg: 40 }).water.value).toBe(1500);
    expect(guidelines({ ...base, weightKg: 200 }).water.value).toBe(4000);
  });
  it('Schritte nach Level', () => {
    expect(guidelines({ level: 'anfaenger' }).steps.value).toBe(6000);
    expect(guidelines({ level: 'fortgeschritten' }).steps.value).toBe(8000);
    expect(guidelines({ level: 'profi' }).steps.value).toBe(10000);
  });
  it('Kohlenhydrate und Fett ergänzen die Kalorien', () => {
    const g = guidelines({ ...base, goal: 'fitness' });
    const sum = g.protein.value * 4 + g.carbs!.value * 4 + g.fat!.value * 9;
    expect(Math.abs(sum - g.calories!.value)).toBeLessThan(60);
  });
});

describe('Zieldatum', () => {
  it('realistisches Tempo: kein Hinweis', () => {
    expect(paceHint(80, 76, '2027-03-11', 'abnehmen', TODAY)).toBeNull();
  });
  it('zu schnelles Abnehmen: sanfter Hinweis, kein Zwang', () => {
    const h = paceHint(80, 70, '2027-01-08', 'abnehmen', TODAY);
    expect(h).toContain('kg pro Woche');
    expect(h).toContain('trotzdem');
  });
  it('zu schnelles Zunehmen, Datum in der Vergangenheit, widersprüchliches Ziel', () => {
    expect(paceHint(70, 76, '2027-01-08', 'muskelaufbau', TODAY)).toContain('0,5\u00a0kg');
    expect(paceHint(70, 65, '2026-12-01', 'abnehmen', TODAY)).toContain('nicht in der Zukunft');
    expect(paceHint(70, 75, '2027-06-01', 'abnehmen', TODAY)).toContain('über deinem');
  });
});

describe('Fortschritt des Assistenten', () => {
  it('liest nur gültige Einträge', () => {
    const s = parseSetupState({ steps: { profil: 'erledigt', wasser: 'kaputt', foo: 'erledigt', zusammenfassung: 'erledigt' }, last: 'wasser', finished: 'x' });
    expect(s).toEqual({ steps: { profil: 'erledigt' }, last: 'wasser' });
    expect(parseSetupState(null)).toEqual({ steps: {} });
    expect(parseSetupState([1, 2])).toEqual({ steps: {} });
  });
  it('zählt erledigt und bewusst übersprungen, unvollständig bleibt offen', () => {
    let s = parseSetupState({});
    expect(setupProgress(s)).toMatchObject({ total: COUNTED_STEPS.length, handled: 0, complete: false, next: 'profil' });
    s = withStatus(s, 'profil', 'erledigt');
    s = withStatus(s, 'ernaehrung', 'unvollstaendig');
    s = withStatus(s, 'wasser', 'uebersprungen');
    const p = setupProgress(s);
    expect(p).toMatchObject({ done: 1, skipped: 1, incomplete: 1, handled: 2, next: 'ernaehrung' });
    for (const id of COUNTED_STEPS) s = withStatus(s, id, 'uebersprungen');
    expect(setupProgress(s)).toMatchObject({ complete: true, next: null, open: 0 });
  });
  it('erledigt wird durch Weiter ohne Angaben nicht zurückgestuft', () => {
    expect(mergeStatus('erledigt', 'unvollstaendig')).toBe('erledigt');
    expect(mergeStatus('erledigt', 'uebersprungen')).toBe('uebersprungen');
    expect(mergeStatus(undefined, 'unvollstaendig')).toBe('unvollstaendig');
  });
  it('Fortsetzen startet beim zuletzt offenen Schritt', () => {
    expect(resumeStep({ steps: { profil: 'erledigt' }, last: 'wasser' })).toBe('wasser');
    expect(resumeStep({ steps: { profil: 'erledigt', wasser: 'erledigt' }, last: 'wasser' })).toBe('ernaehrung');
    const all = Object.fromEntries(COUNTED_STEPS.map((id) => [id, 'erledigt']));
    expect(resumeStep({ steps: all })).toBe('zusammenfassung');
  });
  it('nur verfügbar, wenn die Spalte existiert (Migration 013)', () => {
    expect(setupSupported({ id: 'a', setup_state: {} } as unknown as Profile)).toBe(true);
    expect(setupSupported({ id: 'a' } as unknown as Profile)).toBe(false);
  });
});

describe('Vorbelegen bestehender Werte', () => {
  it('vorhandener Wert bleibt, Vorschlag nur als Angebot', () => {
    expect(prefill(2500, 2750)).toEqual({ value: 2500, suggestion: 2750, existing: true });
    expect(prefill(2750, 2750)).toEqual({ value: 2750, suggestion: null, existing: true });
    expect(prefill(null, 2750)).toEqual({ value: null, suggestion: 2750, existing: false });
    expect(prefill([], [250, 500])).toEqual({ value: null, suggestion: [250, 500], existing: false });
  });
  it('leere Felder überschreiben nichts, nur echte Änderungen werden gespeichert', () => {
    const current = { water_goal_ml: 2500, steps_goal: 8000, protein_goal: null };
    expect(patchFrom(current, { water_goal_ml: null, steps_goal: 8000, protein_goal: 140 })).toEqual({ protein_goal: 140 });
    expect(patchFrom(current, { water_goal_ml: 3000 })).toEqual({ water_goal_ml: 3000 });
    expect(patchFrom({ training_weekdays: [1, 3] }, { training_weekdays: [] })).toEqual({});
  });
});

describe('Training und Trinken', () => {
  it('Wochentage gleichmäßig verteilt', () => {
    expect(suggestWeekdays(3)).toEqual([1, 3, 5]);
    expect(suggestWeekdays(null)).toEqual([1, 3, 5]);
    expect(suggestWeekdays(9)).toHaveLength(7);
  });
  it('feste Trainingstage steuern den Training-Ring (Berlin, Mo = 1)', () => {
    // 2026-12-11 ist ein Freitag
    expect(trainingDayKind(TODAY, [], new Set(), 3, [1, 3, 5])).toBe('geplant');
    expect(trainingDayKind('2026-12-12', [], new Set(), 3, [1, 3, 5])).toBe('ruhetag');
    // Kalender hat Vorrang
    expect(trainingDayKind('2026-12-12', [{ event_date: '2026-12-12', kind: 'training' }], new Set(), 3, [1, 3, 5])).toBe('geplant');
  });
  it('Schnellmengen sortiert, ohne Doppelte, begrenzt', () => {
    expect(cleanQuick([500, 250, 500, 30, 3000, 750, 1000, 330])).toEqual([250, 330, 500, 750]);
  });
});
