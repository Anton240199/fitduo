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
  await page.getByRole('button', { name: '+ Aktivität hinzufügen' }).click();
  all.push(...(await axe(page, 'Sheet Aktivität')));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Profil/ }).first().click();
  await page.waitForLoadState('networkidle');
  all.push(...(await axe(page, 'Profil')));
  console.log(all.join('\n') || 'keine Verstöße');
  expect(all, all.join('\n')).toEqual([]);
});
