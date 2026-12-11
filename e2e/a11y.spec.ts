import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openTab } from './helpers';

// Barrierefreiheit (WCAG 2.1 AA) auf allen Hauptbildschirmen und in den wichtigsten Sheets
async function axe(page: Page, name: string) {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const found = res.violations.map((v) => `${name}: ${v.id} (${v.impact}) – ${v.help}\n    ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join('\n    ')}`);
  return found;
}

test('WCAG AA auf allen Bildschirmen', async ({ page }) => {
  test.setTimeout(120_000);
  const all: string[] = [];
  await page.goto('./');
  all.push(...(await axe(page, 'Anmelden')));
  await login(page);
  for (const tab of ['Heute', 'Training', 'Rezepte', 'Fortschritt', 'Wir'] as const) {
    await openTab(page, tab);
    await page.waitForLoadState('networkidle');
    all.push(...(await axe(page, tab)));
  }
  await openTab(page, 'Heute');
  await page.getByRole('button', { name: 'Schnell eintragen' }).click();
  all.push(...(await axe(page, 'Sheet Schnelleingabe')));
  await page.getByRole('dialog').getByRole('button', { name: /Aktivität/ }).click();
  await expect(page.getByRole('dialog', { name: 'Aktivität hinzufügen' })).toBeVisible();
  all.push(...(await axe(page, 'Sheet Aktivität')));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Profil/ }).first().click();
  await page.waitForLoadState('networkidle');
  all.push(...(await axe(page, 'Profil')));
  for (const g of ['Konto', 'Ziele', 'Erinnerungen', 'Verbindungen', 'Hilfe', 'Einrichtung']) {
    await page.getByRole('button', { name: new RegExp(`^${g}\\b`) }).click();
    await page.waitForLoadState('networkidle');
    all.push(...(await axe(page, `Profil/${g}`)));
  }
  // Einrichtungsassistent: jeder Schritt einmal (Überspringen ändert keine Werte)
  // Ohne Übergangsanimation messen (sonst wird mitten im Einblenden geprüft)
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Einrichtung starten' }).click();
  for (let n = 1; n <= 12; n++) {
    await expect(page.getByText(`Schritt ${n} von 12`, { exact: true })).toBeVisible();
    await page.waitForLoadState('networkidle');
    all.push(...(await axe(page, `Einrichtung ${n}`)));
    if (n < 12) await page.getByRole('button', { name: 'Überspringen' }).click();
  }
  await page.getByRole('button', { name: 'Später fortsetzen' }).click();
  console.log(all.join('\n') || 'keine Verstöße');
  expect(all, all.join('\n')).toEqual([]);
});
