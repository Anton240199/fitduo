import { useEffect, useMemo, useRef, useState } from 'react';
import { monthEnd } from '../../lib/together';
import { loadDataset, type Loaded } from '../../lib/useInsights';
import { monthLabel, monthStory, nextMonth, type StoryMode } from '../../lib/story';
import { exportStoryPage } from '../../lib/storyImage';
import type { Profile } from '../../lib/types';
import { Glyph } from '../Icon';

interface Props {
  profile: Profile;
  month: string;
  onClose: () => void;
}

/** Monatsrückblick als wischbare Story (Vollbild) */
export default function StoryViewer({ profile, month, onClose }: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<StoryMode>('persoenlich');
  const [i, setI] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const from = `${month}-01`;
    loadDataset(profile, from, monthEnd(from), monthEnd(`${nextMonth(month)}-01`))
      .then(setLoaded)
      .catch((e: Error) => setError(e.message));
  }, [profile, month]);

  const pages = useMemo(() => (loaded ? monthStory(loaded.ds, month, mode, loaded.names) : []), [loaded, month, mode]);
  const page = pages[Math.min(i, pages.length - 1)];

  useEffect(() => setI(0), [mode]);

  // Hintergrund sperren, Tastatur: Pfeile und Escape
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => Math.min(x + 1, Math.max(0, pages.length - 1)));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, pages.length]);

  const go = (d: number) => setI((x) => Math.max(0, Math.min(pages.length - 1, x + d)));

  function onPointerDown(e: React.PointerEvent) {
    start.current = { x: e.clientX, y: e.clientY };
  }
  function onPointerUp(e: React.PointerEvent) {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
  }

  async function exportImage() {
    if (!page) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await exportStoryPage(page, i, pages.length, monthLabel(month), `fitduo-${month}-${i + 1}-${page.id}.png`);
      if (r === 'gespeichert') setMsg('Bild gespeichert.');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="story" role="dialog" aria-modal="true" aria-label={`Monatsrückblick ${monthLabel(month)}`}>
      <div className="story-top">
        <div className="story-progress" aria-hidden="true">
          {pages.map((p, k) => (
            <span key={p.id} className={k <= i ? 'on' : ''} />
          ))}
        </div>
        <div className="row between">
          <span className="small muted">{monthLabel(month)}{pages.length ? ` · ${i + 1}/${pages.length}` : ''}</span>
          <button ref={closeRef} className="btn-link" onClick={onClose}>Schließen</button>
        </div>
        {loaded?.ds.partner && (
          <div className="segmented small-seg" role="group" aria-label="Ansicht">
            <button className={mode === 'persoenlich' ? 'active' : ''} aria-pressed={mode === 'persoenlich'} onClick={() => setMode('persoenlich')}>Persönlich</button>
            <button className={mode === 'gemeinsam' ? 'active' : ''} aria-pressed={mode === 'gemeinsam'} onClick={() => setMode('gemeinsam')}>Gemeinsam</button>
          </div>
        )}
      </div>

      <div className="story-stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        {!loaded && !error && <div className="skel-block tall" aria-busy="true" />}
        {error && <p className="error">{error}</p>}
        {loaded && !pages.length && (
          <div className="empty-state">
            <div className="empty-emoji" aria-hidden="true"><Glyph e="🌱" /></div>
            <p className="muted">Für {monthLabel(month)} gibt es zu wenig Einträge für einen Rückblick.</p>
          </div>
        )}
        {page && (
          <div className="story-page" key={`${mode}:${page.id}`} aria-live="polite">
            <div className="story-emoji" aria-hidden="true"><Glyph e={page.emoji} /></div>
            <div className="story-title">{page.title}</div>
            <div className="story-big">{page.big}</div>
            {page.sub && <div className="story-sub">{page.sub}</div>}
            {page.lines && page.lines.length > 0 && (
              <ul className="plain story-lines">
                {page.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="story-nav">
        <button className="btn secondary" disabled={i === 0 || !pages.length} onClick={() => go(-1)} aria-label="Vorherige Seite">‹ Zurück</button>
        <button className="btn secondary" disabled={!page || busy} onClick={exportImage}>{busy ? '…' : 'Als Bild'}</button>
        {i < pages.length - 1 ? (
          <button className="btn" onClick={() => go(1)} aria-label="Nächste Seite">Weiter ›</button>
        ) : (
          <button className="btn" onClick={onClose}>Fertig</button>
        )}
      </div>
      {msg && <p className="small muted story-msg" role="status">{msg}</p>}
    </div>
  );
}
