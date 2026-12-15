// Vollständig laden: Supabase liefert pro Anfrage höchstens 1.000 Zeilen,
// egal was bei .limit() steht, und schneidet den Rest ohne Fehler ab.
import { addDaysB } from './habits';

/** Standardgrenze von Supabase (Project Settings → API → Max rows) */
export const PAGE_SIZE = 1000;

type DbError = { code?: string; message: string };
type Page = { data: unknown; error: DbError | null; count?: number | null };

/**
 * Lädt alle Zeilen einer Abfrage. `page` muss mit `{ count: 'exact' }` zählen,
 * eindeutig sortieren (sonst überschneiden sich die Seiten) und `.range(from, to)`
 * setzen. Bis 1.000 Zeilen bleibt es bei einer Anfrage, weitere laufen parallel.
 */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<Page>): Promise<{ data: T[] | null; error: DbError | null }> {
  const first = await page(0, PAGE_SIZE - 1);
  if (first.error) return { data: null, error: first.error };
  const rows = (first.data ?? []) as T[];
  const total = first.count ?? rows.length;
  // Seitengröße aus der Antwort: passt auch, wenn die Grenze niedriger eingestellt ist
  const size = rows.length;
  if (!size || total <= size) return { data: rows, error: null };

  const starts: number[] = [];
  for (let from = size; from < total; from += size) starts.push(from);
  const rest = await Promise.all(starts.map((from) => page(from, from + size - 1)));
  const out = [...rows];
  for (const r of rest) {
    // Zwischendurch gelöschte Zeilen: Seite liegt hinter dem Ende → leer
    if (r.error && r.error.code !== 'PGRST103') return { data: null, error: r.error };
    for (const row of (r.data ?? []) as T[]) out.push(row);
  }
  return { data: out, error: null };
}

/**
 * Zeitraum in Abschnitte teilen, für Datenbankfunktionen mit mehreren Zeilen
 * pro Tag. So bleibt jede Antwort unter 1.000 Zeilen.
 */
export function dateChunks(from: string, to: string, days: number): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (let a = from; a <= to; a = addDaysB(a, days)) {
    const b = addDaysB(a, days - 1);
    out.push({ from: a, to: b < to ? b : to });
  }
  return out;
}

/** Datenbankfunktion mit Zeitraum in Abschnitten aufrufen und zusammensetzen */
export async function fetchRange<T>(
  from: string,
  to: string,
  days: number,
  call: (from: string, to: string) => PromiseLike<{ data: unknown; error: DbError | null }>,
): Promise<{ data: T[] | null; error: DbError | null }> {
  const parts = await Promise.all(dateChunks(from, to, days).map((c) => call(c.from, c.to)));
  const bad = parts.find((p) => p.error);
  if (bad) return { data: null, error: bad.error };
  return { data: parts.flatMap((p) => (p.data ?? []) as T[]), error: null };
}

/** together_status: bis zu 3 Bedingungen pro Person → höchstens 6 Zeilen pro Tag */
export const STATUS_DAYS = 160;
/** daily_metrics: 2 Zeilen pro Tag; die Funktion selbst liefert höchstens 400 Tage */
export const METRIC_DAYS = 400;
