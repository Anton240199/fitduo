// Web Push im Browser: Gerät an- und abmelden, Server-Zeitplan sicherstellen.

import { publicAnonKey, supabase } from './supabase';
import { deviceLabel, pushEnv, type PushEnv } from './notify';

export function currentPushEnv(): PushEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  return pushEnv({
    ua: navigator.userAgent,
    maxTouch: navigator.maxTouchPoints ?? 0,
    standalone: window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true,
    hasPush: 'serviceWorker' in navigator && 'PushManager' in window,
    permission: 'Notification' in window ? Notification.permission : null,
  });
}

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Service Worker der installierten App (in der Entwicklung gibt es keinen) */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((r) => setTimeout(() => r(null), 4000)),
  ]);
  return reg ?? null;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await registration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Legt den minütlichen Versand auf dem Server an (idempotent, mit dem öffentlichen anon-Key). */
export async function ensureServerSchedule(): Promise<void> {
  if (!publicAnonKey.startsWith('eyJ')) return;
  await supabase.rpc('ensure_push_cron', { p_key: publicAnonKey });
}

async function vapidPublicKey(): Promise<string> {
  const first = await supabase.rpc('push_public_key');
  if (first.error) throw first.error;
  if (first.data) return first.data as string;
  // Erster Lauf: die Edge Function erzeugt die Schlüssel
  const inv = await supabase.functions.invoke('push-dispatch', { body: {} });
  if (inv.error) throw new Error('Der Push-Dienst antwortet nicht. Bitte später erneut versuchen.');
  const again = await supabase.rpc('push_public_key');
  if (again.error || !again.data) throw new Error('Push-Schlüssel fehlt noch. Bitte später erneut versuchen.');
  return again.data as string;
}

/** Fragt die Erlaubnis an und meldet dieses Gerät für Push an. */
export async function enablePush(): Promise<void> {
  const reg = await registration();
  if (!reg) throw new Error('Push geht nur in der installierten bzw. veröffentlichten App (nicht in der Vorschau).');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Mitteilungen wurden nicht erlaubt. Du kannst das in den Geräte-Einstellungen ändern.');
  const key = await vapidPublicKey();
  let sub = await reg.pushManager.getSubscription();
  // Abo mit altem Schlüssel ersetzen
  const current = sub?.options.applicationServerKey;
  if (sub && current) {
    const a = new Uint8Array(current);
    const b = keyBytes(key);
    if (a.length !== b.length || a.some((x, i) => x !== b[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  const json = sub.toJSON() as { endpoint: string; keys?: { p256dh?: string; auth?: string } };
  if (!json.keys?.p256dh || !json.keys.auth) throw new Error('Das Gerät hat keine Push-Schlüssel geliefert.');
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: json.endpoint, p_p256dh: json.keys.p256dh, p_auth: json.keys.auth, p_label: deviceLabel(navigator.userAgent),
  });
  if (error) throw error;
  await ensureServerSchedule();
}

/** Meldet dieses Gerät ab (In-App-Mitteilungen bleiben). */
export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}
