import { describe, expect, it } from 'vitest';
import {
  b64urlDecode,
  b64urlEncode,
  berlinNow,
  decide,
  decryptPayload,
  DEFAULT_DISPATCH,
  encryptPayload,
  generateVapidKeys,
  inQuietHours,
  vapidAuthorization,
} from '../../supabase/functions/push-dispatch/webpush';

async function device() {
  const keys = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { keys, auth, target: { endpoint: 'https://push.example.com/abc', p256dh: b64urlEncode(pub), auth: b64urlEncode(auth) } };
}

describe('Web Push', () => {
  it('base64url hin und zurück', () => {
    const bytes = new Uint8Array([0, 1, 250, 251, 252, 253, 254, 255]);
    const s = b64urlEncode(bytes);
    expect(s).not.toMatch(/[+/=]/);
    expect([...b64urlDecode(s)]).toEqual([...bytes]);
  });

  it('verschlüsselt so, dass das Gerät entschlüsseln kann (aes128gcm)', async () => {
    const d = await device();
    const text = JSON.stringify({ title: 'Gleich: Laufen 🏃', body: 'Um 18:00 · Park' });
    const body = await encryptPayload(d.target, text);
    // Kopf: 16 Byte Salt, 4 Byte Datensatzgröße (4096), 1 Byte Länge, 65 Byte Schlüssel
    expect([...body.slice(16, 20)]).toEqual([0, 0, 16, 0]);
    expect(body[20]).toBe(65);
    expect(body.length).toBe(16 + 4 + 1 + 65 + new TextEncoder().encode(text).length + 1 + 16);
    expect(await decryptPayload(body, d.keys, d.auth)).toBe(text);
  });

  it('nutzt für jede Nachricht neues Salt und neuen Server-Schlüssel', async () => {
    const d = await device();
    const a = await encryptPayload(d.target, 'x');
    const b = await encryptPayload(d.target, 'x');
    expect(b64urlEncode(a.slice(0, 16))).not.toBe(b64urlEncode(b.slice(0, 16)));
    expect(b64urlEncode(a.slice(21, 86))).not.toBe(b64urlEncode(b.slice(21, 86)));
  });

  it('lehnt kaputte Geräteschlüssel ab', async () => {
    await expect(encryptPayload({ endpoint: 'https://x', p256dh: 'abc', auth: 'def' }, 'x')).rejects.toThrow('Geräteschlüssel');
  });

  it('VAPID-Header ist ein gültig signiertes ES256-JWT für den Push-Dienst', async () => {
    const keys = await generateVapidKeys();
    expect(b64urlDecode(keys.publicKey).length).toBe(65);
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/xyz', keys, 'https://example.com/', 1_000_000);
    const m = header.match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/);
    expect(m).not.toBeNull();
    const [, h, c, s, k] = m!;
    expect(k).toBe(keys.publicKey);
    expect(JSON.parse(new TextDecoder().decode(b64urlDecode(h)))).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(new TextDecoder().decode(b64urlDecode(c)))).toEqual({ aud: 'https://fcm.googleapis.com', exp: 1_000_000 + 43200, sub: 'https://example.com/' });
    const pub = await crypto.subtle.importKey('raw', b64urlDecode(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64urlDecode(s), new TextEncoder().encode(`${h}.${c}`));
    expect(ok).toBe(true);
  });
});

describe('Versandregeln', () => {
  const base = { nowMs: Date.parse('2026-12-11T12:00:00Z'), berlinTime: '13:00', sentToday: 0, devices: 1, settings: DEFAULT_DISPATCH };
  const n = { category: 'training', created_at: '2026-12-11T11:59:00Z' };

  it('Ruhezeiten über Mitternacht und am Tag', () => {
    expect(inQuietHours('23:30', DEFAULT_DISPATCH)).toBe(true);
    expect(inQuietHours('06:59', DEFAULT_DISPATCH)).toBe(true);
    expect(inQuietHours('07:00', DEFAULT_DISPATCH)).toBe(false);
    expect(inQuietHours('21:59', DEFAULT_DISPATCH)).toBe(false);
    const day = { ...DEFAULT_DISPATCH, quiet_from: '12:00:00', quiet_to: '14:00:00' };
    expect(inQuietHours('13:00', day)).toBe(true);
    expect(inQuietHours('14:00', day)).toBe(false);
    expect(inQuietHours('03:00', { ...DEFAULT_DISPATCH, quiet_from: '00:00', quiet_to: '00:00' })).toBe(false);
  });

  it('sendet normal, hält Ruhezeit, Tageslimit und Alter ein', () => {
    expect(decide(n, base)).toEqual({ send: true });
    expect(decide(n, { ...base, devices: 0 })).toMatchObject({ send: false, note: 'Kein Gerät für Push eingerichtet' });
    expect(decide(n, { ...base, berlinTime: '22:30' })).toMatchObject({ send: false, note: 'Ruhezeit' });
    expect(decide(n, { ...base, sentToday: 5 })).toMatchObject({ send: false, note: 'Tageslimit erreicht' });
    expect(decide({ ...n, created_at: '2026-12-11T08:00:00Z' }, base)).toMatchObject({ send: false, note: 'Zu alt für Push' });
  });

  it('Testmitteilung ignoriert Ruhezeit und Limit, braucht aber ein Gerät', () => {
    const t = { category: 'test', created_at: n.created_at };
    expect(decide(t, { ...base, berlinTime: '23:00', sentToday: 99 })).toEqual({ send: true });
    expect(decide(t, { ...base, devices: 0 }).send).toBe(false);
  });

  it('Berliner Zeit inkl. Sommerzeit', () => {
    expect(berlinNow(new Date('2026-12-11T23:30:00Z'))).toEqual({ day: '2026-12-12', time: '00:30' });
    expect(berlinNow(new Date('2026-07-01T21:59:00Z'))).toEqual({ day: '2026-07-01', time: '23:59' });
  });
});
