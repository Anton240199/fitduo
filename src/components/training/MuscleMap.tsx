import type { Muscle } from '../../lib/exerciseCatalog';
import { MUSCLE_LABELS } from '../../lib/exerciseCatalog';
import { LEVEL_TEXT, muscleLevel, type MuscleSets } from '../../lib/strength';
import { formatNumber } from '../../lib/format';

// Stilisierte Figur (eigene SVG, keine Fremdgrafik). Jede Fläche = eine Muskelgruppe.
// Farbe nur über CSS-Klassen (lvl-0 … lvl-4), keine festen Farben.

type Shape = { m: Muscle; d: string };

const FRONT: Shape[] = [
  { m: 'schultern', d: 'M38 58 q-14 2 -16 18 l10 4 q4 -12 14 -14 z M102 58 q14 2 16 18 l-10 4 q-4 -12 -14 -14 z' },
  { m: 'brust', d: 'M48 62 h21 v22 q-12 4 -23 -2 q-2 -12 2 -20 z M71 62 h21 q4 8 2 20 q-11 6 -23 2 z' },
  { m: 'bizeps', d: 'M22 82 l10 4 l-3 26 l-10 -2 z M118 82 l-10 4 l3 26 l10 -2 z' },
  { m: 'unterarme', d: 'M18 114 l10 2 l-4 30 l-9 -2 z M122 114 l-10 2 l4 30 l9 -2 z' },
  { m: 'bauch', d: 'M50 88 q20 6 40 0 l-2 40 q-18 6 -36 0 z' },
  { m: 'quadrizeps', d: 'M50 134 q9 4 18 2 l-2 52 h-14 q-4 -26 -2 -54 z M90 134 q-9 4 -18 2 l2 52 h14 q4 -26 2 -54 z' },
  { m: 'waden', d: 'M53 196 h12 l-1 40 h-9 z M87 196 h-12 l1 40 h9 z' },
];

const BACK: Shape[] = [
  { m: 'schultern', d: 'M38 58 q-14 2 -16 18 l10 4 q4 -12 14 -14 z M102 58 q14 2 16 18 l-10 4 q-4 -12 -14 -14 z' },
  { m: 'oberer_ruecken', d: 'M50 56 h40 l4 18 q-24 8 -48 0 z' },
  { m: 'latissimus', d: 'M46 76 q24 8 48 0 l-6 30 q-18 6 -36 0 z' },
  { m: 'unterer_ruecken', d: 'M53 108 q17 5 34 0 l-1 20 q-16 4 -32 0 z' },
  { m: 'trizeps', d: 'M22 82 l10 4 l-3 26 l-10 -2 z M118 82 l-10 4 l3 26 l10 -2 z' },
  { m: 'unterarme', d: 'M18 114 l10 2 l-4 30 l-9 -2 z M122 114 l-10 2 l4 30 l9 -2 z' },
  { m: 'gesaess', d: 'M50 130 q10 -2 19 2 v22 q-10 4 -20 -2 z M90 130 q-10 -2 -19 2 v22 q10 4 20 -2 z' },
  { m: 'beinbeuger', d: 'M50 156 q9 4 18 2 l-2 30 h-14 z M90 156 q-9 4 -18 2 l2 30 h14 z' },
  { m: 'waden', d: 'M53 192 h12 l-1 44 h-9 z M87 192 h-12 l1 44 h9 z' },
];

const OUTLINE =
  'M56 40 h28 v10 l20 6 q18 4 18 24 l6 70 h-12 l-8 -56 l-6 2 v40 l2 6 q2 30 -4 70 v50 h-14 l-2 -50 l-6 -40 h-2 l-6 40 l-2 50 h-14 v-50 q-6 -40 -4 -70 l2 -6 v-40 l-6 -2 l-8 56 h-12 l6 -70 q0 -20 18 -24 l20 -6 z';

function Figure({ shapes, sets, label, scale, onSelect }: { shapes: Shape[]; sets: MuscleSets; label: string; scale: number; onSelect?: (m: Muscle) => void }) {
  return (
    <figure className="muscle-fig">
      <svg viewBox="0 0 140 250" role="img" aria-label={`Muskelkarte ${label}`}>
        <circle cx="70" cy="23" r="14" className="mm-outline" />
        <path d={OUTLINE} className="mm-outline" />
        {shapes.map((s, i) => {
          const lvl = muscleLevel(sets[s.m] * scale);
          return (
            <path key={i} d={s.d} className={`mm lvl-${lvl}${onSelect ? ' mm-hit' : ''}`} onClick={onSelect ? () => onSelect(s.m) : undefined}>
              <title>
                {MUSCLE_LABELS[s.m]}: {formatNumber(sets[s.m])} Sätze ({LEVEL_TEXT[lvl]})
              </title>
            </path>
          );
        })}
      </svg>
      <figcaption className="small muted">{label}</figcaption>
    </figure>
  );
}

/** Heatmap vorne/hinten. scale rechnet den Zeitraum auf eine Woche um. */
export default function MuscleMap({ sets, weeks = 1, onSelect }: { sets: MuscleSets; weeks?: number; onSelect?: (m: Muscle) => void }) {
  const scale = 1 / Math.max(1, weeks);
  return (
    <div className="stack">
      <div className="muscle-map">
        <Figure shapes={FRONT} sets={sets} label="Vorne" scale={scale} onSelect={onSelect} />
        <Figure shapes={BACK} sets={sets} label="Hinten" scale={scale} onSelect={onSelect} />
      </div>
      <div className="mm-legend small muted" aria-hidden="true">
        {LEVEL_TEXT.map((t, i) => (
          <span key={t}>
            <i className={`mm-swatch lvl-${i}`} />
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}
