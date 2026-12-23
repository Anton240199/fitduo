import { describe, expect, it } from 'vitest';
import { muscleDetails, recoveryHours, statusFor } from './recovery';
import { computeProgress, levelOf, prWorkoutDates, xpForLevel } from './achievements';
import type { WorkoutLike } from './strength';

const H = 3600000;
const NOW = Date.UTC(2026, 11, 23, 12);
const w = (id: string, hoursAgo: number, sets: [string, number | null, number][]): WorkoutLike => {
  const iso = new Date(NOW - hoursAgo * H).toISOString();
  return { id, started_at: iso, finished_at: iso, sets: sets.map(([exercise_name, weight, reps]) => ({ exercise_name, weight, reps, is_warmup: false })) };
};

describe('Erholung (Schätzung)', () => {
  it('Erholungszeit wächst mit dem Umfang', () => {
    expect(recoveryHours(2)).toBe(24);
    expect(recoveryHours(4)).toBe(48);
    expect(recoveryHours(8)).toBe(72);
  });

  it('Status nach Abstand', () => {
    expect(statusFor(null, 0)).toEqual({ status: 'bereit', hoursLeft: 0 });
    expect(statusFor(10, 8)).toEqual({ status: 'frisch', hoursLeft: 62 });
    expect(statusFor(30, 8)).toEqual({ status: 'laeuft', hoursLeft: 42 });
    expect(statusFor(50, 4)).toEqual({ status: 'bereit', hoursLeft: 0 });
  });

  it('wertet Workouts je Muskel aus (Haupt 1, Neben ½)', () => {
    const d = muscleDetails(
      [
        w('a', 10, [['Bankdrücken', 60, 8], ['Bankdrücken', 60, 8], ['Bankdrücken', 60, 8]]),
        w('b', 24 * 20, [['Bankdrücken', 55, 10]]),
        w('c', 24 * 40, [['Bankdrücken', 50, 10]]),
      ],
      [],
      NOW,
    );
    expect(d.brust.status).toBe('frisch');
    expect(d.brust.lastSets).toBe(3);
    expect(d.brust.sessions28).toBe(2);
    expect(d.brust.sets28).toBe(4);
    expect(d.brust.tonnage28).toBe(3 * 480 + 550);
    expect(d.brust.trend).toEqual({ now: 3, before: 1 });
    expect(d.brust.exercises).toEqual(['Bankdrücken']);
    expect(d.trizeps.sets28).toBe(2); // Nebenmuskel
    expect(d.waden.last).toBeNull();
    expect(d.waden.status).toBe('bereit');
  });
});

describe('XP, Level und Erfolge', () => {
  it('Level-Stufen', () => {
    expect([1, 2, 3, 4].map(xpForLevel)).toEqual([0, 100, 300, 600]);
    expect(levelOf(0)).toBe(1);
    expect(levelOf(99)).toBe(1);
    expect(levelOf(100)).toBe(2);
    expect(levelOf(650)).toBe(4);
  });

  it('Rekord-Workouts zählen nur echte Steigerungen', () => {
    const ws = [w('1', 300, [['Kniebeuge', 60, 5]]), w('2', 200, [['Kniebeuge', 65, 5]]), w('3', 100, [['Kniebeuge', 60, 5]])];
    expect(prWorkoutDates(ws, (iso) => iso.slice(0, 10))).toHaveLength(1);
  });

  it('berechnet Erfolge, Serie und XP aus dem Verlauf', () => {
    // Zwei Einheiten pro Woche in vier aufeinanderfolgenden Wochen (Mo + Do)
    const days = ['2026-11-30', '2026-12-03', '2026-12-07', '2026-12-10', '2026-12-14', '2026-12-17', '2026-12-21', '2026-12-22'];
    const p = computeProgress({ workoutDates: days, runs: [{ date: '2026-12-20', km: 10.2 }], prDates: ['2026-12-10'], today: '2026-12-23' });
    const by = Object.fromEntries(p.achievements.map((a) => [a.id, a]));
    expect(by['workout-1'].done).toBe(true);
    expect(by['workout-1'].date).toBe('2026-11-30');
    expect(by['workout-10'].current).toBe(8);
    expect(by['run-10k'].done).toBe(true);
    expect(by['km-100'].done).toBe(false);
    expect(by['pr-1'].date).toBe('2026-12-10');
    expect(by['week-3'].done).toBe(true); // Woche ab 14.12.: 2 Workouts + Lauf
    expect(by['streak-4'].done).toBe(true);
    expect(p.weekStreak).toBe(4);
    expect(p.xp).toBe(8 * 50 + 30 + 10 * 5 + 20 + 4 * 40);
    expect(p.level).toBe(levelOf(p.xp));
  });

  it('ohne Daten: Level 1, nichts freigeschaltet', () => {
    const p = computeProgress({ workoutDates: [], runs: [], prDates: [], today: '2026-12-23' });
    expect(p.xp).toBe(0);
    expect(p.level).toBe(1);
    expect(p.achievements.every((a) => !a.done)).toBe(true);
    expect(p.weekStreak).toBe(0);
  });
});
