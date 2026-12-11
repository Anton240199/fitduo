// Bereiche der Tabs und Deep Links (?tab=…&bereich=…). Eigene kleine Datei,
// damit das Start-Bundle nicht die ganzen Benachrichtigungs-Einstellungen lädt.
//
// Jeder Tab hat höchstens vier Bereiche. Seit dem UX-Durchgang sind einige
// frühere Bereiche zusammengelegt; alte Namen (aus Mitteilungen, Lesezeichen
// oder gespeichertem Zustand) werden auf den neuen Bereich plus Ansicht
// umgeleitet, damit nichts bricht.

import type { Tab } from './types';

export const SECTION_KEYS: Partial<Record<Tab, string>> = {
  training: 'training-bereich',
  rezepte: 'rezepte-bereich',
  fortschritt: 'fortschritt-bereich',
  wir: 'wir-bereich',
};

export const SECTIONS: Partial<Record<Tab, string[]>> = {
  training: ['plaene', 'laufen', 'kalender', 'analyse'],
  rezepte: ['rezepte', 'woche', 'einkauf', 'matching'],
  fortschritt: ['koerper', 'auswertung', 'glowup', 'verlauf'],
  wir: ['uebersicht', 'ziele', 'kalender', 'bingo'],
};

/** Ansicht innerhalb eines Bereichs (zweite Ebene), gespeichert unter eigenem Schlüssel */
export const VIEW_KEYS = {
  koerper: 'fortschritt-koerper-ansicht', // werte | fotos
  verlauf: 'fortschritt-verlauf-ansicht', // alle | kraft
  ziele: 'wir-ziele-ansicht', // challenges | gemeinsam
} as const;

/** Frühere Bereichsnamen → [neuer Bereich, Ansicht] */
const REDIRECTS: Partial<Record<Tab, Record<string, [string, [string, string]?]>>> = {
  fortschritt: {
    fotos: ['koerper', [VIEW_KEYS.koerper, 'fotos']],
    aktivitaeten: ['verlauf', [VIEW_KEYS.verlauf, 'alle']],
    kraft: ['verlauf', [VIEW_KEYS.verlauf, 'kraft']],
  },
  wir: {
    challenges: ['ziele', [VIEW_KEYS.ziele, 'challenges']],
  },
};

/** Deep Links mit bestimmtem Ziel setzen zusätzlich die passende Ansicht */
const LINK_VIEWS: Partial<Record<Tab, Record<string, [string, string]>>> = {
  fortschritt: { koerper: [VIEW_KEYS.koerper, 'werte'] },
  wir: { ziele: [VIEW_KEYS.ziele, 'gemeinsam'] },
};

const TABS: Tab[] = ['heute', 'training', 'rezepte', 'fortschritt', 'wir', 'profil'];

export interface DeepLink {
  tab: Tab;
  /** localStorage-Schlüssel und Wert für den Bereich im Tab */
  section?: { key: string; value: string };
  /** optional: Ansicht innerhalb des Bereichs */
  view?: { key: string; value: string };
}

/** Bereich (auch alter Name) auflösen; null = unbekannt */
export function resolveSection(tab: Tab, value: string | null | undefined): { section: string; view?: [string, string] } | null {
  if (!value) return null;
  const redirect = REDIRECTS[tab]?.[value];
  if (redirect) return { section: redirect[0], view: redirect[1] };
  if (SECTIONS[tab]?.includes(value)) return { section: value };
  return null;
}

/** Liest ?tab=…&bereich=… (aus Mitteilung oder Push); Unbekanntes wird ignoriert. */
export function parseDeepLink(search: string): DeepLink | null {
  const i = search.indexOf('?');
  const p = new URLSearchParams(i >= 0 ? search.slice(i) : search);
  const tab = p.get('tab') as Tab | null;
  if (!tab || !TABS.includes(tab)) return null;
  const key = SECTION_KEYS[tab];
  const r = key ? resolveSection(tab, p.get('bereich')) : null;
  if (!key || !r) return { tab };
  const view = r.view ?? LINK_VIEWS[tab]?.[r.section];
  return view ? { tab, section: { key, value: r.section }, view: { key: view[0], value: view[1] } } : { tab, section: { key, value: r.section } };
}

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* privater Modus: nur für diese Sitzung */
    }
  },
};

/** Gespeicherten Bereich eines Tabs lesen; alte Namen werden einmalig umgestellt */
export function readSection<T extends string>(tab: Tab, fallback: T): T {
  const key = SECTION_KEYS[tab];
  if (!key) return fallback;
  const r = resolveSection(tab, store.get(key));
  if (!r) return fallback;
  if (r.view) {
    store.set(key, r.section);
    store.set(r.view[0], r.view[1]);
  }
  return r.section as T;
}

export function writeSection(tab: Tab, value: string) {
  const key = SECTION_KEYS[tab];
  if (key) store.set(key, value);
}

/** Ansicht innerhalb eines Bereichs lesen/schreiben */
export function readView<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const v = store.get(key);
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

export const writeView = (key: string, value: string) => store.set(key, value);
