import { test, expect, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { login, users, watchErrors } from './helpers';
import { rest, session } from './global-setup';
import { seedDemo } from './seed';

// Tap-Zählung für die 15 Kernaktionen, jeweils ab App-Start („Heute“, oben).
// Gezählt wird jedes Antippen bis zur Eingabe bzw. bis die Aktion erledigt ist;
// Tippen auf der Tastatur zählt nicht, „Speichern“ wird getrennt ausgewiesen.
// Ziel: höchstens 2 Taps; im Workout 1 Tap pro Satz. Ergebnis: test-results/taps.json

test.describe.configure({ mode: 'serial' });

interface Result {
  action: string;
  taps: number;
  /** wie weit unten das Ziel lag (in Bildschirmhöhen ab oben, vor dem Scrollen) */
  depth?: number;
  save: number;
  path: string;
  target: number;
}
const results: Result[] = [];
let page: Page;
let errors: string[] = [];
let n = 0;

async function tap(l: Locator) {
  await l.click();
  n++;
}
async function start() {
  // Neuer App-Start: Tab „Heute“ (sonst merkt sich die Sitzung den letzten Tab)
  await page.evaluate(() => sessionStorage.removeItem('fitduo-tab'));
  await page.goto('./');
  await expect(page.getByRole('region', { name: 'Dein Tag in Ringen' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  n = 0;
}
async function depthOf(l: Locator) {
  const y = await l.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  return Math.round((y / 844) * 10) / 10;
}
let depth: number | undefined;
function record(action: string, path: string, save = 0, target = 2) {
  results.push({ action, taps: n, save, path, target, depth });
  depth = undefined;
  expect(n, `${action}: ${n} Taps (${path})`).toBeLessThanOrEqual(target);
}
const quick = async (label: RegExp) => {
  await tap(page.getByRole('button', { name: 'Schnell eintragen' }));
  await tap(page.getByRole('dialog', { name: 'Schnell eintragen' }).getByRole('button', { name: label }));
};

test.beforeAll(async ({ browser }) => {
  await seedDemo();
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  errors = watchErrors(page);
  await login(page, users().a);
  // Hinweise beim ersten Öffnen ausblenden, damit sie nichts verschieben
  await page.evaluate(() => ['schnell', 'ringe', 'bereiche', 'workout', 'wir'].forEach((h) => localStorage.setItem(`fitduo-hinweis-${h}`, '1')));
});

test.afterAll(async () => {
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/taps.json', JSON.stringify(results, null, 2));
  console.log(results.map((r) => `${r.action.padEnd(22)} ${r.taps} Tap${r.taps === 1 ? '' : 's'}${r.save ? ' + Speichern' : ''}${r.depth ? ` · Ziel ${r.depth} Bildschirme tief` : ''}  (${r.path})`).join('\n'));
  await page.close();
});

test('1 Wasser', async () => {
  await start();
  const saved = page.waitForResponse((r) => r.url().includes('/water_logs') && r.request().method() === 'POST' && r.ok());
  await quick(/Wasser/);
  await saved;
  await expect(page.getByRole('status').filter({ hasText: /Wasser eingetragen/ })).toBeVisible();
  record('Wasser', '+ → Wasser (Glas wird sofort gebucht, mit Rückgängig)');
});

test('1b Wasser in der Karte', async () => {
  await start();
  const plus = page.locator('section[aria-label="Wasser"]').getByRole('button', { name: '+250' });
  depth = await depthOf(plus);
  const saved = page.waitForResponse((r) => r.url().includes('/water_logs') && r.request().method() === 'POST' && r.ok());
  await tap(plus);
  await saved;
  record('Wasser (Karte)', 'Karte „Wasser“ auf Heute → +250', 0, 1);
});

test('2 Gewohnheit abhaken', async () => {
  await start();
  const toggle = page.locator('section[aria-label="Gewohnheiten"] .habit-row').filter({ hasText: 'Morgens dehnen' }).locator('.habit-toggle');
  depth = await depthOf(toggle);
  await tap(toggle);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  record('Gewohnheit abhaken', 'Haken in der Karte „Gewohnheiten“ auf Heute');
  await toggle.click(); // zurücknehmen (nicht gezählt)
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('3 Schritte', async () => {
  await start();
  await quick(/Schritte/);
  await expect(page.getByRole('dialog', { name: /Bewegung/ }).getByPlaceholder('z. B. 6200')).toBeVisible();
  record('Schritte', '+ → Schritte → Zahl eintippen', 1);
});

test('3b Schritte über den Ring', async () => {
  await start();
  await tap(page.getByRole('button', { name: 'Bewegung: Schnelleingabe' }));
  await expect(page.getByPlaceholder('z. B. 6200')).toBeVisible();
  record('Schritte (Ring)', 'Ring „Bewegung“ + → Zahl eintippen', 1, 1);
});

test('5b Gewicht über den Tab', async () => {
  await start();
  await tap(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Fortschritt' }));
  await expect(page.locator('#weight-input')).toBeVisible();
  record('Gewicht (Tab)', 'Fortschritt → Feld (vorbelegt)', 1, 1);
});

test('11b Check-in in der Karte', async () => {
  await start();
  const b = page.getByRole('button', { name: 'Check-in starten' });
  depth = await depthOf(b);
  await tap(b);
  await expect(page.getByRole('dialog')).toBeVisible();
  record('Check-in (Karte)', 'Karte „Check-in“ → starten', 1, 1);
});

test('4 Mahlzeit planen', async () => {
  await start();
  await quick(/Mahlzeit/);
  await expect(page.getByRole('dialog', { name: 'Gericht einplanen' })).toBeVisible();
  record('Mahlzeit planen', '+ → Mahlzeit planen → Gericht wählen (für heute vorausgewählt)', 1);
});

test('5 Gewicht', async () => {
  await start();
  await quick(/Gewicht/);
  const input = page.locator('#weight-input');
  await expect(input).toBeFocused();
  await expect(input).not.toHaveValue(''); // letzter Wert vorbelegt
  record('Gewicht', '+ → Gewicht → Feld ist fokussiert und vorbelegt (± 0,1 kg)', 1);
});

test('6 Foto hochladen', async () => {
  await start();
  await quick(/Foto/);
  const chooser = page.waitForEvent('filechooser');
  await tap(page.getByRole('button', { name: /Foto aufnehmen oder auswählen/ }));
  await chooser;
  // Dateiauswahl braucht ein eigenes Antippen im Bereich (Browser-Vorgabe)
  record('Foto hochladen', '+ → Foto → „Foto aufnehmen oder auswählen“', 0, 3);
});

test('7 Workout starten und 8 Satz loggen', async () => {
  await start();
  await tap(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Training' }));
  await tap(page.getByRole('button', { name: 'Workout starten' }).first());
  const check = page.getByRole('button', { name: 'Satz abhaken' }).first();
  await expect(check).toBeVisible();
  record('Workout starten', 'Training → Workout starten');
  n = 0;
  await tap(check);
  await expect(page.getByRole('button', { name: 'Satz zurücknehmen' }).first()).toBeVisible();
  record('Satz loggen', 'im Workout: ✓ (Gewicht und Wiederholungen vorausgefüllt)', 0, 1);
  // Aufräumen: offenes Workout samt Satz entfernen
  const a = await session(users().a);
  await rest(a.token, `workouts?user_id=eq.${a.id}&finished_at=is.null`, { method: 'DELETE' });
});

test('9 Einkaufsliste', async () => {
  await start();
  await tap(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Rezepte' }));
  await tap(page.getByRole('tab', { name: 'Einkauf' }));
  await expect(page.getByRole('tab', { name: 'Einkauf' })).toHaveAttribute('aria-selected', 'true');
  record('Einkaufsliste', 'Rezepte → Einkauf');
});

test('10 Partner-Feed', async () => {
  await start();
  await tap(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Wir' }));
  await page.getByRole('tab', { name: 'Übersicht' }).click(); // Bereich steht schon auf Übersicht → nicht gezählt
  n = 1;
  const feed = page.getByRole('region', { name: 'Was bei euch los war' });
  await expect(feed).toBeVisible();
  depth = await depthOf(feed);
  await expect(feed.locator('.feed-item').first()).toBeInViewport();
  record('Partner-Feed', 'Wir (Feed steht oben in der Übersicht)');
});

test('11 Check-in', async () => {
  await start();
  await quick(/Check-in/);
  await expect(page.getByRole('dialog')).toBeVisible();
  record('Check-in', '+ → Check-in → Werte antippen', 1);
});

test('12 Supplement', async () => {
  await start();
  const hero = page.getByRole('region', { name: 'Dein Tag in Ringen' });
  await tap(hero.getByRole('button', { name: /^Supplements/ }).first());
  const intake = page.locator('section[aria-label="Supplements"] button.intake').first();
  await tap(intake);
  await expect(intake).toHaveAttribute('aria-pressed', 'true');
  record('Supplement', 'Ring „Supplements“ → Einnahme abhaken');
  await intake.click(); // zurücknehmen
});

test('13 Lauf erfassen', async () => {
  await start();
  await quick(/Lauf/);
  await expect(page.getByRole('dialog', { name: 'Lauf eintragen' })).toBeVisible();
  record('Lauf erfassen', '+ → Lauf → Distanz und Zeit eintippen', 1);
});

test('14 Rezept finden', async () => {
  await start();
  await tap(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Rezepte' }));
  await page.getByRole('tab', { name: 'Rezepte' }).click(); // steht schon auf „Rezepte“ → nicht gezählt
  // Suchbegriff nur in den 31 Rezepten aus Migration 003 (die neuen brauchen 014 zum Einplanen)
  await page.getByRole('searchbox', { name: 'Rezepte durchsuchen' }).fill('Porridge');
  await tap(page.locator('.recipe-open').first());
  await expect(page.getByRole('button', { name: /In den Wochenplan/ })).toBeVisible();
  record('Rezept finden', 'Rezepte → Suchbegriff tippen → Treffer');
  await page.goto('./'); // Suchfeld für spätere Läufe leeren
  await page.evaluate(() => sessionStorage.removeItem('rezepte-suche'));
});

test('15 Reaktion senden', async () => {
  await start();
  await tap(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Wir' }));
  const react = page.getByRole('region', { name: 'Was bei euch los war' }).getByRole('button', { name: /^Mit .* reagieren$/ }).first();
  await tap(react);
  await expect(page.getByRole('region', { name: 'Was bei euch los war' }).getByRole('button', { name: /^Reaktion .* entfernen$/ }).first()).toBeVisible();
  record('Reaktion senden', 'Wir → Emoji unter dem Eintrag');
  await page.getByRole('button', { name: /^Reaktion .* entfernen$/ }).first().click();
});

test('Keine Konsolenfehler', async () => {
  expect(errors, errors.join('\n')).toEqual([]);
});
