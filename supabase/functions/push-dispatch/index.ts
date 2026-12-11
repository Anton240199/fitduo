// FitDuo – Edge Function „push-dispatch“
//
// Wird jede Minute von pg_cron aufgerufen (siehe Migration 011) und von der
// App einmal, um die VAPID-Schlüssel anzulegen. Ablauf:
//   1. fällige Erinnerungen anlegen (queue_due_notifications)
//   2. VAPID-Schlüssel laden oder beim ersten Lauf erzeugen (Tabelle push_keys)
//   3. offene Mitteilungen reservieren und als Web Push verschicken –
//      mit Ruhezeiten, Tageslimit und Aufräumen abgelaufener Geräte.
//
// Nutzt nur die Umgebungsvariablen, die Supabase jeder Function mitgibt
// (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY). Es steht kein Schlüssel im Code.

import { berlinNow, decide, DEFAULT_DISPATCH, encryptPayload, generateVapidKeys, vapidAuthorization, type DispatchSettings, type VapidKeys } from './webpush.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Response | Promise<Response>): void };

const URL_BASE = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SUBJECT = 'https://anton240199.github.io/fitduo/';
const APP_URL = '/fitduo/';

interface Note {
  id: string;
  user_id: string;
  category: string;
  title: string;
  body: string | null;
  url: string;
  created_at: string;
}
interface Sub {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  failures: number;
}

async function db(path: string, init: RequestInit = {}): Promise<unknown> {
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path.split('?')[0]}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const rpc = (fn: string, args: Record<string, unknown> = {}) => db(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });

async function vapidKeys(): Promise<VapidKeys> {
  const rows = (await db('push_keys?id=eq.1&select=public_key,private_jwk')) as { public_key: string; private_jwk: JsonWebKey }[];
  if (rows.length) return { publicKey: rows[0].public_key, privateJwk: rows[0].private_jwk };
  const keys = await generateVapidKeys();
  // Bei gleichzeitigem Erstlauf gewinnt der erste Eintrag
  await db('push_keys?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ id: 1, public_key: keys.publicKey, private_jwk: keys.privateJwk }),
  });
  return vapidKeys();
}

async function sendOne(sub: Sub, payload: string, keys: VapidKeys): Promise<'ok' | 'gone' | 'error'> {
  try {
    const body = await encryptPayload(sub, payload);
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await vapidAuthorization(sub.endpoint, keys, SUBJECT),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '14400',
        Urgency: 'normal',
      },
      body,
    });
    await res.body?.cancel();
    if (res.status === 404 || res.status === 410) return 'gone';
    return res.ok ? 'ok' : 'error';
  } catch {
    return 'error';
  }
}

async function dispatch(): Promise<Record<string, number>> {
  const queued = (await rpc('queue_due_notifications')) as number;
  const keys = await vapidKeys();
  const notes = (await rpc('claim_notifications', { p_limit: 100 })) as Note[];
  const stats = { queued, claimed: notes.length, sent: 0, skipped: 0, failed: 0 };
  if (!notes.length) return stats;

  const users = [...new Set(notes.map((n) => n.user_id))];
  const inList = `(${users.join(',')})`;
  const [subs, settings] = await Promise.all([
    db(`push_subscriptions?user_id=in.${inList}&select=id,user_id,endpoint,p256dh,auth,failures`) as Promise<Sub[]>,
    db(`notification_settings?user_id=in.${inList}&select=user_id,quiet_from,quiet_to,daily_limit`) as Promise<(DispatchSettings & { user_id: string })[]>,
  ]);
  const now = new Date();
  const { day, time } = berlinNow(now);
  // „heute“ in Berlin als UTC-Grenze: großzügig 26 h zurück, dann exakt per Datum filtern
  const since = new Date(now.getTime() - 26 * 3600 * 1000).toISOString();
  const sentRows = (await db(
    `notifications?user_id=in.${inList}&push_status=eq.sent&category=neq.test&sent_at=gte.${since}&select=user_id,sent_at`,
  )) as { user_id: string; sent_at: string }[];
  const sentToday = new Map<string, number>();
  for (const r of sentRows) if (berlinNow(new Date(r.sent_at)).day === day) sentToday.set(r.user_id, (sentToday.get(r.user_id) ?? 0) + 1);

  for (const n of notes) {
    const mine = subs.filter((s) => s.user_id === n.user_id);
    const set = settings.find((s) => s.user_id === n.user_id) ?? DEFAULT_DISPATCH;
    const d = decide(n, { nowMs: now.getTime(), berlinTime: time, sentToday: sentToday.get(n.user_id) ?? 0, devices: mine.length, settings: set });
    if (!d.send) {
      stats.skipped++;
      await db(`notifications?id=eq.${n.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ push_status: 'skipped', push_note: d.note }) });
      continue;
    }
    const payload = JSON.stringify({ id: n.id, title: n.title, body: n.body ?? '', url: APP_URL + n.url, tag: `${n.category}:${n.id}` });
    let ok = 0;
    for (const s of mine) {
      const r = await sendOne(s, payload, keys);
      if (r === 'ok') {
        ok++;
        await db(`push_subscriptions?id=eq.${s.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_success_at: now.toISOString(), failures: 0 }) });
      } else if (r === 'gone') {
        await db(`push_subscriptions?id=eq.${s.id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      } else {
        await db(`push_subscriptions?id=eq.${s.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ failures: s.failures + 1 }) });
      }
    }
    if (ok > 0) {
      stats.sent++;
      if (n.category !== 'test') sentToday.set(n.user_id, (sentToday.get(n.user_id) ?? 0) + 1);
    } else stats.failed++;
    await db(`notifications?id=eq.${n.id}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(
        ok > 0
          ? { push_status: 'sent', sent_at: now.toISOString(), push_note: `${ok} von ${mine.length} Geräten` }
          : { push_status: 'failed', push_note: 'Kein Gerät erreichbar' },
      ),
    });
  }
  return stats;
}

Deno.serve(async (req) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const stats = await dispatch();
    return new Response(JSON.stringify(stats), { headers: { ...cors, 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e instanceof Error ? e.message : e) }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
});
