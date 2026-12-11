import { test, expect } from '@playwright/test';
import { session, rest, users } from './global-setup';

// Datenbank-Regeln direkt über die API des Testprojekts (ohne Oberfläche)
const url = () => process.env.VITE_SUPABASE_URL ?? '';
const key = () => process.env.VITE_SUPABASE_ANON_KEY ?? '';

async function rpcAnon(fn: string, body: unknown) {
  const res = await fetch(`${url()}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

test('Schritte-Import (Kurzbefehl) ist idempotent und prüft Eingaben', async () => {
  const a = await session(users().a);
  const token: string = await rest(a.token, 'rpc/create_import_token', { method: 'POST', body: JSON.stringify({ p_label: 'E2E' }) });
  expect(token).toMatch(/^fd_[0-9a-f]{48}$/);
  try {
    const first = await rpcAnon('import_steps', { p_token: token, p_steps: 8123.4 });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ ok: true, schritte: 8123 });
    const again = await rpcAnon('import_steps', { p_token: token, p_steps: 9000 });
    expect(again.status).toBe(200);
    const rows = await rest(a.token, `steps?user_id=eq.${a.id}&day=eq.${first.body.tag}&select=steps,source`);
    expect(rows).toEqual([{ steps: 9000, source: 'kurzbefehl' }]); // ersetzt, addiert nicht, keine Doppelzeile

    expect((await rpcAnon('import_steps', { p_token: token, p_steps: -1 })).status).toBeGreaterThanOrEqual(400);
    expect((await rpcAnon('import_steps', { p_token: token, p_steps: 300000 })).status).toBeGreaterThanOrEqual(400);
    expect((await rpcAnon('import_steps', { p_token: token, p_steps: 100, p_day: '2000-01-01' })).status).toBeGreaterThanOrEqual(400);
    expect((await rpcAnon('import_steps', { p_token: 'fd_' + '0'.repeat(48), p_steps: 100 })).status).toBeGreaterThanOrEqual(400);
  } finally {
    const toks = await rest(a.token, `import_tokens?user_id=eq.${a.id}&revoked_at=is.null&select=id`);
    for (const t of toks) await rest(a.token, 'rpc/revoke_import_token', { method: 'POST', body: JSON.stringify({ p_id: t.id }) });
    await rest(a.token, `steps?user_id=eq.${a.id}`, { method: 'DELETE' });
  }
  // Widerrufener Schlüssel funktioniert nicht mehr
  expect((await rpcAnon('import_steps', { p_token: token, p_steps: 100 })).status).toBeGreaterThanOrEqual(400);
});

test('Datenschutz: Nutzer sieht keine privaten Daten des Partners, anon sieht nichts', async () => {
  const a = await session(users().a);
  const b = await session(users().b);
  await rest(b.token, 'body_measurements', { method: 'POST', body: JSON.stringify({ user_id: b.id, weight: 70, measured_on: new Date().toISOString().slice(0, 10) }) });
  const seen = await rest(a.token, `body_measurements?user_id=eq.${b.id}&select=id`);
  expect(seen).toEqual([]);
  await rest(b.token, `body_measurements?user_id=eq.${b.id}`, { method: 'DELETE' });
  const anon = await fetch(`${url()}/rest/v1/profiles?select=id`, { headers: { apikey: key(), Authorization: `Bearer ${key()}` } });
  expect(anon.status === 401 || (await anon.json()).length === 0).toBe(true);
  // Fremde Zeilen lassen sich nicht anlegen
  const res = await fetch(`${url()}/rest/v1/water_logs`, {
    method: 'POST',
    headers: { apikey: key(), Authorization: `Bearer ${a.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: b.id, amount_ml: 250 }),
  });
  expect(res.status).toBeGreaterThanOrEqual(400);
});
