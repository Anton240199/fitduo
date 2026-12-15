// Mehr als 1.000 Zeilen: Supabase schneidet Antworten ohne Fehler ab.
import { describe, expect, it } from 'vitest';
import { METRIC_DAYS, PAGE_SIZE, STATUS_DAYS, dateChunks, fetchAll, fetchRange } from './fetchAll';
import { addDaysB, daysBetween, logMap, streakInfo, type Habit, type HabitLog } from './habits';
import { bestsOf, newPRs, tonnage, weeklyStats, type SetLike } from './strength';

/** Wie die Datenbank: höchstens `cap` Zeilen pro Antwort, Gesamtzahl im Kopf */
function server<T>(all: T[], cap = 1000) {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: all.slice(from, Math.min(to + 1, from + cap)), error: null, count: all.length };
  };
  return { page, calls };
}
const numbers = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('fetchAll', () => {
  it('bis 1.000 Zeilen genügt eine Anfrage', async () => {
    for (const n of [0, 1, 999, 1000]) {
      const s = server(numbers(n));
      expect((await fetchAll<number>(s.page)).data).toEqual(numbers(n));
      expect(s.calls).toEqual([[0, PAGE_SIZE - 1]]);
    }
  });

  it('lädt darüber lückenlos, ohne Doppelte und in Reihenfolge', async () => {
    for (const n of [1001, 2000, 3456]) {
      const s = server(numbers(n));
      expect((await fetchAll<number>(s.page)).data).toEqual(numbers(n));
      expect(s.calls).toHaveLength(Math.ceil(n / 1000));
    }
  });

  it('kommt mit einer niedriger eingestellten Grenze zurecht', async () => {
    expect((await fetchAll<number>(server(numbers(1234), 500).page)).data).toEqual(numbers(1234));
  });

  it('meldet Fehler jeder Seite statt unvollständiger Daten', async () => {
    const bad = { code: '500', message: 'kaputt' };
    expect(await fetchAll(async () => ({ data: null, error: bad }))).toEqual({ data: null, error: bad });
    const s = server(numbers(2500));
    const res = await fetchAll<number>(async (a, b) => (a === 1000 ? { data: null, error: bad } : s.page(a, b)));
    expect(res).toEqual({ data: null, error: bad });
  });

  it('zwischendurch gelöschte Zeilen sind kein Fehler', async () => {
    const s = server(numbers(1001));
    const res = await fetchAll<number>(async (a, b) => (a ? { data: null, error: { code: 'PGRST103', message: '' } } : s.page(a, b)));
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1000);
  });
});

describe('Zeiträume in Abschnitten', () => {
  it('lückenlos und ohne Überschneidung', () => {
    const c = dateChunks('2025-01-01', '2026-12-15', STATUS_DAYS);
    expect(c[0].from).toBe('2025-01-01');
    expect(c[c.length - 1].to).toBe('2026-12-15');
    for (let i = 1; i < c.length; i++) expect(c[i].from).toBe(addDaysB(c[i - 1].to, 1));
    expect(dateChunks('2026-12-15', '2026-12-15', 160)).toEqual([{ from: '2026-12-15', to: '2026-12-15' }]);
    expect(dateChunks('2026-12-16', '2026-12-15', 160)).toEqual([]);
  });

  it('jede Antwort bleibt unter der Grenze', () => {
    expect(STATUS_DAYS * 6).toBeLessThan(PAGE_SIZE);
    expect(METRIC_DAYS * 2).toBeLessThan(PAGE_SIZE);
  });

  it('setzt zusammen und gibt Fehler weiter', async () => {
    const perDay = async (a: string, b: string) => ({ data: numbers(daysBetween(a, b) + 1).map((i) => addDaysB(a, i)), error: null });
    const res = await fetchRange<string>('2025-01-01', '2026-12-15', STATUS_DAYS, perDay);
    expect(res.data).toHaveLength(daysBetween('2025-01-01', '2026-12-15') + 1);
    const bad = { code: 'x', message: 'kaputt' };
    expect((await fetchRange('2025-01-01', '2026-12-15', 160, async (a) => (a > '2026' ? { data: null, error: bad } : { data: [], error: null }))).error).toBe(bad);
  });
});

describe('Rechnungen mit langem Verlauf', () => {
  const today = '2026-12-15';

  it('Streak über 400 Tage bei 8 täglichen Gewohnheiten (3.208 Logs)', async () => {
    const habits = numbers(8).map((i) => ({ id: `h${i}`, start_date: addDaysB(today, -400), schedule: { kind: 'days', days: [1, 2, 3, 4, 5, 6, 7] }, type: 'do' }) as unknown as Habit);
    const logs: HabitLog[] = numbers(401).flatMap((d) => habits.map((h) => ({ habit_id: h.id, user_id: 'ich', date: addDaysB(today, d - 400), done: true })));
    const { data } = await fetchAll<HabitLog>(server(logs).page);
    for (const h of habits) expect(streakInfo(h, logMap(data!, h.id), today).current).toBe(401);
  });

  it('alter Bestwert verhindert einen falschen Rekord', async () => {
    const set = (reps: number): SetLike => ({ exercise_name: 'Bankdrücken', weight: 60, reps });
    // Neueste zuerst: 1.500 Sätze mit 8, ganz am Ende der alte Bestwert mit 12
    const { data } = await fetchAll<SetLike>(server([...numbers(1500).map(() => set(8)), set(12)]).page);
    expect(newPRs(bestsOf(data!), set(9))).toEqual([]);
    expect(newPRs(bestsOf(data!), set(13))).toContain('wdh');
  });

  it('bewegtes Gewicht zählt überall nur Arbeitssätze', () => {
    const sets = [
      { exercise_name: 'Kniebeuge', weight: 40, reps: 10, is_warmup: true },
      { exercise_name: 'Kniebeuge', weight: 100, reps: 5, is_warmup: false },
      { exercise_name: 'Plank', weight: null, reps: 30 },
    ];
    expect(tonnage(sets)).toBe(500);
    const [week] = weeklyStats([{ id: 'w', started_at: `${today}T16:00:00Z`, finished_at: `${today}T17:00:00Z`, sets }], 1, today);
    expect(week).toMatchObject({ sets: 2, tonnage: 500, workouts: 1 });
  });
});