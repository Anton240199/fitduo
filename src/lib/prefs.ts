// Persönliche App-Einstellungen ohne eigene Datenbankspalte. Sie stehen als
// zusätzlicher Eintrag { prefs: {…} } im selben JSON-Feld wie die Kartenauswahl
// (profiles.dashboard_layout, ab Migration 005). resolveLayout und resolveHero
// überspringen den Eintrag, eine neue Migration ist nicht nötig.
// Geschrieben wird nur, wenn die Person selbst etwas auswählt.

export interface Prefs {
  /** Gemeinsame Funktionen („Wir“, Matching, Partner-Karten) ausgeblendet */
  solo: boolean;
  /** Eigenes Ziel für Aktivminuten pro Tag; null = noch nicht festgelegt */
  activeMin: number | null;
  /** „Später“ auf der Karte „Tagesziele festlegen“ getippt */
  goalsLater: boolean;
}

export const ACTIVE_MIN_LIMITS = [5, 240] as const;

const isEntry = (x: unknown): x is { prefs: Record<string, unknown> } =>
  !!x && typeof x === 'object' && !!(x as { prefs?: unknown }).prefs && typeof (x as { prefs?: unknown }).prefs === 'object' && !Array.isArray((x as { prefs?: unknown }).prefs);

export function resolvePrefs(stored: unknown): Prefs {
  const raw = Array.isArray(stored) ? stored.find(isEntry)?.prefs : undefined;
  const min = raw?.activeMin;
  const ok = typeof min === 'number' && Number.isInteger(min) && min >= ACTIVE_MIN_LIMITS[0] && min <= ACTIVE_MIN_LIMITS[1];
  return { solo: raw?.solo === true, activeMin: ok ? min : null, goalsLater: raw?.goalsLater === true };
}

/** Der gespeicherte Eintrag als Liste (leer, wenn es noch keinen gibt) */
export const prefsEntry = (stored: unknown): { prefs: Record<string, unknown> }[] => (Array.isArray(stored) ? stored.filter(isEntry).slice(0, 1) : []);

/** Einstellungen ändern; Karten, Ringe und alles andere im Feld bleiben unverändert */
export function withPrefs(stored: unknown, change: Partial<Prefs>): unknown[] {
  const rest = Array.isArray(stored) ? stored.filter((x) => !isEntry(x)) : [];
  const old = prefsEntry(stored)[0]?.prefs ?? {};
  return [...rest, { prefs: { ...old, ...change } }];
}
