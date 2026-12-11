import { test, expect, type Request } from '@playwright/test';
import { login, openTab, watchErrors } from './helpers';

// Netzwerk: keine fehlgeschlagenen Anfragen, keine doppelten Abrufe beim Öffnen
// eines Tabs und kein Polling, wenn die App einfach offen bleibt.
const api = (r: Request) => /supabase\.co\/(rest|rpc|storage|functions)\//.test(r.url()) || r.url().includes('/rest/v1/');
const key = (r: Request) => `${r.method()} ${r.url().replace(/^https:\/\/[^/]+/, '')}${r.method() === 'GET' ? '' : ' ' + (r.postData() ?? '')}`;

test('keine doppelten Anfragen, kein Polling', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await login(page);
  const report: string[] = [];
  for (const tab of ['Heute', 'Training', 'Rezepte', 'Fortschritt', 'Wir'] as const) {
    const seen: string[] = [];
    const onReq = (r: Request) => api(r) && seen.push(key(r));
    page.on('request', onReq);
    if (tab === 'Heute') await page.reload();
    else await openTab(page, tab);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(800);
    page.off('request', onReq);
    const dupes = [...new Set(seen.filter((k, i) => seen.indexOf(k) !== i))];
    report.push(`${tab}: ${seen.length} Anfragen${dupes.length ? `, doppelt: ${dupes.join(' | ')}` : ''}`);
    expect(dupes, `${tab} doppelt: ${dupes.join('\n')}`).toEqual([]);
  }
  // 70 s offen lassen: höchstens die einmalige Uhr-/Tageswechselprüfung, kein Abruf-Takt
  const idle: string[] = [];
  page.on('request', (r) => api(r) && idle.push(key(r)));
  await page.waitForTimeout(70_000);
  report.push(`Leerlauf 70 s: ${idle.length} Anfragen`);
  test.info().annotations.push({ type: 'netzwerk', description: report.join('\n') });
  console.log(report.join('\n'));
  expect(idle.length, idle.join('\n')).toBeLessThanOrEqual(1);
  expect(errors, errors.join('\n')).toEqual([]);
});
