import { useMemo, useState } from 'react';
import { celebrate } from '../../lib/confetti';
import { firstTime } from '../../lib/useTogether';
import { useGlowup } from '../../lib/useGlowup';
import { dayResult, todayText, type Task } from '../../lib/glowup';
import { Ring, TaskList } from './parts';
import { Glyph } from '../Icon';

/** Glow-up-Fortschritt auf „Heute“: Ring, heutige Aufgaben, Abhaken */
export default function GlowupWidget({ userId, onOpen }: { userId: string; onOpen: () => void }) {
  const g = useGlowup(userId);
  const { data, tl, today } = g;
  const p = data.current;
  const [pop, setPop] = useState<string | null>(null);
  const r = useMemo(() => dayResult(data.tasks, today, data.done), [data.tasks, today, data.done]);

  // Ohne Migration 010 oder beim Laden nichts anzeigen (kein leerer Platzhalter)
  if (g.status === 'missing' || g.status === 'loading') return null;
  if (g.status === 'error') return <div className="card"><p className="error small">{g.error}</p></div>;

  if (!p || !tl)
    return (
      <div className="card stack">
        <div className="card-title"><Glyph e="✨" /> Glow-up</div>
        <p className="muted small">Ein Programm über 14, 30 oder 90 Tage – mit deinen Gewohnheiten und Routinen.</p>
        <button className="btn secondary" onClick={onOpen}>Programm ansehen</button>
      </div>
    );

  async function toggle(t: Task) {
    const ok = await g.toggle(t, today);
    if (ok) {
      setPop(t.id);
      window.setTimeout(() => setPop(null), 500);
      if (p && !r.ok && r.total && (r.done + 1) / r.total >= 0.8 && firstTime(`glowup-tag:${p.id}:${today}`)) celebrate();
    }
  }

  return (
    <div className="card stack">
      <div className="card-head">
        <div className="card-title"><Glyph e={p.emoji} /> {p.title}</div>
        <button className="btn-link" onClick={onOpen}>Mehr</button>
      </div>
      <div className="glow-today">
        <Ring done={r.done} total={r.total} icon={tl.state === 'pausiert' ? '⏸' : tl.state === 'geplant' ? '⏳' : tl.state === 'vorbei' ? '🎉' : undefined} />
        <div>
          <div className="card-title">
            {tl.state === 'laeuft' ? `Tag ${tl.dayNo ?? tl.elapsed} von ${p.length_days}` : tl.state === 'pausiert' ? 'Pausiert' : tl.state === 'geplant' ? 'Startet bald' : 'Geschafft'}
          </div>
          <div className="muted small">{todayText(r, tl.state)}</div>
        </div>
      </div>
      {tl.state === 'laeuft' && <TaskList tasks={data.tasks} day={today} done={data.done} pop={pop} onToggle={toggle} />}
      {g.error && <p className="error small" role="alert">{g.error}</p>}
    </div>
  );
}
