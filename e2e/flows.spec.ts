import { test, expect, type Page } from '@playwright/test';
import { login, openTab, users, watchErrors, expectCleanText, showWidget } from './helpers';
import { rest, session } from './global-setup';

// Kernabläufe in mobiler Emulation, gegen das Testprojekt (zwei Testnutzer).
test.describe.configure({ mode: 'serial' });

let errors: string[] = [];
let page: Page;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  errors = watchErrors(page);
  await login(page, users().a);
});

test.afterAll(async () => {
  await page.close();
});

test('Gewohnheit anlegen und abhaken', async () => {
  const habits = page.locator('section[aria-label="Gewohnheiten"]');
  await page.waitForLoadState('networkidle');
  await showWidget(page, habits, 'Gewohnheiten'); // ohne Gewohnheiten steht die Karte ggf. unter „Mehr anzeigen“
  await habits.getByRole('button', { name: /^\+ (Neu|Gewohnheit anlegen)$/ }).first().click();
  const sheet = page.getByRole('dialog');
  const chip = sheet.locator('.chips .chip').first();
  const name = (await chip.innerText()).replace(/^\S+\s+/, '').trim(); // Emoji abschneiden
  await chip.click();
  await expect(sheet).toBeHidden();
  const row = () => page.locator('section[aria-label="Gewohnheiten"] .habit-row').filter({ hasText: name }).locator('.habit-toggle');
  await expect(row()).toHaveAttribute('aria-pressed', 'false');
  await row().click();
  await expect(row()).toHaveAttribute('aria-pressed', 'true');
  // Die Karte bleibt nach dem Abhaken stehen (kein Wegspringen)
  await page.waitForTimeout(500);
  await expect(row()).toBeVisible();
  // Nach dem Neuladen ist der Haken gespeichert; erledigt → kompakte Zeile, antippen klappt auf
  await page.reload();
  const done = page.getByRole('button', { name: /^Gewohnheiten: erledigt/ });
  // isVisible() wartet nicht – erst warten, bis die kompakte Zeile oder die Gewohnheit selbst da ist
  await expect(done.or(row())).toBeVisible();
  if (await done.isVisible()) await done.click();
  await expect(row()).toHaveAttribute('aria-pressed', 'true');
});

test('Wasser hinzufügen', async () => {
  const water = page.locator('section[aria-label="Wasser"]');
  await showWidget(page, water, 'Wasser');
  // Menge oben in der Karte: „750 ml“ oder ab 1 l „1,25 l“
  const ml = async () => {
    const m = (await water.innerText()).match(/(\d+(?:[.,]\d+)?)\s*(ml|l)\b/);
    if (!m) return NaN;
    return m[2] === 'ml' ? Number(m[1].replace('.', '')) : Math.round(Number(m[1].replace(',', '.')) * 1000);
  };
  const start = await ml();
  const saved = (n: number) => page.waitForResponse((r) => r.url().includes('/rest/v1/water_logs') && r.request().method() === 'POST' && r.request().postData()?.includes(`"amount_ml":${n}`) === true && r.ok());
  const s250 = saved(250);
  await water.getByRole('button', { name: '+250' }).click();
  await s250;
  const s500 = saved(500);
  await water.getByRole('button', { name: '+500' }).click();
  await s500;
  // Anzeige: unter 1 l exakt, darüber auf eine Nachkommastelle gerundet
  await expect.poll(async () => Math.abs((await ml()) - (start + 750))).toBeLessThanOrEqual(start + 750 >= 1000 ? 50 : 0);
});

test('Aktivität über die Schnelleingabe eintragen', async () => {
  const a = await session(users().a);
  const count = async () => ((await rest(a.token, `activities?user_id=eq.${a.id}&select=id`)) as unknown[]).length;
  const start = await count();
  await page.getByRole('button', { name: 'Schnell eintragen' }).click();
  await page.getByRole('dialog', { name: 'Schnell eintragen' }).getByRole('button', { name: /Aktivität/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Aktivität hinzufügen' });
  await sheet.locator('.type-btn:not(.add)').first().click();
  await sheet.getByRole('button', { name: 'Speichern' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'Aktivität gespeichert.' })).toBeVisible();
  await expect.poll(count).toBe(start + 1);
  await expectCleanText(page);
});

test('Rezept einplanen und Einkaufsliste erstellen', async () => {
  await openTab(page, 'Rezepte');
  await page.locator('.recipe-card, .recipe-row, li button').filter({ hasText: 'Min' }).first().click();
  await page.getByRole('button', { name: /In den Wochenplan/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Einplanen' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Einplanen' })).toBeHidden();
  await page.keyboard.press('Escape');
  await page.goto('./?tab=rezepte&bereich=woche');
  await page.getByRole('button', { name: 'Einkaufsliste erstellen' }).click();
  await expect(page.getByText(/\d+\sZutaten auf der Einkaufsliste/)).toBeVisible();
  await expectCleanText(page);
});

test('Challenge erstellen, Partner nimmt an', async ({ browser }) => {
  await openTab(page, 'Wir');
  await page.goto('./?tab=wir&bereich=challenges');
  await page.getByRole('button', { name: '+ Challenge oder Duell' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: /Sam einladen|Challenge starten/ }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText('wartet').first()).toBeVisible();

  // Zweiter Testnutzer sieht die Einladung und nimmt an
  const other = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const otherErrors = watchErrors(other);
  await login(other, users().b);
  await other.goto('./?tab=wir&bereich=challenges');
  const accept = other.getByRole('button', { name: /Annehmen|Mitmachen|Los geht/ }).first();
  await accept.click();
  await expect(other.getByText('wartet')).toHaveCount(0);
  await other.close();
  expect(otherErrors, otherErrors.join('\n')).toEqual([]);
});

test('Gewicht eintragen, Löschen mit Rückfrage im App-Dialog', async () => {
  await openTab(page, 'Fortschritt');
  await page.getByPlaceholder('z. B. 72,4').fill('72,4');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /72,4\skg gespeichert/ })).toBeVisible();
  await page.getByText(/^Alle Einträge/).click(); // Liste ist eingeklappt
  const del = page.getByRole('button', { name: 'Eintrag löschen' });
  await expect(del.first()).toBeVisible();
  const count = await del.count();
  await del.first().click();
  const dialog = page.getByRole('dialog', { name: 'Bist du sicher?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(dialog).toBeHidden();
  await expect(del).toHaveCount(count);
  await del.first().click();
  await page.getByRole('dialog', { name: 'Bist du sicher?' }).getByRole('button', { name: 'Löschen' }).click();
  await expect(del).toHaveCount(count - 1);
});

test('Ringe: Schnelleingabe schließt den Bewegungsring, Rückgängig öffnet ihn wieder', async () => {
  await openTab(page, 'Heute');
  const hero = page.getByRole('region', { name: 'Dein Tag in Ringen' });
  await expect(hero).toBeVisible();
  const summary = hero.getByRole('status').first();
  const before = Number((await summary.innerText()).match(/^(\d+)/)?.[1] ?? 0);
  // Bewegung per "+" → Schritte über dem Ziel
  await hero.getByRole('button', { name: 'Bewegung: Schnelleingabe' }).click();
  const sheet = page.getByRole('dialog', { name: /Bewegung/ });
  await sheet.getByPlaceholder('z. B. 6200').fill('12000');
  await sheet.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(sheet.getByRole('status')).toHaveText('Gespeichert.');
  await sheet.getByRole('button', { name: 'Schließen' }).click();
  await expect(hero.getByRole('button', { name: /Schritte: 12\.000 von .*geschlossen/ })).toBeVisible();
  await expect(summary).toContainText(`${before + 1} von`);
  // Zurück unter das Ziel → Ring wieder offen
  await hero.getByRole('button', { name: 'Bewegung: Schnelleingabe' }).click();
  await sheet.getByPlaceholder('z. B. 6200').fill('1000');
  await sheet.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(sheet.getByRole('status')).toHaveText('Gespeichert.');
  await sheet.getByRole('button', { name: 'Schließen' }).click();
  await expect(hero.getByRole('button', { name: /Schritte: 1\.000 von/ })).toBeVisible();
  await expect(summary).toContainText(`${before} von`);
});

test('Ringe: "Als Nächstes" bucht Wasser mit einem Tipp', async () => {
  await openTab(page, 'Heute');
  const next = page.getByRole('region', { name: 'Als Nächstes' });
  const water = page.getByRole('region', { name: 'Dein Tag in Ringen' }).getByRole('button', { name: /^Wasser\b/ }).first();
  const old = await water.innerText();
  if (await next.getByRole('button', { name: '+250 ml' }).isVisible()) {
    const saved = page.waitForResponse((r) => r.url().includes('/water_logs') && r.request().method() === 'POST');
    await next.getByRole('button', { name: '+250 ml' }).click();
    await saved;
    await expect(water).not.toHaveText(old);
  }
});

test('Keine Konsolenfehler oder fehlgeschlagenen Anfragen', async () => {
  expect(errors, errors.join('\n')).toEqual([]);
});
