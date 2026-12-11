import { describe, expect, it } from 'vitest';
import {
  countsFor,
  formatDuration,
  formatPace,
  isRun,
  minutesFromSeconds,
  newRunRecords,
  paceSec,
  parseDuration,
  RECORD_DISTANCES,
  runRecords,
  runSummary,
  weeklyRunKm,
  type RunLike,
} from './running';
import { parseSteps, stepsSeries, stepsStats } from './steps';

const D = (key: string) => RECORD_DISTANCES.find((d) => d.key === key)!;
let n = 0;
const run = (date: string, km: number | null, sec: number | null, min?: number): RunLike => ({
  id: `r${++n}`,
  type: 'Joggen',
  activity_date: date,
  distance_km: km,
  duration_sec: sec,
  duration_min: min ?? (sec ? Math.ceil(sec / 60) : 30),
});

describe('Zeit und Pace', () => {
  it('liest Zeiten in mehreren Schreibweisen', () => {
    expect(parseDuration('25')).toBe(1500);
    expect(parseDuration('25:30')).toBe(1530);
    expect(parseDuration('1:02:03')).toBe(3723);
    expect(parseDuration('25,30')).toBe(1530);
    expect(parseDuration(' 0:45 ')).toBe(45);
  });
  it('lehnt ungültige Zeiten ab', () => {
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('25:70')).toBeNull();
    expect(parseDuration('abc')).toBeNull();
    expect(parseDuration('0')).toBeNull();
    expect(parseDuration('25:00:00')).toBeNull(); // über 24 h
    expect(parseDuration('1:2:3:4')).toBeNull();
  });
  it('formatiert Dauer und Pace', () => {
    expect(formatDuration(1530)).toBe('25:30');
    expect(formatDuration(3723)).toBe('1:02:03');
    expect(formatDuration(59)).toBe('0:59');
    expect(formatPace(paceSec(1530, 5))).toBe('5:06 /km');
    expect(formatPace(paceSec(1530, 0))).toBe('–');
    expect(formatPace(299.6)).toBe('5:00 /km');
  });
  it('rundet Minuten für duration_min auf', () => {
    expect(minutesFromSeconds(1530)).toBe(26);
    expect(minutesFromSeconds(20)).toBe(1);
    expect(minutesFromSeconds(1500)).toBe(25);
  });
  it('erkennt Läufe am Typ', () => {
    expect(isRun({ type: 'Joggen' })).toBe(true);
    expect(isRun({ type: 'Radfahren' })).toBe(false);
  });
});

describe('Rekorde nur aus echten Distanzen', () => {
  it('wertet nur Läufe, die tatsächlich so lang waren', () => {
    expect(countsFor(5, D('5k'))).toBe(true);
    expect(countsFor(5.1, D('5k'))).toBe(true); // GPS-Spielraum 3 %
    expect(countsFor(4.95, D('5k'))).toBe(false); // zu kurz
    expect(countsFor(7, D('5k'))).toBe(false); // keine Hochrechnung aus längeren Läufen
    expect(countsFor(21.1, D('hm'))).toBe(true);
    expect(countsFor(21.09, D('hm'))).toBe(true);
    expect(countsFor(21, D('hm'))).toBe(false);
    expect(countsFor(42.2, D('m'))).toBe(true);
  });
  it('sammelt Bestzeiten, längsten Lauf und schnellste Pace', () => {
    const runs = [run('2026-11-01', 5, 1650), run('2026-11-05', 5.05, 1590), run('2026-11-08', 7, 2100), run('2026-11-10', 10, 3300)];
    const r = runRecords(runs);
    expect(r.distances['5k']?.sec).toBe(1590);
    expect(r.distances['10k']?.sec).toBe(3300);
    expect(r.distances['1k']).toBeUndefined(); // kein 1-km-Lauf eingetragen
    expect(r.longest?.km).toBe(10);
    expect(r.fastestPace?.pace).toBeCloseTo(300, 0); // 7 km in 35 min
  });
  it('wertet die Pace erst ab 3\u00a0km', () => {
    const r = runRecords([run('2026-11-01', 1, 240), run('2026-11-02', 5, 1650)]);
    expect(r.fastestPace?.pace).toBe(330);
    expect(r.distances['1k']?.sec).toBe(240);
  });
  it('ignoriert Läufe ohne Distanz', () => {
    const r = runRecords([run('2026-11-01', null, 1800)]);
    expect(r.longest).toBeNull();
    expect(r.fastestPace).toBeNull();
  });
  it('meldet neue Rekorde, aber nicht beim ersten Mal', () => {
    const first = run('2026-11-01', 5, 1650);
    expect(newRunRecords([], first)).toEqual([]);
    const faster = run('2026-11-03', 5, 1600);
    expect(newRunRecords([first], faster)).toEqual(['Schnellste 5\u00a0km', 'Schnellste Pace']);
    const longer = run('2026-11-04', 8, 2800);
    expect(newRunRecords([first, faster], longer)).toEqual(['Längster Lauf']);
    const slow = run('2026-11-05', 5, 1700);
    expect(newRunRecords([first, faster, longer], slow)).toEqual([]);
  });
  it('vergleicht einen bearbeiteten Lauf nicht mit sich selbst', () => {
    const a = run('2026-11-01', 5, 1650);
    const b = run('2026-11-02', 5, 1700);
    expect(newRunRecords([a, b], { ...b, duration_sec: 1600 })).toContain('Schnellste 5\u00a0km');
  });
  it('nutzt die Minuten, wenn keine genaue Zeit da ist', () => {
    const r = runRecords([run('2026-11-01', 5, null, 28)]);
    expect(r.distances['5k']).toMatchObject({ sec: 1680, approx: true });
  });
});

describe('Wochenkilometer und Summen', () => {
  it('ordnet Läufe den Wochen Mo–So zu', () => {
    const runs = [run('2026-12-07', 5, 1600), run('2026-12-06', 10, 3300), run('2026-12-10', 3.25, 1000), run('2026-10-01', 5, 1600)];
    const w = weeklyRunKm(runs, 3, '2026-12-10');
    expect(w.map((x) => x.monday)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(w.map((x) => x.km)).toEqual([0, 10, 8.25]);
    expect(w[2].runs).toBe(2);
  });
  it('berechnet Summe und Durchschnittspace nur über Läufe mit Distanz', () => {
    const s = runSummary([run('2026-12-01', 5, 1500), run('2026-12-02', 5, 1500), run('2026-12-03', null, 1200)]);
    expect(s.km).toBe(10);
    expect(s.sec).toBe(4200);
    expect(s.pace).toBe(300);
  });
});

describe('Schritte', () => {
  const today = '2026-12-10';
  const e = (day: string, steps: number) => ({ day, steps });

  it('liest Schritte mit Tausenderpunkten', () => {
    expect(parseSteps('7.500')).toBe(7500);
    expect(parseSteps('12 345')).toBe(12345);
    expect(parseSteps('0')).toBe(0);
    expect(parseSteps('-5')).toBeNull();
    expect(parseSteps('200001')).toBeNull();
    expect(parseSteps('7,5')).toBeNull();
  });
  it('füllt fehlende Tage mit null, nicht mit 0', () => {
    const s = stepsSeries([e('2026-12-09', 5000)], 3, today);
    expect(s).toEqual([
      { day: '2026-12-08', steps: null },
      { day: '2026-12-09', steps: 5000 },
      { day: '2026-12-10', steps: null },
    ]);
  });
  it('berechnet Schnitt, Zieltage und Bestwert', () => {
    const st = stepsStats([e('2026-12-08', 9000), e('2026-12-09', 6000), e('2026-12-10', 12000), e('2026-11-01', 30000)], 8000, 7, today);
    expect(st.avg).toBe(9000);
    expect(st.daysWithEntry).toBe(3);
    expect(st.goalDays).toBe(2);
    expect(st.best).toEqual(e('2026-12-10', 12000));
  });
  it('zählt den Ziel-Streak, heute bricht ihn nicht', () => {
    const entries = [e('2026-12-06', 9000), e('2026-12-07', 9000), e('2026-12-08', 8000), e('2026-12-09', 8500), e('2026-12-10', 3000)];
    const st = stepsStats(entries, 8000, 30, today);
    expect(st.streak).toBe(4);
    expect(st.longestStreak).toBe(4);
    const broken = stepsStats([e('2026-12-07', 9000), e('2026-12-09', 9000)], 8000, 30, today);
    expect(broken.streak).toBe(1);
    expect(broken.longestStreak).toBe(1);
  });
  it('liefert ohne Einträge keinen Schnitt', () => {
    const st = stepsStats([], 8000, 7, today);
    expect(st.avg).toBeNull();
    expect(st.streak).toBe(0);
    expect(st.best).toBeNull();
  });
});
