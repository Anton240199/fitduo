import { test, expect } from '@playwright/test';
import { login, openTab, users, watchErrors, expectCleanText, showWidget } from './helpers';
import { session, rest } from './global-setup';

// Randfälle: Zeitzone, ungültige Eingaben, Sonderzeichen, doppeltes Tippen, langsames Netz, offline.

const berlinDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());

test('Gerät in anderer Zeitzone: „Heute“ zeigt den Berliner Tag', async ({ browser }) => {
  // UTC+14: fast immer ein anderer Kalendertag als in Berlin
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Pacific/Kiritimati' });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await login(page, users().a);
  const expected = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' });
  await expect(page.getByText(expected).first()).toBeVisible();
  await ctx.close();
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Gewicht: leere, negative, extreme und ungültige Eingaben', async ({ page }) => {
  const errors = watchErrors(page);
  await login(page, users().a);
  await openTab(page, 'Fortschritt');
  await page.goto('./?tab=fortschritt&bereich=koerper');
  const input = page.getByPlaceholder('z. B. 72,4');
  const save = page.getByRole('button', { name: 'Speichern', exact: true });
  const err = page.locator('.error');

  await save.click();
  await expect(err).toHaveText('Bitte mindestens einen Wert eintragen.');
  for (const [value, msg] of [
    ['-5', /gültige Zahl/],
    ['abc', /gültige Zahl/],
    ['999', /zwischen 20 und 400/],
    ['12', /zwischen 20 und 400/],
  ] as const) {
    await input.fill(value);
    await save.click();
    await expect(err).toHaveText(msg);
  }
  await expectCleanText(page);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Sonderzeichen werden als Text angezeigt, nicht als HTML', async ({ page }) => {
  const a = await session(users().a);
  const name = '<b>Ä&Ö</b> „Test“ 🧘';
  const [h] = await rest(a.token, 'habits', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ user_id: a.id, name, emoji: '✅', type: 'do', schedule: { kind: 'days', days: [1, 2, 3, 4, 5, 6, 7] }, start_date: berlinDate() }),
  });
  try {
    await login(page, users().a);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('section[aria-label="Gewohnheiten"]').getByText(name)).toBeVisible();
    expect(await page.locator('section[aria-label="Gewohnheiten"] b').count()).toBe(0);
  } finally {
    await rest(a.token, `habits?id=eq.${h.id}`, { method: 'PATCH', body: JSON.stringify({ archived: true }) });
  }
});

test('Doppeltes und schnelles Tippen erzeugt keine doppelten Einträge', async ({ page }) => {
  const a = await session(users().a);
  const [h] = await rest(a.token, 'habits', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ user_id: a.id, name: 'Doppeltipp', emoji: '✅', type: 'do', schedule: { kind: 'days', days: [1, 2, 3, 4, 5, 6, 7] }, start_date: berlinDate() }),
  });
  try {
    await login(page, users().a);
    await page.waitForLoadState('networkidle');
    const toggle = page.locator('section[aria-label="Gewohnheiten"] .habit-row').filter({ hasText: 'Doppeltipp' }).locator('.habit-toggle');
    await toggle.dblclick();
    await toggle.click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(800);
    const logs: { done: boolean }[] = await rest(a.token, `habit_logs?habit_id=eq.${h.id}&select=done,date`);
    expect(logs.length).toBeLessThanOrEqual(1);
    // Anzeige und Datenbank stimmen überein, auch nach dem Neuladen
    const shown = (await toggle.getAttribute('aria-pressed')) === 'true';
    expect(logs[0]?.done ?? false).toBe(shown);
    await page.reload();
    // Ist alles erledigt, klappt die Karte nach dem Laden ein
    await showWidget(page, page.locator('section[aria-label="Gewohnheiten"]'), 'Gewohnheiten');
    await expect(toggle).toHaveAttribute('aria-pressed', String(shown));
  } finally {
    await rest(a.token, `habits?id=eq.${h.id}`, { method: 'PATCH', body: JSON.stringify({ archived: true }) });
  }
});

test('Langsames Netz: Ladezustand, danach vollständige Ansicht ohne Fehler', async ({ page }) => {
  const errors = watchErrors(page);
  await login(page, users().a);
  await page.route('**/rest/v1/**', async (route) => {
    await new Promise((r) => setTimeout(r, 1200));
    await route.continue();
  });
  await page.reload();
  await expect(page.locator('nav.tabbar')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Dein Tag in Ringen' })).toBeVisible({ timeout: 20_000 });
  await page.waitForLoadState('networkidle', { timeout: 30_000 });
  await expectCleanText(page);
  await page.unroute('**/rest/v1/**');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Offline: Eingabe zeigt einen verständlichen Hinweis, die App bleibt bedienbar', async ({ page, context }) => {
  await login(page, users().a);
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible();
  await showWidget(page, page.locator('section[aria-label="Wasser"]'), 'Wasser');
  await page.locator('section[aria-label="Wasser"]').getByRole('button', { name: '+250' }).click();
  await page.waitForTimeout(1500);
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(/Failed to fetch|Load failed|TypeError|undefined|NaN/);
  // Im Dev-Server liegen andere Tabs nicht im Cache (das prüft pwa.spec mit Service Worker)
  await expect(page.locator('nav.tabbar')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeHidden();
});
