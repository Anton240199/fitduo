import { expect, test } from '@playwright/test';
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
    // Einrichtung: Profil-Schritt und Ernährung mit Richtwert
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: /^Einrichtung (starten|fortsetzen|erneut)/ }).click();
    for (const [n, name] of [[1, 'profil'], [2, 'ernaehrung'], [5, 'training'], [12, 'zusammenfassung']] as const) {
      await page.getByText(`Schritt ${n} von 12`, { exact: true }).waitFor();
      await page.waitForLoadState('networkidle');
      await expect(page.locator('.setup-body [aria-busy="true"]')).toHaveCount(0);
      await expectNoHorizontalScroll(page);
      await expectCleanText(page);
      await page.screenshot({ path: `docs/screenshots/${width}-einrichtung-${name}.jpg`, type: 'jpeg', quality: 70, fullPage: FULL });
      const to = n === 2 ? 5 : 12;
      if (n === 1) await page.getByRole('button', { name: 'Überspringen' }).click();
      else if (n < 12) for (let i = n; i < to; i++) await page.getByRole('button', { name: 'Überspringen' }).click();
    }
    await page.getByRole('button', { name: 'Später fortsetzen' }).click();
    test.info().annotations.push({ type: 'errors', description: errors.join('\n') || '–' });
    if (errors.length) throw new Error('Fehler:\n' + errors.join('\n'));
  });
}
