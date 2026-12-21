import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../../lib/habits';

// Konzentrische Ringe als eigenes SVG (keine Bibliothek). Über 100 % läuft
// eine zweite Runde in dunklerem Ton weiter. Die Füllung animiert per CSS
// vom letzten Stand zum aktuellen; bei "Bewegung reduzieren" sofort.

export type Tone = 1 | 2 | 3 | 4 | 'chip';

export interface RingSpec {
  progress: number;
  tone: Tone;
  /** Ring wurde gerade geschlossen → kurzer Glanz am Ringende */
  glint?: boolean;
  /** nicht geplant / einrichten: nur die Spur */
  muted?: boolean;
}

interface Props {
  rings: RingSpec[];
  size: number;
  stroke: number;
  gap?: number;
  /** Startwerte der Animation (letzter gespeicherter Stand) */
  from?: number[];
  className?: string;
}

const toneClass = (t: Tone) => (t === 'chip' ? 'tone-chip' : `tone-${t}`);

export default function RingGraphic({ rings, size, stroke, gap = 3, from, className }: Props) {
  const target = rings.map((r) => (r.muted ? 0 : Math.max(0, r.progress)));
  const [shown, setShown] = useState<number[]>(() => (from && !prefersReducedMotion() ? target.map((_, i) => from[i] ?? 0) : target));
  const key = target.map((t) => t.toFixed(4)).join('|');

  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(target);
      return;
    }
    // zwei Frames: erst den Startwert zeichnen, dann zum Ziel animieren
    let id2 = 0;
    const id = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => setShown(target));
    });
    return () => {
      cancelAnimationFrame(id);
      cancelAnimationFrame(id2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const c = size / 2;
  return (
    <svg className={`ring-svg${className ? ` ${className}` : ''}`} viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true" focusable="false">
      <g transform={`rotate(-90 ${c} ${c})`}>
        {rings.map((ring, i) => {
          const r = c - stroke / 2 - i * (stroke + gap);
          if (r <= stroke / 2) return null;
          const circ = 2 * Math.PI * r;
          const p = shown[i] ?? 0;
          const first = Math.min(p, 1);
          const second = Math.min(Math.max(p - 1, 0), 1);
          const endP = second > 0 ? second : first;
          const angle = 2 * Math.PI * endP;
          const tc = toneClass(ring.tone);
          return (
            <g key={i} className={tc}>
              <circle className="ring-track" cx={c} cy={c} r={r} strokeWidth={stroke} />
              <circle
                className="ring-arc"
                cx={c}
                cy={c}
                r={r}
                strokeWidth={stroke}
                strokeDasharray={circ}
                strokeDashoffset={circ * (1 - first)}
                style={{ opacity: first > 0.001 ? 1 : 0 }}
              />
              {second > 0.001 && (
                <circle className="ring-arc ring-lap" cx={c} cy={c} r={r} strokeWidth={stroke} strokeDasharray={circ} strokeDashoffset={circ * (1 - second)} />
              )}
              {ring.glint && first >= 1 && (
                <circle className="ring-glint" cx={c + r * Math.cos(angle)} cy={c + r * Math.sin(angle)} r={stroke * 0.42} />
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
