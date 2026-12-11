import { expect, test } from '@playwright/test';
import { login, openTab, watchErrors, expectNoHorizontalScroll, expectCleanText } from './helpers';
import { seedDemo } from './seed';

// Screenshots aller Hauptbildschirme in vier Breiten → docs/screenshots/
// Prüft dabei: kein horizontales Scrollen, kein undefined/NaN, keine Konsolenfehler.
const WIDTHS = [320, 375, 390, 430];
// FULL=1: ganze Seiten statt eines Bildschirms (größere Dateien, nicht fürs Repo)
const FULL = Boolean(process.env.FULL);
// SHOTS_DIR: Zielordner (z. B. docs/screenshots/vorher), SEED=1: Beispieldaten anlegen
const DIR = process.env.SHOTS_DIR ?? 'docs/screenshots';
if (process.env.SEED) test.beforeAll(async () => seedDemo());
const TABS = ['Heute', 'Training', 'Rezepte', 'Fortschritt', 'Wir'] as const;

for (const width of WIDTHS) {
  test(`Screenshots ${width}px`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    await page.screenshot({ path: `${DIR}/${width}-anmelden.jpg`, type: 'jpeg', quality: 70 });
    await login(page);
    for (const tab of TABS) {
      await openTab(page, tab);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);
      await expectNoHorizontalScroll(page);
      await expectCleanText(page);
      await page.screenshot({ path: `${DIR}/${width}-${tab.toLowerCase()}.jpg`, type: 'jpeg', quality: 70, fullPage: FULL });
      if (tab === 'Heute') {
        // Schnelleingabe-Sheet (nur vorhanden ab dem UX-Durchgang)
        const fab = page.getByRole('button', { name: 'Schnell eintragen' });
        if (await fab.isVisible()) {
          await fab.click();
          await page.getByRole('dialog', { name: 'Schnell eintragen' }).waitFor();
          await page.waitForTimeout(300);
          await page.screenshot({ path: `${DIR}/${width}-schnelleingabe.jpg`, type: 'jpeg', quality: 70 });
          await page.keyboard.press('Escape');
        }
      }
    }
    await page.getByRole('button', { name: /Profil/ }).first().click();
    await page.waitForLoadState('networkidle');
    await expectNoHorizontalScroll(page);
    await page.screenshot({ path: `${DIR}/${width}-profil.jpg`, type: 'jpeg', quality: 70, fullPage: FULL });
    // Profil-Gruppen (ab dem UX-Durchgang): „Ziele“ offen zeigen, dann „Einrichtung“ öffnen
    const goals = page.getByRole('button', { name: /^Ziele\b/ });
    if (await goals.isVisible()) {
      await goals.click();
      await expectNoHorizontalScroll(page);
      await page.screenshot({ path: `${DIR}/${width}-profil-ziele.jpg`, type: 'jpeg', quality: 70, fullPage: FULL });
      await page.getByRole('button', { name: /^Einrichtung\b/ }).click();
    }
    // Einrichtung: Profil-Schritt und Ernährung mit Richtwert
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: /^Einrichtung (starten|fortsetzen|erneut)/ }).click();
    for (const [n, name] of [[1, 'profil'], [2, 'ernaehrung'], [5, 'training'], [12, 'zusammenfassung']] as const) {
      await page.getByText(`Schritt ${n} von 12`, { exact: true }).waitFor();
      await page.waitForLoadState('networkidle');
      await expect(page.locator('.setup-body [aria-busy="true"]')).toHaveCount(0);
      await expectNoHorizontalScroll(page);
      await expectCleanText(page);
      await page.screenshot({ path: `${DIR}/${width}-einrichtung-${name}.jpg`, type: 'jpeg', quality: 70, fullPage: FULL });
      const to = n === 2 ? 5 : 12;
      if (n === 1) await page.getByRole('button', { name: 'Überspringen' }).click();
      else if (n < 12) for (let i = n; i < to; i++) await page.getByRole('button', { name: 'Überspringen' }).click();
    }
    await page.getByRole('button', { name: 'Später fortsetzen' }).click();
    test.info().annotations.push({ type: 'errors', description: errors.join('\n') || '–' });
    if (errors.length) throw new Error('Fehler:\n' + errors.join('\n'));
  });
}
