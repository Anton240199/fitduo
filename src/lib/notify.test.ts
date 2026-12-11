import { describe, expect, it } from 'vitest';
import { CATEGORIES, DEFAULT_SETTINGS, deviceLabel, fromRow, isOn, parseDeepLink, pushEnv, timeAgo, timeOf } from './notify';

describe('Benachrichtigungen', () => {
  it('Deep Links aus Mitteilungen', () => {
    expect(parseDeepLink('?tab=wir&bereich=kalender')).toEqual({ tab: 'wir', section: { key: 'wir-bereich', value: 'kalender' } });
    expect(parseDeepLink('/fitduo/?tab=fortschritt&bereich=auswertung')).toEqual({ tab: 'fortschritt', section: { key: 'fortschritt-bereich', value: 'auswertung' } });
    expect(parseDeepLink('?tab=heute')).toEqual({ tab: 'heute' });
    expect(parseDeepLink('?tab=wir&bereich=geheim')).toEqual({ tab: 'wir' });
    expect(parseDeepLink('?tab=admin')).toBeNull();
    expect(parseDeepLink('')).toBeNull();
  });

  it('Standard-Einstellungen: alles an, Uhrzeiten aus der Kategorie', () => {
    const s = fromRow(null);
    expect(s).toBe(DEFAULT_SETTINGS);
    expect(CATEGORIES.every((c) => isOn(s, c.id))).toBe(true);
    const training = CATEGORIES.find((c) => c.id === 'training')!;
    expect(timeOf(s, training)).toBe('17:00');
    const row = fromRow({ categories: { training: false }, times: { training: '18:30' }, quiet_from: '21:00:00', quiet_to: '06:30:00', daily_limit: 3, days: [1, 2] });
    expect(isOn(row, 'training')).toBe(false);
    expect(isOn(row, 'wasser')).toBe(true);
    expect(timeOf(row, training)).toBe('18:30');
    expect([row.quiet_from, row.quiet_to, row.daily_limit]).toEqual(['21:00', '06:30', 3]);
  });

  it('Kategorien sind eindeutig und Erinnerungen haben gültige Uhrzeiten', () => {
    expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
    for (const c of CATEGORIES) if (c.time) expect(c.time).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
  });

  it('Push-Fähigkeit: iPhone im Browser, abgelehnt, bereit', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
    expect(pushEnv({ ua: iphone, maxTouch: 5, standalone: false, hasPush: false, permission: null })).toEqual({ kind: 'ios-browser' });
    expect(pushEnv({ ua: iphone, maxTouch: 5, standalone: true, hasPush: true, permission: 'default' })).toEqual({ kind: 'ready', permission: 'default' });
    // iPad meldet sich als Mac mit Touch
    expect(pushEnv({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', maxTouch: 5, standalone: false, hasPush: true, permission: 'default' }).kind).toBe('ios-browser');
    expect(pushEnv({ ua: 'Windows Chrome/131', maxTouch: 0, standalone: false, hasPush: true, permission: 'denied' })).toEqual({ kind: 'denied' });
    expect(pushEnv({ ua: 'X11; Linux', maxTouch: 0, standalone: false, hasPush: false, permission: null })).toEqual({ kind: 'unsupported' });
  });

  it('Gerätenamen und relative Zeiten', () => {
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile Safari/537.36')).toBe('Android · Chrome');
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Version/18.0 Mobile Safari/604.1')).toBe('iPhone · Safari');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/131 Safari/537.36 Edg/131')).toBe('Windows · Edge');
    const now = Date.parse('2026-12-11T12:00:00Z');
    expect(timeAgo('2026-12-11T11:59:40Z', now)).toBe('gerade eben');
    expect(timeAgo('2026-12-11T11:15:00Z', now)).toBe('vor 45\u00a0Min.');
    expect(timeAgo('2026-12-11T09:00:00Z', now)).toBe('vor 3\u00a0Std.');
    expect(timeAgo('2026-12-10T10:00:00Z', now)).toBe('gestern');
    expect(timeAgo('2026-12-07T10:00:00Z', now)).toBe('vor 4 Tagen');
    expect(timeAgo('2026-11-20T10:00:00Z', now)).toBe('20. Nov.');
  });
});
