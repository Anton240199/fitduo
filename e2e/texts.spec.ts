import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { login, users, watchErrors, expectNoHorizontalScroll } from './helpers';

// Läuft alle Bereiche per Deep Link ab (beide Testnutzer, 320 px) und sammelt den
// sichtbaren Text samt Platzhaltern, aria-labels und title-Attributen. Ergebnis:
// test-results/texte-<nutzer>.json (Grundlage der Sprachprüfung). Prüft dabei auf
// englische Reste, technische Platzhalter und kaputte Zeichenketten.

const SCREENS: [string, string][] = [
  ['heute', '?tab=heute'],
  ['profil', '?tab=profil'],
  ...['plaene', 'laufen', 'kalender', 'analyse'].map((b) => [`training/${b}`, `?tab=training&bereich=${b}`] as [string, string]),
  ...['rezepte', 'woche', 'einkauf', 'matching'].map((b) => [`rezepte/${b}`, `?tab=rezepte&bereich=${b}`] as [string, string]),
  ...['auswertung', 'glowup', 'koerper', 'fotos', 'aktivitaeten', 'kraft'].map((b) => [`fortschritt/${b}`, `?tab=fortschritt&bereich=${b}`] as [string, string]),
  ...['uebersicht', 'ziele', 'challenges', 'kalender', 'bingo'].map((b) => [`wir/${b}`, `?tab=wir&bereich=${b}`] as [string, string]),
];

/** Englische Begriffe, die in einer deutschen Oberfläche nichts verloren haben */
export const ENGLISH = /\b(Loading|Submit|Cancel|Save|Delete|Error|Retry|Close|Back|Next|Settings|Search|Today|Yesterday|Edit|Done|Lorem|TODO|FIXME|placeholder)\b/;
const BROKEN = /\bundefined\b|\bNaN\b|\bnull\b|\[object Object\]|\{\{|\}\}|\$\{/;

async function collect(page: Page) {
  return page.evaluate(() => {
    const out = new Set<string>();
    const add = (s: string | null | undefined) => {
      const t = (s ?? '').replace(/\s+/g, ' ').trim();
      if (t) out.add(t);
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || el.closest('script,style')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      add(n.textContent);
    }
    for (const el of document.querySelectorAll('[placeholder],[aria-label],[title],[alt]')) {
      add(el.getAttribute('placeholder'));
      add(el.getAttribute('aria-label'));
      add(el.getAttribute('title'));
      add(el.getAttribute('alt'));
    }
    add(document.title);
    return [...out];
  });
}

for (const who of ['a', 'b'] as const) {
  test(`Texte aller Bereiche (${who === 'a' ? 'Nutzer A' : 'Nutzer B'})`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 320, height: 720 });
    const errors = watchErrors(page);
    await login(page, users()[who]);
    const result: Record<string, string[]> = {};
    const problems: string[] = [];
    for (const [name, link] of SCREENS) {
      await page.goto('./' + link);
      await expect(page.locator('nav.tabbar')).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
      const texts = await collect(page);
      result[name] = texts;
      for (const t of texts) {
        if (BROKEN.test(t)) problems.push(`${name}: kaputt „${t}“`);
        if (ENGLISH.test(t)) problems.push(`${name}: englisch „${t}“`);
        if (/ {2,}| [,.;:!?](?!\d)/.test(t)) problems.push(`${name}: Leerzeichen „${t}“`);
        if (/"[^"]+"/.test(t)) problems.push(`${name}: gerade Anführungszeichen „${t}“`);
      }
      await expectNoHorizontalScroll(page);
    }
    mkdirSync('test-results', { recursive: true });
    writeFileSync(`test-results/texte-${who}.json`, JSON.stringify(result, null, 1), 'utf8');
    expect(problems, problems.join('\n')).toEqual([]);
    expect(errors, errors.join('\n')).toEqual([]);
  });
}
