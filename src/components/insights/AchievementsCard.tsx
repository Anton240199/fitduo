import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { fetchAll } from '../../lib/fetchAll';
import { berlinToday, formatDateB } from '../../lib/habits';
import { berlinDateOf, type WorkoutLike } from '../../lib/strength';
import { isRun, runKm, type RunLike } from '../../lib/running';
import { computeProgress, prWorkoutDates, XP, type Achievement } from '../../lib/achievements';
import { formatNumber } from '../../lib/format';
import { burst } from '../../lib/confetti';
import Sheet from '../Sheet';
import { Glyph, type IconName, Icon } from '../Icon';

const SEEN = 'erfolge-gesehen';
const ICON: Record<string, IconName> = {
  'workout-1': 'dumbbell', 'workout-10': 'dumbbell', 'workout-50': 'dumbbell', 'workout-100': 'dumbbell',
  'run-1': 'run', 'run-10k': 'flag', 'km-100': 'flag', 'pr-1': 'trophy', 'pr-10': 'trophy', 'week-3': 'bolt', 'streak-4': 'flame',
};

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN);
    return raw === null ? null : new Set(JSON.parse(raw) as string[]);
  } catch {
    return null;
  }
}

/** Level, XP und Erfolge aus Workouts und Läufen */
export default function AchievementsCard({ userId }: { userId: string }) {
  const [data, setData] = useState<{ workouts: WorkoutLike[]; runs: RunLike[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [info, setInfo] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      supabase.from('workouts').select('id, started_at, finished_at, sets(exercise_name, weight, reps, is_warmup)').eq('user_id', userId).not('finished_at', 'is', null).order('started_at').limit(2000),
      fetchAll<RunLike>((a, b) => supabase.from('activities').select('id, type, activity_date, duration_min, duration_sec, distance_km', { count: 'exact' }).eq('user_id', userId).order('activity_date').order('id').range(a, b)),
    ]).then(([w, a]) => {
      if (!alive) return;
      if (w.error || a.error) return setFailed(true);
      const workouts = ((w.data ?? []) as WorkoutLike[]).map((x) => ({ ...x, sets: (x.sets ?? []).map((s) => ({ ...s, weight: s.weight === null ? null : Number(s.weight) })) }));
      setData({ workouts, runs: (a.data ?? []).filter(isRun) });
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  const p = useMemo(() => {
    if (!data) return null;
    return computeProgress({
      workoutDates: data.workouts.map((w) => berlinDateOf(w.started_at)),
      runs: data.runs.map((r) => ({ date: r.activity_date, km: runKm(r) })),
      prDates: prWorkoutDates(data.workouts, berlinDateOf),
      today: berlinToday(),
    });
  }, [data]);

  // Neu freigeschaltete Erfolge einmal markieren und kurz feiern (beim ersten Mal nur merken)
  useEffect(() => {
    if (!p) return;
    const done = p.achievements.filter((a) => a.done).map((a) => a.id);
    const seen = readSeen();
    if (seen) {
      const neu = done.filter((id) => !seen.has(id));
      if (neu.length) {
        setFresh(new Set(neu));
        const r = ref.current?.getBoundingClientRect();
        if (r) burst(r.left + r.width / 2, r.top + 40, 30);
      }
    }
    try {
      localStorage.setItem(SEEN, JSON.stringify(done));
    } catch {
      /* egal */
    }
  }, [p]);

  if (failed || !p) return null;
  const pct = Math.min(100, ((p.xp - p.levelStart) / Math.max(1, p.nextLevel - p.levelStart)) * 100);
  const sorted = [...p.achievements].sort((a, b) => Number(b.done) - Number(a.done) || (a.done ? (b.date ?? '').localeCompare(a.date ?? '') : b.current / b.goal - a.current / a.goal));
  const doneCount = p.achievements.filter((a) => a.done).length;

  return (
    <section ref={ref} className="card stack ach-card" aria-labelledby="ach-title">
      <div className="card-head">
        <div className="card-title" id="ach-title"><Glyph e="🏅" /> Level &amp; Erfolge</div>
        <button className="btn-link" onClick={() => setInfo(true)}>So zählt’s</button>
      </div>
      <div className="ach-level">
        <div className="ach-badge" aria-hidden="true">{p.level}</div>
        <div className="ach-level-text">
          <strong>Level {p.level}</strong>
          <span className="muted small">{formatNumber(p.xp)} XP · noch {formatNumber(p.nextLevel - p.xp)} bis Level {p.level + 1}</span>
          <div className="ach-bar" role="progressbar" aria-label={`Fortschritt zu Level ${p.level + 1}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
      {p.weekStreak > 0 && (
        <p className="small ach-streak"><Glyph e="🔥" /> {p.weekStreak} {p.weekStreak === 1 ? 'Woche' : 'Wochen'} in Folge mit mindestens zwei Einheiten</p>
      )}
      <p className="muted small">{doneCount} von {p.achievements.length} Erfolgen freigeschaltet</p>
      <ul className="ach-grid">
        {sorted.map((a) => (
          <AchievementTile key={a.id} a={a} fresh={fresh.has(a.id)} />
        ))}
      </ul>
      {info && (
        <Sheet title="So zählen XP und Erfolge" onClose={() => setInfo(false)}>
          <ul className="plain">
            {p.lines.map((l) => (
              <li key={l.label}>
                <span>{l.label} <span className="muted small">({formatNumber(l.count)})</span></span>
                <span className="num">{formatNumber(l.xp)}&nbsp;XP</span>
              </li>
            ))}
          </ul>
          <p className="small">
            Workout {XP.workout} XP · Lauf {XP.run} XP plus {XP.km} XP je km · Workout mit neuem Rekord +{XP.pr} XP · Woche mit mindestens zwei Einheiten +{XP.week} XP.
          </p>
          <p className="muted small">Alles wird aus deinen eingetragenen Workouts und Läufen berechnet. Ruhetage brechen keine Serie – gezählt werden Wochen, nicht einzelne Tage.</p>
        </Sheet>
      )}
    </section>
  );
}

function AchievementTile({ a, fresh }: { a: Achievement; fresh: boolean }) {
  const pct = Math.round((a.current / a.goal) * 100);
  return (
    <li className={`ach-tile${a.done ? ' done' : ''}${fresh ? ' fresh' : ''}`}>
      <span className="ach-icon" aria-hidden="true"><Icon name={ICON[a.id] ?? 'star'} /></span>
      <span className="ach-name">{a.title}</span>
      <span className="ach-meta small">
        {a.done ? (fresh ? 'Neu freigeschaltet!' : a.date ? formatDateB(a.date) : 'geschafft') : `${formatNumber(a.current)} / ${formatNumber(a.goal)}`}
      </span>
      {!a.done && (
        <span className="ach-mini" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </span>
      )}
      <span className="sr-only">{a.text} {a.done ? 'Geschafft.' : `Fortschritt ${pct} Prozent.`}</span>
    </li>
  );
}
