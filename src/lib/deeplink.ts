// Deep Links aus Mitteilungen (?tab=…&bereich=…). Eigene kleine Datei, damit
// das Start-Bundle nicht die ganzen Benachrichtigungs-Einstellungen lädt.

import type { Tab } from './types';

const SECTION_KEYS: Partial<Record<Tab, string>> = {
  training: 'training-bereich',
  rezepte: 'rezepte-bereich',
  fortschritt: 'fortschritt-bereich',
  wir: 'wir-bereich',
};
const SECTIONS: Partial<Record<Tab, string[]>> = {
  training: ['plaene', 'laufen', 'kalender', 'analyse'],
  rezepte: ['rezepte', 'woche', 'einkauf', 'matching'],
  fortschritt: ['auswertung', 'glowup', 'koerper', 'fotos', 'aktivitaeten', 'kraft'],
  wir: ['uebersicht', 'ziele', 'challenges', 'kalender', 'bingo'],
};
const TABS: Tab[] = ['heute', 'training', 'rezepte', 'fortschritt', 'wir', 'profil'];

export interface DeepLink {
  tab: Tab;
  /** localStorage-Schlüssel und Wert für den Bereich im Tab */
  section?: { key: string; value: string };
}

/** Liest ?tab=…&bereich=… (aus Mitteilung oder Push); Unbekanntes wird ignoriert. */
export function parseDeepLink(search: string): DeepLink | null {
  const i = search.indexOf('?');
  const p = new URLSearchParams(i >= 0 ? search.slice(i) : search);
  const tab = p.get('tab') as Tab | null;
  if (!tab || !TABS.includes(tab)) return null;
  const bereich = p.get('bereich');
  const key = SECTION_KEYS[tab];
  if (bereich && key && SECTIONS[tab]?.includes(bereich)) return { tab, section: { key, value: bereich } };
  return { tab };
}
