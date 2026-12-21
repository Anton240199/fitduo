import { useEffect, useState } from 'react';
import { errorText, supabase } from '../lib/supabase';
import { CATEGORIES, DEFAULT_SETTINGS, fromRow, isOn, timeOf, type NotifyCategory, type NotifySettings, type PushEnv } from '../lib/notify';
import { currentPushEnv, currentSubscription, disablePush, enablePush } from '../lib/push';
import { Glyph } from './Icon';

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

interface Device {
  id: string;
  endpoint: string;
  label: string | null;
  created_at: string;
  last_success_at: string | null;
}

/** Benachrichtigungen im Profil: Push auf diesem Gerät, Kategorien, Zeiten, Ruhezeit, Tageslimit, Test. */
/** pushLabel: Beschriftung des Einschalt-Knopfs (im Einrichtungsassistenten „Erinnerungen aktivieren“) */
export default function NotificationSettings({ userId, pushLabel = 'Push auf diesem Gerät einschalten' }: { userId: string; pushLabel?: string }) {
  const [settings, setSettings] = useState<NotifySettings | null>(null);
  const [missing, setMissing] = useState(false);
  const [env, setEnv] = useState<PushEnv>(() => currentPushEnv());
  const [thisEndpoint, setThisEndpoint] = useState<string | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    (async () => {
      const [s, d] = await Promise.all([
        supabase.from('notification_settings').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('push_subscriptions').select('id, endpoint, label, created_at, last_success_at').order('created_at'),
      ]);
      if (s.error) {
        if (/notification_settings|schema cache|does not exist/i.test(s.error.message)) setMissing(true);
        else setMsg({ ok: false, text: errorText(s.error) });
        return;
      }
      setSettings(fromRow(s.data as Partial<NotifySettings> | null));
      setDevices((d.data ?? []) as Device[]);
      const sub = await currentSubscription().catch(() => null);
      setThisEndpoint(sub?.endpoint ?? null);
    })();
  }, [userId]);

  if (missing) return null;
  if (!settings) {
    return (
      <div className="card stack" aria-busy="true">
        <div className="card-title"><Glyph e="🔔" /> Mitteilungen</div>
        <span className="skeleton-line" />
        <span className="skeleton-line short" />
      </div>
    );
  }

  async function save(next: NotifySettings) {
    setSettings(next);
    setSaved(false);
    const { error } = await supabase.from('notification_settings').upsert({ user_id: userId, ...next });
    if (error) return setMsg({ ok: false, text: errorText(error) });
    setSaved(true);
  }

  const toggle = (c: NotifyCategory) => save({ ...settings, categories: { ...settings.categories, [c]: !isOn(settings, c) } });
  const setTime = (c: NotifyCategory, t: string) => /^\d{2}:\d{2}$/.test(t) && save({ ...settings, times: { ...settings.times, [c]: t } });
  const toggleDay = (d: number) => {
    const days = settings.days.includes(d) ? settings.days.filter((x) => x !== d) : [...settings.days, d].sort();
    save({ ...settings, days });
  };

  const pushOnHere = thisEndpoint !== null && devices.some((d) => d.endpoint === thisEndpoint);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      await enablePush();
      const sub = await currentSubscription();
      setThisEndpoint(sub?.endpoint ?? null);
      const d = await supabase.from('push_subscriptions').select('id, endpoint, label, created_at, last_success_at').order('created_at');
      setDevices((d.data ?? []) as Device[]);
      setMsg({ ok: true, text: 'Push ist auf diesem Gerät an.' });
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) });
    }
    setEnv(currentPushEnv());
    setBusy(false);
  }

  async function turnOff() {
    setBusy(true);
    setMsg(null);
    try {
      await disablePush();
      setDevices((ds) => ds.filter((d) => d.endpoint !== thisEndpoint));
      setThisEndpoint(null);
      setMsg({ ok: true, text: 'Push ist auf diesem Gerät aus. Mitteilungen siehst du weiter unter 🔔.' });
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) });
    }
    setBusy(false);
  }

  async function removeDevice(d: Device) {
    const { error } = await supabase.from('push_subscriptions').delete().eq('id', d.id);
    if (error) return setMsg({ ok: false, text: errorText(error) });
    setDevices((ds) => ds.filter((x) => x.id !== d.id));
    if (d.endpoint === thisEndpoint) setThisEndpoint(null);
  }

  async function test() {
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.rpc('request_test_notification');
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorText(error) });
    window.dispatchEvent(new Event('fitduo-notify-refresh'));
    setMsg({
      ok: true,
      text: devices.length
        ? 'Testmitteilung angelegt. Sie erscheint unter 🔔 und kommt innerhalb einer Minute als Push.'
        : 'Testmitteilung angelegt. Sie erscheint unter 🔔 (Push ist auf keinem Gerät eingerichtet).',
    });
  }

  return (
    <div className="card stack" id="benachrichtigungen">
      <div className="card-title"><Glyph e="🔔" /> Mitteilungen</div>

      <div className="stack tight">
        <div className="switch-title">Push auf diesem Gerät</div>
        {env.kind === 'ios-browser' && (
          <p className="muted small">Auf iPhone und iPad gehen Push-Mitteilungen nur, wenn FitDuo über „Teilen → Zum Home-Bildschirm“ installiert ist (ab iOS 16.4). Öffne die App danach vom Home-Bildschirm und schalte Push hier ein.</p>
        )}
        {env.kind === 'unsupported' && <p className="muted small">Dieser Browser unterstützt keine Push-Mitteilungen. Alles erscheint trotzdem unter <Glyph e="🔔" /> in der App.</p>}
        {env.kind === 'denied' && <p className="muted small">Mitteilungen sind für FitDuo in den Browser- bzw. Geräte-Einstellungen blockiert. Erlaube sie dort, dann kannst du Push hier einschalten.</p>}
        {env.kind === 'ready' && (
          pushOnHere ? (
            <button className="btn secondary" onClick={turnOff} disabled={busy}>{busy ? 'Einen Moment …' : 'Push auf diesem Gerät ausschalten'}</button>
          ) : (
            <button className="btn" onClick={turnOn} disabled={busy}>{busy ? 'Einen Moment …' : pushLabel}</button>
          )
        )}
        <p className="muted small">Ohne Push siehst du alle Mitteilungen unter <Glyph e="🔔" /> oben rechts, sobald du die App öffnest.</p>
      </div>

      {devices.length > 0 && (
        <div className="stack tight">
          <div className="label">Geräte mit Push</div>
          <ul className="plain history-list">
            {devices.map((d) => (
              <li key={d.id}>
                <span>
                  {d.label ?? 'Gerät'}
                  {d.endpoint === thisEndpoint && <span className="muted"> · dieses Gerät</span>}
                </span>
                <button className="btn-link small-link" onClick={() => removeDevice(d)} aria-label={`${d.label ?? 'Gerät'} entfernen`}>Entfernen</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="stack tight">
        <div className="label">Worüber möchtest du informiert werden?</div>
        {CATEGORIES.map((c) => (
          <div key={c.id} className="notify-cat">
            <label className="switch-row">
              <span>
                <span className="switch-title"><Glyph e={c.emoji} /> {c.label}</span>
                <span className="muted small">{c.hint}</span>
              </span>
              <input type="checkbox" className="switch" checked={isOn(settings, c.id)} onChange={() => toggle(c.id)} />
            </label>
            {c.time && isOn(settings, c.id) && (
              <label className="notify-time">
                <span>Uhrzeit</span>
                <input type="time" className="date-mini" value={timeOf(settings, c)} onChange={(e) => setTime(c.id, e.target.value)} />
              </label>
            )}
          </div>
        ))}
      </div>

      <div className="stack tight">
        <div className="label">Erinnerungen an diesen Tagen</div>
        <div className="chips">
          {DAYS.map((d, i) => (
            <button key={d} type="button" className={settings.days.includes(i + 1) ? 'chip active' : 'chip'} aria-pressed={settings.days.includes(i + 1)} onClick={() => toggleDay(i + 1)}>{d}</button>
          ))}
        </div>
        {settings.days.length === 0 && <p className="muted small">An keinem Tag – Erinnerungen sind damit aus. Einladungen, Anstupser und Meilensteine kommen weiter.</p>}
      </div>

      <div className="row">
        <label>
          Ruhezeit ab
          <input type="time" value={settings.quiet_from} onChange={(e) => e.target.value && save({ ...settings, quiet_from: e.target.value })} />
        </label>
        <label>
          bis
          <input type="time" value={settings.quiet_to} onChange={(e) => e.target.value && save({ ...settings, quiet_to: e.target.value })} />
        </label>
      </div>
      <p className="muted small">In der Ruhezeit (deutsche Zeit) kommt kein Push – die Mitteilung landet nur unter <Glyph e="🔔" />.</p>

      <div className="stack tight">
        <div className="label">Höchstens so viele Push pro Tag</div>
        <div className="chips">
          {[2, 3, 5, 8, 12].map((n) => (
            <button key={n} type="button" className={settings.daily_limit === n ? 'chip active' : 'chip'} aria-pressed={settings.daily_limit === n} onClick={() => save({ ...settings, daily_limit: n })}>{n}</button>
          ))}
        </div>
      </div>

      {msg && <p className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</p>}
      {saved && !msg && <p className="muted small" role="status">Gespeichert.</p>}
      <div className="stack tight">
        <button className="btn secondary" onClick={test} disabled={busy}>Testmitteilung senden</button>
        {JSON.stringify(settings) !== JSON.stringify(DEFAULT_SETTINGS) && (
          <button className="btn-link small-link" onClick={() => save(DEFAULT_SETTINGS)}>Auf Standard zurücksetzen</button>
        )}
      </div>
    </div>
  );
}
