// Schnelleingabe („+“ unten rechts): die häufigsten Aktionen in einem Sheet.
// Reihenfolge: nach eigener Nutzung (pro Gerät gezählt), bei Gleichstand die
// Standardreihenfolge. Die ersten sechs stehen groß oben, der Rest darunter.
import type { Tab } from './types';

export type QuickActionId = 'workout' | 'wasser' | 'gewohnheit' | 'gewicht' | 'aktivitaet' | 'mahlzeit' | 'checkin' | 'lauf' | 'schritte' | 'supplement' | 'foto';

export interface QuickAction {
  id: QuickActionId;
  label: string;
  emoji: string;
  /** Tab, in dem die Aktion ausgeführt wird */
  tab: Tab;
}

export const QUICK_ACTIONS: QuickAction[] = [
  { id: 'wasser', label: 'Wasser', emoji: '💧', tab: 'heute' },
  { id: 'gewohnheit', label: 'Gewohnheit', emoji: '✅', tab: 'heute' },
  { id: 'workout', label: 'Training', emoji: '🏋️', tab: 'training' },
  { id: 'aktivitaet', label: 'Aktivität', emoji: '🏃', tab: 'heute' },
  { id: 'checkin', label: 'Check-in', emoji: '📝', tab: 'heute' },
  { id: 'gewicht', label: 'Gewicht', emoji: '⚖️', tab: 'fortschritt' },
  { id: 'schritte', label: 'Schritte', emoji: '🚶', tab: 'heute' },
  { id: 'mahlzeit', label: 'Mahlzeit planen', emoji: '🍽️', tab: 'rezepte' },
  { id: 'lauf', label: 'Lauf', emoji: '👟', tab: 'training' },
  { id: 'supplement', label: 'Supplement', emoji: '💊', tab: 'heute' },
  { id: 'foto', label: 'Foto', emoji: '📷', tab: 'fortschritt' },
];

export const PRIMARY_COUNT = 6;
/** So viele Aktionen stehen auf „Heute“ direkt unter den Zielen */
export const TODAY_COUNT = 4;
const KEY = 'fitduo-schnell-nutzung';

export type UsageCounts = Partial<Record<QuickActionId, number>>;

/** Nach Nutzung sortiert, stabil zur Standardreihenfolge */
export function rankActions(counts: UsageCounts): QuickAction[] {
  return QUICK_ACTIONS.map((a, i) => ({ a, i, n: counts[a.id] ?? 0 }))
    .sort((x, y) => y.n - x.n || x.i - y.i)
    .map((x) => x.a);
}

export function loadUsage(): UsageCounts {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const out: UsageCounts = {};
    for (const a of QUICK_ACTIONS) {
      const n = raw[a.id];
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[a.id] = n;
    }
    return out;
  } catch {
    return {};
  }
}

export function recordUse(id: QuickActionId): UsageCounts {
  const counts = loadUsage();
  counts[id] = (counts[id] ?? 0) + 1;
  try {
    localStorage.setItem(KEY, JSON.stringify(counts));
  } catch {
    /* privater Modus */
  }
  return counts;
}

export const resetUsage = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* egal */
  }
};

export const actionTab = (id: QuickActionId): Tab => QUICK_ACTIONS.find((a) => a.id === id)!.tab;
