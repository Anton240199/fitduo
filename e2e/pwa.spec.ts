import { test, expect } from '@playwright/test';
import { login, watchErrors } from './helpers';

// PWA mit Basis-Pfad wie auf GitHub Pages. Voraussetzung: Produktions-Build mit
// BASE_PATH=/fitduo/ läuft unter PWA_URL (Standard http://localhost:5180/fitduo/).
const BASE = process.env.PWA_URL ?? 'http://localhost:5180/fitduo/';

test.skip(!process.env.PWA_URL && !process.env.PWA, 'nur mit PWA=1 (Build mit /fitduo/ unter Port 5180)');

test('Manifest, Service Worker, Deep Links, Neuladen und offline', async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await page.goto(BASE);
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toContain('/fitduo/');
  const manifest = await (await page.request.get(new URL(manifestHref!, BASE).href)).json();
  expect(manifest).toMatchObject({ display: 'standalone', lang: 'de' });
  expect(manifest.start_url).toContain('/fitduo/');
  expect(manifest.scope ?? '/fitduo/').toContain('/fitduo/');
  expect(manifest.icons.some((i: { sizes: string }) => i.sizes.includes('512'))).toBe(true);
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose?.includes('maskable'))).toBe(true);

  // Service Worker aktiv und für den Basis-Pfad zuständig
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/\/fitduo\/$/);

  // Deep Link direkt öffnen und neu laden
  await login(page, undefined, BASE);
  await page.goto(BASE + '?tab=wir&bereich=challenges');
  await expect(page.locator('nav.tabbar button[aria-current="page"]')).toHaveText('Wir');
  await page.reload();
  await expect(page.locator('nav.tabbar button[aria-current="page"]')).toHaveText('Wir');

  // Jeder Tab per Deep Link, auch nach dem Neuladen
  for (const [tab, label, bereich] of [
    ['heute', 'Heute', ''],
    ['training', 'Training', 'kalender'],
    ['rezepte', 'Rezepte', 'einkauf'],
    ['fortschritt', 'Fortschritt', 'glowup'],
    ['wir', 'Wir', 'bingo'],
  ]) {
    await page.goto(`${BASE}?tab=${tab}${bereich ? `&bereich=${bereich}` : ''}`);
    await expect(page.locator('nav.tabbar button[aria-current="page"]')).toHaveText(label);
    await page.reload();
    await expect(page.locator('nav.tabbar button[aria-current="page"]')).toHaveText(label);
  }
  // Alle eigenen Ressourcen und Links bleiben unter /fitduo/
  const paths = await page.evaluate(() =>
    [...document.querySelectorAll('a[href],link[href],script[src],img[src]')]
      .map((e) => e.getAttribute('href') ?? e.getAttribute('src') ?? '')
      .filter((u) => u.startsWith('/')),
  );
  expect(paths.filter((u) => !u.startsWith('/fitduo/')), 'Pfade außerhalb von /fitduo/').toEqual([]);
  const sw = await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.scriptURL ?? '');
  expect(sw).toContain('/fitduo/sw.js');

  // Offline: App-Hülle kommt aus dem Cache, kein weißer Bildschirm
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#root')).not.toBeEmpty();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: 'test-results/offline.png' });
  const text = await page.locator('body').innerText();
  // Gemerkte Profile: App-Rahmen mit Tab-Leiste und Offline-Hinweis statt Endlos-Laden
  await expect(page.locator('nav.tabbar')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible();
  await page.waitForTimeout(8000);
  const later = await page.locator('main').innerText();
  console.log('OFFLINE-SPAETER:', later.replace(/\n+/g, ' | ').slice(0, 1500));
  expect(later).not.toContain('Lädt …');
  await context.setOffline(false);
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeHidden();
  test.info().annotations.push({ type: 'offline-text', description: text.slice(0, 300) });
  console.log('OFFLINE-ANSICHT:', text.slice(0, 300).replace(/\n+/g, ' | '));
  // Konsolenfehler im Offline-Teil sind erwartbar (Netz weg) – nur vorher prüfen
  expect(errors.filter((e) => !/Failed to fetch|ERR_INTERNET_DISCONNECTED|net::/.test(e))).toEqual([]);
});
