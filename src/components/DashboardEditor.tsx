import { useState } from 'react';
import Sheet from './Sheet';
import { defaultLayout, isDefaultLayout, moveWidget, toggleWidget, widgetInfo, type LayoutItem } from '../lib/dashboard';

interface Props {
  layout: LayoutItem[];
  onSave: (layout: LayoutItem[]) => Promise<string | null>;
  onClose: () => void;
}

/** Widgets ein-/ausblenden und mit Hoch/Runter sortieren */
export default function DashboardEditor({ layout: initial, onSave, onClose }: Props) {
  const [layout, setLayout] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    const err = await onSave(layout);
    setBusy(false);
    if (err) return setError(err);
    onClose();
  }

  return (
    <Sheet title="Dashboard anpassen" onClose={onClose} busy={busy}>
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
      <button className="btn secondary" disabled={busy || isDefaultLayout(layout)} onClick={() => setLayout(defaultLayout())}>Standard wiederherstellen</button>
    </Sheet>
  );
}
