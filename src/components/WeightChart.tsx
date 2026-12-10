import { formatNumber, formatShortDate, fromISODate } from '../lib/format';

interface Point {
  date: string; // YYYY-MM-DD
  value: number;
}

interface Props {
  points: Point[];
  target?: number | null;
}

const W = 340;
const H = 180;
const PAD = { top: 14, right: 12, bottom: 24, left: 36 };

/** Schlichtes Liniendiagramm für das Gewicht (SVG, ohne Bibliothek). */
export default function WeightChart({ points, target }: Props) {
  if (points.length === 0) return null;

  const xs = points.map((p) => fromISODate(p.date).getTime());
  const values = points.map((p) => p.value);
  if (target) values.push(target);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < 2) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.1;
  min -= pad;
  max += pad;

  const x0 = xs[0];
  const x1 = xs[xs.length - 1];
  const sx = (t: number) => PAD.left + (x1 === x0 ? (W - PAD.left - PAD.right) / 2 : ((t - x0) / (x1 - x0)) * (W - PAD.left - PAD.right));
  const sy = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom);

  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)},${sy(p.value).toFixed(1)}`).join(' ');
  const ticks = [max - pad, (max + min) / 2, min + pad];

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Gewichtsverlauf">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={sy(t)} y2={sy(t)} className="chart-grid" />
          <text x={PAD.left - 6} y={sy(t) + 4} textAnchor="end" className="chart-label">
            {formatNumber(Math.round(t * 10) / 10)}
          </text>
        </g>
      ))}
      {target ? (
        <g>
          <line x1={PAD.left} x2={W - PAD.right} y1={sy(target)} y2={sy(target)} className="chart-target" />
          <text x={W - PAD.right} y={sy(target) - 4} textAnchor="end" className="chart-label accent">Ziel</text>
        </g>
      ) : null}
      <path d={path} className="chart-line" />
      {points.map((p, i) => (
        <circle key={p.date} cx={sx(xs[i])} cy={sy(p.value)} r={points.length > 30 ? 2 : 3.5} className="chart-dot" />
      ))}
      <text x={PAD.left} y={H - 6} className="chart-label">{formatShortDate(points[0].date)}</text>
      {points.length > 1 && (
        <text x={W - PAD.right} y={H - 6} textAnchor="end" className="chart-label">{formatShortDate(points[points.length - 1].date)}</text>
      )}
    </svg>
  );
}
