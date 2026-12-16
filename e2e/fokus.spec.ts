import { expect, test, type Page } from '@playwright/test';
import { expectCleanText, expectNoHorizontalScroll, login, openTab, users, watchErrors } from './helpers';
import { SETUP_RESET, rest, session } from './global-setup';

// Fokus-Durchgang: Ziele beim ersten Start, Heute oben, Deine Woche,
// Gemeinsames ausblenden, leere Bereiche. Nutzt Nutzer B und räumt danach auf.

const RESET = { onboarding_done: true, water_goal_ml: 2000, steps_goal: 8000, protein_goal: null, dashboard_layout: null, ...SETUP_RESET };
const NO_GOALS = { ...RESET, water_goal_ml: null, steps_goal: null };

async function profile(change?: object) {
  const s = await session(users().b);
  const path = `profiles?id=eq.${s.id}`;
  if (change) await rest(s.token, path, { method: 'PATCH', body: JSON.stringify(change) });
  return (await rest(s.token, `${path}&select=*`))[0] as Record<string, unknown>;
}
async function signIn(page: Page) {
  const b = users().b;
  await page.goto('./');
  await page.getByLabel('E-Mail').fill(b.email);
  await page.getByLabel('Passwort').fill(b.password);
  await page.locator('form').getByRole('button', { name: 'Anmelden', exact: true }).last().click();
}
const prefs = (p: Record<string, unknown>) => ((p.dashboard_layout as { prefs?: object }[] | null) ?? []).find((x) => x.prefs)?.prefs;

test.afterAll(async () => {
  await profile(RESET);
});

test('Erster Start: nur bestätigte Ziele werden gespeichert', async ({ page }) => {
  const errors = watchErrors(page);
  await profile({ ...NO_GOALS, onboarding_done: false });
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Was nimmst du dir pro Tag vor?');
  await expect(page.getByText('Vorschlag', { exact: true })).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Ziel speichern' })).toBeDisabled();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: 'test-results/fokus-start.png', fullPage: true });

  // Ein Vorschlag übernommen, ein Wert selbst geändert, zwei offen gelassen
  await page.getByRole('button', { name: /^Übernehmen: Schrittziel/ }).click();
  await page.getByLabel('Trainingsdauer pro Tag', { exact: true }).fill('45');
  await expect(page.getByText('✓ Dein Ziel', { exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: '2 Ziele speichern' }).click();
  await expect(page.locator('nav.tabbar')).toBeVisible();

  const p = await profile();
  expect(p.onboarding_done).toBe(true);
  expect(p.steps_goal).toBeGreaterThan(0);
  expect(prefs(p)).toMatchObject({ activeMin: 45 });
  expect(p.water_goal_ml).toBeNull();
  expect(p.protein_goal).toBeNull();

  const hero = page.getByRole('region', { name: 'Dein Tag in Ringen' });
  await expect(hero).toContainText('/ 45 min');
  await expect(hero.getByText('Startwert, kein eigenes Ziel', { exact: true })).toHaveCount(1); // Ernährung
  await expect(page.getByRole('region', { name: 'Tagesziele festlegen' })).toContainText('2 von 4 Zielen');
  expect(errors).toEqual([]);
});

test('Überspringen speichert kein Ziel, „Später“ blendet die Karte aus', async ({ page }) => {
  await profile({ ...NO_GOALS, onboarding_done: false });
  await signIn(page);
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await expect(page.locator('nav.tabbar')).toBeVisible();
  const p = await profile();
  expect([p.onboarding_done, p.steps_goal, p.water_goal_ml, p.protein_goal, p.dashboard_layout]).toEqual([true, null, null, null, null]);

  const card = page.getByRole('region', { name: 'Tagesziele festlegen' });
  await expect(card).toContainText('Startwerten');
  await card.getByRole('button', { name: 'Später' }).click();
  await expect(card).toBeHidden();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Dein Tag in Ringen' })).toBeVisible();
  await expect(card).toBeHidden();

  // Später im Profil nachholen und wieder entfernen
  await page.getByRole('button', { name: 'Profil öffnen' }).click();
  await page.getByRole('button', { name: /^Ziele\b/ }).click();
  const goals = page.getByRole('region', { name: 'Tagesziele' });
  await goals.getByLabel('Trinkziel pro Tag', { exact: true }).fill('2.500');
  await goals.getByRole('button', { name: 'Ziel speichern' }).click();
  await expect(goals.getByRole('status')).toHaveText('Ziel gespeichert.');
  expect((await profile()).water_goal_ml).toBe(2500);
  await goals.getByRole('button', { name: 'Ziel entfernen: Trinkziel' }).click();
  await goals.getByRole('button', { name: 'Ziel speichern' }).click();
  await expect(goals.getByText('Vorschlag', { exact: true })).toHaveCount(4);
  expect((await profile()).water_goal_ml).toBeNull();
});

test('Heute: Ziele und häufige Aktionen auf dem ersten Bildschirm', async ({ page }) => {
  await profile(RESET);
  await login(page, users().b);
  await page.waitForLoadState('networkidle');
  const hero = page.getByRole('region', { name: 'Dein Tag in Ringen' });
  const actions = page.getByRole('region', { name: 'Häufige Aktionen' });
  await expect(hero.getByRole('button', { name: 'Ernährung: Schnelleingabe' })).toBeInViewport({ ratio: 1 });
  await expect(actions.getByRole('button')).toHaveCount(4);
  for (const b of await actions.getByRole('button').all()) await expect(b).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'test-results/fokus-heute.png' });

  // Karte ausblenden, Reihenfolge ändern, Einstellungen bleiben dabei erhalten
  await profile({ dashboard_layout: [{ prefs: { activeMin: 50 } }] });
  await page.reload();
  await page.getByRole('button', { name: 'Dashboard anpassen' }).click();
  const editor = page.getByRole('dialog', { name: 'Dashboard anpassen' });
  await editor.getByRole('checkbox', { name: /Deine Woche/ }).uncheck();
  await editor.getByRole('button', { name: 'Wasser nach oben' }).click();
  await editor.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Deine Karten sind gespeichert.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Deine Woche' })).toHaveCount(0);
  const p = await profile();
  expect(prefs(p)).toEqual({ activeMin: 50 });
  const ids = (p.dashboard_layout as { id?: string }[]).map((x) => x.id);
  expect(ids.indexOf('wasser')).toBeLessThan(ids.indexOf('gewohnheiten'));
});

test('Deine Woche: Wochenziel festlegen, auf Heute und im Training gleich', async ({ page }) => {
  const errors = watchErrors(page);
  await profile(RESET);
  await login(page, users().b);
  const week = page.getByRole('region', { name: 'Deine Woche' });
  await week.getByRole('button', { name: 'Wochenziel festlegen' }).click();
  await week.getByRole('button', { name: '3 Trainingstage pro Woche' }).click();
  await expect(week).toContainText(/\d von 3 Trainingstagen/);
  const line = await week.locator('.week-goal .tnum').innerText();
  expect((await profile()).training_days_per_week).toBe(3);
  await openTab(page, 'Training');
  await expect(week.locator('.week-goal .tnum')).toHaveText(line);
  await page.screenshot({ path: 'test-results/fokus-training.png', fullPage: true });
  await week.getByRole('button', { name: 'Planen' }).click();
  await expect(page.getByRole('grid').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Gemeinsames ausblenden und wieder einblenden', async ({ page }) => {
  const errors = watchErrors(page);
  await profile(RESET);
  await login(page, users().b);
  const nav = page.locator('nav.tabbar');
  await page.getByRole('button', { name: 'Profil öffnen' }).click();
  await page.getByRole('button', { name: /^Gemeinsames/ }).click();
  const toggle = page.getByLabel(/Gemeinsame Funktionen anzeigen/);
  await toggle.click();
  await expect(nav.getByRole('button', { name: 'Wir' })).toHaveCount(0);
  await expect(toggle).not.toBeChecked();
  await openTab(page, 'Rezepte');
  await expect(page.getByRole('tab', { name: 'Einkauf' })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Matching/ })).toHaveCount(0);
  await page.reload();
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Wir' })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await page.getByRole('button', { name: 'Profil öffnen' }).click();
  // Die zuletzt geöffnete Gruppe bleibt nach dem Neuladen offen
  await page.getByLabel(/Gemeinsame Funktionen anzeigen/).click();
  await expect(nav.getByRole('button', { name: 'Wir' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Leere Bereiche führen zum nächsten Schritt', async ({ page }) => {
  await profile(RESET);
  await login(page, users().b);
  // Antworten leeren statt Daten zu löschen
  await page.route(/\/rest\/v1\/(workouts|plans)\?/, (r) => (r.request().method() === 'GET' ? r.fulfill({ json: [] }) : r.continue()));
  await openTab(page, 'Training');
  await expect(page.getByText('Dein erster Trainingsplan')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Plan erstellen lassen' })).toBeVisible();
  await page.getByRole('tab', { name: 'Analyse' }).click();
  await expect(page.getByText('Noch keine Auswertung')).toBeVisible();
  await page.getByRole('button', { name: 'Zu den Plänen' }).click();
  await expect(page.getByText('Dein erster Trainingsplan')).toBeVisible();
  await expectCleanText(page);
});
