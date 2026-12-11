import { test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { login, users } from './helpers';
import { seedDemo } from './seed';

// Inventur für UX_REPORT.md: pro Bildschirm die sichtbaren Karten, Bedienelemente
// (Buttons, Links, Eingaben) und die Seitenhöhe in Bildschirmen (390 × 844).
// Läuft nur auf Wunsch: INVENTORY=1 npx playwright test e2e/inventory.spec.ts
// Ergebnis: test-results/inventur.json

const SCREENS: [string, string][] = [
  ['Heute', '?tab=heute'],
  ['Training/Pläne', '?tab=training&bereich=plaene'],
  ['Training/Laufen', '?tab=training&bereich=laufen'],
  ['Training/Kalender', '?tab=training&bereich=kalender'],
  ['Training/Analyse', '?tab=training&bereich=analyse'],
  ['Rezepte/Rezepte', '?tab=rezepte&bereich=rezepte'],
  ['Rezepte/Woche', '?tab=rezepte&bereich=woche'],
  ['Rezepte/Einkauf', '?tab=rezepte&bereich=einkauf'],
  ['Rezepte/Matching', '?tab=rezepte&bereich=matching'],
  ['Fortschritt/Körper', '?tab=fortschritt&bereich=koerper'],
  ['Fortschritt/Fotos', '?tab=fortschritt&bereich=fotos'],
  ['Fortschritt/Auswertung', '?tab=fortschritt&bereich=auswertung'],
  ['Fortschritt/Glow-up', '?tab=fortschritt&bereich=glowup'],
  ['Fortschritt/Aktivitäten', '?tab=fortschritt&bereich=aktivitaeten'],
  ['Fortschritt/Kraft', '?tab=fortschritt&bereich=kraft'],
  ['Wir/Übersicht', '?tab=wir&bereich=uebersicht'],
  ['Wir/Ziele', '?tab=wir&bereich=ziele'],
  ['Wir/Challenges', '?tab=wir&bereich=challenges'],
  ['Wir/Kalender', '?tab=wir&bereich=kalender'],
  ['Wir/Bingo', '?tab=wir&bereich=bingo'],
  ['Profil', '?tab=profil'],
];

test.skip(!process.env.INVENTORY, 'nur auf Wunsch (INVENTORY=1)');

test('Inventur aller Bildschirme', async ({ page }) => {
  test.setTimeout(240_000);
  await seedDemo();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, users().a);
  await page.evaluate(() => ['schnell', 'ringe', 'bereiche', 'workout', 'wir'].forEach((h) => localStorage.setItem(`fitduo-hinweis-${h}`, '1')));
  const out: Record<string, { karten: number; aktionen: number; eingaben: number; bildschirme: number }> = {};
  for (const [name, q] of SCREENS) {
    await page.goto(`./${q}`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(400);
    out[name] = await page.evaluate(() => {
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden],nav.tabbar');
      };
      const main = document.querySelector('main') ?? document.body;
      const count = (sel: string) => [...main.querySelectorAll(sel)].filter(visible).length;
      return {
        karten: count('.card'),
        aktionen: count('button, a[href], summary, [role="tab"]'),
        eingaben: count('input:not([type="hidden"]), select, textarea'),
        bildschirme: Math.round((document.documentElement.scrollHeight / window.innerHeight) * 10) / 10,
      };
    });
  }
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/inventur.json', JSON.stringify(out, null, 2));
  console.log(Object.entries(out).map(([k, v]) => `${k.padEnd(26)} ${v.karten} Karten · ${v.aktionen} Aktionen · ${v.eingaben} Eingaben · ${v.bildschirme} Bildschirme`).join('\n'));
});
