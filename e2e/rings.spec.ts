import { expect, test } from '@playwright/test';
import { login, watchErrors } from './helpers';
import { rest, session } from './global-setup';

// Ringe-Dashboard: Auswahl der großen Ringe, alle schließen → Abschluss-Moment
// genau einmal pro Tag. Nutzt Nutzer B, damit die Flows von A unberührt bleiben.
test('Ringe wählen, alle schließen, Abschluss-Moment nur einmal', async ({ page }) => {
  const errors = watchErrors(page);
  const { users } = await import('./helpers');
  // Heute Ruhetag ohne Gewohnheiten: der Training-Ring ist dann nicht geplant
  const b = await session(users().b);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
  await rest(b.token, `calendar_events?user_id=eq.${b.id}&event_date=eq.${today}`, { method: 'DELETE' });
  await rest(b.token, 'calendar_events', { method: 'POST', body: JSON.stringify({ user_id: b.id, event_date: today, kind: 'ruhetag' }) });
  await login(page, users().b);
  const hero = page.getByRole('region', { name: 'Dein Tag in Ringen' });
  await expect(hero).toBeVisible();

  // Vier große Ringe, Trinken ist standardmäßig dabei. Dritter Ring: Gewohnheiten statt Ernährung
  await expect(hero.getByRole('button', { name: 'Wasser: Schnelleingabe' })).toBeVisible();
  await page.getByRole('button', { name: /Dashboard anpassen/ }).click();
  const editor = page.getByRole('dialog', { name: 'Dashboard anpassen' });
  await expect(editor.getByRole('combobox')).toHaveCount(4);
  await editor.getByLabel('Dritter Ring').selectOption('gewohnheiten');
  await editor.getByRole('button', { name: 'Speichern' }).click();
  await expect(editor).toBeHidden();
  await expect(hero.getByRole('button', { name: /^Wasser\b/ }).first()).toBeVisible();

  // Gewohnheiten sind bei B nicht eingerichtet → Ring zählt nicht als offen.
  // Bewegung schließen
  await hero.getByRole('button', { name: 'Bewegung: Schnelleingabe' }).click();
  let sheet = page.getByRole('dialog', { name: /Bewegung/ });
  await sheet.getByPlaceholder('z. B. 6200').fill('9000');
  await sheet.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(sheet.getByRole('status')).toHaveText('Gespeichert.');
  await sheet.getByRole('button', { name: 'Schließen' }).click();

  // Wasser schließen
  await hero.getByRole('button', { name: 'Wasser: Schnelleingabe' }).click();
  sheet = page.getByRole('dialog', { name: /Wasser/ });
  for (let i = 0; i < 3; i++) {
    const saved = page.waitForResponse((r) => r.url().includes('/water_logs') && r.request().method() === 'POST');
    await sheet.getByRole('button', { name: '+750 ml' }).click();
    await saved;
  }
  await sheet.getByRole('button', { name: 'Schließen' }).click();

  const finale = hero.getByText('Alle Ringe geschlossen!');
  await expect(finale).toBeVisible();
  await expect(hero.locator('.rings-finale').getByText(/Tage? in Folge/)).toBeVisible();
  await page.screenshot({ path: 'test-results/ringe-abschluss.png' });

  // Neu laden: Moment erscheint nicht noch einmal
  await page.reload();
  await expect(hero).toBeVisible();
  await expect(hero.getByText(/2 von 2 Ringen geschlossen/)).toBeVisible();
  await expect(finale).toBeHidden();
  await rest(b.token, `calendar_events?user_id=eq.${b.id}&event_date=eq.${today}`, { method: 'DELETE' });
  expect(errors).toEqual([]);
});
