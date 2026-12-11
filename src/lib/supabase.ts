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

/**
 * Kleine Schreibzugriffe (Abhaken, Wasser, Satz speichern …) mit keepalive senden:
 * Tippt man und schließt sofort die App, bringt der Browser die Anfrage trotzdem
 * zu Ende. keepalive erlaubt höchstens 64 KB – Foto-Uploads laufen normal.
 */
export function keepaliveFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const body = init?.body;
  const small = body == null || (typeof body === 'string' && body.length < 60_000);
  const target = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (method !== 'GET' && method !== 'HEAD' && small && /\/rest\/v1\//.test(target)) {
    return fetch(input, { ...init, keepalive: true });
  }
  return fetch(input, init);
}

export const supabase: SupabaseClient = isConfigured
  ? createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      global: { fetch: keepaliveFetch },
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
    [/failed to fetch|load failed|network/i, 'Keine Verbindung. Bitte prüfe dein Internet.'],
    [/jwt expired|invalid jwt|refresh token/i, 'Deine Anmeldung ist abgelaufen. Bitte melde dich neu an.'],
    [/duplicate key|already exists/i, 'Diesen Eintrag gibt es schon.'],
    [/value too long/i, 'Der Text ist zu lang. Bitte kürze ihn.'],
    [/check constraint|out of range|numeric field overflow/i, 'Ein Wert liegt außerhalb des erlaubten Bereichs. Bitte prüfe deine Eingabe.'],
    [/invalid input syntax/i, 'Bitte gib eine gültige Zahl ein.'],
    [/row-level security|permission denied/i, 'Dafür fehlt die Berechtigung.'],
    [/timeout|timed out/i, 'Der Server antwortet gerade nicht. Bitte versuch es gleich noch einmal.'],
  ];
  for (const [re, text] of map) if (re.test(msg)) return text;
  // Unbekannte technische Meldungen (Englisch) nicht anzeigen
  if (/violates|relation|column|function|does not exist|null value|syntax|schema cache|^[A-Z]+\d+|unexpected|error/i.test(msg) && !/[äöüß]/i.test(msg)) {
    return 'Das hat nicht geklappt. Bitte versuch es noch einmal.';
  }
  return msg;
}
