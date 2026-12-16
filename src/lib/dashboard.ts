// Anpassbares Dashboard auf "Heute". Die Reihenfolge und Sichtbarkeit wird in
// profiles.dashboard_layout gespeichert (ab Migration 005). Der Ringe-Bereich
// oben ist fest; welche drei Ringe groß erscheinen, steht im selben Feld als
// Eintrag { hero: [...] } (siehe resolveHero in rings.ts) – keine Migration nötig.
//
// Neue Widgets: hier in WIDGETS eintragen und in TodayPage rendern. Bereits
// gespeicherte Layouts bekommen neue Widgets automatisch am Ende angehängt.
import type { RingId } from './rings';
import { prefsEntry } from './prefs';

export const WIDGETS = [
  // Reihenfolge für neue Layouts: tägliche Eingaben zuerst, Infos und Gemeinsames danach
  { id: 'naechstes', title: 'Als Nächstes', emoji: '👉', defaultVisible: true },
  { id: 'gewohnheiten', title: 'Gewohnheiten', emoji: '✅', defaultVisible: true },
  { id: 'wasser', title: 'Wasser', emoji: '💧', defaultVisible: true },
  { id: 'checkin', title: 'Check-in', emoji: '📝', defaultVisible: true },
  { id: 'wochenblick', title: 'Deine Woche', emoji: '🗓️', defaultVisible: true },
  { id: 'routinen', title: 'Routinen', emoji: '☀️', defaultVisible: true },
  { id: 'supplements', title: 'Supplements', emoji: '💊', defaultVisible: true },
  { id: 'workout', title: 'Nächstes Workout', emoji: '🏋️', defaultVisible: true },
  { id: 'schritte', title: 'Schritte', emoji: '👟', defaultVisible: true },
  { id: 'streak', title: 'Tagesstreak und Ringe der Woche', emoji: '🔥', defaultVisible: true },
  { id: 'insights', title: 'Für dich entdeckt', emoji: '💡', defaultVisible: true },
  { id: 'partner', title: 'Partner-Ringe', emoji: '👫', defaultVisible: true },
  // Seit dem UX-Durchgang für neue Layouts ausgeblendet (doppelt zu Ringen, Fortschritt
  // und Profil); gespeicherte Layouts behalten ihre Auswahl.
  { id: 'woche', title: 'Aktivität in Zahlen', emoji: '📅', defaultVisible: false },
  { id: 'zuletzt', title: 'Zuletzt eingetragen', emoji: '🕒', defaultVisible: false },
  { id: 'ziele', title: 'Deine Ziele', emoji: '🎯', defaultVisible: false },
  { id: 'glowup', title: 'Glow-up-Fortschritt', emoji: '✨', defaultVisible: true },
] as const;

export type WidgetId = (typeof WIDGETS)[number]['id'];

export interface LayoutItem {
  id: WidgetId;
  visible: boolean;
}

const KNOWN = new Set<string>(WIDGETS.map((w) => w.id));
/** Kompakter Block direkt unter den Ringen (beim ersten Laden alter Layouts nach oben geholt) */
const TOP: WidgetId[] = ['streak', 'naechstes', 'workout', 'partner', 'insights'];

export const widgetInfo = (id: WidgetId) => WIDGETS.find((w) => w.id === id)!;

export const defaultLayout = (): LayoutItem[] => WIDGETS.map((w) => ({ id: w.id, visible: w.defaultVisible }));

/**
 * Gespeichertes Layout prüfen und vervollständigen: unbekannte oder doppelte
 * Einträge fallen weg, neue Widgets kommen mit Standard-Sichtbarkeit ans Ende.
 * Layouts von vor dem Ringe-Dashboard (ohne "streak") bekommen den kompakten
 * Block einmalig nach oben; Sichtbarkeit bleibt erhalten.
 */
export function resolveLayout(stored: unknown): LayoutItem[] {
  if (!Array.isArray(stored)) return defaultLayout();
  const seen = new Set<string>();
  let out: LayoutItem[] = [];
  for (const x of stored) {
    if (!x || typeof x !== 'object') continue;
    const id = (x as { id?: unknown }).id;
    if (typeof id !== 'string' || !KNOWN.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id: id as WidgetId, visible: (x as { visible?: unknown }).visible !== false });
  }
  if (!out.length) return defaultLayout();
  if (!seen.has('streak')) {
    const top = TOP.map((id) => out.find((x) => x.id === id) ?? { id, visible: true });
    out = [...top, ...out.filter((x) => !TOP.includes(x.id))];
    TOP.forEach((id) => seen.add(id));
  }
  for (const w of WIDGETS) if (!seen.has(w.id)) out.push({ id: w.id, visible: w.defaultVisible });
  return out;
}

/** Zum Speichern: Widgets, große Ringe und die bereits gespeicherten Einstellungen (prefs.ts) */
export const serializeLayout = (layout: LayoutItem[], hero: RingId[], stored?: unknown) => [...layout, { hero }, ...prefsEntry(stored)];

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

// ---------------------------------------------------------------------
// Anordnung auf „Heute“: Offenes zuerst, Erledigtes kompakt, Rest eingeklappt
// ---------------------------------------------------------------------

/** Widgets, in denen man heute etwas erledigt (alle anderen sind Info-Karten) */
export const ACTION_WIDGETS: WidgetId[] = ['gewohnheiten', 'routinen', 'checkin', 'wasser', 'supplements', 'schritte', 'workout'];
/** Höchstens so viele volle Karten unter den Ringen; der Rest unter „Mehr anzeigen“ */
export const MAX_CARDS = 5;

export type WidgetState = 'offen' | 'erledigt' | 'info';

export interface TodayArrangement {
  /** volle Karten (offene Aufgaben zuerst, dann Infos) */
  cards: WidgetId[];
  /** erledigte Aufgaben als einzeilige Zeile mit Häkchen */
  done: WidgetId[];
  /** eingeklappt hinter „Mehr anzeigen“ */
  more: WidgetId[];
}

/**
 * Sortiert die sichtbaren Widgets (in der Reihenfolge des Nutzers):
 * „Als Nächstes“ bleibt oben, dann offene Aufgaben, dann Info-Karten –
 * höchstens MAX_CARDS volle Karten. „Deine Woche“ behält immer einen Platz
 * am Ende davon, damit Geplantes und Erledigtes ohne Aufklappen zu sehen ist. Erledigte Aufgaben werden kompakt.
 * Ausgeklappte (expanded) erscheinen immer als volle Karte.
 */
export function arrangeToday(visible: WidgetId[], state: (id: WidgetId) => WidgetState, expanded: ReadonlySet<WidgetId> = new Set(), max = MAX_CARDS): TodayArrangement {
  const done = visible.filter((id) => state(id) === 'erledigt' && !expanded.has(id));
  const rest = visible.filter((id) => !done.includes(id));
  const rank = (id: WidgetId) => (id === 'naechstes' ? 0 : state(id) === 'offen' ? 1 : 2);
  const ordered = rest.map((id, i) => ({ id, i })).sort((a, b) => rank(a.id) - rank(b.id) || a.i - b.i).map((x) => x.id);
  const cards: WidgetId[] = [];
  const more: WidgetId[] = [];
  const week = ordered.includes('wochenblick');
  const limit = week ? max - 1 : max;
  for (const id of ordered) if (id !== 'wochenblick') (cards.length < limit || expanded.has(id) ? cards : more).push(id);
  if (week) cards.push('wochenblick');
  return { cards, done, more };
}

export const isDefaultLayout = (layout: LayoutItem[]) =>
  JSON.stringify(layout) === JSON.stringify(defaultLayout());
