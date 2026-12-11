import { beforeEach, describe, expect, it } from 'vitest';
import { SECTIONS, VIEW_KEYS, parseDeepLink, readSection, resolveSection } from './deeplink';
import { ACTION_WIDGETS, arrangeToday, defaultLayout, resolveLayout, type WidgetId, type WidgetState } from './dashboard';
import { PRIMARY_COUNT, QUICK_ACTIONS, loadUsage, rankActions, recordUse } from './quickadd';
import { HELP, HINTS, hintSeen, markHint, resetHints } from './help';

// Minimaler localStorage für die Node-Umgebung
class MemStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
  clear = () => this.m.clear();
}
beforeEach(() => {
  (globalThis as unknown as { localStorage: MemStorage }).localStorage = new MemStorage();
});

describe('Navigation: höchstens vier Bereiche je Tab', () => {
  it('jeder Tab hat 4 Bereiche', () => {
    for (const list of Object.values(SECTIONS)) expect(list!.length).toBeLessThanOrEqual(4);
  });

  it('alte Deep Links werden umgeleitet', () => {
    expect(parseDeepLink('?tab=fortschritt&bereich=fotos')).toEqual({
      tab: 'fortschritt',
      section: { key: 'fortschritt-bereich', value: 'koerper' },
      view: { key: VIEW_KEYS.koerper, value: 'fotos' },
    });
    expect(parseDeepLink('?tab=fortschritt&bereich=kraft')?.view).toEqual({ key: VIEW_KEYS.verlauf, value: 'kraft' });
    expect(parseDeepLink('?tab=fortschritt&bereich=aktivitaeten')?.section?.value).toBe('verlauf');
    expect(parseDeepLink('/fitduo/?tab=wir&bereich=challenges')).toEqual({
      tab: 'wir',
      section: { key: 'wir-bereich', value: 'ziele' },
      view: { key: VIEW_KEYS.ziele, value: 'challenges' },
    });
    // „Ziele“ direkt → gemeinsame Ziele (wie früher)
    expect(parseDeepLink('?tab=wir&bereich=ziele')?.view?.value).toBe('gemeinsam');
    // unverändert gültige Ziele
    expect(parseDeepLink('?tab=wir&bereich=kalender')).toEqual({ tab: 'wir', section: { key: 'wir-bereich', value: 'kalender' } });
    expect(parseDeepLink('?tab=fortschritt&bereich=auswertung')?.section?.value).toBe('auswertung');
    expect(parseDeepLink('?tab=fortschritt&bereich=quatsch')).toEqual({ tab: 'fortschritt' });
    expect(resolveSection('training', 'plaene')).toEqual({ section: 'plaene' });
  });

  it('gespeicherter alter Bereich wird einmalig umgestellt', () => {
    localStorage.setItem('fortschritt-bereich', 'kraft');
    expect(readSection('fortschritt', 'koerper')).toBe('verlauf');
    expect(localStorage.getItem('fortschritt-bereich')).toBe('verlauf');
    expect(localStorage.getItem(VIEW_KEYS.verlauf)).toBe('kraft');
    localStorage.setItem('wir-bereich', 'unbekannt');
    expect(readSection('wir', 'uebersicht')).toBe('uebersicht');
  });
});

describe('Heute: Offenes zuerst, Erledigtes kompakt', () => {
  const state = (m: Partial<Record<WidgetId, WidgetState>>) => (id: WidgetId): WidgetState => m[id] ?? (ACTION_WIDGETS.includes(id) ? 'offen' : 'info');

  it('höchstens fünf Karten, „Als Nächstes“ oben, Rest unter „Mehr“', () => {
    const visible = defaultLayout().filter((l) => l.visible).map((l) => l.id);
    const a = arrangeToday(visible, state({ wasser: 'erledigt' }));
    expect(a.cards.length).toBe(5);
    expect(a.cards[0]).toBe('naechstes');
    expect(a.done).toEqual(['wasser']);
    expect([...a.cards, ...a.done, ...a.more].sort()).toEqual([...visible].sort());
    // offene Aufgaben vor Info-Karten
    const firstInfo = a.cards.findIndex((id) => id !== 'naechstes' && !ACTION_WIDGETS.includes(id));
    if (firstInfo >= 0) expect(a.cards.slice(firstInfo).every((id) => !ACTION_WIDGETS.includes(id))).toBe(true);
  });

  it('Reihenfolge des Nutzers bleibt innerhalb der Gruppen erhalten', () => {
    const a = arrangeToday(['partner', 'schritte', 'streak', 'wasser'], state({}), new Set(), 10);
    expect(a.cards).toEqual(['schritte', 'wasser', 'partner', 'streak']);
  });

  it('ausgeklappte Widgets erscheinen als Karte', () => {
    const a = arrangeToday(['wasser', 'checkin'], state({ wasser: 'erledigt' }), new Set<WidgetId>(['wasser']));
    expect(a.cards).toContain('wasser');
    expect(a.done).toEqual([]);
  });

  it('neue Layouts blenden Doppeltes aus, gespeicherte behalten ihre Auswahl', () => {
    const d = defaultLayout();
    expect(d.find((l) => l.id === 'woche')?.visible).toBe(false);
    expect(d.find((l) => l.id === 'zuletzt')?.visible).toBe(false);
    const saved = resolveLayout(defaultLayout().map((l) => ({ ...l, visible: true })));
    expect(saved.find((l) => l.id === 'woche')?.visible).toBe(true);
  });
});

describe('Schnelleingabe', () => {
  it('sechs Hauptaktionen in Standardreihenfolge', () => {
    expect(rankActions({}).slice(0, PRIMARY_COUNT).map((a) => a.id)).toEqual(['wasser', 'gewohnheit', 'gewicht', 'aktivitaet', 'mahlzeit', 'checkin']);
    expect(QUICK_ACTIONS.length).toBeGreaterThan(PRIMARY_COUNT);
  });

  it('häufig genutzte Aktionen rücken nach vorn', () => {
    recordUse('lauf');
    recordUse('lauf');
    recordUse('gewicht');
    expect(loadUsage()).toEqual({ lauf: 2, gewicht: 1 });
    expect(rankActions(loadUsage()).slice(0, 3).map((a) => a.id)).toEqual(['lauf', 'gewicht', 'wasser']);
  });

  it('kaputter Speicher stört nicht', () => {
    localStorage.setItem('fitduo-schnell-nutzung', '{kaputt');
    expect(loadUsage()).toEqual({});
    localStorage.setItem('fitduo-schnell-nutzung', JSON.stringify({ wasser: 'viel', gewicht: -3, unbekannt: 5 }));
    expect(loadUsage()).toEqual({});
  });
});

describe('Hilfe und Hinweise', () => {
  it('höchstens fünf einmalige Hinweise, wieder einblendbar', () => {
    expect(Object.keys(HINTS).length).toBeLessThanOrEqual(5);
    expect(hintSeen('schnell')).toBe(false);
    markHint('schnell');
    expect(hintSeen('schnell')).toBe(true);
    resetHints();
    expect(hintSeen('schnell')).toBe(false);
  });

  it('Erklärungen für die Fachbegriffe', () => {
    for (const t of ['rpe', 'overload', 'streak', 'duell'] as const) expect(HELP[t].text.length).toBeGreaterThan(40);
  });
});
