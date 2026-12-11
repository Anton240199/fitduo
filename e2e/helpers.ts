import { expect, type Locator, type Page, type ConsoleMessage } from '@playwright/test';
import { users, type TestUser } from './global-setup';

export { users };

/** Sammelt Konsolenfehler und fehlgeschlagene Anfragen einer Seite */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().includes('/auth/v1/token')) errors.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  return errors;
}

export async function login(page: Page, u: TestUser = users().a, start = './') {
  await page.goto(start);
  await page.getByLabel('E-Mail').fill(u.email);
  await page.getByLabel('Passwort').fill(u.password);
  await page.locator('form').getByRole('button', { name: 'Anmelden', exact: true }).last().click();
  await expect(page.locator('nav.tabbar')).toBeVisible();
}

export async function openTab(page: Page, name: 'Heute' | 'Training' | 'Rezepte' | 'Fortschritt' | 'Wir') {
  await page.locator('nav.tabbar').getByRole('button', { name }).click();
  await expect(page.locator('nav.tabbar button[aria-current="page"]')).toHaveText(name);
}

/** Kein horizontales Scrollen */
export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'horizontaler Überlauf in px').toBeLessThanOrEqual(0);
}

/** Kein „undefined“, „NaN“ oder „null“ im sichtbaren Text */
export async function expectCleanText(page: Page) {
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(/\bundefined\b|\bNaN\b|\bnull\b|\[object Object\]/);
}

/**
 * Widget auf „Heute“ sichtbar machen: steht es unter „Mehr anzeigen“ oder ist
 * es als erledigte Zeile eingeklappt, wird es aufgeklappt.
 */
export async function showWidget(page: Page, widget: Locator, title: string) {
  await page.waitForLoadState('networkidle');
  if (await widget.isVisible()) return;
  const name = title;
  const done = page.getByRole('button', { name: new RegExp(`^${name}: erledigt`) });
  if (name && (await done.isVisible())) await done.click();
  else {
    const more = page.getByRole('button', { name: /^Mehr anzeigen \(/ });
    if (await more.isVisible()) await more.click();
  }
  await widget.waitFor({ state: 'visible' });
}