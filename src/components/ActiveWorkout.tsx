import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { fetchAll } from '../lib/fetchAll';
import type { Exercise, Plan, Workout, WorkoutSet } from '../lib/types';
import { formatNumber, formatTime, numToInput, parseDecimal, setLabel } from '../lib/format';
import {
  PR_LABELS,
  addToBests,
  bestsOf,
  formatClock,
  newPRs,
  restLeft,
  stepFor,
  suggestProgression,
  type Bests,
  type PrKind,
  type Suggestion,
} from '../lib/strength';
import { alternatives, exerciseMeta, findCatalog, EQUIPMENT_LABELS, MUSCLE_LABELS } from '../lib/exerciseCatalog';
import { celebrate } from '../lib/confetti';
import Sheet from './Sheet';
import { confirmDialog } from './ConfirmDialog';
import { trainingDefaults, type TrainingDefaults } from '../lib/setup';
import InfoButton from './InfoButton';
import { Glyph } from './Icon';
import ExerciseDemoSheet, { hasDemo } from './training/ExerciseDemo';
import WorkoutSuccess from './training/WorkoutSuccess';
import { totals, type WorkoutTotals } from '../lib/workoutSummary';

interface SetState {
  setNumber: number;
  weight: string;
  reps: string;
  warmup: boolean;
  rpe: number | null;
  savedId: string | null;
  busy: boolean;
}

interface ExerciseState {
  name: string;
  planExerciseId: string | null;
  position: number;
  rest: number;
  repMin: number;
  repMax: number;
  last: { weight: number | null; reps: number }[]; // Arbeitssätze vom letzten Mal
  suggestion: Suggestion;
  sets: SetState[];
}

interface Props {
  userId: string;
  workout: Workout;
  plan: Plan | null;
  onClose: () => void;
  /** Standardwerte aus der Einrichtung */
  defaults?: TrainingDefaults;
}

interface Rest {
  endAt: number;
  total: number;
  label: string;
}

interface PrHit {
  exercise: string;
  label: string;
  kinds: PrKind[];
}

const RPE_CHOICES = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10];
const rpeHint = (r: number) => (r >= 10 ? 'nichts mehr drin' : `≈ ${formatNumber(10 - r)}\u00a0Wdh. Reserve`);

/** Bisherige Sätze einer Übung, nur die Felder für Vorschlag und Bestwerte */
type HistSet = Pick<WorkoutSet, 'workout_id' | 'exercise_name' | 'set_number' | 'weight' | 'reps' | 'rpe' | 'is_warmup'>;

function loadSetHistory(userId: string, names: string[], exceptWorkout: string) {
  return fetchAll<HistSet>((a, b) =>
    supabase
      .from('sets')
      .select('workout_id, exercise_name, set_number, weight, reps, rpe, is_warmup, workouts!inner(finished_at)', { count: 'exact' })
      .eq('user_id', userId)
      .in('exercise_name', names)
      .neq('workout_id', exceptWorkout)
      .not('workouts.finished_at', 'is', null)
      .order('created_at', { ascending: false })
      .order('id')
      .range(a, b),
  );
}

export default function ActiveWorkout({ userId, workout, plan, onClose, defaults = trainingDefaults(null) }: Props) {
  // Standardwerte nur einmal beim Start übernehmen (kein Neuladen bei Profiländerungen)
  const dflt = useRef(defaults);
  const [exercises, setExercises] = useState<ExerciseState[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [bests, setBests] = useState<Map<string, Bests>>(new Map());
  const [custom, setCustom] = useState<Exercise[]>([]);
  const [prs, setPrs] = useState<PrHit[]>([]);
  const [toast, setToast] = useState<PrHit | null>(null);
  const [rpeFor, setRpeFor] = useState<{ ei: number; si: number } | null>(null);
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [demoName, setDemoName] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ minutes: number; finishedAt: string; totals: WorkoutTotals } | null>(null);
  const restKey = `fitduo-rest-${workout.id}`;
  const [rest, setRest] = useState<Rest | null>(() => {
    try {
      const r = JSON.parse(localStorage.getItem(restKey) ?? 'null') as Rest | null;
      return r && r.endAt > Date.now() - 5000 ? r : null;
    } catch {
      return null;
    }
  });

  // ---------- Laden ----------
  useEffect(() => {
    (async () => {
      const savedRes = await supabase.from('sets').select('*').eq('workout_id', workout.id).order('set_number');
      if (savedRes.error) return setError(errorText(savedRes.error));
      const saved = savedRes.data as WorkoutSet[];

      let base: { name: string; planExerciseId: string | null; position: number; sets: number; reps: number; rest: number; repMin: number; repMax: number }[];
      if (plan) {
        base = plan.plan_exercises.map((e, i) => ({
          name: e.name,
          planExerciseId: e.id,
          position: i,
          sets: e.sets,
          reps: e.reps,
          rest: e.rest_seconds ?? 90,
          repMin: e.rep_min ?? e.reps,
          repMax: e.rep_max ?? e.rep_min ?? e.reps,
        }));
        // Im Workout getauschte Übungen (gespeicherte Sätze mit anderem Namen) übernehmen
        for (const b of base) {
          const swapped = saved.find((s) => s.plan_exercise_id === b.planExerciseId && s.exercise_name !== b.name);
          if (swapped) b.name = swapped.exercise_name;
        }
      } else {
        const names = [...new Set([...saved].sort((a, b) => a.exercise_position - b.exercise_position).map((s) => s.exercise_name))];
        base = names.map((name, i) => ({ name, planExerciseId: null, position: i, sets: 0, reps: dflt.current.repMin, rest: dflt.current.rest, repMin: dflt.current.repMin, repMax: dflt.current.repMax }));
      }

      const [hist, own] = await Promise.all([
        base.length
          ? loadSetHistory(userId, base.map((b) => b.name), workout.id)
          : Promise.resolve({ data: [], error: null }),
        supabase.from('exercises').select('*').eq('user_id', userId),
      ]);
      if (hist.error) return setError(errorText(hist.error));
      const ownList = (own.data ?? []) as Exercise[];
      setCustom(ownList);
      const histSets: HistSet[] = hist.data ?? [];

      const bestMap = new Map<string, Bests>();
      const hits: PrHit[] = [];
      const states: ExerciseState[] = base.map((b) => {
        const mine = histSets.filter((s) => s.exercise_name === b.name);
        // Bestwerte: Verlauf + bereits gespeicherte Sätze dieses Workouts.
        // Rekorde der schon gespeicherten Sätze neu ermitteln (z. B. nach Neuladen).
        let best = bestsOf(mine.map((s) => ({ ...s, weight: s.weight === null ? null : Number(s.weight) })));
        const savedMine = saved.filter((x) => x.exercise_name === b.name).sort((x, y) => x.created_at.localeCompare(y.created_at));
        for (const s of savedMine) {
          const like = { ...s, weight: s.weight === null ? null : Number(s.weight) };
          const kinds = newPRs(best, like);
          if (kinds.length) hits.push({ exercise: b.name, label: `Satz ${s.set_number}`, kinds });
          best = addToBests(best, like);
        }
        bestMap.set(b.name, best);

        // Letzte und vorletzte Einheit
        const order = [...new Set(mine.map((s) => s.workout_id))];
        const pick = (wid?: string) =>
          wid
            ? mine
                .filter((s) => s.workout_id === wid && !s.is_warmup)
                .sort((x, y) => x.set_number - y.set_number)
                .map((s) => ({ exercise_name: s.exercise_name, weight: s.weight === null ? null : Number(s.weight), reps: s.reps, rpe: s.rpe ?? null }))
            : [];
        const last = pick(order[0]);
        const before = pick(order[1]);
        const suggestion = suggestProgression({ repMin: b.repMin, repMax: b.repMax, step: stepFor(b.name, ownList, dflt.current.step), last, before });

        const savedHere = saved.filter((s) => s.exercise_name === b.name);
        const count = Math.max(b.sets, savedHere.length ? Math.max(...savedHere.map((s) => s.set_number)) : 0);
        const sets: SetState[] = [];
        for (let n = 1; n <= count; n++) {
          const s = savedHere.find((x) => x.set_number === n);
          const ref = last[n - 1] ?? last[last.length - 1];
          sets.push({
            setNumber: n,
            weight: s ? numToInput(s.weight) : numToInput(ref?.weight),
            reps: s ? String(s.reps) : String(ref?.reps ?? b.reps),
            warmup: s?.is_warmup ?? false,
            rpe: s?.rpe ?? null,
            savedId: s?.id ?? null,
            busy: false,
          });
        }
        return { name: b.name, planExerciseId: b.planExerciseId, position: b.position, rest: b.rest, repMin: b.repMin, repMax: b.repMax, last, suggestion, sets };
      });
      setBests(bestMap);
      setPrs(hits);
      setExercises(states);
    })();
  }, [workout.id, plan, userId]);

  // ---------- Pausentimer ----------
  const [, tick] = useState(0);
  const buzzed = useRef(false);
  useEffect(() => {
    if (!rest) return;
    buzzed.current = restLeft(rest.endAt) === 0;
    const id = window.setInterval(() => {
      tick((n) => n + 1);
      if (!buzzed.current && restLeft(rest.endAt) === 0) {
        buzzed.current = true;
        try {
          navigator.vibrate?.([200, 100, 200]);
        } catch {
          /* nicht unterstützt */
        }
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [rest]);

  const startRest = useCallback(
    (seconds: number, label: string) => {
      const r = { endAt: Date.now() + seconds * 1000, total: seconds, label };
      setRest(r);
      try {
        localStorage.setItem(restKey, JSON.stringify(r));
      } catch {
        /* egal */
      }
    },
    [restKey],
  );
  const stopRest = useCallback(() => {
    setRest(null);
    try {
      localStorage.removeItem(restKey);
    } catch {
      /* egal */
    }
  }, [restKey]);
  const shiftRest = (delta: number) => {
    if (!rest) return;
    const endAt = Math.max(Date.now(), rest.endAt + delta * 1000);
    const r = { ...rest, endAt, total: Math.max(rest.total + delta, 1) };
    setRest(r);
    try {
      localStorage.setItem(restKey, JSON.stringify(r));
    } catch {
      /* egal */
    }
  };

  // ---------- Sätze ----------
  const patchSet = (ei: number, si: number, patch: Partial<SetState>) =>
    setExercises((xs) => xs!.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) })));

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
      } else {
        patchSet(ei, si, { savedId: null, rpe: null, busy: false });
        setPrs((p) => p.filter((x) => !(x.exercise === ex.name && x.label === `Satz ${set.setNumber}`)));
      }
      return;
    }
    const reps = Number(set.reps);
    const weight = parseDecimal(set.weight);
    if (!Number.isInteger(reps) || reps < 1 || reps > 999) return setError('Bitte gültige Wiederholungen eintragen.');
    if (set.weight.trim() && (weight === null || weight < 0 || weight > 9999)) return setError('Bitte ein gültiges Gewicht eintragen.');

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
        is_warmup: set.warmup,
      })
      .select('id')
      .single();
    if (error) {
      setError(errorText(error));
      patchSet(ei, si, { busy: false });
      return;
    }
    // Gespeichert; Gewicht in leere, noch offene Folgesätze übernehmen
    setExercises((xs) =>
      xs!.map((x, i) =>
        i !== ei
          ? x
          : {
              ...x,
              sets: x.sets.map((s, j) =>
                j === si ? { ...s, savedId: data.id as string, busy: false } : j > si && !s.savedId && !s.warmup && !set.warmup && !s.weight.trim() ? { ...s, weight: set.weight } : s,
              ),
            },
      ),
    );

    // Rekorde prüfen
    const prev = bests.get(ex.name) ?? bestsOf([]);
    const like = { exercise_name: ex.name, weight, reps, is_warmup: set.warmup };
    const kinds = newPRs(prev, like);
    setBests((m) => new Map(m).set(ex.name, addToBests(prev, like)));
    if (kinds.length) {
      const hit = { exercise: ex.name, label: `Satz ${set.setNumber}`, kinds };
      setPrs((p) => [...p, hit]);
      setToast(hit);
      celebrate();
    }

    // Pause starten (nicht nach dem letzten Satz der letzten Übung)
    const isLastOverall = ei === exercises!.length - 1 && si === ex.sets.length - 1;
    if (!isLastOverall) startRest(set.warmup ? Math.min(60, ex.rest) : ex.rest, ex.name);
  }

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  async function saveRpe(value: number | null) {
    if (!rpeFor) return;
    const { ei, si } = rpeFor;
    const set = exercises![ei].sets[si];
    setRpeFor(null);
    if (!set.savedId) return;
    const old = set.rpe;
    patchSet(ei, si, { rpe: value });
    const { error } = await supabase.from('sets').update({ rpe: value }).eq('id', set.savedId);
    if (error) {
      setError(errorText(error));
      patchSet(ei, si, { rpe: old });
    }
  }

  function addSet(ei: number) {
    setExercises((xs) =>
      xs!.map((x, i) => {
        if (i !== ei) return x;
        const prev = x.sets[x.sets.length - 1];
        return {
          ...x,
          sets: [...x.sets, { setNumber: x.sets.length + 1, weight: prev?.weight ?? '', reps: prev?.reps ?? '10', warmup: false, rpe: null, savedId: null, busy: false }],
        };
      }),
    );
  }

  /** Aufwärmsatz vor den ersten Arbeitssatz einfügen (~50 % des Gewichts) */
  function addWarmup(ei: number) {
    setExercises((xs) =>
      xs!.map((x, i) => {
        if (i !== ei || x.sets.some((s) => s.savedId)) return x;
        const w = parseDecimal(x.sets.find((s) => !s.warmup)?.weight ?? '');
        const warm: SetState = {
          setNumber: 1,
          weight: w ? numToInput(Math.max(0, Math.round((w * 0.5) / 2.5) * 2.5)) : '',
          reps: '8',
          warmup: true,
          rpe: null,
          savedId: null,
          busy: false,
        };
        return { ...x, sets: [warm, ...x.sets].map((s, j) => ({ ...s, setNumber: j + 1 })) };
      }),
    );
  }

  function applySuggestion(ei: number) {
    setExercises((xs) =>
      xs!.map((x, i) => {
        if (i !== ei) return x;
        const sg = x.suggestion;
        return {
          ...x,
          sets: x.sets.map((s) => (s.savedId || s.warmup ? s : { ...s, weight: sg.weight === null ? s.weight : numToInput(sg.weight), reps: String(sg.reps) })),
        };
      }),
    );
  }

  function swapExercise(ei: number, name: string) {
    setSwapFor(null);
    setExercises((xs) =>
      xs!.map((x, i) =>
        i !== ei
          ? x
          : {
              ...x,
              name,
              last: [],
              suggestion: suggestProgression({ repMin: x.repMin, repMax: x.repMax, step: stepFor(name, custom, dflt.current.step), last: [] }),
              sets: x.sets.map((s) => ({ ...s, weight: '', reps: String(x.repMin) })),
            },
      ),
    );
    // Bestwerte der neuen Übung nachladen
    loadSetHistory(userId, [name], workout.id).then(({ data }) => {
      setBests((m) => new Map(m).set(name, bestsOf((data ?? []).map((s) => ({ ...s, weight: s.weight === null ? null : Number(s.weight) })))));
    });
  }

  const doneCount = exercises?.reduce((n, x) => n + x.sets.filter((s) => s.savedId).length, 0) ?? 0;

  async function finish() {
    if (doneCount === 0) {
      if (!(await confirmDialog('Noch kein Satz abgehakt. Workout verwerfen?', { confirmLabel: 'Verwerfen', cancelLabel: 'Weiter trainieren' }))) return;
      return discard(true);
    }
    setFinishing(true);
    const end = new Date();
    const { error } = await supabase.from('workouts').update({ finished_at: end.toISOString() }).eq('id', workout.id);
    setFinishing(false);
    if (error) return setError(errorText(error));
    stopRest();
    setSummary({
      minutes: Math.max(1, Math.round((end.getTime() - new Date(workout.started_at).getTime()) / 60000)),
      finishedAt: end.toISOString(),
      totals: totals(
        exercises!.map((x) => ({
          name: x.name,
          sets: x.sets.filter((s) => s.savedId).map((s) => ({ weight: parseDecimal(s.weight), reps: Number(s.reps) || 0, warmup: s.warmup })),
        })),
      ),
    });
  }

  async function discard(skipConfirm = false) {
    if (!skipConfirm && !(await confirmDialog('Alle Sätze dieses Workouts werden gelöscht.', { title: 'Workout abbrechen?', confirmLabel: 'Workout verwerfen', cancelLabel: 'Weiter trainieren' }))) return;
    setFinishing(true);
    const { error } = await supabase.from('workouts').delete().eq('id', workout.id);
    setFinishing(false);
    if (error) return setError(errorText(error));
    stopRest();
    onClose();
  }

  const swapList = useMemo(
    () => (swapFor === null || !exercises ? [] : alternatives(exercises[swapFor].name, { custom }).slice(0, 12)),
    [swapFor, exercises, custom],
  );

  // ---------- Zusammenfassung ----------
  if (summary) {
    return (
      <WorkoutSuccess
        userId={userId}
        workoutId={workout.id}
        planId={workout.plan_id}
        planName={workout.plan_name}
        finishedAt={summary.finishedAt}
        minutes={summary.minutes}
        totals={summary.totals}
        records={prs.map((p) => ({ exercise: p.exercise, label: PR_LABELS[p.kinds[0]] }))}
        onDone={onClose}
      />
    );
  }

  const left = rest ? restLeft(rest.endAt) : 0;

  return (
    <>
      <h1>{workout.plan_name ?? 'Workout'}</h1>
      <p className="muted small">
        Gestartet um {formatTime(workout.started_at)} · {doneCount} Sätze erledigt
        {prs.length > 0 && ` · 🏆 ${prs.length}`}
      </p>
      {exercises && exercises.length > 0 && (() => {
        const total = exercises.reduce((n, x) => n + x.sets.length, 0);
        const cur = exercises.findIndex((x) => x.sets.some((s) => !s.savedId));
        const label = `${cur === -1 ? 'Alle Übungen erledigt' : `Übung ${cur + 1} von ${exercises.length}`} · ${doneCount} von ${total} Sätzen`;
        return (
          <div className="wo-progress">
            <span className="wo-progress-text small">{label}</span>
            <div className="wo-progress-track" role="progressbar" aria-label="Fortschritt im Workout" aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneCount} aria-valuetext={label}>
              <span style={{ transform: `scaleX(${total ? doneCount / total : 0})` }} />
            </div>
          </div>
        );
      })()}
      {error && <p className="error">{error}</p>}
      {!exercises && !error && (
        <div className="stack">
          <div className="skel-block" />
          <div className="skel-block" />
        </div>
      )}

      {exercises?.map((ex, ei) => {
        const anySaved = ex.sets.some((s) => s.savedId);
        const sg = ex.suggestion;
        const meta = findCatalog(ex.name);
        return (
          <div className="card" key={ex.planExerciseId ?? ex.name + ei}>
            <div className="card-head">
              <div className="card-title">{ex.name}</div>
              <div className="row xd-head-actions">
                {hasDemo(ex.name) && (
                  <button className="btn-link small-link" onClick={() => setDemoName(ex.name)} aria-label={`So geht’s: ${ex.name}`}>
                    <Glyph e="▶" /> So geht’s
                  </button>
                )}
                {!anySaved && (
                  <button className="btn-link small-link" onClick={() => setSwapFor(ei)} aria-label={`${ex.name} tauschen`}>
                    ⇄ Tauschen
                  </button>
                )}
              </div>
            </div>
            {(() => {
              const mm = exerciseMeta(ex.name, custom);
              return mm && mm.primary.length > 0 ? (
                <div className="wo-muscles">
                  {[...mm.primary, ...mm.secondary].slice(0, 4).map((m, i) => (
                    <span key={m} className={`tag${i < mm.primary.length ? ' strong' : ''}`}>{MUSCLE_LABELS[m]}</span>
                  ))}
                </div>
              ) : null;
            })()}
            <div className="muted small last">
              {ex.last.length ? `Letztes Mal: ${ex.last.map((l) => setLabel(l.weight, l.reps)).join(' · ')}` : 'Noch keine Werte vom letzten Mal'}
              {' · '}Ziel {ex.repMin === ex.repMax ? ex.repMin : `${ex.repMin}–${ex.repMax}`}&nbsp;Wdh. · Pause {formatClock(ex.rest)}
            </div>

            <div className={`suggest suggest-${sg.kind}`}>
              <div className="suggest-text">
                <strong>
                  {sg.kind === 'start'
                    ? 'Startgewicht wählen'
                    : `Vorschlag: ${sg.weight === null ? '' : `${formatNumber(sg.weight)}\u00a0kg × `}${sg.reps}\u00a0Wdh.`}
                </strong>
                <span className="small">{sg.reason} <InfoButton topic="overload" /></span>
              </div>
              {sg.kind !== 'start' && ex.sets.some((s) => !s.savedId && !s.warmup) && (
                <button className="btn small secondary" onClick={() => applySuggestion(ei)}>Übernehmen</button>
              )}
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
                <div key={si}>
                  <div className={`set-row${s.savedId ? ' done' : ''}${s.warmup ? ' warm' : ''}`}>
                    <button
                      className="set-no"
                      disabled={!!s.savedId}
                      onClick={() => patchSet(ei, si, { warmup: !s.warmup })}
                      aria-label={s.warmup ? `Satz ${s.setNumber}: Aufwärmsatz, antippen für Arbeitssatz` : `Satz ${s.setNumber}: antippen für Aufwärmsatz`}
                      title="Antippen: Aufwärmsatz ja/nein"
                    >
                      {s.warmup ? 'A' : s.setNumber}
                    </button>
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
                    <button className="check" disabled={s.busy} onClick={() => toggle(ei, si)} aria-label={s.savedId ? 'Satz zurücknehmen' : 'Satz abhaken'}>
                      ✓
                    </button>
                  </div>
                  {s.savedId && !s.warmup && (
                    <button className="rpe-chip" onClick={() => setRpeFor({ ei, si })}>
                      {s.rpe ? `RPE ${formatNumber(s.rpe)} · ${rpeHint(s.rpe)}` : 'Wie schwer? (RPE, optional)'}
                    </button>
                  )}
                </div>
              );
            })}
            <div className="row-between">
              <button className="btn-link add-set" onClick={() => addSet(ei)}>+ Satz</button>
              {!anySaved && !ex.sets.some((s) => s.warmup) && (
                <button className="btn-link" onClick={() => addWarmup(ei)}>+ Aufwärmsatz</button>
              )}
            </div>
            {meta && <div className="muted small">{EQUIPMENT_LABELS[meta.equipment]}</div>}
          </div>
        );
      })}

      {exercises && (
        <>
          <p className="muted small">Tipp: Die Satznummer antippen markiert einen Aufwärmsatz („A“). Aufwärmsätze zählen nicht für Rekorde und Volumen.</p>
          <button className="btn" disabled={finishing} onClick={finish}>Workout beenden</button>
          <button className="btn danger" disabled={finishing} onClick={() => discard()}>Workout abbrechen</button>
        </>
      )}

      {rest && (
        <div className={`rest-bar${left === 0 ? ' over' : ''}`} role="timer" aria-live={left === 0 ? 'assertive' : 'off'}>
          <div className="rest-progress" style={{ transform: `scaleX(${rest.total ? left / rest.total : 0})` }} />
          <svg className="rest-ring" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="16" className="rest-ring-track" />
            <circle cx="20" cy="20" r="16" className="rest-ring-fg" pathLength={100} strokeDasharray="100" strokeDashoffset={100 - (rest.total ? (left / rest.total) * 100 : 0)} />
          </svg>
          <div className="rest-info">
            <span className="small muted">{left === 0 ? 'Pause vorbei – weiter geht’s' : `Pause · ${rest.label}`}</span>
            <span className="rest-time">{formatClock(left)}</span>
          </div>
          <div className="rest-actions">
            {left > 0 && (
              <>
                <button className="icon-btn" onClick={() => shiftRest(-15)} aria-label="15 Sekunden weniger">−15</button>
                <button className="icon-btn" onClick={() => shiftRest(15)} aria-label="15 Sekunden mehr">+15</button>
              </>
            )}
            <button className="icon-btn" onClick={stopRest} aria-label={left === 0 ? 'Schließen' : 'Pause überspringen'}>
              {left === 0 ? '✕' : '⏭'}
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="pr-toast" role="status">
          <strong><Glyph e="🏆" /> Neuer Rekord!</strong>
          <span>
            {toast.exercise}: {PR_LABELS[toast.kinds[0]]}
          </span>
        </div>
      )}

      {rpeFor && (
        <Sheet title="Wie schwer war der Satz?" onClose={() => setRpeFor(null)}>
          <p className="muted small">RPE 10 = keine Wiederholung mehr möglich, RPE 8 = noch etwa 2 drin. Hilft bei den Vorschlägen. <InfoButton topic="rpe" /></p>
          <div className="chips">
            {RPE_CHOICES.map((r) => (
              <button key={r} className={`chip${exercises![rpeFor.ei].sets[rpeFor.si].rpe === r ? ' active' : ''}`} onClick={() => saveRpe(r)}>
                {formatNumber(r)}
              </button>
            ))}
          </div>
          {exercises![rpeFor.ei].sets[rpeFor.si].rpe !== null && (
            <button className="btn secondary" onClick={() => saveRpe(null)}>RPE entfernen</button>
          )}
        </Sheet>
      )}

      {demoName && <ExerciseDemoSheet name={demoName} onClose={() => setDemoName(null)} />}
      {swapFor !== null && exercises && (
        <Sheet title={`Statt ${exercises[swapFor].name}`} onClose={() => setSwapFor(null)}>
          {swapList.length === 0 ? (
            <p className="muted">
              Für diese Übung kennt FitDuo keine Alternativen. Gib bei deinen eigenen Übungen Muskelgruppe und Bewegung an, dann klappt es.
            </p>
          ) : (
            <>
              <p className="muted small">Ähnliche Muskeln und Bewegung. Gilt nur für dieses Workout, dein Plan bleibt gleich.</p>
              <div className="entry-list">
                {swapList.map((a) => (
                  <button key={a.id} className="entry-btn row-between" onClick={() => swapExercise(swapFor, a.name)}>
                    <span>{a.name}</span>
                    <span className="muted small">
                      {EQUIPMENT_LABELS[a.equipment]}
                      {a.location !== 'beide' ? ` · ${a.location === 'studio' ? 'Studio' : 'Zuhause'}` : ''}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
