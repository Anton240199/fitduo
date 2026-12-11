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
import SectionTabs, { useSection } from '../components/SectionTabs';
import Hint from '../components/Hint';
import type { QuickActionId } from '../lib/quickadd';

type View =
  | { kind: 'list' }
  | { kind: 'edit'; plan: Plan | null }
  | { kind: 'workout'; workout: Workout }
  | { kind: 'exercises' }
  | { kind: 'generator' };

type Section = 'plaene' | 'laufen' | 'kalender' | 'analyse';

interface Props {
  userId: string;
  profile?: Profile | null;
  /** Schnelleingabe: „Lauf“ öffnet das Formular */
  intent?: QuickActionId | null;
  onIntentDone?: () => void;
}

export default function TrainingPage({ userId, profile, intent, onIntentDone }: Props) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [view, setView] = useState<View>({ kind: 'list' });
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [section, choose] = useSection<Section>('training', 'plaene');
  const [runIntent, setRunIntent] = useState(false);

  useEffect(() => {
    if (intent !== 'lauf') return;
    choose('laufen');
    setRunIntent(true);
    onIntentDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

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
    if (plan.plan_exercises.length === 0) return setError('Dieser Plan hat noch keine Übungen. Tippe auf „Bearbeiten“, um welche hinzuzufügen.');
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
      <SectionTabs
        label="Bereiche im Training"
        active={section}
        onChange={choose}
        items={[
          { id: 'plaene', label: 'Pläne' },
          { id: 'laufen', label: 'Laufen' },
          { id: 'kalender', label: 'Kalender' },
          { id: 'analyse', label: 'Analyse' },
        ]}
      />
      {error && <p className="error" role="alert">{error}</p>}

      {section === 'kalender' && plans && <TrainingCalendar userId={userId} plans={plans} onStart={start} />}
      {section === 'analyse' && <TrainingAnalysis userId={userId} />}
      {section === 'laufen' && <RunSection userId={userId} startNew={runIntent} key={runIntent ? 'neu' : 'liste'} />}

      {section === 'plaene' && (
        <>
          {!plans && !error && (
            <div className="stack">
              <div className="skel-block" />
            </div>
          )}
          {plans && plans.length === 0 && (
            <div className="card stack empty-state">
              <div className="empty-emoji" aria-hidden="true">🏋️</div>
              <p>Noch kein Trainingsplan – lass dir einen vorschlagen.</p>
              <button className="btn" onClick={() => setView({ kind: 'generator' })}>Plan erstellen lassen</button>
              <button className="btn-link" onClick={() => setView({ kind: 'edit', plan: null })}>Selbst anlegen</button>
            </div>
          )}
          {plans && plans.length > 0 && <Hint id="workout" />}
          {plans?.map((plan) => (
            <section className="card stack" key={plan.id} aria-label={plan.name}>
              <div className="card-head">
                <div className="card-title">{plan.name}</div>
                <button className="btn-link" onClick={() => setView({ kind: 'edit', plan })} aria-label={`${plan.name} bearbeiten`}>Bearbeiten</button>
              </div>
              {plan.plan_exercises.length === 0 ? (
                <p className="muted small">Noch keine Übungen – tippe auf „Bearbeiten“.</p>
              ) : (
                <details className="plan-summary">
                  <summary>
                    {plan.plan_exercises.length} {plan.plan_exercises.length === 1 ? 'Übung' : 'Übungen'}: {plan.plan_exercises.map((e) => e.name).join(', ')}
                  </summary>
                  <ul className="plain">
                    {plan.plan_exercises.map((ex) => (
                      <li key={ex.id}>
                        <span>{ex.name}</span>
                        <span className="muted nowrap num">
                          {ex.sets} × {ex.rep_min && ex.rep_max && ex.rep_min !== ex.rep_max ? `${ex.rep_min}–${ex.rep_max}` : ex.reps}
                          {ex.rest_seconds ? <span className="small"> · {formatClock(ex.rest_seconds)}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <button className="btn" disabled={starting || plan.plan_exercises.length === 0} onClick={() => start(plan)}>
                Workout starten
              </button>
            </section>
          ))}
          {plans && (
            <div className="action-row" aria-label="Weitere Aktionen">
              {plans.length > 0 && <button className="btn secondary small" onClick={() => setView({ kind: 'edit', plan: null })}>+ Neuer Plan</button>}
              {plans.length > 0 && <button className="btn secondary small" onClick={() => setView({ kind: 'generator' })}>Vorschlagen lassen</button>}
              <button className="btn secondary small" onClick={() => setView({ kind: 'exercises' })}>Meine Übungen</button>
            </div>
          )}
          <p className="muted small">Fertige Workouts erscheinen automatisch unter Fortschritt → Verlauf.</p>
        </>
      )}
    </>
  );
}
