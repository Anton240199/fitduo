import { describe, expect, it } from 'vitest';
import { change, compareText, headline, totals } from './workoutSummary';
import { shouldClose, SWIPE_CLOSE_PX } from '../components/Sheet';

describe('Erfolgsbildschirm', () => {
  it('zählt nur Arbeitssätze und findet den besten Satz', () => {
    const t = totals([
      { name: 'Bankdrücken', sets: [{ weight: 40, reps: 10, warmup: true }, { weight: 60, reps: 8, warmup: false }, { weight: 60, reps: 10, warmup: false }, { weight: 55, reps: 12, warmup: false }] },
      { name: 'Klimmzüge', sets: [{ weight: null, reps: 6, warmup: false }, { weight: null, reps: 8, warmup: false }] },
      { name: 'Nur Aufwärmen', sets: [{ weight: 20, reps: 10, warmup: true }] },
    ]);
    expect(t.sets).toBe(5);
    expect(t.tonnage).toBe(60 * 8 + 60 * 10 + 55 * 12);
    expect(t.reps).toBe(8 + 10 + 12 + 6 + 8);
    expect(t.lines).toEqual([
      { name: 'Bankdrücken', sets: 3, best: { weight: 60, reps: 10 } },
      { name: 'Klimmzüge', sets: 2, best: { weight: null, reps: 8 } },
    ]);
  });

  it('vergleicht mit dem letzten Mal', () => {
    expect(change(1100, 1000)).toBe(10);
    expect(change(900, 1000)).toBe(-10);
    expect(change(500, 0)).toBeNull();
    expect(change(500, null)).toBeNull();
    expect(compareText(null)).toBeNull();
    expect(compareText(12)).toMatch(/12\u00a0% mehr/);
    expect(compareText(-20)).toMatch(/20\u00a0% weniger/);
    expect(compareText(2)).toMatch(/konstant/);
  });

  it('Überschrift: Rekorde zuerst, dann Steigerung', () => {
    expect(headline(2, 20)).toBe('2 neue Rekorde!');
    expect(headline(1, null)).toBe('Neuer Rekord!');
    expect(headline(0, 8)).toBe('Stärker als letztes Mal');
    expect(headline(0, 2)).toBe('Workout geschafft');
    expect(headline(0, null)).toBe('Workout geschafft');
  });
});

describe('Fenster per Wischen schließen', () => {
  it('schließt bei langem Weg oder schnellem Schwung', () => {
    expect(shouldClose(SWIPE_CLOSE_PX, 800)).toBe(true);
    expect(shouldClose(60, 60)).toBe(true);
    expect(shouldClose(60, 400)).toBe(false);
    expect(shouldClose(30, 10)).toBe(false);
    expect(shouldClose(-50, 10)).toBe(false);
  });
});
