import { useCallback, useEffect, useRef, useState } from 'react';
import { errorText, supabase } from '../lib/supabase';
import { CATEGORY_EMOJI, timeAgo, type NotifyCategory } from '../lib/notify';
import { ensureServerSchedule } from '../lib/push';
import Sheet from './Sheet';
import { Glyph } from './Icon';

interface Notice {
  id: string;
  category: NotifyCategory;
  title: string;
  body: string | null;
  url: string;
  created_at: string;
  read_at: string | null;
}

/** Emoji am Titelende weglassen, wenn es schon als Symbol davor steht */
function plainTitle(n: Notice): string {
  const e = CATEGORY_EMOJI[n.category];
  return e && n.title.endsWith(e) ? n.title.slice(0, -e.length).trimEnd() : n.title;
}

interface Props {
  /** Öffnet die Stelle aus der Mitteilung (z. B. "?tab=wir&bereich=kalender") */
  onOpen: (url: string) => void;
  onSettings: () => void;
  /** Platz für den Profil-Knopf rechts daneben lassen */
  shifted?: boolean;
}

/** Glocke mit Zähler und Mitteilungsliste. Lädt beim Öffnen der App, bei Rückkehr und bei Push – ohne Polling. */
export default function NotificationBell({ onOpen, onSettings, shifted }: Props) {
  const [items, setItems] = useState<Notice[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [removed, setRemoved] = useState<Notice | null>(null);
  const timer = useRef<number | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('notifications')
      .select('id, category, title, body, url, created_at, read_at')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) {
      // Migration 011 fehlt: Glocke ausblenden statt Fehler zeigen
      if (/notifications|schema cache|does not exist/i.test(error.message)) setMissing(true);
      else setError(errorText(error));
      return;
    }
    setError(null);
    setItems(data as Notice[]);
  }, []);

  useEffect(() => {
    load();
    ensureServerSchedule().catch(() => undefined);
    const onVis = () => document.visibilityState === 'visible' && load();
    const onMsg = (e: MessageEvent) => e.data?.type === 'fitduo-push' && load();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('fitduo-notify-refresh', load);
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('fitduo-notify-refresh', load);
      navigator.serviceWorker?.removeEventListener('message', onMsg);
    };
  }, [load]);

  // Endgültiges Löschen erst nach Ablauf der Rückgängig-Frist
  const commitRemove = useCallback((n: Notice | null) => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    if (n) supabase.from('notifications').delete().eq('id', n.id).then(({ error }) => error && setError(errorText(error)));
  }, []);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  if (missing) return null;
  const visible = (items ?? []).filter((n) => n.id !== removed?.id);
  const unread = visible.filter((n) => !n.read_at).length;

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    const now = new Date().toISOString();
    setItems((xs) => xs?.map((n) => (ids.includes(n.id) ? { ...n, read_at: n.read_at ?? now } : n)) ?? xs);
    const { error } = await supabase.from('notifications').update({ read_at: now }).in('id', ids);
    if (error) setError(errorText(error));
  }

  function openItem(n: Notice) {
    markRead(n.read_at ? [] : [n.id]);
    setOpen(false);
    if (n.url) onOpen(n.url);
  }

  function remove(n: Notice) {
    commitRemove(removed);
    setRemoved(n);
    timer.current = window.setTimeout(() => {
      commitRemove(n);
      setItems((xs) => xs?.filter((x) => x.id !== n.id) ?? xs);
      setRemoved(null);
    }, 6000);
  }

  return (
    <>
      <button className={shifted ? 'bell-btn shifted' : 'bell-btn'} onClick={() => setOpen(true)} aria-label={unread ? `Mitteilungen, ${unread} ungelesen` : 'Mitteilungen'}>
        <span aria-hidden="true"><Glyph e="🔔" /></span>
        {unread > 0 && <span className="bell-count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <Sheet
          title="Mitteilungen"
          onClose={() => setOpen(false)}
        >
          {unread > 0 && (
            <div className="row between">
              <span className="muted small">{unread === 1 ? '1 ungelesen' : ` ungelesen`}</span>
              <button className="btn-link small-link" onClick={() => markRead(visible.filter((n) => !n.read_at).map((n) => n.id))}>Alle als gelesen markieren</button>
            </div>
          )}
          {error && <p className="error">{error}</p>}
          {items === null ? (
            <div className="stack" aria-busy="true"><span className="skeleton-line" /><span className="skeleton-line short" /></div>
          ) : visible.length === 0 ? (
            <div className="stack empty-state">
              <div className="empty-emoji" aria-hidden="true"><Glyph e="🔔" /></div>
              <p>Noch keine Mitteilungen.</p>
              <p className="muted small">Hier landen Erinnerungen, Einladungen, Anstupser und Meilensteine – auch wenn Push auf diesem Gerät aus ist.</p>
            </div>
          ) : (
            <ul className="notice-list">
              {visible.map((n) => (
                <li key={n.id} className={n.read_at ? 'notice' : 'notice unread'}>
                  <button className="notice-main" onClick={() => openItem(n)}>
                    <span className="notice-emoji" aria-hidden="true"><Glyph e={CATEGORY_EMOJI[n.category] ?? '🔔'} /></span>
                    <span className="notice-text">
                      <span className="notice-title">{plainTitle(n)}</span>
                      {n.body && <span className="notice-body">{n.body}</span>}
                      <span className="notice-time">{timeAgo(n.created_at)}{!n.read_at && <span className="sr-only"> · ungelesen</span>}</span>
                    </span>
                  </button>
                  <button className="icon-btn notice-del" onClick={() => remove(n)} aria-label={`Mitteilung „${n.title}“ entfernen`}>×</button>
                </li>
              ))}
            </ul>
          )}
          <button className="btn secondary" onClick={() => { setOpen(false); onSettings(); }}>Einstellungen für Mitteilungen</button>
        </Sheet>
      )}

      {removed && (
        <div className="undo-toast" role="status">
          <span>Mitteilung entfernt.</span>
          <button className="btn-link" onClick={() => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; setRemoved(null); }}>Rückgängig</button>
        </div>
      )}
    </>
  );
}
