import { useEffect, useMemo, useState } from 'react';
import Sheet from '../Sheet';
import { supabase } from '../../lib/supabase';
import type { Exercise, Workout } from '../../lib/types';
import { MUSCLES, MUSCLE_LABELS, type Muscle } from '../../lib/exerciseCatalog';
import type { WorkoutLike } from '../../lib/strength';
import { formatNumber } from '../../lib/format';
import { RECOVERY_TEXT, daysAgoText, muscleDetails, type MuscleDetail, type RecoveryStatus } from '../../lib/recovery';
import { Glyph } from '../Icon';

const toLike = (w: Workout): WorkoutLike => ({
  ...w,
  sets: (w.sets ?? []).map((s) => ({ ...s, weight: s.weight === null ? null : Number(s.weight) })),
});

/** Workouts der letzten 28 Tage samt Sätzen und eigene Übungen laden */
export function useRecentTraining(userId: string) {
  const [data, setData] = useState<{ workouts: WorkoutLike[]; custom: Exercise[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const since = new Date(Date.now() - 29 * 86400000).toISOString();
    Promise.all([
      supabase.from('workouts').select('*, sets(*)').eq('user_id', userId).not('finished_at', 'is', null).gte('started_at', since).order('started_at', { ascending: false }).limit(60),
      supabase.from('exercises').select('*').eq('user_id', userId),
    ]).then(([w, e]) => {
      if (!alive) return;
      if (w.error) return setFailed(true);
      setData({ workouts: (w.data as Workout[]).map(toLike), custom: (e.data ?? []) as Exercise[] });
    });
    return () => {
      alive = false;
    };
  }, [userId]);
  return { data, failed };
}

const trendText = (t: MuscleDetail['trend']) => {
  if (!t.now && !t.before) return null;
  if (!t.before) return 'Neu in den letzten zwei Wochen';
  const diff = t.now - t.before;
  if (Math.abs(diff) < 1) return 'Etwa gleich viel wie in den zwei Wochen davor';
  return `${formatNumber(Math.abs(diff))} ${Math.abs(diff) === 1 ? 'Satz' : 'Sätze'} ${diff > 0 ? 'mehr' : 'weniger'} als in den zwei Wochen davor`;
};

/** Details zu einer Muskelgruppe */
export function MuscleSheet({ d, onClose }: { d: MuscleDetail; onClose: () => void }) {
  const trend = trendText(d.trend);
  return (
    <Sheet title={MUSCLE_LABELS[d.muscle]} onClose={onClose}>
      <div className={`rec-status rec-${d.status}`}>
        <span className="rec-dot" aria-hidden="true" />
        <span>
          <strong>{RECOVERY_TEXT[d.status]}</strong>
          {d.hoursLeft > 0 && <span className="muted small"> · in etwa {d.hoursLeft}&nbsp;Std. wieder bereit</span>}
        </span>
      </div>
      <dl className="kv">
        <dt>Letztes Training</dt>
        <dd>{d.last ? `${daysAgoText(d.last)} · ${formatNumber(d.lastSets)} ${d.lastSets === 1 ? 'Satz' : 'Sätze'}` : 'noch keins'}</dd>
        <dt>Einheiten (28 Tage)</dt>
        <dd>{d.sessions28}</dd>
        <dt>Sätze (28 Tage)</dt>
        <dd>{formatNumber(d.sets28)}</dd>
        {d.tonnage28 > 0 && (
          <>
            <dt>Bewegt als Hauptmuskel</dt>
            <dd>{formatNumber(Math.round(d.tonnage28))}&nbsp;kg</dd>
          </>
        )}
      </dl>
      {trend && <p className="small">{trend}.</p>}
      {d.exercises.length > 0 && (
        <div className="stack">
          <div className="small muted">Übungen</div>
          <div className="tag-row">
            {d.exercises.slice(0, 8).map((n) => (
              <span className="tag" key={n}>{n}</span>
            ))}
          </div>
        </div>
      )}
      <p className="muted small">
        Die Erholung ist eine grobe Schätzung aus Abstand und Umfang deines letzten Trainings (wenig Sätze ≈ 1 Tag, viele ≈ 3 Tage). Hör auf deinen Körper – das ist keine medizinische Aussage.
      </p>
    </Sheet>
  );
}

const ORDER: RecoveryStatus[] = ['frisch', 'laeuft', 'bereit'];

/** Karte „Erholung“: Muskelgruppen nach geschätztem Status, antippen für Details */
export default function RecoveryCard({ userId }: { userId: string }) {
  const { data, failed } = useRecentTraining(userId);
  const details = useMemo(() => (data ? muscleDetails(data.workouts, data.custom) : null), [data]);
  const [open, setOpen] = useState<Muscle | null>(null);
  if (failed || !details || !data?.workouts.length) return null;

  const groups = ORDER.map((st) => ({ st, list: MUSCLES.filter((m) => details[m].status === st && (st !== 'bereit' || details[m].last)) }));
  const untrained = MUSCLES.filter((m) => !details[m].last);
  return (
    <section className="card stack rec-card" aria-labelledby="rec-title">
      <div className="card-head">
        <div className="card-title" id="rec-title"><Glyph e="🌱" /> Erholung</div>
        <span className="badge">Schätzung</span>
      </div>
      {groups.map(({ st, list }) =>
        list.length ? (
          <div key={st} className="rec-group">
            <div className={`rec-status rec-${st} small`}>
              <span className="rec-dot" aria-hidden="true" />
              {RECOVERY_TEXT[st]}
            </div>
            <div className="tag-row">
              {list.map((m) => (
                <button key={m} className="chip rec-chip" onClick={() => setOpen(m)} aria-label={`${MUSCLE_LABELS[m]}: ${RECOVERY_TEXT[st]}, Details`}>
                  {MUSCLE_LABELS[m]}
                </button>
              ))}
            </div>
          </div>
        ) : null,
      )}
      {untrained.length > 0 && <p className="muted small">In den letzten 4 Wochen nicht trainiert: {untrained.map((m) => MUSCLE_LABELS[m]).join(', ')}.</p>}
      {open && <MuscleSheet d={details[open]} onClose={() => setOpen(null)} />}
    </section>
  );
}
