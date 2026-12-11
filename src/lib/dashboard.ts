// Anpassbares Dashboard auf "Heute". Die Reihenfolge und Sichtbarkeit wird in
// profiles.dashboard_layout gespeichert (ab Migration 005).
//
// Neue Widgets: hier in WIDGETS eintragen und in TodayPage rendern. Bereits
// gespeicherte Layouts bekommen neue Widgets automatisch am Ende angehängt.

export const WIDGETS = [
  { id: 'gewohnheiten', title: 'Gewohnheiten', emoji: '✅', defaultVisible: true },
  { id: 'routinen', title: 'Routinen', emoji: '☀️', defaultVisible: true },
  { id: 'checkin', title: 'Check-in', emoji: '📝', defaultVisible: true },
  { id: 'wasser', title: 'Wasser', emoji: '💧', defaultVisible: true },
  { id: 'supplements', title: 'Supplements', emoji: '💊', defaultVisible: true },
  { id: 'schritte', title: 'Schritte', emoji: '👟', defaultVisible: true },
  { id: 'workout', title: 'Nächstes Workout', emoji: '🏋️', defaultVisible: true },
  { id: 'woche', title: 'Wochenaktivität', emoji: '📅', defaultVisible: true },
  { id: 'partner', title: 'Partner-Aktivität', emoji: '👫', defaultVisible: true },
  { id: 'zuletzt', title: 'Zuletzt eingetragen', emoji: '🕒', defaultVisible: true },
  { id: 'ziele', title: 'Deine Ziele', emoji: '🎯', defaultVisible: true },
  { id: 'glowup', title: 'Glow-up-Fortschritt', emoji: '✨', defaultVisible: true },
  { id: 'insights', title: 'Smart Insights', emoji: '💡', defaultVisible: true },
] as const;

export type WidgetId = (typeof WIDGETS)[number]['id'];

export interface LayoutItem {
  id: WidgetId;
  visible: boolean;
}

const KNOWN = new Set<string>(WIDGETS.map((w) => w.id));

export const widgetInfo = (id: WidgetId) => WIDGETS.find((w) => w.id === id)!;

export const defaultLayout = (): LayoutItem[] => WIDGETS.map((w) => ({ id: w.id, visible: w.defaultVisible }));

/**
 * Gespeichertes Layout prüfen und vervollständigen: unbekannte oder doppelte
 * Einträge fallen weg, neue Widgets kommen mit Standard-Sichtbarkeit ans Ende.
 */
export function resolveLayout(stored: unknown): LayoutItem[] {
  if (!Array.isArray(stored)) return defaultLayout();
  const seen = new Set<string>();
  const out: LayoutItem[] = [];
  for (const x of stored) {
    if (!x || typeof x !== 'object') continue;
    const id = (x as { id?: unknown }).id;
    if (typeof id !== 'string' || !KNOWN.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id: id as WidgetId, visible: (x as { visible?: unknown }).visible !== false });
  }
  for (const w of WIDGETS) if (!seen.has(w.id)) out.push({ id: w.id, visible: w.defaultVisible });
  return out;
}

export function moveWidget(layout: LayoutItem[], id: WidgetId, dir: -1 | 1): LayoutItem[] {
  const i = layout.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= layout.length) return layout;
  const next = [...layout];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export const toggleWidget = (layout: LayoutItem[], id: WidgetId): LayoutItem[] =>
  layout.map((x) => (x.id === id ? { ...x, visible: !x.visible } : x));

export const isDefaultLayout = (layout: LayoutItem[]) =>
  JSON.stringify(layout) === JSON.stringify(defaultLayout());
