import { useCallback, useEffect, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import type { Plan, Profile, Workout } from '../lib/types';
import PlanEditor from '../components/PlanEditor';
import ActiveWorkout from '../components/ActiveWorkout';
import ExerciseLibrary from '../components/ExerciseLibrary';
import PlanGenerator from '../components/training/PlanGenerator';
import TrainingCalendar from '../components/training/TrainingCalendar';
import TrainingAnalysis from '../components/training/TrainingAnalysis';
import RunSection from '../components/running/RunSection';
import { formatClock } from '../lib/strength';
import { trainingDefaults } from '../lib/setup';

type View =
  | { kind: 'list' }
  | { kind: 'edit'; plan: Plan | null }
  | { kind: 'workout'; workout: Workout }
  | { kind: 'exercises' }
  | { kind: 'generator' };

type Section = 'plaene' | 'laufen' | 'kalender' | 'analyse';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'plaene', label: 'Pläne' },
  { id: 'laufen', label: 'Laufen' },
  { id: 'kalender', label: 'Kalender' },
  { id: 'analyse', label: 'Analyse' },
];

export default function TrainingPage({ userId, profile }: { userId: string; profile?: Profile | null }) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [view, setView] = useState<View>({ kind: 'list' });
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [section, setSection] = useState<Section>(() => {
    try {
      return (localStorage.getItem('training-bereich') as Section) || 'plaene';
    } catch {
      return 'plaene';
    }
  });

  function choose(s: Section) {
    setSection(s);
    try {
      localStorage.setItem('training-bereich', s);
    } catch {
      /* egal */
    }
  }

  const load = useCallback(async () => {
    const [p, a] = await Promise.all([
      supabase.from('plans').select('*, plan_exercises(*)').eq('user_id', userId).order('created_at', { ascending: true }),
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
    const { data, error } = await supabase.from('workouts').insert({ user_id: userId, plan_id: plan.id, plan_name: plan.name }).select().single();
    setStarting(false);
    if (error) return setError(errorText(error));
    setView({ kind: 'workout', workout: data as Workout });
  }

  if (view.kind === 'exercises') {
    return <ExerciseLibrary userId={userId} onClose={() => setView({ kind: 'list' })} />;
  }

  if (view.kind === 'generator') {
    return (
      <PlanGenerator
        userId={userId}
        profile={profile ?? null}
        onClose={(changed) => {
          setView({ kind: 'list' });
          if (changed) {
            choose('plaene');
            load();
          }
        }}
      />
    );
  }

  if (view.kind === 'edit') {
    return (
      <PlanEditor
        userId={userId}
        plan={view.plan}
        defaults={trainingDefaults(profile)}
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
        defaults={trainingDefaults(profile)}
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
      <div className="segmented">
        {SECTIONS.map((s) => (
          <button key={s.id} aria-pressed={section === s.id} className={section === s.id ? 'active' : ''} onClick={() => choose(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}

      {section === 'kalender' && plans && <TrainingCalendar userId={userId} plans={plans} onStart={start} />}
      {section === 'analyse' && <TrainingAnalysis userId={userId} />}
      {section === 'laufen' && <RunSection userId={userId} />}

      {section === 'plaene' && (
        <>
          {!plans && !error && (
            <div className="stack">
              <div className="skel-block" />
            </div>
          )}
          {plans && plans.length === 0 && (
            <div className="card stack empty-state">
              <div className="empty-emoji">🏋️</div>
              <div className="card-title">Noch kein Trainingsplan</div>
              <p className="muted">Lass dir einen Plan vorschlagen oder lege selbst einen an.</p>
              <button className="btn" onClick={() => setView({ kind: 'generator' })}>Plan erstellen lassen</button>
            </div>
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
                    <span className="muted nowrap">
                      {ex.sets} × {ex.rep_min && ex.rep_max && ex.rep_min !== ex.rep_max ? `${ex.rep_min}–${ex.rep_max}` : ex.reps}
                      {ex.rest_seconds ? <span className="small"> · {formatClock(ex.rest_seconds)}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
              <button className="btn" disabled={starting} onClick={() => start(plan)}>Workout starten</button>
            </div>
          ))}
          <button className="btn secondary" onClick={() => setView({ kind: 'edit', plan: null })}>+ Neuer Plan</button>
          {plans && plans.length > 0 && (
            <button className="btn secondary" onClick={() => setView({ kind: 'generator' })}>Plan erstellen lassen</button>
          )}
          <button className="btn secondary" onClick={() => setView({ kind: 'exercises' })}>Meine Übungen</button>
          <p className="muted small">
            Abgeschlossene Workouts landen automatisch als „Krafttraining“ in deinen Aktivitäten. Läufe mit Pace und Rekorden findest du unter „Laufen“, Pilates &amp; Co. trägst du auf „Heute“ ein.
          </p>
        </>
      )}
    </>
  );
}
