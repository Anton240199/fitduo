import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Unsichtbare Zeichen (BOM, Leerzeichen, Zeilenumbrüche) entfernen, sonst
// scheitern die HTTP-Header mit "non ISO-8859-1 code point".
const clean = (v: string | undefined) => v?.replace(/[^\x21-\x7e]/g, '') || undefined;
const url = clean(import.meta.env.VITE_SUPABASE_URL);
const anonKey = clean(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const isConfigured = Boolean(url && anonKey && !url.includes('dein-projekt'));

/** Öffentliche Projekt-URL und anon-Key (stehen ohnehin im App-Bundle; z. B. für den iPhone-Kurzbefehl) */
export const publicSupabaseUrl = url ?? '';
export const publicAnonKey = anonKey ?? '';

export const supabase: SupabaseClient = isConfigured
  ? createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : (null as unknown as SupabaseClient);

/** Übersetzt häufige Supabase-Fehlermeldungen ins Deutsche. */
export function errorText(err: unknown): string {
  const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : String(err);
  const map: [RegExp, string][] = [
    [/invalid login credentials/i, 'E-Mail oder Passwort ist falsch.'],
    [/email not confirmed/i, 'Bitte bestätige zuerst deine E-Mail-Adresse.'],
    [/user already registered/i, 'Diese E-Mail ist bereits registriert.'],
    [/password should be at least/i, 'Das Passwort muss mindestens 6 Zeichen lang sein.'],
    [/signups not allowed/i, 'Neue Registrierungen sind deaktiviert.'],
    [/rate limit/i, 'Zu viele Versuche. Bitte warte kurz.'],
    [/failed to fetch|network/i, 'Keine Verbindung. Bitte prüfe dein Internet.'],
  ];
  for (const [re, text] of map) if (re.test(msg)) return text;
  return msg;
}
