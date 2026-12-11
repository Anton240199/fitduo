import { defineConfig, devices } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';

// Ende-zu-Ende-Tests laufen gegen das separate Supabase-Testprojekt „fitduo-test“,
// nie gegen echte Daten. Zugangsdaten stehen in .env.e2e.local (nicht im Repo):
//   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (Testprojekt)
//   E2E_USER_A/E2E_PASS_A, E2E_USER_B/E2E_PASS_B (zwei Testnutzer)
if (existsSync('.env.e2e.local')) {
  for (const line of readFileSync('.env.e2e.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

// Vorhandenen Edge/Chrome nutzen – kein Browser-Download nötig
const channel = process.env.PW_CHANNEL ?? 'msedge';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: 'http://localhost:5174/',
    channel,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobil', use: { ...devices['Pixel 7'], channel, viewport: { width: 390, height: 844 } } },
  ],
  // PW_PROD=1: gegen den Produktions-Build testen (ohne StrictMode-Doppelaufrufe,
  // mit Service Worker und Basis-Pfad wie auf GitHub Pages)
  webServer: {
    command: process.env.PW_PROD
      ? 'npx vite build --mode e2e --outDir dist-e2e && npx vite preview --mode e2e --outDir dist-e2e --port 5174 --strictPort'
      : 'npx vite --mode e2e --port 5174 --strictPort',
    url: 'http://localhost:5174/',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
