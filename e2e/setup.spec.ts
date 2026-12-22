import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, login, users, watchErrors } from './helpers';
import { SETUP_RESET, rest, session } from './global-setup';

// Einrichtungsassistent (Migration 013) in mobiler Emulation gegen das Testprojekt.
// A: neuer Nutzer – kurze Zielseite, dann ausführlich; Abbruch + Fortsetzen, Überspringen, Ändern aus der Zusammenfassung.
// B: Sprung aus einem "Einrichten"-Chip, erneuter Start aus dem Profil, Durchlauf bis zum Ende.

const stepText = (page: Page, n: number) => page.getByText(`Schritt ${n} von 12`, { exact: true });
const next = (page: Page) => page.locator('.setup-foot').getByRole('button', { name: /^(Weiter|Zur Zusammenfassung|Los geht’s)$/ });

test('Neuer Nutzer: kompletter Durchlauf mit Abbruch, Fortsetzen und Überspringen', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  const a = users().a;
  // Wie ein frisch registrierter Nutzer: Einrichtung noch nicht durchlaufen
  const s = await session(a);
  await rest(s.token, `profiles?id=eq.${s.id}`, { method: 'PATCH', body: JSON.stringify({ ...SETUP_RESET, onboarding_done: false }) });

  await page.goto('./');
  await page.getByLabel('E-Mail').fill(a.email);
  await page.getByLabel('Passwort').fill(a.password);
  await page.locator('form').getByRole('button', { name: 'Anmelden', exact: true }).last().click();

  // Erster Start: kurze Zielseite, von dort freiwillig in die ausführliche Einrichtung
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Was nimmst du dir pro Tag vor?');
  await page.getByRole('button', { name: /ausführlich einrichten/ }).click();

  // 1. Profil
  await expect(stepText(page, 1)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wer bist du und wo willst du hin?');
  await expectNoHorizontalScroll(page);
  await page.getByLabel('Größe (cm)').fill('180');
  await page.getByLabel('Geburtsjahr').fill('1994');
  await page.getByLabel('Aktuelles Gewicht', { exact: true }).fill('80');
  await page.getByRole('button', { name: 'Männlich' }).click();
  await page.getByRole('group', { name: 'Fitnesslevel' }).getByRole('button', { name: /^Fortgeschritten/ }).click();
  await page.getByRole('group', { name: 'Dein Ziel' }).getByRole('button', { name: /Muskelaufbau/ }).click();
  await next(page).click();

  // 2. Ernährung: Richtwerte mit Herleitung übernehmen
  await expect(stepText(page, 2)).toBeVisible();
  await page.getByRole('button', { name: '3 Trainingstage pro Woche' }).click();
  await page.getByRole('button', { name: 'So ist der Wert entstanden' }).click();
  await expect(page.getByText(/Grundumsatz \(Mifflin-St Jeor\): 1\.770\skcal/)).toBeVisible();
  await page.getByRole('button', { name: /^Übernehmen.*Kalorien 3\.000\skcal$/ }).click();
  await page.getByRole('button', { name: /^Übernehmen.*Eiweiß 145\sg$/ }).click();
  await expect(page.getByLabel('Kalorienziel pro Tag', { exact: true })).toHaveValue('3000');
  await expect(page.getByText('Richtwert zur Orientierung, keine medizinische Empfehlung.').first()).toBeVisible();
  await next(page).click();

  // 3. Trinken: übernehmen, dann abbrechen ("Später fortsetzen")
  await expect(stepText(page, 3)).toBeVisible();
  await page.getByRole('button', { name: /^Übernehmen.*Trinkziel 2,75\sl$/ }).click();
  await page.getByRole('button', { name: 'Später fortsetzen' }).click();

  // Startseite zeigt den Stand und setzt fort
  await expect(page.locator('nav.tabbar')).toBeVisible();
  const card = page.getByRole('region', { name: /Einrichtung abschließen/ });
  await expect(card).toContainText('Einrichtung abschließen (3 von 11 erledigt)');
  await card.getByRole('button', { name: 'Weiter einrichten' }).click();

  // 4. Schritte: überspringen
  await expect(stepText(page, 4)).toBeVisible();
  await page.getByRole('button', { name: 'Überspringen' }).click();

  // 5. Training
  await expect(stepText(page, 5)).toBeVisible();
  await expect(page.getByRole('button', { name: '3 Trainingstage pro Woche' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Vorschlag: Mo, Mi, Fr/ }).click();
  await expect(page.getByRole('button', { name: 'Mi', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Übernehmen.*Trainingsdauer 30\smin$/ }).click();
  await page.getByRole('group', { name: 'Wo trainierst du meistens?' }).getByRole('button', { name: /Studio/ }).click();
  await page.getByRole('button', { name: /^Vorschlag übernehmen: 8–12 Wdh\./ }).click();
  await page.getByRole('button', { name: '2,5 kg' }).click();
  await next(page).click();

  // 6. Supplements: Vorlage antippen, Dosierung selbst eintragen
  await expect(stepText(page, 6)).toBeVisible();
  await page.getByRole('button', { name: '+ Kreatin' }).click();
  await page.getByLabel('Dosierung (eigene Angabe)').fill('1 Messlöffel');
  await next(page).click();

  // 7. Gewohnheiten
  await expect(stepText(page, 7)).toBeVisible();
  await page.getByRole('button', { name: /Kein Handy nach 22 Uhr/ }).click();
  await expect(page.getByRole('group', { name: 'Kein Handy nach 22 Uhr: Typ' }).getByRole('button', { name: 'Lassen' })).toHaveAttribute('aria-pressed', 'true');
  await next(page).click();

  // 8. Routinen: Abendroutine mit automatisch verknüpfter Gewohnheit
  await expect(stepText(page, 8)).toBeVisible();
  await page.getByLabel('Abendroutine anlegen').check();
  await expect(page.getByLabel('Handy weglegen: verknüpfen mit')).toHaveValue(/^h:/);
  await page.getByRole('button', { name: 'Lesen nach oben' }).click();
  await next(page).click();

  // 9.–11. Dashboard, Erinnerungen, Zusammen
  await expect(stepText(page, 9)).toBeVisible();
  await expect(page.getByLabel('Vorschau von Heute')).toBeVisible();
  await next(page).click();
  await expect(stepText(page, 10)).toBeVisible();
  await expect(page.getByText(/Zum Home-Bildschirm/).first()).toBeVisible();
  await next(page).click();
  await expect(stepText(page, 11)).toBeVisible();
  await expect(page.getByText(/Gewicht in Kilo, Körpermaße und Check-ins/)).toBeVisible();
  await next(page).click();

  // 12. Zusammenfassung: Werte prüfen, einen Eintrag ändern
  await expect(stepText(page, 12)).toBeVisible();
  const summary = page.locator('.setup-body');
  await expect(summary).toContainText('3.000 kcal');
  await expect(summary).toContainText('145 g');
  await expect(summary).toContainText('2,75 l');
  await expect(summary).toContainText('Mo, Mi, Fr');
  await summary.getByRole('button', { name: /^Schrittziel ändern/ }).click();
  await expect(stepText(page, 4)).toBeVisible();
  await page.getByLabel('Schritte pro Tag', { exact: true }).fill('9000');
  await page.getByRole('button', { name: 'Zur Zusammenfassung' }).click();
  await expect(stepText(page, 12)).toBeVisible();
  await expect(summary).toContainText('9.000 Schritte');
  await expectNoHorizontalScroll(page);

  await next(page).click();
  await expect(page.getByRole('heading', { name: "Los geht’s!" })).toBeVisible();
  await expect(page.locator('nav.tabbar')).toBeVisible({ timeout: 5000 });

  // Alles erledigt: keine Karte mehr, Ringe nutzen die neuen Ziele
  await expect(page.getByRole('region', { name: /Einrichtung abschließen/ })).toHaveCount(0);
  const hero = page.getByRole('region', { name: 'Dein Tag in Ringen' });
  await expect(hero.getByRole('button', { name: /^Bewegung/ }).first()).toContainText('9.000');
  await expect(hero.getByRole('button', { name: /^Ernährung/ }).first()).toContainText('145');
  await expect(hero).not.toContainText('Startwert');
  expect(errors).toEqual([]);
});

test('Einrichten-Chip springt in den Schritt, Neustart aus dem Profil', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  const b = users().b;
  const s = await session(b);
  await rest(s.token, `profiles?id=eq.${s.id}`, { method: 'PATCH', body: JSON.stringify(SETUP_RESET) });
  await login(page, b);
  const card = page.getByRole('region', { name: /Einrichtung abschließen/ });
  await expect(card).toContainText('0 von 11 erledigt');

  // Supplements sind bei B nicht eingerichtet → Chip öffnet genau diesen Schritt
  const hero = page.getByRole('region', { name: 'Dein Tag in Ringen' });
  // Noch nicht Eingerichtetes steht gesammelt in der Zeile „Noch einrichten“
  const chip = hero.getByRole('button', { name: 'Supplements einrichten' });
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(stepText(page, 6)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nimmst du Supplements?');
  await page.getByRole('button', { name: '+ Omega-3' }).click();
  await next(page).click();
  await expect(stepText(page, 7)).toBeVisible();
  await page.getByRole('button', { name: 'Später fortsetzen' }).click();
  await expect(card).toContainText('1 von 11 erledigt');
  await expect(hero.getByRole('button', { name: 'Supplements einrichten' })).toHaveCount(0);
  await expect(hero.getByRole('button', { name: /^Supplements/ })).toBeVisible();

  // Profil → Einrichtung → einzelner Schritt
  await page.getByRole('button', { name: 'Profil öffnen' }).click();
  await page.getByRole('button', { name: /^Einrichtung\b/ }).click(); // Gruppe aufklappen
  const overview = page.getByRole('region', { name: /Einrichtung/ });
  await expect(overview.getByRole('button', { name: /^Supplements.*erledigt/ })).toBeVisible();
  await overview.getByRole('button', { name: /^Trinkziel/ }).click();
  await expect(stepText(page, 3)).toBeVisible();
  // Vorhandener Wert ist vorbelegt, nichts wird ohne Bestätigung überschrieben
  await expect(page.getByLabel('Trinkziel pro Tag', { exact: true })).toHaveValue('2000');
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await expect(stepText(page, 4)).toBeVisible();
  await page.getByRole('button', { name: 'Später fortsetzen' }).click();
  await expect(page.getByRole('heading', { name: 'Profil', exact: true })).toBeVisible();

  // Fortsetzen und bis zum Ende durchgehen (fehlende Angaben blockieren nie)
  // Schrittziel war schon gesetzt → beim Ansehen erledigt; weiter geht es beim ersten offenen Schritt
  await page.getByRole('region', { name: /Einrichtung/ }).getByRole('button', { name: 'Einrichtung fortsetzen' }).click();
  await expect(stepText(page, 1)).toBeVisible();
  await expect(page.getByLabel('Wie heißt du?')).toHaveValue('Sam');
  for (let n = 2; n <= 12; n++) {
    await next(page).click();
    await expect(stepText(page, n)).toBeVisible();
  }
  const summary = page.locator('.setup-body');
  await expect(summary.getByRole('button', { name: /^Supplements ändern/ })).toContainText('1');
  await next(page).click();
  await expect(page.locator('nav.tabbar')).toBeVisible({ timeout: 5000 });

  // Profil noch offen, Training unvollständig → Karte bleibt mit nächstem Schritt
  await expect(page.getByRole('region', { name: /Einrichtung abschließen/ })).toContainText('Profil und Ist-Stand');
  expect(errors).toEqual([]);
});
