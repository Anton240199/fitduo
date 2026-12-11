import { test } from '@playwright/test';
import { login, openTab, watchErrors, expectNoHorizontalScroll, expectCleanText } from './helpers';

// Screenshots aller Hauptbildschirme in vier Breiten → docs/screenshots/
// Prüft dabei: kein horizontales Scrollen, kein undefined/NaN, keine Konsolenfehler.
const WIDTHS = [320, 375, 390, 430];
// FULL=1: ganze Seiten statt eines Bildschirms (größere Dateien, nicht fürs Repo)
const FULL = Boolean(process.env.FULL);
const TABS = ['Heute', 'Training', 'Rezepte', 'Fortschritt', 'Wir'] as const;

for (const width of WIDTHS) {
  test(`Screenshots ${width}px`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    await page.screenshot({ path: `docs/screenshots/${width}-anmelden.jpg`, type: 'jpeg', quality: 70 });
    await login(page);
    for (const tab of TABS) {
      await openTab(page, tab);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);
      await expectNoHorizontalScroll(page);
      await expectCleanText(page);
      await page.screenshot({ path: `docs/screenshots/${width}-${tab.toLowerCase()}.jpg`, type: 'jpeg', quality: 70, fullPage: FULL });
    }
    await page.getByRole('button', { name: /Profil/ }).first().click();
    await page.waitForLoadState('networkidle');
    await expectNoHorizontalScroll(page);
    await page.screenshot({ path: `docs/screenshots/${width}-profil.jpg`, type: 'jpeg', quality: 70, fullPage: FULL });
    test.info().annotations.push({ type: 'errors', description: errors.join('\n') || '–' });
    if (errors.length) throw new Error('Fehler:\n' + errors.join('\n'));
  });
}
