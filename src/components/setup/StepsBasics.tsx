// Schritte 1–5: Profil, Ernährung, Trinken, Schritte, Training
import { lazy, Suspense, useMemo, useState } from 'react';
import { supabase, errorText } from '../../lib/supabase';
import { GOAL_LABELS, LEVEL_LABELS, MEASURE_FIELDS, type FitnessLevel, type Goal, type MeasureKey, type Sex, type TrainingPlace } from '../../lib/types';
import { WEEKDAYS, berlinToday } from '../../lib/habits';
import {
  EQUIPMENT,
  PLACE_LABELS,
  REST_CHOICES,
  WEIGHT_STEPS,
  cleanQuick,
  fmt,
  guidelines,
  paceHint,
  patchFrom,
  suggestTraining,
  suggestWeekdays,
} from '../../lib/setup';
import { QUICK_AMOUNTS } from '../../lib/water';
import { GOALS, formatGoal, goalPatch, parseGoal } from '../../lib/goals';
import { resolvePrefs } from '../../lib/prefs';
import { ACTIVE_GOAL_MIN } from '../../lib/rings';
import { ChipPick, Choices, Stepper, SuggestCard, decOf, intOf, toInput, useRegister, type StepProps, type StepResult } from './ui';
import { Glyph } from '../Icon';
const StepsImport = lazy(() => import('../health/StepsImport'));
const PlanGenerator = lazy(() => import('../training/PlanGenerator'));

const GOAL_EMOJI: Record<Goal, string> = { muskelaufbau: '💪', abnehmen: '⚖️', definition: '✨', fitness: '🌿' };
const GOAL_HINT: Record<Goal, string> = {
  muskelaufbau: 'Kraft und Masse aufbauen',
  abnehmen: 'Gewicht reduzieren',
  definition: 'Fett runter, Muskeln halten',
  fitness: 'Fit und gesund bleiben',
};
const LEVEL_HINT: Record<FitnessLevel, string> = { anfaenger: 'Neu oder Wiedereinstieg', fortgeschritten: 'Seit Monaten dabei', profi: 'Seit Jahren regelmäßig' };
const SEX_LABELS: { value: Sex | 'x'; label: string }[] = [
  { value: 'w', label: 'Weiblich' },
  { value: 'm', label: 'Männlich' },
  { value: 'd', label: 'Divers' },
  { value: 'x', label: 'Keine Angabe' },
];

// ---------------------------------------------------------------------
// 1. Profil und Ist-Stand
// ---------------------------------------------------------------------

export function ProfilStep({ profile, userId, updateProfile, register, weight, onWeight }: StepProps) {
  const [name, setName] = useState(profile.name ?? '');
  const [height, setHeight] = useState(toInput(profile.height_cm));
  const [birthYear, setBirthYear] = useState(toInput(profile.birth_year));
  const [sex, setSex] = useState<Sex | 'x' | ''>(profile.sex ?? '');
  const [kg, setKg] = useState(toInput(weight));
  const [showMeasures, setShowMeasures] = useState(false);
  const [measures, setMeasures] = useState<Record<MeasureKey, string>>({ chest: '', waist: '', hips: '', upper_arm: '', thigh: '' });
  const [level, setLevel] = useState<FitnessLevel | ''>(profile.fitness_level ?? '');
  const [goal, setGoal] = useState<Goal | ''>(profile.goal ?? '');
  const [targetWeight, setTargetWeight] = useState(toInput(profile.target_weight));
  const [targetDate, setTargetDate] = useState(profile.target_date ?? '');
  const today = berlinToday();
  const thisYear = Number(today.slice(0, 4));

  const hint = paceHint(decOf(kg), decOf(targetWeight), targetDate || null, goal || null, today);
  const yearBad = birthYear.trim() !== '' && !(intOf(birthYear)! >= 1920 && intOf(birthYear)! <= thisYear - 14);
  const heightBad = height.trim() !== '' && !(decOf(height)! >= 120 && decOf(height)! <= 230);
  const kgBad = kg.trim() !== '' && !(decOf(kg)! >= 30 && decOf(kg)! <= 300);

  useRegister(register, async (): Promise<StepResult> => {
    const patch = patchFrom(profile, {
      name: name.trim() || null,
      height_cm: heightBad ? null : decOf(height),
      birth_year: yearBad ? null : intOf(birthYear),
      sex: sex === 'x' || sex === '' ? null : sex,
      fitness_level: level || null,
      goal: goal || null,
      target_weight: decOf(targetWeight),
      target_date: targetDate || null,
    });
    if (Object.keys(patch).length) await updateProfile(patch);
    const w = kgBad ? null : decOf(kg);
    const entry: Record<string, number> = {};
    if (w !== null && w !== weight) entry.weight = w;
    for (const f of MEASURE_FIELDS) {
      const v = decOf(measures[f.key]);
      if (v !== null) entry[f.key] = v;
    }
    if (Object.keys(entry).length) {
      const { error } = await supabase.from('body_measurements').upsert({ ...entry, user_id: userId, measured_on: today }, { onConflict: 'user_id,measured_on' });
      if (error) throw error;
      if (entry.weight) onWeight(entry.weight);
    }
    const p = { ...profile, ...patch };
    return p.goal && p.height_cm && p.birth_year && (w ?? weight) ? 'erledigt' : 'unvollstaendig';
  });

  return (
    <div className="stack">
      <div className="card stack">
        <label className="setup-field">
          Wie heißt du?
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" placeholder="Vorname" />
        </label>
        <div className="grid-2">
          <label className="setup-field">
            Größe (cm)
            <input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="z. B. 175" aria-invalid={heightBad} />
          </label>
          <label className="setup-field">
            Geburtsjahr
            <input inputMode="numeric" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} placeholder="z. B. 1995" aria-invalid={yearBad} />
          </label>
        </div>
        {(heightBad || yearBad) && <p className="error small">Bitte prüfe {heightBad ? 'die Größe (120–230\u00a0cm)' : ''}{heightBad && yearBad ? ' und ' : ''}{yearBad ? `das Geburtsjahr (1920–${thisYear - 14})` : ''}.</p>}
        <Stepper label="Aktuelles Gewicht" unit="kg" value={kg} onChange={setKg} step={0.5} min={30} max={300} placeholder="72,5" decimal />
        {kgBad && <p className="error small">Bitte ein Gewicht zwischen 30 und 300&nbsp;kg eingeben.</p>}
        <p className="muted small">Wird als Startpunkt in deinem Verlauf gespeichert. Nur du siehst es.</p>
        <ChipPick
          label="Geschlecht (nur für den Kalorien-Richtwert)"
          options={SEX_LABELS}
          selected={sex ? [sex] : []}
          onToggle={(v) => setSex(v)}
        />
        <button type="button" className="btn-link" aria-expanded={showMeasures} onClick={() => setShowMeasures((s) => !s)}>
          {showMeasures ? 'Körpermaße ausblenden' : '+ Körpermaße eintragen (optional)'}
        </button>
        {showMeasures && (
          <div className="grid-2">
            {MEASURE_FIELDS.map((f) => (
              <label key={f.key} className="setup-field">
                {f.label} (cm)
                <input inputMode="decimal" value={measures[f.key]} onChange={(e) => setMeasures((m) => ({ ...m, [f.key]: e.target.value }))} />
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="card stack">
        <Choices
          label="Fitnesslevel"
          options={(Object.keys(LEVEL_LABELS) as FitnessLevel[]).map((l) => ({ value: l, label: LEVEL_LABELS[l], hint: LEVEL_HINT[l] }))}
          value={level}
          onChange={setLevel}
          columns={1}
        />
        <Choices
          label="Dein Ziel"
          options={(Object.keys(GOAL_LABELS) as Goal[]).map((g) => ({ value: g, label: GOAL_LABELS[g], emoji: GOAL_EMOJI[g], hint: GOAL_HINT[g] }))}
          value={goal}
          onChange={setGoal}
        />
        <div className="grid-2">
          <label className="setup-field">
            Zielgewicht (kg)
            <input inputMode="decimal" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} placeholder="optional" />
          </label>
          <label className="setup-field">
            Zieldatum
            <input type="date" value={targetDate} min={today} onChange={(e) => setTargetDate(e.target.value)} />
          </label>
        </div>
        {hint && <p className="setup-hint" role="status"><Glyph e="💡" /> {hint}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// 2. Ernährungsziele
// ---------------------------------------------------------------------

export function ErnaehrungStep({ profile, updateProfile, register, weight, goTo }: StepProps) {
  const [days, setDays] = useState<number | null>(profile.training_days_per_week ?? null);
  const g = useMemo(
    () =>
      guidelines({
        weightKg: weight,
        heightCm: profile.height_cm,
        birthYear: profile.birth_year,
        sex: profile.sex,
        level: profile.fitness_level,
        trainingDays: days,
        goal: profile.goal,
        targetWeight: profile.target_weight,
        targetDate: profile.target_date,
      }),
    [weight, profile, days],
  );
  const [kcal, setKcal] = useState(toInput(profile.calorie_goal));
  const [protein, setProtein] = useState(toInput(profile.protein_goal));
  const [macros, setMacros] = useState(!!(profile.carb_goal || profile.fat_goal));
  const [carbs, setCarbs] = useState(toInput(profile.carb_goal));
  const [fat, setFat] = useState(toInput(profile.fat_goal));
  const [showWhy, setShowWhy] = useState(false);

  const kcalN = intOf(kcal);
  const kcalLow = kcalN !== null && kcalN < 1200;

  useRegister(register, async (): Promise<StepResult> => {
    const patch = patchFrom(profile, {
      training_days_per_week: days,
      calorie_goal: kcalN !== null && kcalN >= 800 && kcalN <= 6000 ? kcalN : null,
      protein_goal: intOf(protein),
      carb_goal: macros ? intOf(carbs) : null,
      fat_goal: macros ? intOf(fat) : null,
    });
    if (Object.keys(patch).length) await updateProfile(patch);
    const p = { ...profile, ...patch };
    return p.calorie_goal && p.protein_goal ? 'erledigt' : 'unvollstaendig';
  });

  return (
    <div className="stack">
      {!profile.training_days_per_week && (
        <div className="card stack">
          <ChipPick
            label="Wie oft trainierst du pro Woche?"
            options={[1, 2, 3, 4, 5, 6, 7].map((d) => ({ value: d, label: String(d) }))}
            selected={days ? [days] : []}
            onToggle={(d) => setDays(d)}
            sr={(d) => `${d} Trainingstage pro Woche`}
          />
          <p className="muted small">Fließt als Aktivität in den Kalorien-Richtwert ein.</p>
        </div>
      )}

      <div className="card stack">
        {g.calories ? (
          <SuggestCard label="Kalorien" value={fmt.kcal(g.calories.value)} why={g.calories.why} applied={kcalN === g.calories.value} onApply={() => setKcal(String(g.calories!.value))}>
            <button type="button" className="btn-link" aria-expanded={showWhy} onClick={() => setShowWhy((s) => !s)}>
              {showWhy ? 'Rechenweg ausblenden' : 'So ist der Wert entstanden'}
            </button>
            {showWhy && (
              <ol className="setup-why">
                {g.calories.steps?.map((s) => <li key={s}>{s}</li>)}
              </ol>
            )}
          </SuggestCard>
        ) : (
          <div className="setup-hint">
            Für einen Kalorien-Richtwert fehlt noch: {g.missing.join(', ')}.{' '}
            <button type="button" className="btn-link inline" onClick={() => goTo('profil')}>Im Profil-Schritt ergänzen</button>
          </div>
        )}
        <Stepper label="Kalorienziel pro Tag" unit="kcal" value={kcal} onChange={setKcal} step={50} min={1200} max={5000} placeholder="2.200" />
        {kcalLow && <p className="setup-hint" role="status"><Glyph e="💡" /> Unter 1.200&nbsp;kcal am Tag ist auf Dauer zu wenig. Sprich so ein Ziel bitte mit einer Ärztin oder einem Arzt ab.</p>}
      </div>

      <div className="card stack">
        <SuggestCard label="Eiweiß" value={fmt.g(g.protein.value)} why={g.protein.why} applied={intOf(protein) === g.protein.value} onApply={() => setProtein(String(g.protein.value))} />
        <Stepper label="Eiweißziel pro Tag" unit="g" value={protein} onChange={setProtein} step={5} min={40} max={300} placeholder="130" />
      </div>

      <div className="card stack">
        <label className="check-row">
          <input type="checkbox" checked={macros} onChange={(e) => setMacros(e.target.checked)} />
          <span>Auch Kohlenhydrate und Fett festlegen (optional)</span>
        </label>
        {macros && (
          <>
            {g.carbs && g.fat && (
              <button
                type="button"
                className="btn secondary"
                onClick={() => {
                  setCarbs(String(g.carbs!.value));
                  setFat(String(g.fat!.value));
                }}
              >
                Richtwert übernehmen: {fmt.g(g.carbs.value)} Kohlenhydrate, {fmt.g(g.fat.value)} Fett
              </button>
            )}
            {g.carbs && <p className="muted small">Fett etwa 30&nbsp;% der Kalorien, der Rest nach Eiweiß als Kohlenhydrate.</p>}
            <div className="grid-2">
              <label className="setup-field">
                Kohlenhydrate (g)
                <input inputMode="numeric" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
              </label>
              <label className="setup-field">
                Fett (g)
                <input inputMode="numeric" value={fat} onChange={(e) => setFat(e.target.value)} />
              </label>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// 3. Trinkziel
// ---------------------------------------------------------------------

const QUICK_CHOICES = [150, 200, 250, 330, 400, 500, 750, 1000];
const GLASS_CHOICES = [200, 250, 300, 330, 400, 500];

export function WasserStep({ profile, updateProfile, register, weight }: StepProps) {
  const g = useMemo(() => guidelines({ weightKg: weight }), [weight]);
  const [goal, setGoal] = useState(toInput(profile.water_goal_ml));
  const [quick, setQuick] = useState<number[]>(profile.water_quick?.length ? profile.water_quick : QUICK_AMOUNTS);
  const [glass, setGlass] = useState<number | null>(profile.water_glass_ml ?? null);

  useRegister(register, async (): Promise<StepResult> => {
    const ml = intOf(goal);
    const q = cleanQuick(quick);
    const patch = patchFrom(profile, {
      water_goal_ml: ml !== null && ml >= 500 && ml <= 8000 ? ml : null,
      water_quick: q.length ? q : null,
      water_glass_ml: glass,
    });
    if (Object.keys(patch).length) await updateProfile(patch);
    return { ...profile, ...patch }.water_goal_ml ? 'erledigt' : 'unvollstaendig';
  });

  const toggle = (ml: number) => setQuick((q) => (q.includes(ml) ? q.filter((x) => x !== ml) : q.length >= 4 ? q : cleanQuick([...q, ml])));

  return (
    <div className="stack">
      <div className="card stack">
        <SuggestCard label="Trinkziel" value={fmt.ml(g.water.value)} why={g.water.why} applied={intOf(goal) === g.water.value} onApply={() => setGoal(String(g.water.value))} />
        <Stepper label="Trinkziel pro Tag" unit="ml" value={goal} onChange={setGoal} step={250} min={500} max={8000} placeholder="2.000" />
      </div>
      <div className="card stack">
        <ChipPick
          label={`Schnellmengen (${quick.length} von 4)`}
          options={QUICK_CHOICES.map((ml) => ({ value: ml, label: fmt.ml(ml) }))}
          selected={quick}
          onToggle={toggle}
        />
        <p className="muted small">Diese Knöpfe erscheinen im Wasser-Tracker und in der Schnelleingabe.</p>
        <ChipPick
          label="Dein Standardglas"
          options={GLASS_CHOICES.map((ml) => ({ value: ml, label: fmt.ml(ml) }))}
          selected={glass ? [glass] : []}
          onToggle={(ml) => setGlass(ml)}
        />
        <p className="muted small">Wird bei „Als Nächstes“ und in Routinen mit einem Tipp gebucht.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// 4. Schrittziel und Apple Health
// ---------------------------------------------------------------------

type HealthChoice = 'kurzbefehl' | 'spaeter' | 'manuell';

export function SchritteStep({ profile, userId, updateProfile, register }: StepProps) {
  const g = useMemo(() => guidelines({ level: profile.fitness_level }), [profile.fitness_level]);
  const [goal, setGoal] = useState(toInput(profile.steps_goal));
  const [health, setHealth] = useState<HealthChoice | ''>('');

  useRegister(register, async (): Promise<StepResult> => {
    const n = intOf(goal);
    const patch = patchFrom(profile, { steps_goal: n !== null && n >= 1000 && n <= 100000 ? n : null });
    if (Object.keys(patch).length) await updateProfile(patch);
    return { ...profile, ...patch }.steps_goal ? 'erledigt' : 'unvollstaendig';
  });

  return (
    <div className="stack">
      <div className="card stack">
        <SuggestCard label="Schrittziel" value={fmt.steps(g.steps.value)} why={g.steps.why} applied={intOf(goal) === g.steps.value} onApply={() => setGoal(String(g.steps.value))} />
        <Stepper label="Schritte pro Tag" unit="Schritte" value={goal} onChange={setGoal} step={500} min={1000} max={100000} placeholder="8.000" />
      </div>
      <div className="card stack">
        <div className="card-title">Schritte aus Apple Health</div>
        <p className="muted small">
          Auf dem iPhone kann ein Kurzbefehl deine Schritte aus der Health-App an FitDuo schicken. Auf Android oder am Computer trägst du Schritte von Hand ein.
        </p>
        <Choices<HealthChoice>
          label="Wie möchtest du Schritte erfassen?"
          options={[
            { value: 'kurzbefehl', label: 'Kurzbefehl jetzt einrichten', emoji: '📲', hint: 'iPhone mit Health-App' },
            { value: 'spaeter', label: 'Später einrichten', emoji: '⏳', hint: 'Geht jederzeit im Schritte-Tracker' },
            { value: 'manuell', label: 'Nur manuell eintragen', emoji: '✍️', hint: 'Ohne Verbindung' },
          ]}
          value={health}
          onChange={setHealth}
          columns={1}
        />
        {health === 'kurzbefehl' && (
          <>
            <p className="setup-hint">
              <Glyph e="💡" /> Je nach iOS-Version heißen Menüs etwas anders. Automatisch jeden Abend klappt über „Automation → Tageszeit“ in der Kurzbefehle-App; ältere iOS-Versionen fragen vor jedem Lauf nach.
            </p>
            <Suspense fallback={<span className="skeleton-line" />}>
              <StepsImport userId={userId} />
            </Suspense>
          </>
        )}
        {health === 'spaeter' && <p className="muted small">Kein Problem: Im Schritte-Tracker auf „Heute“ findest du die Anleitung jederzeit.</p>}
        {health === 'manuell' && <p className="muted small">Tippe im Bewegungsring auf „+“ und trag deine Schritte ein – dauert fünf Sekunden.</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// 5. Training
// ---------------------------------------------------------------------

export function TrainingStep({ profile, userId, updateProfile, register }: StepProps) {
  const sug = suggestTraining(profile.goal);
  const [days, setDays] = useState<number | null>(profile.training_days_per_week ?? null);
  const [weekdays, setWeekdays] = useState<number[]>(profile.training_weekdays ?? []);
  const ownMin = resolvePrefs(profile.dashboard_layout).activeMin;
  const [minutes, setMinutes] = useState(toInput(ownMin));
  const [place, setPlace] = useState<TrainingPlace | ''>(profile.training_place ?? '');
  const [equipment, setEquipment] = useState<string[]>(profile.equipment ?? []);
  const [rest, setRest] = useState<number | null>(profile.rest_seconds_default ?? null);
  const [wstep, setWstep] = useState<number | null>(profile.weight_step != null ? Number(profile.weight_step) : null);
  const [repMin, setRepMin] = useState(toInput(profile.rep_min_default));
  const [repMax, setRepMax] = useState(toInput(profile.rep_max_default));
  const [generator, setGenerator] = useState(false);
  const [planMade, setPlanMade] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const lo = intOf(repMin), hi = intOf(repMax);
  const repsBad = lo !== null && hi !== null && lo > hi;
  const suggestedDays = suggestWeekdays(days);

  async function persist(): Promise<StepResult> {
    const patch = patchFrom(profile, {
      training_days_per_week: days,
      training_weekdays: weekdays.length ? [...weekdays].sort((a, b) => a - b) : null,
      training_place: place || null,
      equipment: equipment.length ? equipment : null,
      rest_seconds_default: rest,
      weight_step: wstep,
      rep_min_default: repsBad ? null : lo,
      rep_max_default: repsBad ? null : hi,
    });
    const min = parseGoal('training', minutes);
    if (min !== null && min !== ownMin) Object.assign(patch, goalPatch(profile, { training: min }));
    if (Object.keys(patch).length) await updateProfile(patch);
    const p = { ...profile, ...patch };
    return p.training_days_per_week && p.training_weekdays?.length ? 'erledigt' : 'unvollstaendig';
  }
  useRegister(register, persist);

  const toggleDay = (d: number) => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d].sort((a, b) => a - b)));

  if (generator) {
    return (
      <Suspense fallback={<span className="skeleton-line" />}>
        <PlanGenerator
          userId={userId}
          profile={{ ...profile, training_days_per_week: days, training_weekdays: weekdays, training_place: place || null }}
          onClose={(changed) => {
            setGenerator(false);
            if (changed) setPlanMade(true);
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="stack">
      <div className="card stack">
        <ChipPick
          label="Trainingstage pro Woche"
          options={[1, 2, 3, 4, 5, 6, 7].map((d) => ({ value: d, label: String(d) }))}
          selected={days ? [days] : []}
          onToggle={(d) => setDays(d)}
          sr={(d) => `${d} Trainingstage pro Woche`}
        />
        <ChipPick
          label="An welchen Tagen?"
          options={WEEKDAYS.map((w, i) => ({ value: i + 1, label: w }))}
          selected={weekdays}
          onToggle={toggleDay}
        />
        {days && weekdays.join() !== suggestedDays.join() && (
          <button type="button" className="btn secondary" onClick={() => setWeekdays(suggestedDays)}>
            Vorschlag: {suggestedDays.map((d) => WEEKDAYS[d - 1]).join(', ')} – gleichmäßig verteilt
          </button>
        )}
        {days && weekdays.length > 0 && weekdays.length !== days && (
          <p className="setup-hint" role="status"><Glyph e="💡" /> Du hast {weekdays.length} Tage gewählt, aber {days} pro Woche geplant.</p>
        )}
        <p className="muted small">An diesen Tagen zählt der Training-Ring, an den anderen ist Ruhetag.</p>
      </div>

      <div className="card stack">
        <SuggestCard label="Trainingsdauer" value={formatGoal('training', ACTIVE_GOAL_MIN)} why="Ein machbarer Anfang. Ein abgeschlossenes Workout zählt immer als geschafft." applied={intOf(minutes) === ACTIVE_GOAL_MIN} onApply={() => setMinutes(String(ACTIVE_GOAL_MIN))} />
        <Stepper label="Trainingsdauer pro Tag" unit="min" value={minutes} onChange={setMinutes} step={GOALS.training.step} min={GOALS.training.min} max={GOALS.training.max} placeholder={String(ACTIVE_GOAL_MIN)} />
      </div>

      <div className="card stack">
        <Choices<TrainingPlace>
          label="Wo trainierst du meistens?"
          options={(Object.keys(PLACE_LABELS) as TrainingPlace[]).map((p) => ({ value: p, label: PLACE_LABELS[p], emoji: p === 'studio' ? '🏋️' : p === 'zuhause' ? '🏠' : '🌳' }))}
          value={place}
          onChange={setPlace}
        />
        <ChipPick
          label="Welches Equipment hast du?"
          options={EQUIPMENT.map((e) => ({ value: e, label: e }))}
          selected={equipment}
          onToggle={(e) => setEquipment((x) => (x.includes(e) ? x.filter((y) => y !== e) : [...x, e]))}
        />
      </div>

      <div className="card stack">
        <p className="muted small">{sug.why}</p>
        <ChipPick
          label="Standard-Satzpause"
          options={REST_CHOICES.map((s) => ({ value: s, label: fmt.rest(s) }))}
          selected={rest ? [rest] : []}
          onToggle={(s) => setRest(s)}
        />
        <div className="grid-2">
          <Stepper label="Wdh. von" unit="" value={repMin} onChange={setRepMin} step={1} min={1} max={50} placeholder={String(sug.repMin)} />
          <Stepper label="bis" unit="" value={repMax} onChange={setRepMax} step={1} min={1} max={50} placeholder={String(sug.repMax)} />
        </div>
        {repsBad && <p className="error small">Der Bereich muss von klein nach groß gehen.</p>}
        {(!rest || !repMin || !repMax) && (
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              setRest(sug.rest);
              setRepMin(String(sug.repMin));
              setRepMax(String(sug.repMax));
            }}
          >
            Vorschlag übernehmen: {sug.repMin}–{sug.repMax}&nbsp;Wdh., {fmt.rest(sug.rest)} Pause
          </button>
        )}
        <ChipPick
          label="Gewichtsschritte"
          options={WEIGHT_STEPS.map((w) => ({ value: w, label: `${String(w).replace('.', ',')}\u00a0kg` }))}
          selected={wstep ? [wstep] : []}
          onToggle={(w) => setWstep(w)}
        />
        <p className="muted small">Um so viel erhöht FitDuo das Gewicht, wenn du den Wiederholungsbereich schaffst.</p>
      </div>

      <div className="card stack">
        <div className="card-title">Trainingsplan</div>
        {planMade ? (
          <p className="success">✓ Plan erstellt – du findest ihn unter Training → Pläne.</p>
        ) : (
          <>
            <p className="muted small">FitDuo kann dir aus deinen Angaben einen Plan vorschlagen. Du kannst ihn danach frei anpassen.</p>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                setSaveError(null);
                try {
                  await persist();
                  setGenerator(true);
                } catch (e) {
                  setSaveError(errorText(e));
                }
              }}
            >
              Plan mit dem Generator erstellen
            </button>
            <p className="muted small">Oder einfach „Weiter“ – den Generator gibt es jederzeit unter Training.</p>
          </>
        )}
        {saveError && <p className="error small">{saveError}</p>}
      </div>
    </div>
  );
}
