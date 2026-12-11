import { test, expect, type Page } from '@playwright/test';
import { login, openTab } from './helpers';

// Tippziele: sichtbare Knöpfe, Links und Felder mindestens 44×44 px
// (Ausnahme laut WCAG 2.5.8: Links im Fließtext).
async function smallTargets(page: Page, where: string) {
  return page.evaluate((where) => {
    const out: string[] = [];
    const els = document.querySelectorAll<HTMLElement>('button, a[href], input:not([type=hidden]), select, [role=button], summary');
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || el.closest('[aria-hidden="true"]')) continue;
      if (el.tagName === 'A' && el.closest('p')) continue; // Link im Fließtext
      if (r.width >= 44 && r.height >= 44) continue;
      // Kleines Element, das in einer ausreichend großen tippbaren Zeile liegt (z. B. Schalter mit Label)
      const label = el.closest('label');
      if (label) {
        const lr = label.getBoundingClientRect();
        if (lr.width >= 44 && lr.height >= 44) continue;
      }
      const name = (el.getAttribute('aria-label') || el.textContent || (el as HTMLInputElement).placeholder || el.className).trim().slice(0, 40);
      out.push(`${where}: ${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} „${name}“ ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return out;
  }, where);
}

test('Tippziele mindestens 44×44 px', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);
  const all: string[] = [];
  for (const tab of ['Heute', 'Training', 'Rezepte', 'Fortschritt', 'Wir'] as const) {
    await openTab(page, tab);
    await page.waitForLoadState('networkidle');
    all.push(...(await smallTargets(page, tab)));
  }
  await page.getByRole('button', { name: 'Profil öffnen' }).click();
  await page.waitForLoadState('networkidle');
  all.push(...(await smallTargets(page, 'Profil')));
  const unique = [...new Set(all.map((x) => x.replace(/^[^:]+: /, '')))];
  console.log(`${unique.length} zu kleine Ziele:\n` + unique.join('\n'));
  expect(unique, unique.join('\n')).toEqual([]);
});
