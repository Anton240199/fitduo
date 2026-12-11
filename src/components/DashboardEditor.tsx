import { useState } from 'react';
import Sheet from './Sheet';
import { defaultLayout, isDefaultLayout, moveWidget, toggleWidget, widgetInfo, type LayoutItem } from '../lib/dashboard';
import { DEFAULT_HERO, HERO_CHOICES, RING_INFO, type RingId } from '../lib/rings';

interface Props {
  layout: LayoutItem[];
  hero: RingId[];
  onSave: (layout: LayoutItem[], hero: RingId[]) => Promise<string | null>;
  onClose: () => void;
}

const POSITIONS = ['Außen', 'Mitte', 'Innen'];

/** Große Ringe wählen, Widgets ein-/ausblenden und mit Hoch/Runter sortieren */
export default function DashboardEditor({ layout: initial, hero: initialHero, onSave, onClose }: Props) {
  const [layout, setLayout] = useState(initial);
  const [hero, setHero] = useState<RingId[]>(initialHero);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pick(pos: number, id: RingId) {
    // Tauschen statt doppelt: der bisherige Ring wandert an die frei werdende Stelle
    setHero((h) => {
      const next = [...h];
      const other = next.indexOf(id);
      if (other >= 0) next[other] = next[pos];
      next[pos] = id;
      return next;
    });
  }

  async function save() {
    setBusy(true);
    const err = await onSave(layout, hero);
    setBusy(false);
    if (err) return setError(err);
    onClose();
  }

  const isDefault = isDefaultLayout(layout) && hero.join() === DEFAULT_HERO.join();
  return (
    <Sheet title="Dashboard anpassen" onClose={onClose} busy={busy}>
      <div className="stack">
        <div className="card-title">Große Ringe</div>
        <p className="muted small">Der Ringe-Bereich bleibt immer oben. Wähle, welche drei Ringe groß erscheinen – die übrigen stehen als kleine Ringe darunter.</p>
        {POSITIONS.map((label, pos) => (
          <label key={label} className="field hero-pick">
            <span>{label}</span>
            <select value={hero[pos]} onChange={(e) => pick(pos, e.target.value as RingId)}>
              {HERO_CHOICES.map((id) => (
                <option key={id} value={id}>{RING_INFO[id].emoji} {RING_INFO[id].label}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="card-title">Darunter</div>
      <ul className="dash-list">
        {layout.map((item, i) => {
          const w = widgetInfo(item.id);
          return (
            <li key={item.id} className={item.visible ? '' : 'hidden-widget'}>
              <label className="switch-row dash-switch">
                <span><span className="switch-title">{w.emoji} {w.title}</span></span>
                <input type="checkbox" className="switch" checked={item.visible} onChange={() => setLayout((l) => toggleWidget(l, item.id))} />
              </label>
              <button className="icon-btn" disabled={i === 0} onClick={() => setLayout((l) => moveWidget(l, item.id, -1))} aria-label={`${w.title} nach oben`}>↑</button>
              <button className="icon-btn" disabled={i === layout.length - 1} onClick={() => setLayout((l) => moveWidget(l, item.id, 1))} aria-label={`${w.title} nach unten`}>↓</button>
            </li>
          );
        })}
      </ul>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Speichern'}</button>
      <button
        className="btn secondary"
        disabled={busy || isDefault}
        onClick={() => {
          setLayout(defaultLayout());
          setHero(DEFAULT_HERO);
        }}
      >
        Standard wiederherstellen
      </button>
    </Sheet>
  );
}
