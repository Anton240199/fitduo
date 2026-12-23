import { useEffect, useRef, useState } from 'react';
import Sheet from '../Sheet';
import { Glyph } from '../Icon';
import { EQUIPMENT_LABELS, MUSCLE_LABELS, findCatalog } from '../../lib/exerciseCatalog';
import { FLOOR, cycleT, demoFor, frameOf, shapesAt, type Demo } from '../../lib/exerciseDemo';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Animierte Strichfigur einer Übung. Pausierbar; bei „Bewegung reduzieren“ startet sie angehalten. */
export function ExerciseAnimation({ demo, name }: { demo: Demo; name: string }) {
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [t, setT] = useState(0);
  const start = useRef<number | null>(null);
  const offset = useRef(0);
  const total = demo.ms ?? 3200;

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    start.current = null;
    const tick = (now: number) => {
      if (start.current === null) start.current = now - offset.current;
      const elapsed = now - start.current;
      offset.current = elapsed;
      setT(cycleT(elapsed, total));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, total]);

  const shapes = shapesAt(demo, t).filter((s) => s.c !== 'floor');
  const [fx, fy, fw, fh] = frameOf(demo);
  return (
    <div className="xd">
      <svg className="xd-svg" viewBox={`${fx} ${fy} ${fw} ${fh}`} role="img" aria-label={`Animation: so geht ${name}`}>
        {demo.floor !== false && <line className="xd-floor" x1={fx + fw * 0.04} y1={FLOOR} x2={fx + fw * 0.96} y2={FLOOR} strokeWidth={fw / 100} />}
        {shapes.map((s, i) =>
          s.t === 'line' ? (
            <line key={i} className={`xd-${s.c}`} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} strokeWidth={s.w} />
          ) : s.t === 'circle' ? (
            <circle key={i} className={`xd-${s.c}`} cx={s.c0[0]} cy={s.c0[1]} r={s.r} />
          ) : (
            <rect key={i} className={`xd-${s.c}`} x={s.x} y={s.y} width={s.w} height={s.h} rx={3} />
          ),
        )}
      </svg>
      <div className="xd-controls">
        <button type="button" className="btn-link small-link" onClick={() => setPlaying((p) => !p)} aria-pressed={!playing}>
          <Glyph e={playing ? '⏸' : '▶'} /> {playing ? 'Anhalten' : 'Abspielen'}
        </button>
        {!playing && (
          <div className="segmented xd-steps" role="group" aria-label="Stellung zeigen">
            <button type="button" aria-pressed={t < 0.5} className={t < 0.5 ? 'active' : ''} onClick={() => { setT(0); offset.current = 0; }}>Start</button>
            <button type="button" aria-pressed={t >= 0.5} className={t >= 0.5 ? 'active' : ''} onClick={() => { setT(1); offset.current = total * 0.54; }}>Ende</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Hat diese Übung eine Skizze? (Name wie im Plan, auch Aliasse) */
export const hasDemo = (name: string) => !!demoFor(findCatalog(name)?.id);

/** Fenster „So geht’s“ mit Animation, Muskeln und drei Tipps. */
export default function ExerciseDemoSheet({ name, onClose }: { name: string; onClose: () => void }) {
  const meta = findCatalog(name);
  const demo = demoFor(meta?.id);
  return (
    <Sheet title={meta?.name ?? name} onClose={onClose}>
      {demo && meta ? (
        <>
          <ExerciseAnimation demo={demo} name={meta.name} />
          <p className="muted small xd-meta">
            {meta.primary.map((m) => MUSCLE_LABELS[m]).join(', ')}
            {meta.secondary.length ? ` · auch ${meta.secondary.map((m) => MUSCLE_LABELS[m]).join(', ')}` : ''}
            {' · '}
            {EQUIPMENT_LABELS[meta.equipment]}
          </p>
          <ol className="steps xd-tips">
            {demo.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ol>
          <p className="muted small">Skizze zur Orientierung. Bei Schmerzen abbrechen und im Zweifel eine Trainerin oder einen Trainer fragen.</p>
        </>
      ) : (
        <p className="muted">Für diese Übung gibt es noch keine Skizze.</p>
      )}
    </Sheet>
  );
}
