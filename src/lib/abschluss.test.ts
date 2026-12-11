// Abschluss-Durchgang: Randfälle, die vorher nicht abgedeckt waren.
import { describe, expect, it } from 'vitest';
import { addDays, todayISO, weekKey } from './format';
import { addDaysB, berlinToday, daysBetween, isoWeekday, mondayOf } from './habits';
import { isoWeekNo } from './insights';
import { formatAmount, monthEnd, periodEnd, streakRestartText } from './together';
import { prevMonth, nextMonth } from './story';
import { NBSP, count, num, plural, unitText } from './text';
import { errorText } from './supabase';

describe('Berliner Kalendertag', () => {
  it('Tageswechsel um Mitternacht Berlin, nicht UTC', () => {
    // Winterzeit: 23:30 UTC = 00:30 Berlin am nächsten Tag
    expect(berlinToday(new Date('2026-12-10T23:30:00Z'))).toBe('2026-12-11');
    expect(berlinToday(new Date('2026-12-10T22:59:00Z'))).toBe('2026-12-10');
    // Sommerzeit: 22:30 UTC = 00:30 Berlin
    expect(berlinToday(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02');
    expect(berlinToday(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
  });

  it('todayISO nutzt Berlin, egal welche Gerätezeitzone', () => {
    expect(todayISO(new Date('2026-12-31T23:15:00Z'))).toBe('2027-01-01');
  });

  it('Umstellung auf Sommer- und Winterzeit verschiebt keine Tage', () => {
    // 29.03.2026 und 25.10.2026 sind die Umstellungstage
    expect(addDaysB('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDaysB('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDaysB('2026-10-24', 2)).toBe('2026-10-26');
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(daysBetween('2026-10-01', '2026-11-01')).toBe(31);
    expect(addDays('2026-10-25', -1)).toBe('2026-10-24');
    // 01:30 UTC am Umstellungstag = 03:30 Berlin (Sommerzeit), immer noch 29.03.
    expect(berlinToday(new Date('2026-03-29T01:30:00Z'))).toBe('2026-03-29');
  });
});

describe('Wochen (Mo–So) und ISO-Kalenderwochen', () => {
  it('Montag als Wochenbeginn, auch über Jahresgrenzen', () => {
    expect(isoWeekday('2026-12-13')).toBe(7);
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
    expect(mondayOf('2027-01-03')).toBe('2026-12-28');
    expect(weekKey('2027-01-01')).toBe('2026-12-28');
  });

  it('KW 53 und KW 1 richtig zugeordnet', () => {
    expect(isoWeekNo('2026-12-31')).toBe(53); // 2026 hat 53 Kalenderwochen
    expect(isoWeekNo('2027-01-03')).toBe(53);
    expect(isoWeekNo('2027-01-04')).toBe(1);
    expect(isoWeekNo('2025-12-29')).toBe(1); // gehört zu KW 1/2026
    expect(isoWeekNo('2026-01-01')).toBe(1);
  });
});

describe('Monats- und Jahreswechsel', () => {
  it('Monatsende inklusive Schaltjahr', () => {
    expect(monthEnd('2026-02-10')).toBe('2026-02-28');
    expect(monthEnd('2028-02-10')).toBe('2028-02-29');
    expect(monthEnd('2026-12-01')).toBe('2026-12-31');
  });
  it('Vor- und Folgemonat über den Jahreswechsel', () => {
    expect(prevMonth('2027-01')).toBe('2026-12');
    expect(nextMonth('2026-12')).toBe('2027-01');
  });
  it('Duell-Zeitraum über Monats- und Jahresgrenze', () => {
    expect(periodEnd('2026-12-28', 7)).toBe('2027-01-03');
    expect(periodEnd('2026-02-25', 7)).toBe('2026-03-03');
    expect(periodEnd('2026-12-11', 1)).toBe('2026-12-11');
  });
});

describe('Texte gemeinsamer Ziele und Streaks', () => {
  it('Mengen im deutschen Format', () => {
    expect(formatAmount(12345, 'schritte')).toBe('12.345');
    expect(formatAmount(12.34, 'km')).toBe('12,3');
    expect(formatAmount(2.5, 'workouts')).toBe('3');
  });
  it('Neustart-Text ohne Schuldzuweisung, mit richtigem Plural', () => {
    expect(streakRestartText(0)).not.toMatch(/versagt|verloren/i);
    expect(streakRestartText(1)).toContain('1 Tag.');
    expect(streakRestartText(5)).toContain('5 Tagen.');
  });
});

describe('Text-Helfer', () => {
  it('Singular und Plural', () => {
    expect(plural(1, 'Tag', 'Tage')).toBe('Tag');
    expect(plural(0, 'Tag', 'Tage')).toBe('Tage');
    expect(plural(2, 'Tag', 'Tage')).toBe('Tage');
    expect(plural(-1, 'Tag', 'Tage')).toBe('Tag');
  });
  it('Anzahl mit geschütztem Leerzeichen und deutschem Zahlformat', () => {
    expect(count(1, 'Satz', 'Sätze')).toBe(`1${NBSP}Satz`);
    expect(count(3, 'Satz', 'Sätze')).toBe(`3${NBSP}Sätze`);
    expect(count(0, 'Treffer', 'Treffer')).toBe(`0${NBSP}Treffer`);
    expect(count(1200, 'Schritt', 'Schritte')).toBe(`1.200${NBSP}Schritte`);
    expect(unitText(2.5, 'kg', 1)).toBe(`2,5${NBSP}kg`);
    expect(unitText(1200, 'kcal')).toBe(`1.200${NBSP}kcal`);
  });
  it('nie „NaN“ oder „undefined“', () => {
    expect(num(Number.NaN)).toBe('–');
    expect(num(Number.POSITIVE_INFINITY)).toBe('–');
    expect(count(Number.NaN, 'Tag', 'Tage')).not.toMatch(/NaN|undefined/);
  });
});

describe('Fehlermeldungen auf Deutsch', () => {
  it('übersetzt typische technische Meldungen', () => {
    expect(errorText({ message: 'Load failed' })).toBe('Keine Verbindung. Bitte prüfe dein Internet.');
    expect(errorText({ message: 'TypeError: Failed to fetch' })).toBe('Keine Verbindung. Bitte prüfe dein Internet.');
    expect(errorText({ message: 'new row for relation "body_measurements" violates check constraint "body_measurements_weight_check"' })).toMatch(/außerhalb des erlaubten Bereichs/);
    expect(errorText({ message: 'duplicate key value violates unique constraint' })).toBe('Diesen Eintrag gibt es schon.');
    expect(errorText({ message: 'JWT expired' })).toMatch(/Anmeldung ist abgelaufen/);
  });
  it('zeigt nie unbekannte englische Technikmeldungen', () => {
    expect(errorText({ message: 'column "foo" does not exist' })).toBe('Das hat nicht geklappt. Bitte versuch es noch einmal.');
    expect(errorText(new Error('Unexpected token < in JSON'))).toBe('Das hat nicht geklappt. Bitte versuch es noch einmal.');
  });
  it('lässt deutsche Meldungen der Datenbank durch', () => {
    expect(errorText({ message: 'Höchstens 10 Geräte' })).toBe('Höchstens 10 Geräte');
    expect(errorText({ message: 'Termin nicht gefunden' })).toBe('Termin nicht gefunden');
    expect(errorText({ message: 'Ungültiger Import-Schlüssel' })).toBe('Ungültiger Import-Schlüssel');
  });
});