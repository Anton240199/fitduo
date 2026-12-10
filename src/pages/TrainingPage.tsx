import { useCallback, useEffect, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import type { Plan, Workout } from '../lib/types';
import PlanEditor from '../components/PlanEditor';
import ActiveWorkout from '../components/ActiveWorkout';
import ExerciseLibrary from '../components/ExerciseLibrary';

type View =
  | { kind: 'list' }
  | { kind: 'edit'; plan: Plan | null }
  | { kind: 'workout'; workout: Workout }
  | { kind: 'exercises' };

export default function TrainingPage({ userId }: { userId: string }) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [view, setView] = useState<View>({ kind: 'list' });
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    const [p, a] = await Promise.all([
      supabase
        .from('plans')
        .select('*, plan_exercises(*)')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
      supabase.from('workouts').select('*').eq('user_id', userId).is('finished_at', null).order('started_at', { ascending: false }).limit(1),
    ]);
    if (p.error) return setError(errorText(p.error));
    const list = (p.data as Plan[]).map((pl) => ({
      ...pl,
      plan_exercises: [...pl.plan_exercises].sort((x, y) => x.position - y.position),
    }));
    setPlans(list);
    const running = a.data?.[0] as Workout | undefined;
    if (running) setView({ kind: 'workout', workout: running });
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function start(plan: Plan) {
    if (plan.plan_exercises.length === 0) return alert('Dieser Plan hat noch keine Übungen.');
    setStarting(true);
    const { data, error } = await supabase
      .from('workouts')
      .insert({ user_id: userId, plan_id: plan.id, plan_name: plan.name })
      .select()
      .single();
    setStarting(false);
    if (error) return setError(errorText(error));
    setView({ kind: 'workout', workout: data as Workout });
  }

  if (view.kind === 'exercises') {
    return <ExerciseLibrary userId={userId} onClose={() => setView({ kind: 'list' })} />;
  }

  if (view.kind === 'edit') {
    return (
      <PlanEditor
        userId={userId}
        plan={view.plan}
        onClose={(changed) => {
          setView({ kind: 'list' });
          if (changed) load();
        }}
      />
    );
  }

  if (view.kind === 'workout') {
    const plan = plans?.find((p) => p.id === view.workout.plan_id) ?? null;
    if (!plans) return <p className="muted">Lädt …</p>;
    return (
      <ActiveWorkout
        userId={userId}
        workout={view.workout}
        plan={plan}
        onClose={() => {
          setView({ kind: 'list' });
          load();
        }}
      />
    );
  }

  return (
    <>
      <h1>Training</h1>
      {error && <p className="error">{error}</p>}
      {!plans && !error && <p className="muted">Lädt …</p>}
      {plans && plans.length === 0 && (
        <div className="card muted">Du hast noch keinen Trainingsplan. Lege deinen ersten Plan an.</div>
      )}
      {plans?.map((plan) => (
        <div className="card stack" key={plan.id}>
          <div className="card-head">
            <div className="card-title">{plan.name}</div>
            <button className="btn-link" onClick={() => setView({ kind: 'edit', plan })}>Bearbeiten</button>
          </div>
          <ul className="plain">
            {plan.plan_exercises.map((ex) => (
              <li key={ex.id}>
                <span>{ex.name}</span>
                <span className="muted">{ex.sets} × {ex.reps}</span>
              </li>
            ))}
          </ul>
          <button className="btn" disabled={starting} onClick={() => start(plan)}>Workout starten</button>
        </div>
      ))}
      <button className="btn secondary" onClick={() => setView({ kind: 'edit', plan: null })}>+ Neuer Plan</button>
      <button className="btn secondary" onClick={() => setView({ kind: 'exercises' })}>Meine Übungen</button>
      <p className="muted small">
        Abgeschlossene Workouts landen automatisch als „Krafttraining“ in deinen Aktivitäten. Pilates, Laufen &amp; Co.
        trägst du auf „Heute“ ein.
      </p>
    </>
  );
}
