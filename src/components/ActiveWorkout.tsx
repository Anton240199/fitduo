import { useEffect, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import type { Plan, Workout, WorkoutSet } from '../lib/types';
import { formatTime, parseDecimal, setLabel } from '../lib/format';

interface SetState {
  setNumber: number;
  weight: string;
  reps: string;
  savedId: string | null;
  busy: boolean;
}

interface ExerciseState {
  name: string;
  planExerciseId: string | null;
  position: number;
  last: { weight: number | null; reps: number }[]; // Werte vom letzten Mal, nach Satznummer
  sets: SetState[];
}

interface Props {
  userId: string;
  workout: Workout;
  plan: Plan | null;
  onClose: () => void;
}

const numToInput = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

export default function ActiveWorkout({ userId, workout, plan, onClose }: Props) {
  const [exercises, setExercises] = useState<ExerciseState[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    (async () => {
      // 1) Bereits gespeicherte Sätze dieses Workouts (zum Fortsetzen)
      const savedRes = await supabase.from('sets').select('*').eq('workout_id', workout.id).order('set_number');
      if (savedRes.error) return setError(errorText(savedRes.error));
      const saved = savedRes.data as WorkoutSet[];

      // 2) Übungsliste: aus dem Plan, sonst aus den gespeicherten Sätzen
      let base: { name: string; planExerciseId: string | null; position: number; sets: number; reps: number }[];
      if (plan) {
        base = plan.plan_exercises.map((e, i) => ({ name: e.name, planExerciseId: e.id, position: i, sets: e.sets, reps: e.reps }));
      } else {
        const names = [...new Set(saved.sort((a, b) => a.exercise_position - b.exercise_position).map((s) => s.exercise_name))];
        base = names.map((name, i) => ({ name, planExerciseId: null, position: i, sets: 0, reps: 10 }));
      }

      // 3) Werte vom letzten Workout je Übung
      const names = base.map((b) => b.name);
      const lastMap = new Map<string, { weight: number | null; reps: number }[]>();
      if (names.length) {
        const prev = await supabase
          .from('sets')
          .select('exercise_name, set_number, weight, reps, workout_id, created_at')
          .eq('user_id', userId)
          .in('exercise_name', names)
          .neq('workout_id', workout.id)
          .order('created_at', { ascending: false })
          .limit(500);
        if (!prev.error) {
          const lastWorkoutOf = new Map<string, string>();
          for (const s of prev.data as WorkoutSet[]) {
            if (!lastWorkoutOf.has(s.exercise_name)) lastWorkoutOf.set(s.exercise_name, s.workout_id);
          }
          for (const [name, wid] of lastWorkoutOf) {
            const rows = (prev.data as WorkoutSet[])
              .filter((s) => s.exercise_name === name && s.workout_id === wid)
              .sort((a, b) => a.set_number - b.set_number)
              .map((s) => ({ weight: s.weight === null ? null : Number(s.weight), reps: s.reps }));
            lastMap.set(name, rows);
          }
        }
      }

      setExercises(
        base.map((b) => {
          const last = lastMap.get(b.name) ?? [];
          const mine = saved.filter((s) => s.exercise_name === b.name);
          const count = Math.max(b.sets, mine.length ? Math.max(...mine.map((s) => s.set_number)) : 0);
          const sets: SetState[] = [];
          for (let n = 1; n <= count; n++) {
            const s = mine.find((x) => x.set_number === n);
            const ref = last[n - 1] ?? last[last.length - 1];
            sets.push({
              setNumber: n,
              weight: s ? numToInput(s.weight) : numToInput(ref?.weight),
              reps: s ? String(s.reps) : String(ref?.reps ?? b.reps),
              savedId: s?.id ?? null,
              busy: false,
            });
          }
          return { name: b.name, planExerciseId: b.planExerciseId, position: b.position, last, sets };
        }),
      );
    })();
  }, [workout.id, plan, userId]);

  const patchSet = (ei: number, si: number, patch: Partial<SetState>) =>
    setExercises((xs) =>
      xs!.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) })),
    );

  async function toggle(ei: number, si: number) {
    const ex = exercises![ei];
    const set = ex.sets[si];
    setError(null);
    if (set.savedId) {
      patchSet(ei, si, { busy: true });
      const { error } = await supabase.from('sets').delete().eq('id', set.savedId);
      if (error) {
        setError(errorText(error));
        patchSet(ei, si, { busy: false });
      } else patchSet(ei, si, { savedId: null, busy: false });
      return;
    }
    const reps = Number(set.reps);
    const weight = parseDecimal(set.weight);
    if (!Number.isInteger(reps) || reps < 1) return setError('Bitte gültige Wiederholungen eintragen.');
    if (set.weight.trim() && (weight === null || weight < 0)) return setError('Bitte ein gültiges Gewicht eintragen.');

    patchSet(ei, si, { busy: true });
    const { data, error } = await supabase
      .from('sets')
      .insert({
        workout_id: workout.id,
        user_id: userId,
        plan_exercise_id: ex.planExerciseId,
        exercise_name: ex.name,
        exercise_position: ex.position,
        set_number: set.setNumber,
        weight,
        reps,
      })
      .select('id')
      .single();
    if (error) {
      setError(errorText(error));
      patchSet(ei, si, { busy: false });
    } else patchSet(ei, si, { savedId: data.id as string, busy: false });
  }

  function addSet(ei: number) {
    setExercises((xs) =>
      xs!.map((x, i) => {
        if (i !== ei) return x;
        const prev = x.sets[x.sets.length - 1];
        return {
          ...x,
          sets: [
            ...x.sets,
            { setNumber: x.sets.length + 1, weight: prev?.weight ?? '', reps: prev?.reps ?? '10', savedId: null, busy: false },
          ],
        };
      }),
    );
  }

  const doneCount = exercises?.reduce((n, x) => n + x.sets.filter((s) => s.savedId).length, 0) ?? 0;

  async function finish() {
    if (doneCount === 0) {
      if (!confirm('Noch kein Satz abgehakt. Workout verwerfen?')) return;
      return discard(true);
    }
    setFinishing(true);
    const { error } = await supabase.from('workouts').update({ finished_at: new Date().toISOString() }).eq('id', workout.id);
    setFinishing(false);
    if (error) return setError(errorText(error));
    onClose();
  }

  async function discard(skipConfirm = false) {
    if (!skipConfirm && !confirm('Workout abbrechen? Alle Sätze dieses Workouts werden gelöscht.')) return;
    setFinishing(true);
    const { error } = await supabase.from('workouts').delete().eq('id', workout.id);
    setFinishing(false);
    if (error) return setError(errorText(error));
    onClose();
  }

  return (
    <>
      <h1>{workout.plan_name ?? 'Workout'}</h1>
      <p className="muted small">Gestartet um {formatTime(workout.started_at)} · {doneCount} Sätze erledigt</p>
      {error && <p className="error">{error}</p>}
      {!exercises && !error && <p className="muted">Lädt …</p>}

      {exercises?.map((ex, ei) => (
        <div className="card" key={ex.name + ei}>
          <div className="card-title">{ex.name}</div>
          <div className="muted small last">
            {ex.last.length ? `Letztes Mal: ${ex.last.map((l) => setLabel(l.weight, l.reps)).join(' · ')}` : 'Noch keine Werte vom letzten Mal'}
          </div>

          <div className="set-head">
            <span>Satz</span>
            <span>kg</span>
            <span>Wdh.</span>
            <span />
          </div>
          {ex.sets.map((s, si) => {
            const ref = ex.last[si] ?? ex.last[ex.last.length - 1];
            return (
              <div className={s.savedId ? 'set-row done' : 'set-row'} key={si}>
                <span className="set-no">{s.setNumber}</span>
                <input
                  inputMode="decimal"
                  value={s.weight}
                  placeholder={ref?.weight != null ? numToInput(ref.weight) : '–'}
                  disabled={!!s.savedId}
                  onChange={(e) => patchSet(ei, si, { weight: e.target.value })}
                  aria-label={`Gewicht Satz ${s.setNumber}`}
                />
                <input
                  inputMode="numeric"
                  value={s.reps}
                  placeholder={ref ? String(ref.reps) : ''}
                  disabled={!!s.savedId}
                  onChange={(e) => patchSet(ei, si, { reps: e.target.value })}
                  aria-label={`Wiederholungen Satz ${s.setNumber}`}
                />
                <button
                  className="check"
                  disabled={s.busy}
                  onClick={() => toggle(ei, si)}
                  aria-label={s.savedId ? 'Satz zurücknehmen' : 'Satz abhaken'}
                >
                  ✓
                </button>
              </div>
            );
          })}
          <button className="btn-link add-set" onClick={() => addSet(ei)}>+ Satz</button>
        </div>
      ))}

      {exercises && (
        <>
          <button className="btn" disabled={finishing} onClick={finish}>Workout beenden</button>
          <button className="btn danger" disabled={finishing} onClick={() => discard()}>Workout abbrechen</button>
        </>
      )}
    </>
  );
}
