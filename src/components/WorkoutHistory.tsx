import { useEffect, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import type { Workout, WorkoutSet } from '../lib/types';
import { durationMinutes, formatDate, formatNumber, setLabel, todayISO, weekKey } from '../lib/format';
import { berlinToday } from '../lib/habits';
import { isWorking, tonnage } from '../lib/strength';
import { confirmDialog } from './ConfirmDialog';
import EmptyState from './EmptyState';

/** Krafttraining-Verlauf mit Sätzen (bisherige Fortschritt-Ansicht). */
export default function WorkoutHistory({ userId, onTraining }: { userId: string; onTraining?: () => void }) {
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data, error } = await supabase
      .from('workouts')
      .select('*, sets(*)')
      .eq('user_id', userId)
      .not('finished_at', 'is', null)
      .order('started_at', { ascending: false })
      .limit(100);
    if (error) return setError(errorText(error));
    setWorkouts(data as Workout[]);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function remove(w: Workout) {
    if (!(await confirmDialog(`Workout vom ${formatDate(w.started_at)} löschen?`))) return;
    const { error } = await supabase.from('workouts').delete().eq('id', w.id);
    if (error) return setError(errorText(error));
    setWorkouts((ws) => ws!.filter((x) => x.id !== w.id));
  }

  const weekStart = weekKey(todayISO());
  const monthAgo = Date.now() - 30 * 24 * 3600 * 1000;
  const thisWeek = workouts?.filter((w) => berlinToday(new Date(w.started_at)) >= weekStart).length ?? 0;
  const last30 = workouts?.filter((w) => new Date(w.started_at).getTime() >= monthAgo).length ?? 0;

  return (
    <>
      {workouts?.length !== 0 && <div className="stats">
        <div className="stat">
          <div className="stat-value">{workouts ? thisWeek : '–'}</div>
          <div className="stat-label">Workouts diese Woche</div>
        </div>
        <div className="stat">
          <div className="stat-value">{workouts ? last30 : '–'}</div>
          <div className="stat-label">letzte 30 Tage</div>
        </div>
      </div>}

      {error && <p className="error">{error}</p>}
      {!workouts && !error && <p className="muted">Lädt …</p>}
      {workouts?.length === 0 && (
        <EmptyState emoji="🏋️" title="Noch kein Workout abgeschlossen" action={onTraining ? { label: 'Zum Training', onClick: onTraining } : undefined}>
          Nach deinem ersten Workout findest du hier jede Einheit mit Übungen, Sätzen und Gewichten.
        </EmptyState>
      )}

      {workouts?.map((w) => {
        const sets = [...(w.sets ?? [])].sort((a, b) => a.exercise_position - b.exercise_position || a.set_number - b.set_number);
        // Wie in der Analyse: Aufwärmsätze zählen nicht mit
        const work = sets.filter(isWorking).length;
        const volume = tonnage(sets);
        const mins = durationMinutes(w.started_at, w.finished_at);
        const grouped = sets.reduce<Map<string, WorkoutSet[]>>((m, s) => {
          m.set(s.exercise_name, [...(m.get(s.exercise_name) ?? []), s]);
          return m;
        }, new Map());
        const isOpen = open === w.id;
        return (
          <div className="card" key={w.id}>
            <button className="history-head" onClick={() => setOpen(isOpen ? null : w.id)} aria-expanded={isOpen}>
              <div>
                <div className="card-title">{w.plan_name ?? 'Workout'}</div>
                <div className="muted small">
                  {formatDate(w.started_at)} · {work} {work === 1 ? 'Satz' : 'Sätze'}{mins ? ` · ${mins}\u00a0Min.` : ''}
                  {volume > 0 ? ` · ${formatNumber(Math.round(volume))}\u00a0kg` : ''}
                </div>
              </div>
              <span className="chevron">{isOpen ? '▴' : '▾'}</span>
            </button>
            {isOpen && (
              <div className="stack history-body">
                {[...grouped].map(([name, list]) => (
                  <div key={name}>
                    <div>{name}</div>
                    <div className="muted small">{list.map((s) => setLabel(s.weight === null ? null : Number(s.weight), s.reps) + (isWorking(s) ? '' : ' (Aufwärmen)')).join(' · ')}</div>
                  </div>
                ))}
                <button className="btn small danger" onClick={() => remove(w)}>Workout löschen</button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
