import { describe, expect, it } from 'vitest';
import { collectTexts, findIssues } from '../../scripts/text-rules.mjs';
import { count, num, plural, unitText } from './text';
import { errorText } from './supabase';

// Regressionstest Sprache: alle sichtbaren Texte aus src/ und den Edge Functions
// müssen die Regeln aus SPRACHPRUEFUNG.md einhalten.
describe('Sprachregeln', () => {
  const texts = collectTexts();

  it('findet die Oberflächentexte', () => {
    expect(texts.length).toBeGreaterThan(2500);
  });

  it('keine typischen Fehler (Typografie, Englisch, Platzhalter, Plural, Einheiten)', () => {
    const issues = findIssues(texts).map((f) => `[${f.cat}] ${f.msg} – ${f.file}:${f.line} „${f.text}“`);
    expect(issues).toEqual([]);
  });

  it('die Regeln schlagen bei typischen Fehlern an', () => {
    const bad = [
      'Lädt...',
      'Training - heute',
      'Das  ist doppelt',
      'Wert : 3',
      'Er sagte "Hallo"',
      'Los geht\'s',
      '5 kg Gewicht',
      '62% geschafft',
      'z.B. Obst',
      '30 Min vorher',
      '3 Schritt(e) offen',
      'Speichern fehlgeschlagen: undefined',
      'Smart Insights',
      'Mit einem Tap',
      'Konnte nicht speichern',
      'Checkin starten',
      'Bitte waehle aus',
      'Click here',
    ].map((text, i) => ({ file: 'test.tsx', line: i + 1, text }));
    const hit = new Set(findIssues(bad).map((f) => f.line));
    expect(bad.filter((b) => !hit.has(b.line)).map((b) => b.text)).toEqual([]);
  });

  it('korrekte Texte bleiben unauffällig', () => {
    const good = [
      'Lädt …',
      'Training – heute',
      '5\u00a0kg Gewicht',
      '62\u00a0% geschafft',
      'z.\u00a0B. Obst',
      'vor 5\u00a0Min.',
      'Er sagte „Hallo“',
      'Los geht’s',
      'Sie bleiben privat.',
    ].map((text, i) => ({ file: 'test.tsx', line: i + 1, text }));
    expect(findIssues(good)).toEqual([]);
  });
});

describe('Text-Helfer', () => {
  it('Plural und Zahl mit Einheit', () => {
    expect(plural(1, 'Satz', 'Sätze')).toBe('Satz');
    expect(plural(0, 'Satz', 'Sätze')).toBe('Sätze');
    expect(count(3, 'Satz', 'Sätze')).toBe('3\u00a0Sätze');
    expect(count(1, 'Portion', 'Portionen')).toBe('1\u00a0Portion');
    expect(num(1234.5, 1)).toBe('1.234,5');
    expect(unitText(2.5, 'km', 1)).toBe('2,5\u00a0km');
  });

  it('Fehlertexte sind deutsch und ohne Technik', () => {
    for (const raw of ['Failed to fetch', 'Load failed', 'JWT expired', 'duplicate key value violates unique constraint', 'some unknown error']) {
      const t = errorText(new Error(raw));
      expect(t).not.toMatch(/failed|error|jwt|duplicate|unknown/i);
      expect(t).toMatch(/\.$/);
    }
  });
});
