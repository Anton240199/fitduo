import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { formatNumber, setLabel } from '../../lib/format';
import { prefersReducedMotion } from '../../lib/habits';
import { celebrate } from '../../lib/confetti';
import { change, compareText, headline, type WorkoutTotals } from '../../lib/workoutSummary';
import { Glyph } from '../Icon';
import WorkoutFeedback from './WorkoutFeedback';

export interface SuccessRecord {
  exercise: string;
  label: string;
}

interface Props {
  userId: string;
  workoutId: string;
  planId: string | null;
  planName: string | null;
  finishedAt: string;
  minutes: number;
  totals: WorkoutTotals;
  records: SuccessRecord[];
  onDone: () => void;
}

interface Previous {
  date: string;
  minutes: number;
  tonnage: number;
}

/** Zahl läuft kurz hoch (bei „Bewegung reduzieren“ sofort der Endwert) */
function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(() => (prefersReducedMotion() ? target : 0));
  useEffect(() => {
    if (prefersReducedMotion()) return setV(target);
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function Stat({ value, label, unit }: { value: number; label: string; unit?: string }) {
  const shown = useCountUp(value);
  return (
    <div className="ws-stat">
      <span className="ws-value" aria-hidden="true">{formatNumber(shown)}{unit && <small> {unit}</small>}</span>
      <span className="sr-only">{formatNumber(value)}{unit ? ` ${unit}` : ''}</span>
      <span className="ws-label">{label}</span>
    </div>
  );
}

/** Letztes beendetes Training desselben Plans (ohne das gerade beendete) */
async function loadPrevious(userId: string, workoutId: string, planId: string | null, planName: string | null): Promise<Previous | null> {
  if (!planId && !planName) return null;
  let q = supabase.from('workouts').select('id, started_at, finished_at').eq('user_id', userId).neq('id', workoutId).not('finished_at', 'is', null);
  q = planId ? q.eq('plan_id', planId) : q.eq('plan_name', planName as string);
  const { data, error } = await q.order('finished_at', { ascending: false }).limit(1);
  const w = data?.[0] as { id: string; started_at: string; finished_at: string } | undefined;
  if (error || !w) return null;
  const sets = await supabase.from('sets').select('weight, reps, is_warmup').eq('workout_id', w.id);
  if (sets.error) return null;
  const tonnage = (sets.data ?? []).reduce((t, s) => (s.is_warmup ? t : t + (Number(s.weight) || 0) * Number(s.reps)), 0);
  return {
    date: new Date(w.finished_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }),
    minutes: Math.max(1, Math.round((new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 60000)),
    tonnage,
  };
}

/** Erfolgsbildschirm nach dem Training: Kennzahlen, Vergleich, Rekorde, Übungen */
export default function WorkoutSuccess({ userId, workoutId, planId, planName, finishedAt, minutes, totals, records, onDone }: Props) {
  const [prev, setPrev] = useState<Previous | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let alive = true;
    loadPrevious(userId, workoutId, planId, planName).then((p) => alive && setPrev(p)).catch(() => {});
    window.scrollTo(0, 0);
    titleRef.current?.focus({ preventScroll: true });
    const t = window.setTimeout(celebrate, 350);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [userId, workoutId, planId, planName]);

  const vol = prev && totals.tonnage > 0 ? change(totals.tonnage, prev.tonnage) : null;
  const title = headline(records.length, vol);
  const day = new Date(finishedAt).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const minDiff = prev ? minutes - prev.minutes : 0;

  return (
    <section className="ws" aria-labelledby="ws-title">
      <div className="card ws-hero">
        <svg className="ws-badge" viewBox="0 0 64 64" aria-hidden="true">
          <circle className="ws-badge-ring" cx="32" cy="32" r="28" />
          <path className="ws-badge-check" d="M20 33l8 8 16-18" />
        </svg>
        <h1 id="ws-title" ref={titleRef} tabIndex={-1} data-compact="Geschafft">{title}</h1>
        <p className="muted">{planName ?? 'Freies Training'} · {day}</p>
      </div>

      <div className="card ws-stats">
        <Stat value={minutes} label="Minuten" />
        <Stat value={totals.sets} label={totals.sets === 1 ? 'Arbeitssatz' : 'Arbeitssätze'} />
        {totals.tonnage > 0 ? (
          <Stat value={Math.round(totals.tonnage)} unit="kg" label="bewegt" />
        ) : (
          <Stat value={totals.reps} label="Wiederholungen" />
        )}
        <Stat value={records.length} label={records.length === 1 ? 'Rekord' : 'Rekorde'} />
      </div>

      {prev && (
        <div className="card stack ws-compare">
          <div className="card-title"><Glyph e="📊" /> Im Vergleich zum {prev.date}</div>
          <ul className="plain">
            {totals.tonnage > 0 && prev.tonnage > 0 && (
              <li>
                <span>Bewegt</span>
                <span className={`ws-delta${vol !== null && vol > 0 ? ' up' : vol !== null && vol < 0 ? ' down' : ''}`}>
                  {formatNumber(Math.round(prev.tonnage))} → {formatNumber(Math.round(totals.tonnage))}&nbsp;kg
                </span>
              </li>
            )}
            <li>
              <span>Dauer</span>
              <span className="ws-delta">
                {minDiff === 0 ? 'gleich lang' : `${Math.abs(minDiff)}\u00a0Min. ${minDiff > 0 ? 'länger' : 'kürzer'}`}
              </span>
            </li>
          </ul>
          {compareText(vol) && <p className="muted small">{compareText(vol)}</p>}
        </div>
      )}

      {records.length > 0 && (
        <div className="card stack ws-records">
          <div className="card-title"><Glyph e="🏆" /> Neue Rekorde</div>
          <ul className="plain">
            {records.map((r, i) => (
              <li key={i}>
                <span>{r.exercise}</span>
                <span className="record-new">{r.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {totals.lines.length > 0 && (
        <div className="card stack">
          <div className="card-title"><Glyph e="🏋️" /> Deine Übungen</div>
          <ul className="plain ws-lines">
            {totals.lines.map((l) => (
              <li key={l.name}>
                <span className="ws-line-name">{l.name}</span>
                <span className="muted small ws-line-meta">
                  {l.sets}&nbsp;{l.sets === 1 ? 'Satz' : 'Sätze'}
                  {l.best && ` · bester ${setLabel(l.best.weight, l.best.reps)}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <WorkoutFeedback workoutId={workoutId} />

      <p className="muted small">Das Workout steht jetzt auch als „Krafttraining“ in deinen Aktivitäten.</p>
      <button className="btn" onClick={onDone}>Fertig</button>
    </section>
  );
}
