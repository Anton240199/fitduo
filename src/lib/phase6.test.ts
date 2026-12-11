import { describe, expect, it } from 'vitest';
import {
  AREAS,
  DAY_SUCCESS,
  SUGGESTIONS,
  calendar,
  dayResult,
  doneKey,
  dueReflections,
  programStreak,
  reflectableWeeks,
  startOptions,
  suggestionsFor,
  summary,
  tasksOn,
  timeline,
  todayText,
  validLength,
  weekRange,
  type Pause,
  type Task,
} from './glowup';

// 2026-03-02 ist ein Montag; am 29.03.2026 beginnt die Sommerzeit
const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id,
  program_id: 'p',
  title: id,
  emoji: '✅',
  area: 'fitness',
  kind: 'eigen',
  ref_id: null,
  days: [1, 2, 3, 4, 5, 6, 7],
  position: 0,
  created_on: '2026-03-02',
  archived_on: null,
  ...extra,
});
const pause = (start: string, end: string | null): Pause => ({ id: start, program_id: 'p', start_date: start, end_date: end });
const done = (...keys: [string, string][]) => new Set(keys.map(([t, d]) => doneKey(t, d)));

describe('Glow-up: Programmtage und Pausen', () => {
  it('ohne Pause: Länge und Ende stimmen, auch über die Zeitumstellung', () => {
    const tl = timeline({ start_date: '2026-03-20', length_days: 14 }, [], '2026-03-30');
    expect(tl.days).toHaveLength(14);
    expect(tl.endDate).toBe('2026-04-02');
    expect(tl.dayNo).toBe(11);
    expect(tl.state).toBe('laeuft');
  });

  it('abgeschlossene Pause verlängert das Programm um die Pausentage', () => {
    const tl = timeline({ start_date: '2026-03-02', length_days: 14 }, [pause('2026-03-05', '2026-03-07')], '2026-03-10');
    expect(tl.pausedDays).toBe(3);
    expect(tl.days).not.toContain('2026-03-06');
    expect(tl.endDate).toBe('2026-03-18');
    expect(tl.dayNo).toBe(6);
  });

  it('laufende Pause: Zustand pausiert, heute ist kein Programmtag, Ende verschiebt sich', () => {
    const tl = timeline({ start_date: '2026-03-02', length_days: 14 }, [pause('2026-03-09', null)], '2026-03-11');
    expect(tl.state).toBe('pausiert');
    expect(tl.dayNo).toBeNull();
    expect(tl.endDate).toBe('2026-03-18');
  });

  it('geplant und vorbei', () => {
    expect(timeline({ start_date: '2026-03-10', length_days: 14 }, [], '2026-03-09').state).toBe('geplant');
    expect(timeline({ start_date: '2026-03-02', length_days: 14 }, [], '2026-03-16').state).toBe('vorbei');
  });
});

describe('Glow-up: Tagesaufgaben', () => {
  it('berücksichtigt Wochentage, Beginn und Archiv', () => {
    const tasks = [
      task('a'),
      task('b', { days: [1, 3, 5] }),
      task('c', { created_on: '2026-03-04' }),
      task('d', { archived_on: '2026-03-03' }),
    ];
    expect(tasksOn(tasks, '2026-03-02').map((t) => t.id).sort()).toEqual(['a', 'b', 'd']); // Montag
    expect(tasksOn(tasks, '2026-03-03').map((t) => t.id).sort()).toEqual(['a']); // Dienstag, d archiviert
    expect(tasksOn(tasks, '2026-03-04').map((t) => t.id).sort()).toEqual(['a', 'b', 'c']);
  });

  it('Tag geschafft ab 80\u00a0%', () => {
    const tasks = ['a', 'b', 'c', 'd', 'e'].map((id) => task(id));
    expect(DAY_SUCCESS).toBe(0.8);
    const d = '2026-03-02';
    expect(dayResult(tasks, d, done(['a', d], ['b', d], ['c', d])).ok).toBe(false);
    const r = dayResult(tasks, d, done(['a', d], ['b', d], ['c', d], ['d', d]));
    expect(r).toEqual({ done: 4, total: 5, pct: 80, ok: true });
    expect(dayResult([], d, new Set()).ok).toBe(false);
  });
});

describe('Glow-up: Programm-Streak', () => {
  const tasks = [task('a')];
  it('zählt geschaffte Tage, überspringt Pausen, heute offen bricht nicht', () => {
    const pauses = [pause('2026-03-04', '2026-03-04')];
    const tl = timeline({ start_date: '2026-03-02', length_days: 14 }, pauses, '2026-03-06');
    const d = done(['a', '2026-03-02'], ['a', '2026-03-03'], ['a', '2026-03-05']);
    expect(programStreak(tl, tasks, d, '2026-03-06')).toEqual({ current: 3, longest: 3 });
  });

  it('ein verpasster Tag beendet den aktuellen Streak, der längste bleibt', () => {
    const tl = timeline({ start_date: '2026-03-02', length_days: 14 }, [], '2026-03-07');
    const d = done(['a', '2026-03-02'], ['a', '2026-03-03'], ['a', '2026-03-04'], ['a', '2026-03-06']);
    expect(programStreak(tl, tasks, d, '2026-03-07')).toEqual({ current: 1, longest: 3 });
  });

  it('Tage ohne geplante Aufgaben sind kein Fehltag', () => {
    const weekdays = [task('w', { days: [1, 2, 3, 4, 5] })];
    const tl = timeline({ start_date: '2026-03-02', length_days: 14 }, [], '2026-03-09');
    const d = done(...['02', '03', '04', '05', '06', '09'].map((x) => ['w', `2026-03-${x}`] as [string, string]));
    expect(programStreak(tl, weekdays, d, '2026-03-09').current).toBe(6);
  });
});

describe('Glow-up: Kalender', () => {
  it('Wochenraster mit Zuständen', () => {
    const tasks = [task('a'), task('b')];
    const pauses = [pause('2026-03-04', '2026-03-04')];
    const tl = timeline({ start_date: '2026-03-03', length_days: 7 }, pauses, '2026-03-06');
    const d = done(['a', '2026-03-03'], ['b', '2026-03-03'], ['a', '2026-03-05']);
    const weeks = calendar(tl, pauses, tasks, d, '2026-03-06');
    expect(weeks).toHaveLength(2);
    const byDate = new Map(weeks.flat().map((c) => [c.date, c.state]));
    expect(byDate.get('2026-03-02')).toBe('aussen');
    expect(byDate.get('2026-03-03')).toBe('voll');
    expect(byDate.get('2026-03-04')).toBe('pause');
    expect(byDate.get('2026-03-05')).toBe('teil');
    expect(byDate.get('2026-03-06')).toBe('offen');
    expect(byDate.get('2026-03-07')).toBe('zukunft');
    expect(byDate.get('2026-03-10')).toBe('zukunft'); // letzter Programmtag nach der Pause
  });
});

describe('Glow-up: Kalender mit Pause am Starttag', () => {
  it('zeigt den Pausentag am Start', () => {
    const pauses = [pause('2026-03-03', null)];
    const tl = timeline({ start_date: '2026-03-03', length_days: 7 }, pauses, '2026-03-03');
    const cells = calendar(tl, pauses, [task('a')], new Set(), '2026-03-03').flat();
    expect(cells.find((c) => c.date === '2026-03-03')?.state).toBe('pause');
    expect(tl.days[0]).toBe('2026-03-04');
  });
});

describe('Glow-up: Wochenreflexion', () => {
  it('Reflexion erst, wenn die Woche vorbei ist; fehlende neueste zuerst', () => {
    const tl = timeline({ start_date: '2026-03-02', length_days: 30 }, [], '2026-03-16');
    expect(reflectableWeeks(tl, '2026-03-14')).toEqual([1]);
    expect(reflectableWeeks(tl, '2026-03-15')).toEqual([1, 2]);
    expect(dueReflections(tl, [{ week_no: 1 }], '2026-03-16')).toEqual([2]);
    expect(weekRange(tl, 5)).toEqual({ from: '2026-03-30', to: '2026-03-31' }); // Restwoche mit 2 Tagen
  });
});

describe('Glow-up: Abschlussübersicht', () => {
  it('Quoten pro Aufgabe und Bereich, laufender Tag zählt erst wenn geschafft', () => {
    const tasks = [task('a', { area: 'schlaf' }), task('b', { area: 'lesen' })];
    const tl = timeline({ start_date: '2026-03-02', length_days: 7 }, [], '2026-03-05');
    const d = done(['a', '2026-03-02'], ['a', '2026-03-03'], ['a', '2026-03-04'], ['b', '2026-03-02']);
    const s = summary(tl, tasks, d, '2026-03-05');
    expect(s.plannedDays).toBe(3);
    expect(s.successDays).toBe(1);
    expect(s.plannedTasks).toBe(6);
    expect(s.doneTasks).toBe(4);
    expect(s.rate).toBe(67);
    expect(s.perArea).toEqual([
      { area: 'schlaf', rate: 100 },
      { area: 'lesen', rate: 33 },
    ]);
    expect(s.best?.task.id).toBe('a');
  });

  it('nach dem Ende zählt nur bis zum letzten Programmtag', () => {
    const tl = timeline({ start_date: '2026-03-02', length_days: 7 }, [], '2026-03-20');
    const s = summary(tl, [task('a')], done(['a', '2026-03-02']), '2026-03-20');
    expect(s.plannedDays).toBe(7);
    expect(s.rate).toBe(14);
  });
});

describe('Glow-up: Vorschläge und Formular', () => {
  it('jeder Bereich hat moderate Vorschläge, Titel passen in die Datenbank', () => {
    for (const a of AREAS) expect(suggestionsFor([a.id]).length).toBeGreaterThan(0);
    for (const s of SUGGESTIONS) {
      expect(s.title.length).toBeLessThanOrEqual(60);
      expect(s.days.length).toBeGreaterThan(0);
      expect(s.days.every((d) => d >= 1 && d <= 7)).toBe(true);
    }
  });

  it('Länge und Startoptionen', () => {
    expect(validLength(14)).toBe(true);
    expect(validLength(6)).toBe(false);
    expect(validLength(181)).toBe(false);
    expect(validLength(10.5)).toBe(false);
    expect(startOptions('2026-03-04').map((o) => o.date)).toEqual(['2026-03-04', '2026-03-05', '2026-03-09']);
    // Sonntag: nächster Montag ist morgen → keine doppelte Option
    expect(startOptions('2026-03-08').map((o) => o.label)).toEqual(['Heute', 'Morgen']);
  });

  it('Tagestext ohne Schuldzuweisung', () => {
    expect(todayText({ done: 3, total: 5, pct: 60, ok: false }, 'laeuft')).toBe('Noch 1 bis der Tag geschafft ist.');
    expect(todayText({ done: 0, total: 5, pct: 0, ok: false }, 'laeuft')).toMatch(/kleiner Schritt/);
    expect(todayText({ done: 0, total: 0, pct: 0, ok: false }, 'pausiert')).toMatch(/Pause/);
  });
});
