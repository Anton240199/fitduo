import { useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import {
  GOAL_LABELS,
  LEVEL_LABELS,
  MEASURE_FIELDS,
  type FitnessLevel,
  type Goal,
  type MeasureKey,
  type Profile,
} from '../lib/types';
import { numToInput, parseDecimal, todayISO } from '../lib/format';

interface Props {
  profile: Profile;
  onDone: (p: Profile) => void;
}

const STEPS = ['Körper', 'Maße', 'Training', 'Ziel'];

/** Kurzer Einrichtungsablauf nach der Registrierung – speichert den Ist-Stand. */
export default function Onboarding({ profile, onDone }: Props) {
  const [step, setStep] = useState(0);
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState(numToInput(profile.height_cm));
  const [measures, setMeasures] = useState<Record<MeasureKey, string>>({ chest: '', waist: '', hips: '', upper_arm: '', thigh: '' });
  const [level, setLevel] = useState<FitnessLevel | ''>(profile.fitness_level ?? '');
  const [days, setDays] = useState<number | null>(profile.training_days_per_week ?? null);
  const [goal, setGoal] = useState<Goal | ''>(profile.goal ?? '');
  const [targetWeight, setTargetWeight] = useState(numToInput(profile.target_weight));
  const [targetDate, setTargetDate] = useState(profile.target_date ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish(skip: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (!skip) {
        // Ist-Stand als erster Eintrag im Verlauf
        const entry: Record<string, number | string> = {};
        const w = parseDecimal(weight);
        if (w !== null) entry.weight = w;
        for (const f of MEASURE_FIELDS) {
          const v = parseDecimal(measures[f.key]);
          if (v !== null) entry[f.key] = v;
        }
        if (Object.keys(entry).length) {
          const { error } = await supabase
            .from('body_measurements')
            .upsert({ ...entry, user_id: profile.id, measured_on: todayISO() }, { onConflict: 'user_id,measured_on' });
          if (error) throw error;
        }
      }
      const patch = skip
        ? { onboarding_done: true }
        : {
            onboarding_done: true,
            height_cm: parseDecimal(height),
            fitness_level: level || null,
            training_days_per_week: days,
            goal: goal || null,
            target_weight: parseDecimal(targetWeight),
            target_date: targetDate || null,
          };
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', profile.id).select().single();
      if (error) throw error;
      onDone(data as Profile);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const last = step === STEPS.length - 1;

  return (
    <>
      <div className="card-head">
        <p className="muted small">Schritt {step + 1} von {STEPS.length} · {STEPS[step]}</p>
        <button className="btn-link" disabled={busy} onClick={() => finish(true)}>Überspringen</button>
      </div>
      <h1>{step === 0 ? `Willkommen${profile.name ? `, ${profile.name}` : ''}!` : STEPS[step]}</h1>
      <div className="progress-dots">
        {STEPS.map((s, i) => <span key={s} className={i <= step ? 'on' : ''} />)}
      </div>

      {step === 0 && (
        <div className="card stack">
          <p className="muted small">Wir halten deinen Ist-Stand fest, damit du später Vorher und Nachher vergleichen kannst. Alles ist optional.</p>
          <label>
            Aktuelles Gewicht (kg)
            <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="z. B. 72,5" />
          </label>
          <label>
            Größe (cm)
            <input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="z. B. 175" />
          </label>
        </div>
      )}

      {step === 1 && (
        <div className="card stack">
          <p className="muted small">Umfänge in cm. Nur messen, was du magst. Nur du siehst diese Werte.</p>
          <div className="grid-2">
            {MEASURE_FIELDS.map((f) => (
              <label key={f.key}>
                {f.label}
                <input
                  inputMode="decimal"
                  value={measures[f.key]}
                  onChange={(e) => setMeasures((m) => ({ ...m, [f.key]: e.target.value }))}
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card stack">
          <div>
            <div className="label">Fitnesslevel</div>
            <div className="segmented">
              {(Object.keys(LEVEL_LABELS) as FitnessLevel[]).map((l) => (
                <button type="button" key={l} aria-pressed={level === l} className={level === l ? 'active' : ''} onClick={() => setLevel(l)}>
                  {LEVEL_LABELS[l]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="label">Trainingstage pro Woche</div>
            <div className="chips">
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <button type="button" key={d} aria-pressed={days === d} className={days === d ? 'chip active' : 'chip'} onClick={() => setDays(d)}>
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card stack">
          <div>
            <div className="label">Ziel</div>
            <div className="segmented">
              {(Object.keys(GOAL_LABELS) as Goal[]).filter((g) => g !== 'fitness').map((g) => (
                <button type="button" key={g} aria-pressed={goal === g} className={goal === g ? 'active' : ''} onClick={() => setGoal(g)}>
                  {GOAL_LABELS[g]}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            <label>
              Zielgewicht (kg)
              <input inputMode="decimal" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} />
            </label>
            <label>
              Zieldatum
              <input type="date" value={targetDate} min={todayISO()} onChange={(e) => setTargetDate(e.target.value)} />
            </label>
          </div>
        </div>
      )}

      {error && <p className="error">{error}</p>}
      <div className="row">
        {step > 0 && (
          <button className="btn secondary" disabled={busy} onClick={() => setStep(step - 1)}>Zurück</button>
        )}
        <button className="btn" disabled={busy} onClick={() => (last ? finish(false) : setStep(step + 1))}>
          {busy ? 'Speichert …' : last ? 'Fertig' : 'Weiter'}
        </button>
      </div>
    </>
  );
}
