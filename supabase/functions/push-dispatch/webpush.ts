// Web Push ohne Bibliothek: VAPID (RFC 8292) und Verschlüsselung aes128gcm
// (RFC 8188 / RFC 8291) mit WebCrypto. Läuft in Deno (Edge Function), im
// Browser und in Node ≥ 20 (Tests). Keine Abhängigkeiten, keine Geheimnisse.

const enc = new TextEncoder();

/** Bytes mit echtem ArrayBuffer (passt zu WebCrypto-Typen) */
export type Bytes = Uint8Array<ArrayBuffer>;

export function b64urlEncode(bytes: Bytes): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(text: string): Bytes {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function concat(...parts: Bytes[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

async function hmac(key: Bytes, data: Bytes): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/** HKDF mit einem Block (Länge ≤ 32), wie in RFC 8291 beschrieben */
async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const prk = await hmac(salt, ikm);
  return (await hmac(prk, concat(info, new Uint8Array([1])))).slice(0, length);
}

export interface VapidKeys {
  /** öffentlicher Schlüssel, unkomprimierter Punkt (65 Byte), base64url */
  publicKey: string;
  /** privater Schlüssel als JWK (bleibt auf dem Server) */
  privateJwk: JsonWebKey;
}

export async function generateVapidKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { publicKey: b64urlEncode(raw), privateJwk };
}

/** Authorization-Header für einen Push-Dienst (gültig 12 Stunden) */
export async function vapidAuthorization(endpoint: string, keys: VapidKeys, subject: string, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const aud = new URL(endpoint).origin;
  const header = b64urlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64urlEncode(enc.encode(JSON.stringify({ aud, exp: nowSec + 12 * 3600, sub: subject })));
  const unsigned = `${header}.${claims}`;
  const key = await crypto.subtle.importKey('jwk', { ...keys.privateJwk, key_ops: ['sign'] }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  // WebCrypto liefert r||s (64 Byte) – genau das Format, das ES256 erwartet
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned)));
  return `vapid t=${unsigned}.${b64urlEncode(sig)}, k=${keys.publicKey}`;
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * Verschlüsselt die Nachricht für ein Gerät (aes128gcm, ein Datensatz).
 * salt und Server-Schlüssel sind nur für Tests einstellbar.
 */
export async function encryptPayload(
  target: PushTarget,
  payload: string,
  testing?: { salt: Bytes; serverKeys: CryptoKeyPair },
): Promise<Bytes> {
  const uaPublic = b64urlDecode(target.p256dh);
  const authSecret = b64urlDecode(target.auth);
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error('Ungültige Geräteschlüssel');

  const serverKeys = testing?.serverKeys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', serverKeys.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, serverKeys.privateKey, 256));

  const ikm = await hkdf(authSecret, ecdh, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = testing?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const data = enc.encode(payload);
  if (data.length > 3000) throw new Error('Nachricht zu lang');
  const plain = concat(data, new Uint8Array([2])); // 0x02 = letzter Datensatz, ohne Auffüllung
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, plain));

  const rs = new Uint8Array([0, 0, 0x10, 0]); // Datensatzgröße 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/** Gegenstück des Geräts – nur für Tests (prüft, dass die Verschlüsselung stimmt) */
export async function decryptPayload(body: Bytes, uaKeys: CryptoKeyPair, authSecret: Bytes): Promise<string> {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const cipher = body.slice(21 + idlen);
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', uaKeys.publicKey));
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, uaKeys.privateKey, 256));
  const ikm = await hkdf(authSecret, ecdh, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, cipher));
  let end = plain.length - 1;
  while (end >= 0 && plain[end] === 0) end--;
  if (plain[end] !== 2) throw new Error('Falsches Trennzeichen');
  return new TextDecoder().decode(plain.slice(0, end));
}

// ---------------------------------------------------------------------
// Versandregeln (rein, getestet)
// ---------------------------------------------------------------------

export interface DispatchSettings {
  quiet_from: string; // 'HH:MM' oder 'HH:MM:SS'
  quiet_to: string;
  daily_limit: number;
}

export const DEFAULT_DISPATCH: DispatchSettings = { quiet_from: '22:00', quiet_to: '07:00', daily_limit: 5 };

const minutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Liegt die Berliner Uhrzeit (HH:MM) in der Ruhezeit? Gleiche Zeiten = keine Ruhezeit. */
export function inQuietHours(berlinTime: string, s: DispatchSettings): boolean {
  const now = minutes(berlinTime);
  const from = minutes(s.quiet_from);
  const to = minutes(s.quiet_to);
  if (from === to) return false;
  return from < to ? now >= from && now < to : now >= from || now < to;
}

export type Decision = { send: true } | { send: false; status: 'skipped'; note: string };

/**
 * Entscheidet, ob eine Mitteilung als Push rausgeht. In der App erscheint
 * sie in jedem Fall.
 */
export function decide(
  n: { category: string; created_at: string },
  ctx: { nowMs: number; berlinTime: string; sentToday: number; devices: number; settings: DispatchSettings },
): Decision {
  if (ctx.devices === 0) return { send: false, status: 'skipped', note: 'Kein Gerät für Push eingerichtet' };
  if (n.category === 'test') return { send: true };
  if (ctx.nowMs - Date.parse(n.created_at) > 3 * 3600 * 1000) return { send: false, status: 'skipped', note: 'Zu alt für Push' };
  if (inQuietHours(ctx.berlinTime, ctx.settings)) return { send: false, status: 'skipped', note: 'Ruhezeit' };
  if (ctx.sentToday >= ctx.settings.daily_limit) return { send: false, status: 'skipped', note: 'Tageslimit erreicht' };
  return { send: true };
}

/** Berliner Datum und Uhrzeit für einen Zeitpunkt */
export function berlinNow(date = new Date()): { day: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}
