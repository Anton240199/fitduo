import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import EmptyState from '../EmptyState';
import { supabase, errorText } from '../../lib/supabase';
import type { Exercise, Workout } from '../../lib/types';
import { MUSCLES, MUSCLE_LABELS } from '../../lib/exerciseCatalog';
import { addDaysB, berlinToday, formatDateB, mondayOf } from '../../lib/habits';
import { formatNumber } from '../../lib/format';
import {
  LEVEL_TEXT,
  berlinDateOf,
  bestsOf,
  exerciseHistory,
  muscleLevel,
  muscleSets,
  weeklyStats,
  type WorkoutLike,
} from '../../lib/strength';
import MuscleMap from './MuscleMap';
import { MuscleSheet } from './Recovery';
import { RECOVERY_TEXT, muscleDetails } from '../../lib/recovery';
import type { Muscle } from '../../lib/exerciseCatalog';
import InfoButton from '../InfoButton';

type Range = 'woche' | 'vier';
type Metric = 'sets' | 'tonnage' | 'workouts';
type Span = 30 | 90 | 182 | 365 | 0;
const SPANS: { k: Span; l: string }[] = [
  { k: 30, l: '30 T' },
  { k: 90, l: '90 T' },
  { k: 182, l: '6 M' },
  { k: 365, l: '1 J' },
  { k: 0, l: 'Alles' },
];

const num = (w: Workout): WorkoutLike => ({
  ...w,
  sets: (w.sets ?? []).map((s) => ({ ...s, weight: s.weight === null ? null : Number(s.weight) })),
});

/** Nächster Punkt zur angetippten Stelle im Diagramm */
function nearest(e: MouseEvent<SVGSVGElement>, n: number, x: (i: number) => number, W: number) {
  const r = e.currentTarget.getBoundingClientRect();
  const px = ((e.clientX - r.left) / r.width) * W;
  let best = 0;
  for (let j = 1; j < n; j++) if (Math.abs(x(j) - px) < Math.abs(x(best) - px)) best = j;
  return best;
}

/** Wert des gewählten (sonst letzten) Punkts mit Veränderung seit dem ersten im Zeitraum */
function ChartReadout({ pts, history, point, kg }: { pts: { date: string; v: number }[]; history: { topWeight: number | null }[]; point: number | null; kg: boolean }) {
  const i = point !== null && point < pts.length ? point : pts.length - 1;
  const diff = Math.round((pts[i].v - pts[0].v) * 10) / 10;
  return (
    <div className="lc-readout" aria-live="polite">
      <span className="lc-big">
        {formatNumber(pts[i].v)}
        <small> {kg ? 'kg' : 'Wdh.'}</small>
      </span>
      <span className="muted small">
        {formatDateB(pts[i].date)}
        {history[i]?.topWeight != null ? ` · schwerster Satz ${formatNumber(history[i].topWeight)}\u00a0kg` : ''}
        {i > 0 ? ` · ${diff >= 0 ? '+' : '−'}${formatNumber(Math.abs(diff))} seit ${formatDateB(pts[0].date, { day: 'numeric', month: 'numeric' })}` : ''}
      </span>
    </div>
  );
}

export default function TrainingAnalysis({ userId, onStart }: { userId: string; onStart?: () => void }) {
  const [workouts, setWorkouts] = useState<WorkoutLike[] | null>(null);
  const [custom, setCustom] = useState<Exercise[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('woche');
  const [metric, setMetric] = useState<Metric>('sets');
  const [exercise, setExercise] = useState<string>('');
  const [span, setSpan] = useState<Span>(90);
  const [point, setPoint] = useState<number | null>(null);
  const [openMuscle, setOpenMuscle] = useState<Muscle | null>(null);

  useEffect(() => {
    const since = new Date(Date.now() - 1000 * 86400 * 3650).toISOString();
    Promise.all([
      supabase
        .from('workouts')
        .select('*, sets(*)')
        .eq('user_id', userId)
        .not('finished_at', 'is', null)
        .gte('started_at', since)
        .order('started_at', { ascending: false })
        .limit(600),
      supabase.from('exercises').select('*').eq('user_id', userId),
    ]).then(([w, e]) => {
      if (w.error) return setError(errorText(w.error));
      setWorkouts((w.data as Workout[]).map(num));
      setCustom((e.data ?? []) as Exercise[]);
    });
  }, [userId]);

  const today = berlinToday();
  const weeks = useMemo(() => (workouts ? weeklyStats(workouts, 8, today) : []), [workouts, today]);

  const muscle = useMemo(() => {
    if (!workouts) return null;
    const from = range === 'woche' ? mondayOf(today) : addDaysB(mondayOf(today), -21);
    const inRange = workouts.filter((w) => berlinDateOf(w.started_at) >= from).flatMap((w) => w.sets ?? []);
    return muscleSets(inRange, custom);
  }, [workouts, range, today, custom]);

  const names = useMemo(() => {
    if (!workouts) return [];
    const count = new Map<string, number>();
    for (const w of workouts) for (const s of w.sets ?? []) if (!s.is_warmup) count.set(s.exercise_name, (count.get(s.exercise_name) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  }, [workouts]);

  const selected = exercise || names[0] || '';
  const allHistory = useMemo(() => (workouts && selected ? exerciseHistory(workouts, selected) : []), [workouts, selected]);
  const history = useMemo(() => (span ? allHistory.filter((h) => h.date >= addDaysB(today, -span)) : allHistory), [allHistory, span, today]);
  const details = useMemo(() => (workouts ? muscleDetails(workouts, custom) : null), [workouts, custom]);
  const best = useMemo(
    () => (workouts && selected ? bestsOf(workouts.flatMap((w) => (w.sets ?? []).filter((s) => s.exercise_name === selected))) : null),
    [workouts, selected],
  );

  if (error) return <p className="error">{error}</p>;
  if (!workouts)
    return (
      <div className="stack">
        <div className="skel-block" />
        <div className="skel-block" />
      </div>
    );
  if (workouts.length === 0)
    return (
      <EmptyState emoji="📊" title="Noch keine Auswertung" action={onStart ? { label: 'Zu den Plänen', onClick: onStart } : undefined}>
        Nach deinem ersten abgeschlossenen Workout siehst du hier Volumen, trainierte Muskeln und wie deine Gewichte steigen.
      </EmptyState>
    );

  const maxWeek = Math.max(1, ...weeks.map((w) => w[metric]));
  const thisWeek = weeks[weeks.length - 1];
  const scale = range === 'woche' ? 1 : 4;

  // Kurve: geschätztes 1RM, sonst schwerstes Gewicht, sonst Wiederholungen
  const pts = history.map((h) => ({ date: h.date, v: h.bestE1rm ?? h.topWeight ?? h.topReps }));
  const unit = history.some((h) => h.bestE1rm !== null) ? 'kg (geschätztes 1RM)' : history.some((h) => h.topWeight) ? 'kg' : 'Wdh.';
  const vMin = Math.min(...pts.map((p) => p.v));
  const vMax = Math.max(...pts.map((p) => p.v));
  const W = 300, H = 120, P = 8;
  const x = (i: number) => (pts.length === 1 ? W / 2 : P + (i * (W - 2 * P)) / (pts.length - 1));
  const y = (v: number) => (vMax === vMin ? H / 2 : H - P - ((v - vMin) * (H - 2 * P)) / (vMax - vMin));
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');

  return (
    <>
      <div className="stats">
        <div className="stat">
          <div className="stat-value">{thisWeek.workouts}</div>
          <div className="stat-label">Workouts diese Woche</div>
        </div>
        <div className="stat">
          <div className="stat-value">{thisWeek.sets}</div>
          <div className="stat-label">Arbeitssätze diese Woche</div>
        </div>
      </div>

      <div className="card stack">
        <div className="card-head">
          <div className="card-title">Letzte 8 Wochen</div>
        </div>
        <div className="segmented">
          {(
            [
              ['sets', 'Sätze'],
              ['tonnage', 'kg bewegt'],
              ['workouts', 'Workouts'],
            ] as [Metric, string][]
          ).map(([k, l]) => (
            <button key={k} aria-pressed={metric === k} className={metric === k ? 'active' : ''} onClick={() => setMetric(k)}>
              {l}
            </button>
          ))}
        </div>
        <div className="bars bars-8" role="img" aria-label={`${metric === 'sets' ? 'Sätze' : metric === 'tonnage' ? 'Kilogramm' : 'Workouts'} pro Woche`}>
          {weeks.map((w, i) => (
            <div className={`bar-col${i === weeks.length - 1 ? ' active' : ''}`} key={w.monday} title={`Woche ab ${formatDateB(w.monday)}: ${formatNumber(Math.round(w[metric]))}`}>
              <span className="bar-value small">{w[metric] ? formatNumber(metric === 'tonnage' ? Math.round(w[metric] / 100) / 10 : w[metric]) : ''}</span>
              <div className="bar-track">
                <div className="bar-fill" style={{ height: `${(w[metric] / maxWeek) * 100}%` }} />
              </div>
              <span className="bar-label">{formatDateB(w.monday, { day: 'numeric', month: 'numeric' })}</span>
            </div>
          ))}
        </div>
        {metric === 'tonnage' && <p className="muted small">Werte in Tonnen (Gewicht × Wiederholungen, ohne Aufwärmsätze).</p>}
      </div>

      <div className="card stack">
        <div className="card-title">Trainierte Muskeln</div>
        <div className="segmented">
          <button aria-pressed={range === 'woche'} className={range === 'woche' ? 'active' : ''} onClick={() => setRange('woche')}>Diese Woche</button>
          <button aria-pressed={range === 'vier'} className={range === 'vier' ? 'active' : ''} onClick={() => setRange('vier')}>Ø 4 Wochen</button>
        </div>
        {muscle && <MuscleMap sets={muscle.sets} weeks={scale} onSelect={setOpenMuscle} />}
        <p className="muted small">Tippe auf einen Muskel für Details und die geschätzte Erholung.</p>
        {muscle && (
          <ul className="plain muscle-list">
            {MUSCLES.map((m) => {
              const perWeek = muscle.sets[m] / scale;
              const lvl = muscleLevel(perWeek);
              return (
                <li key={m}>
                  <button className="muscle-row" onClick={() => setOpenMuscle(m)} aria-label={`${MUSCLE_LABELS[m]}: Details`}>
                    <span>
                      <i className={`mm-swatch lvl-${lvl}`} aria-hidden="true" />
                      {MUSCLE_LABELS[m]}
                    </span>
                    <span className="muted small">
                      {formatNumber(Math.round(perWeek * 10) / 10)} {perWeek === 1 ? 'Satz' : 'Sätze'}
                      {scale > 1 ? '/Woche' : ''} · {LEVEL_TEXT[lvl]}
                      {details && details[m].status !== 'bereit' ? ` · ${RECOVERY_TEXT[details[m].status]}` : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="muted small">
          Hauptmuskel zählt 1 Satz, Nebenmuskel ½. Als grobe Orientierung gelten etwa 10–20 Arbeitssätze pro Muskel und Woche, das ist kein fester Wert.
        </p>
        {muscle && muscle.unknown.length > 0 && (
          <p className="muted small">
            Ohne Muskelzuordnung: {muscle.unknown.join(', ')}. Unter „Meine Übungen“ kannst du die Muskeln festlegen.
          </p>
        )}
      </div>

      <div className="card stack">
        <div className="card-title">Fortschritt pro Übung</div>
        <label>
          Übung
          <select
            value={selected}
            onChange={(e) => {
              setExercise(e.target.value);
              setPoint(null);
            }}
          >
            {names.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="segmented seg-small" role="group" aria-label="Zeitraum">
          {SPANS.map(({ k, l }) => (
            <button
              key={k}
              aria-pressed={span === k}
              className={span === k ? 'active' : ''}
              onClick={() => {
                setSpan(k);
                setPoint(null);
              }}
            >
              {l}
            </button>
          ))}
        </div>
        {pts.length === 0 && <p className="muted small">In diesem Zeitraum keine Sätze für {selected}.</p>}
        {pts.length > 0 && (
          <>
            <ChartReadout pts={pts} history={history} point={point} kg={unit.startsWith('kg')} />
            <svg className="line-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Verlauf ${selected} in ${unit}`} onClick={(e) => setPoint(nearest(e, pts.length, x, W))}>
              <path d={line} className="lc-line" />
              {pts.map((p, i) => (
                <circle key={i} cx={x(i)} cy={y(p.v)} r={point === i ? 6 : 3.5} className={`lc-dot${point === i ? ' on' : ''}`}>
                  <title>
                    {formatDateB(p.date)}: {formatNumber(p.v)}
                  </title>
                </circle>
              ))}
            </svg>
            <div className="row-between small muted">
              <span>{formatDateB(pts[0].date)}</span>
              <span>{unit}</span>
              <span>{formatDateB(pts[pts.length - 1].date)}</span>
            </div>
          </>
        )}
        {best && best.count > 0 && (
          <dl className="kv">
            {best.maxWeight !== null && (
              <>
                <dt>Schwerstes Gewicht</dt>
                <dd>{formatNumber(best.maxWeight)}&nbsp;kg</dd>
              </>
            )}
            {best.maxE1rm !== null && (
              <>
                <dt>Bestes geschätztes 1RM</dt>
                <dd>{formatNumber(best.maxE1rm)}&nbsp;kg</dd>
              </>
            )}
            {best.maxSetVolume !== null && (
              <>
                <dt>Bester Satz (kg × Wdh.)</dt>
                <dd>{formatNumber(best.maxSetVolume)}&nbsp;kg</dd>
              </>
            )}
            <dt>Arbeitssätze gesamt</dt>
            <dd>{best.count}</dd>
          </dl>
        )}
        {openMuscle && details && <MuscleSheet d={details[openMuscle]} onClose={() => setOpenMuscle(null)} />}
        <p className="muted small">Das 1RM ist eine Schätzung (Epley-Formel, bis 12 Wiederholungen), kein getesteter Maximalversuch. <InfoButton topic="einrm" /></p>
      </div>
    </>
  );
}
