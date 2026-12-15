import { test, expect } from '@playwright/test';
import { login, openTab, showWidget, users, watchErrors } from './helpers';
import { rest, session } from './global-setup';

// Supabase liefert höchstens 1.000 Zeilen pro Anfrage. Früher fehlten darüber
// die neuesten Haken (Gewohnheiten wirkten offen) und die ältesten Bestwerte.
const berlin = (offset = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date(Date.now() + offset * 86_400_000));
const DAYS = 160;

test('Gewohnheiten: Haken und Streaks stimmen bei über 1.000 Logs', async ({ page }) => {
  const errors = watchErrors(page);
  const a = await session(users().a);
  const habits: { id: string }[] = await rest(a.token, 'habits', {
    method: 'POST',
    body: JSON.stringify(
      Array.from({ length: 8 }, (_, i) => ({ user_id: a.id, name: `Verlauf ${i + 1}`, emoji: '✅', type: 'do', schedule: { kind: 'days', days: [1, 2, 3, 4, 5, 6, 7] }, start_date: berlin(-DAYS), shared_with_partner: false })),
    ),
  });
  try {
    // Alte Haken nimmt die Datenbank nicht an (nur heute/gestern): Antwort nachstellen, mit derselben Grenze
    const logs = Array.from({ length: DAYS + 1 }, (_, d) => habits.map((h) => ({ habit_id: h.id, user_id: a.id, date: berlin(d - DAYS), done: true }))).flat();
    expect(logs.length).toBeGreaterThan(1000);
    await page.route(/rest\/v1\/habit_logs\?/, (r) => {
      if (r.request().method() !== 'GET') return r.fallback();
      const q = new URL(r.request().url()).searchParams;
      const since = q.get('date')?.replace('gte.', '') ?? '0';
      const all = logs.filter((l) => l.date >= since);
      const from = Number(q.get('offset') ?? 0);
      const part = all.slice(from, from + Math.min(Number(q.get('limit') ?? 1000), 1000));
      return r.fulfill({
        json: part,
        headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Range', 'content-range': `${from}-${from + part.length - 1}/${all.length}` },
      });
    });
    await login(page);
    const list = page.locator('.habits');
    // Alles erledigt: die Karte ist eingeklappt
    await showWidget(page, list, 'Gewohnheiten');
    const rows = list.locator('.habit-row').filter({ hasText: 'Verlauf' });
    await expect(rows).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await expect(rows.nth(i).locator('.habit-toggle')).toHaveAttribute('aria-pressed', 'true');
      await expect(rows.nth(i)).toContainText(String(DAYS + 1));
    }
    expect(errors, errors.join('\n')).toEqual([]);
  } finally {
    await rest(a.token, `habits?id=in.(${habits.map((h) => h.id).join(',')})`, { method: 'PATCH', body: JSON.stringify({ archived: true }) });
  }
});

test('Krafttraining: alter Bestwert zählt auch nach über 1.000 Sätzen', async ({ page }) => {
  const errors = watchErrors(page);
  const a = await session(users().a);
  const post = (table: string, body: unknown) => rest(a.token, table, { method: 'POST', body: JSON.stringify(body) });
  const [plan] = await post('plans', [{ user_id: a.id, name: 'Viele Sätze' }]);
  const ids: string[] = [];
  try {
    await post('plan_exercises', [{ plan_id: plan.id, user_id: a.id, name: 'Bankdrücken', sets: 2, reps: 8, rep_min: 8, rep_max: 12, position: 0, rest_seconds: 60 }]);
    // 130 Workouts mit je 8 Sätzen, im ältesten der Bestwert 60 kg × 12
    const at = (i: number) => `${berlin(-131 + i)}T10:00:00Z`;
    const workouts: { id: string }[] = await post('workouts', Array.from({ length: 130 }, (_, i) => ({ user_id: a.id, plan_name: 'Viele Sätze', started_at: at(i), finished_at: at(i).replace('T10', 'T11') })));
    ids.push(...workouts.map((w) => w.id));
    const sets = workouts.flatMap((w, i) =>
      Array.from({ length: 8 }, (_, k) => ({ user_id: a.id, workout_id: w.id, exercise_name: 'Bankdrücken', exercise_position: 0, set_number: k + 1, weight: 60, reps: i === 0 ? 12 : 8, created_at: at(i) })),
    );
    for (let i = 0; i < sets.length; i += 500) await post('sets', sets.slice(i, i + 500));

    await login(page);
    await openTab(page, 'Training');
    await page.locator('.card').filter({ hasText: 'Viele Sätze' }).getByRole('button', { name: 'Workout starten' }).click();
    const reps = page.getByLabel(/Wiederholungen|Wdh/);
    const check = page.getByRole('button', { name: 'Satz abhaken' });
    await expect(check).toHaveCount(2);
    const record = page.getByText('Neuer Rekord!');
    await reps.nth(0).fill('9');
    await check.first().click();
    await expect(check).toHaveCount(1);
    // Einmalige Prüfung ohne Wiederholen: die Meldung verschwindet von selbst wieder
    await page.waitForTimeout(800);
    expect(await record.count(), 'falscher Rekord').toBe(0);
    // Gegenprobe: ein echter Rekord wird weiterhin gefeiert
    await reps.nth(1).fill('13');
    await check.first().click();
    await expect(record).toBeVisible();
    expect(errors, errors.join('\n')).toEqual([]);
  } finally {
    await rest(a.token, `workouts?user_id=eq.${a.id}`, { method: 'DELETE' });
    await rest(a.token, `plans?id=eq.${plan.id}`, { method: 'DELETE' });
  }
});