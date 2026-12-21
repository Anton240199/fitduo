// Geführte Einrichtung im Vollbild. Jeder Schritt speichert sofort in die
// bestehenden Tabellen; der Fortschritt steht in profiles.setup_state (Migration 013).
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { supabase, errorText } from '../../lib/supabase';
import type { Profile } from '../../lib/types';
import { berlinToday, prefersReducedMotion } from '../../lib/habits';
import { SETUP_STEPS, mergeStatus, parseSetupState, resumeStep, stepIndex, withStatus, type SetupState, type SetupStepId } from '../../lib/setup';
import { StepError, StepSkeleton, type StepProps, type StepResult } from './ui';
import { ErnaehrungStep, ProfilStep, SchritteStep, TrainingStep, WasserStep } from './StepsBasics';
import { GewohnheitenStep, RoutinenStep, SupplementsStep } from './StepsDaily';
import { BenachrichtigungenStep, DashboardStep, PartnerStep, SummaryStep } from './StepsFinish';
import { Glyph } from '../Icon';

interface Props {
  profile: Profile;
  partner: Profile | null;
  userId: string;
  /** Direkt in einen Schritt springen (z. B. aus einem „Einrichten“-Chip) */
  start?: SetupStepId;
  onProfile: (p: Profile) => void;
  /** finished: „Los geht's“ getippt */
  onClose: (finished: boolean) => void;
}

const VIEWS: Record<SetupStepId, (p: StepProps) => ReactElement> = {
  profil: ProfilStep,
  ernaehrung: ErnaehrungStep,
  wasser: WasserStep,
  schritte: SchritteStep,
  training: TrainingStep,
  supplements: SupplementsStep,
  gewohnheiten: GewohnheitenStep,
  routinen: RoutinenStep,
  dashboard: DashboardStep,
  benachrichtigungen: BenachrichtigungenStep,
  partner: PartnerStep,
  zusammenfassung: SummaryStep,
};

type Action = { kind: 'next' } | { kind: 'back' } | { kind: 'skip' } | { kind: 'later' } | { kind: 'goto'; id: SetupStepId };

export default function SetupWizard({ profile, partner, userId, start, onProfile, onClose }: Props) {
  const [state, setState] = useState<SetupState>(() => parseSetupState(profile.setup_state));
  const [step, setStep] = useState<SetupStepId>(() => start ?? resumeStep(parseSetupState(profile.setup_state)));
  const [weight, setWeight] = useState<number | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; action: Action } | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const [done, setDone] = useState(false);
  // Aus der Zusammenfassung zum Ändern gesprungen: Weiter führt zurück dorthin
  const [returnTo, setReturnTo] = useState<SetupStepId | null>(null);
  const saveRef = useRef<(() => Promise<StepResult>) | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const loadWeight = useCallback(async () => {
    setLoadError(null);
    const { data, error } = await supabase
      .from('body_measurements')
      .select('weight')
      .eq('user_id', userId)
      .not('weight', 'is', null)
      .order('measured_on', { ascending: false })
      .limit(1);
    if (error) return setLoadError(errorText(error));
    setWeight(data?.[0]?.weight != null ? Number(data[0].weight) : null);
  }, [userId]);
  useEffect(() => {
    loadWeight();
  }, [loadWeight]);

  // Neuer Schritt: nach oben, Fokus auf die Frage (Screenreader liest sie vor)
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    titleRef.current?.focus({ preventScroll: true });
  }, [step]);

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', userId).select().single();
      if (error) throw error;
      onProfile(data as Profile);
      return data as Profile;
    },
    [userId, onProfile],
  );

  const register = useCallback((fn: () => Promise<StepResult>) => {
    saveRef.current = fn;
  }, []);

  const idx = stepIndex(step);
  const isLast = step === 'zusammenfassung';

  async function run(action: Action) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      let next = state;
      if (action.kind === 'skip') {
        next = withStatus(state, step, state.steps[step] === 'erledigt' ? 'erledigt' : 'uebersprungen');
      } else {
        const result = (await saveRef.current?.()) ?? 'erledigt';
        // Nur „Weiter“ legt auch unvollständig/übersprungen fest; Zurück/Später/Springen merken nur Erledigtes
        if (action.kind === 'next' || result === 'erledigt') next = withStatus(state, step, mergeStatus(state.steps[step], result));
      }
      let target: SetupStepId | null = step;
      if (action.kind === 'next' || action.kind === 'skip') target = returnTo ?? SETUP_STEPS[idx + 1]?.id ?? null;
      if (action.kind === 'back') target = SETUP_STEPS[Math.max(0, idx - 1)].id;
      if (action.kind === 'goto') target = action.id;
      const finishing = isLast && action.kind === 'next';
      if (finishing) next = { ...next, finished: berlinToday() };
      next = { ...next, last: action.kind === 'later' ? step : target ?? step };
      await updateProfile({ setup_state: next, onboarding_done: true });
      setState(next);
      if (finishing) {
        setDone(true);
        window.setTimeout(() => onClose(true), prefersReducedMotion() ? 400 : 1500);
        return;
      }
      if (action.kind === 'later') return onClose(false);
      if (action.kind === 'goto') setReturnTo(step === 'zusammenfassung' ? 'zusammenfassung' : null);
      else if (action.kind !== 'back') setReturnTo(null);
      if (target && target !== step) {
        setDir(stepIndex(target) < idx ? -1 : 1);
        saveRef.current = null;
        setStep(target);
      }
    } catch (e) {
      setError({ text: errorText(e), action });
    } finally {
      setBusy(false);
    }
  }

  const info = SETUP_STEPS[idx];
  const View = VIEWS[step];
  const progress = (idx + 1) / SETUP_STEPS.length;

  if (done)
    return (
      <div className="setup-done" role="status" onClick={() => onClose(true)}>
        <div className="setup-done-check" aria-hidden="true">✓</div>
        <h1>Los geht’s!</h1>
        <p className="muted">Deine Ringe laufen ab jetzt mit deinen Werten.</p>
      </div>
    );

  return (
    <div className="setup-wizard">
      <header className="setup-top">
        <div className="setup-top-row">
          <span className="muted small" aria-live="polite">Schritt {idx + 1} von {SETUP_STEPS.length}</span>
          <button type="button" className="btn-link" disabled={busy} onClick={() => run({ kind: 'later' })}>Später fortsetzen</button>
        </div>
        <div className="setup-bar" role="progressbar" aria-label="Fortschritt der Einrichtung" aria-valuemin={1} aria-valuemax={SETUP_STEPS.length} aria-valuenow={idx + 1}>
          <span style={{ width: `${progress * 100}%` }} />
        </div>
      </header>

      <section className={dir > 0 ? 'setup-body enter-fwd' : 'setup-body enter-back'} key={step} aria-labelledby="setup-title">
        <div className="setup-q">
          <span className="setup-emoji" aria-hidden="true"><Glyph e={info.emoji} /></span>
          <div>
            <p className="setup-kicker">{info.title}</p>
            <h1 id="setup-title" ref={titleRef} tabIndex={-1}>{info.question}</h1>
          </div>
        </div>
        {!isLast && (
          <button type="button" className="btn-link setup-skip" disabled={busy} onClick={() => run({ kind: 'skip' })}>
            Überspringen
          </button>
        )}
        {loadError ? (
          <StepError text={loadError} onRetry={loadWeight} />
        ) : weight === undefined ? (
          <StepSkeleton />
        ) : (
          <View
            profile={profile}
            partner={partner}
            userId={userId}
            state={state}
            updateProfile={updateProfile}
            register={register}
            goTo={(id) => run({ kind: 'goto', id })}
            weight={weight}
            onWeight={setWeight}
          />
        )}
      </section>

      <footer className="setup-foot">
        {error && (
          <div className="setup-error" role="alert">
            <span>{error.text}</span>
            <button type="button" className="btn small secondary" onClick={() => run(error.action)}>Erneut versuchen</button>
          </div>
        )}
        <div className="row">
          {idx > 0 && (
            <button type="button" className="btn secondary" disabled={busy} onClick={() => run({ kind: 'back' })}>Zurück</button>
          )}
          <button type="button" className="btn" disabled={busy || weight === undefined} onClick={() => run({ kind: 'next' })}>
            {busy ? 'Speichert …' : isLast ? 'Los geht’s' : returnTo ? 'Zur Zusammenfassung' : 'Weiter'}
          </button>
        </div>
      </footer>
    </div>
  );
}
