import { describe, expect, it } from 'vitest';
import { defaultReviewWeek, reviewMonday, weekHeadline, weekTogether, type WeekAct } from './weekTogether';
import type { DailyMetric } from './together';

const act = (id: string, user: string, date: string, type: string, min: number, km: number | null = null, ev: string | null = null): WeekAct => ({
  id,
  user_id: user,
  type,
  activity_date: date,
  duration_min: min,
  distance_km: km,
  shared_event_id: ev,
});
const metric = (user: string, day: string, p: Partial<DailyMetric> = {}): DailyMetric => ({
  user_id: user,
  day,
  steps: 0,
  steps_goal: 8000,
  water_ml: 0,
  water_goal: 2000,
  active: false,
  run_km: 0,
  habits_planned: 0,
  habits_done: 0,
  weekly_done: 0,
  weekly_times: 0,
  ...p,
});

// Woche Mo 14.12. – So 20.12.2026
const base = { me: 'a', partner: 'b', meName: 'Anna', partnerName: 'Ben', monday: '2026-12-14', today: '2026-12-21' };

describe('Gemeinsamer Wochenrückblick', () => {
  it('zeigt sonntags die laufende Woche, sonst die letzte', () => {
    expect(defaultReviewWeek('2026-12-20')).toBe('diese'); // Sonntag
    expect(defaultReviewWeek('2026-12-21')).toBe('letzte'); // Montag
    expect(reviewMonday('2026-12-21', 'letzte')).toBe('2026-12-14');
    expect(reviewMonday('2026-12-20', 'diese')).toBe('2026-12-14');
  });

  it('rechnet beide Personen getrennt und zusammen', () => {
    const w = weekTogether({
      ...base,
      activities: [
        act('1', 'a', '2026-12-15', 'Krafttraining', 60),
        act('2', 'a', '2026-12-17', 'Joggen', 30, 5),
        act('3', 'b', '2026-12-17', 'Joggen', 35, 5.5),
        act('4', 'b', '2026-12-19', 'Spazieren/Wandern', 45),
        act('x', 'a', '2026-12-21', 'Joggen', 30, 5), // nächste Woche
      ],
      metrics: [],
    });
    expect(w.me).toMatchObject({ trainings: 2, minutes: 90, runKm: 5 });
    expect(w.partner).toMatchObject({ trainings: 1, minutes: 80, runKm: 5.5 });
    expect(w.totalTrainings).toBe(3);
    expect(w.totalMinutes).toBe(170);
    expect(w.totalKm).toBe(10.5);
    expect(w.partial).toBe(false);
    expect(weekHeadline(w)).toBe('Zusammen 3 Trainings und 2\u00a0h 50\u00a0min aktiv.');
    expect(w.highlights).toContain('Zusammen 10,5\u00a0km gelaufen');
  });

  it('zählt gemeinsame Einheiten nur, wenn beide dabei waren', () => {
    const w = weekTogether({
      ...base,
      activities: [act('1', 'a', '2026-12-16', 'Joggen', 40, 6, 'e1'), act('2', 'b', '2026-12-16', 'Joggen', 40, 6, 'e1'), act('3', 'a', '2026-12-18', 'Yoga', 30, null, 'e2')],
      metrics: [],
    });
    expect(w.shared).toBe(1);
    expect(w.highlights[0]).toBe('1 Einheit zusammen gemacht');
  });

  it('nutzt Schritte, Wasser und Gewohnheiten beider', () => {
    const w = weekTogether({
      ...base,
      activities: [],
      metrics: [
        metric('a', '2026-12-14', { steps: 9000, water_ml: 2100, habits_planned: 2, habits_done: 2 }),
        metric('a', '2026-12-15', { steps: 5000, water_ml: 1000, habits_planned: 2, habits_done: 1 }),
        metric('b', '2026-12-14', { steps: 12000, water_ml: 2500 }),
        metric('b', '2026-12-15', { steps: 7000, water_ml: 2500 }),
      ],
    });
    expect(w.me).toMatchObject({ stepsAvg: 7000, stepGoalDays: 1, waterGoalDays: 1, habitsPct: 75 });
    expect(w.partner).toMatchObject({ stepsAvg: 9500, stepGoalDays: 1, waterGoalDays: 2, habitsPct: null });
    expect(w.bothWaterDays).toBe(1);
    expect(w.highlights).toContain('Bester Schritte-Tag: Ben mit 12.000 Schritten');
    expect(w.hasData).toBe(true);
  });

  it('vergleicht mit der Vorwoche über gleich viele Tage', () => {
    const w = weekTogether({
      ...base,
      monday: '2026-12-21',
      today: '2026-12-22', // Di: nur Mo–Di vergleichen
      activities: [act('1', 'a', '2026-12-21', 'Yoga', 60), act('2', 'b', '2026-12-14', 'Yoga', 20), act('3', 'b', '2026-12-18', 'Yoga', 90)],
      metrics: [],
    });
    expect(w.partial).toBe(true);
    expect(w.prevMinutes).toBe(20);
    expect(w.highlights).toContain('40\u00a0min mehr Bewegung als in der Woche davor');
  });

  it('sagt ehrlich, wenn nichts eingetragen wurde', () => {
    const w = weekTogether({ ...base, activities: [], metrics: [] });
    expect(w.hasData).toBe(false);
    expect(w.highlights).toEqual([]);
    expect(weekHeadline(w)).toBe('In dieser Woche wurde nichts eingetragen.');
  });
});
