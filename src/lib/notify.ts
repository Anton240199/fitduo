// Benachrichtigungen: Kategorien, Einstellungen, Deep Links (rein, getestet).
// Gleiche Kategorien wie notification_categories() in Migration 011.

export type NotifyCategory =
  | 'training' | 'gewohnheiten' | 'routinen' | 'supplements' | 'wasser' | 'gemeinsam' | 'anstupser'
  | 'reaktion' | 'match' | 'challenge' | 'meilenstein' | 'wochenreport' | 'monatsrueckblick' | 'test';

export interface CategoryInfo {
  id: Exclude<NotifyCategory, 'test'>;
  label: string;
  emoji: string;
  hint: string;
  /** Erinnerung mit einstellbarer Uhrzeit (sonst Ereignis) */
  time?: string;
}

/** Reihenfolge in den Einstellungen; time = Standard-Uhrzeit wie in der Migration */
export const CATEGORIES: CategoryInfo[] = [
  { id: 'training', label: 'Training', emoji: '💪', hint: 'Wenn im Kalender ein Training steht und noch nichts eingetragen ist', time: '17:00' },
  { id: 'routinen', label: 'Routinen', emoji: '✨', hint: 'Wenn eine heutige Routine noch offen ist', time: '07:30' },
  { id: 'supplements', label: 'Supplements', emoji: '💊', hint: 'Wenn geplante Einnahmen noch nicht abgehakt sind', time: '08:00' },
  { id: 'wasser', label: 'Wasser', emoji: '💧', hint: 'Wenn du unter der Hälfte deines Trinkziels bist', time: '15:00' },
  { id: 'gewohnheiten', label: 'Gewohnheiten', emoji: '✅', hint: 'Wenn heutige Gewohnheiten noch offen sind', time: '20:00' },
  { id: 'wochenreport', label: 'Wochenreport', emoji: '📅', hint: 'Montags, wenn es letzte Woche Einträge gab', time: '09:00' },
  { id: 'monatsrueckblick', label: 'Monatsrückblick', emoji: '🎞️', hint: 'Am 1. des Monats', time: '10:00' },
  { id: 'gemeinsam', label: 'Gemeinsame Termine', emoji: '🗓️', hint: 'Einladungen, Zu- und Absagen, Erinnerung vor dem Termin' },
  { id: 'anstupser', label: 'Anstupser', emoji: '👋', hint: 'Wenn dein Partner dich anstupst' },
  { id: 'reaktion', label: 'Reaktionen', emoji: '❤️', hint: 'Wenn dein Partner auf einen Eintrag reagiert' },
  { id: 'match', label: 'Rezept-Matches', emoji: '💚', hint: 'Wenn ihr beide dasselbe Rezept mögt' },
  { id: 'challenge', label: 'Challenges', emoji: '⚔️', hint: 'Einladungen und Antworten' },
  { id: 'meilenstein', label: 'Meilensteine', emoji: '🎉', hint: 'Gemeinsame Ziele erreicht, Glow-up geschafft' },
];

export const CATEGORY_EMOJI: Record<NotifyCategory, string> = {
  ...Object.fromEntries(CATEGORIES.map((c) => [c.id, c.emoji])),
  test: '🔔',
} as Record<NotifyCategory, string>;

export interface NotifySettings {
  categories: Partial<Record<NotifyCategory, boolean>>;
  times: Partial<Record<NotifyCategory, string>>;
  days: number[];
  quiet_from: string;
  quiet_to: string;
  daily_limit: number;
}

export const DEFAULT_SETTINGS: NotifySettings = {
  categories: {},
  times: {},
  days: [1, 2, 3, 4, 5, 6, 7],
  quiet_from: '22:00',
  quiet_to: '07:00',
  daily_limit: 5,
};

export const isOn = (s: NotifySettings, c: NotifyCategory) => s.categories[c] !== false;
export const timeOf = (s: NotifySettings, c: CategoryInfo) => s.times[c.id] ?? c.time ?? '';

/** Zeile aus der Datenbank → Einstellungen (Zeiten auf HH:MM gekürzt) */
export function fromRow(row: Partial<NotifySettings> | null | undefined): NotifySettings {
  if (!row) return DEFAULT_SETTINGS;
  return {
    categories: row.categories ?? {},
    times: row.times ?? {},
    days: row.days ?? DEFAULT_SETTINGS.days,
    quiet_from: (row.quiet_from ?? DEFAULT_SETTINGS.quiet_from).slice(0, 5),
    quiet_to: (row.quiet_to ?? DEFAULT_SETTINGS.quiet_to).slice(0, 5),
    daily_limit: row.daily_limit ?? DEFAULT_SETTINGS.daily_limit,
  };
}

export { parseDeepLink, type DeepLink } from './deeplink';

/** Relative Zeitangabe für die Mitteilungsliste */
export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.floor((now - Date.parse(iso)) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  const h = Math.floor(min / 60);
  if (h < 24) return `vor ${h} Std.`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'gestern';
  if (d < 7) return `vor ${d} Tagen`;
  return new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', timeZone: 'Europe/Berlin' });
}

export type PushEnv =
  | { kind: 'unsupported' }
  | { kind: 'ios-browser' } // iPhone/iPad im Browser: Push erst nach „Zum Home-Bildschirm“
  | { kind: 'denied' }
  | { kind: 'ready'; permission: NotificationPermission };

/** Was ist auf diesem Gerät möglich? (Eingaben übergeben, damit testbar) */
export function pushEnv(input: { ua: string; maxTouch: number; standalone: boolean; hasPush: boolean; permission: NotificationPermission | null }): PushEnv {
  const ios = /iPhone|iPad|iPod/.test(input.ua) || (/Macintosh/.test(input.ua) && input.maxTouch > 1);
  if (ios && !input.standalone) return { kind: 'ios-browser' };
  if (!input.hasPush || input.permission === null) return { kind: 'unsupported' };
  if (input.permission === 'denied') return { kind: 'denied' };
  return { kind: 'ready', permission: input.permission };
}

/** Kurzer Gerätename für die Geräteliste */
export function deviceLabel(ua: string): string {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Gerät';
  const br = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return br ? `${os} · ${br}` : os;
}
