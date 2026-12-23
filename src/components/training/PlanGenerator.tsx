import { useMemo, useState } from 'react';
import { supabase, errorText } from '../../lib/supabase';
import type { Profile } from '../../lib/types';
import { WEEKDAYS } from '../../lib/habits';
import { MUSCLE_LABELS, findCatalog, type Level } from '../../lib/exerciseCatalog';
import { Glyph } from '../Icon';
import ExerciseDemoSheet, { hasDemo } from './ExerciseDemo';
import { GEN_GOAL_LABELS, GEN_WEEKDAYS, formatClock, generatePlans, scheduleDates, type GenGoal, type GenInput } from '../../lib/strength';

interface Props {
  userId: string;
  profile: Profile | null;
  onClose: (changed: boolean) => void;
}

const LEVELS: { v: Level; label: string }[] = [
  { v: 1, label: 'Anfänger' },
  { v: 2, label: 'Fortgeschritten' },
  { v: 3, label: 'Erfahren' },
];

const goalFromProfile = (p: Profile | null): GenGoal => (p?.goal === 'muskelaufbau' || !p?.goal ? 'muskelaufbau' : 'fitness');
const levelFromProfile = (p: Profile | null): Level => (p?.fitness_level === 'profi' ? 3 : p?.fitness_level === 'fortgeschritten' ? 2 : 1);
const daysFromProfile = (p: Profile | null): GenInput['days'] => {
  const d = p?.training_days_per_week ?? 3;
  return (Math.min(5, Math.max(2, d)) as GenInput['days']);
};

export default function PlanGenerator({ userId, profile, onClose }: Props) {
  const [days, setDays] = useState<GenInput['days']>(daysFromProfile(profile));
  const [location, setLocation] = useState<GenInput['location']>(profile?.training_place === 'zuhause' ? 'zuhause' : 'studio');
  const [level, setLevel] = useState<Level>(levelFromProfile(profile));
  const [goal, setGoal] = useState<GenGoal>(goalFromProfile(profile));
  const [toCalendar, setToCalendar] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoName, setDemoName] = useState<string | null>(null);

  const plans = useMemo(() => generatePlans({ days, location, level, goal }), [days, location, level, goal]);
  // Feste Trainingstage aus der Einrichtung nutzen, wenn die Anzahl passt
  const own = profile?.training_weekdays;
  const weekdays = own?.length === days ? [...own].sort((a, b) => a - b) : GEN_WEEKDAYS[days];

  async function create() {
    setBusy(true);
    setError(null);
    const created: string[] = [];
    try {
      for (const p of plans) {
        const { data, error } = await supabase.from('plans').insert({ user_id: userId, name: p.name }).select('id').single();
        if (error) throw error;
        created.push(data.id as string);
        const { error: e2 } = await supabase.from('plan_exercises').insert(
          p.exercises.map((e, i) => ({ plan_id: data.id, user_id: userId, position: i, ...e })),
        );
        if (e2) throw e2;
      }
      if (toCalendar) {
        const dates = scheduleDates(weekdays, 4);
        const rows = dates.map((d, i) => ({ event_date: d, kind: 'training', plan_id: created[i % created.length], title: plans[i % plans.length].name }));
        const { error } = await supabase.from('calendar_events').insert(rows);
        if (error) throw error;
      }
      onClose(true);
    } catch (err) {
      // Halbfertige Pläne wieder entfernen
      if (created.length) await supabase.from('plans').delete().in('id', created);
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="topbar">
        <button className="btn-link" onClick={() => onClose(false)}>‹ Zurück</button>
      </div>
      <h1>Plan erstellen lassen</h1>
      <p className="muted small">Regelbasierter Vorschlag aus bewährten Grundmustern. Du kannst danach alles anpassen.</p>

      <div className="card stack">
        <div className="label">Trainingstage pro Woche</div>
        <div className="segmented">
          {([2, 3, 4, 5] as const).map((d) => (
            <button key={d} aria-pressed={days === d} className={days === d ? 'active' : ''} onClick={() => setDays(d)}>{d}</button>
          ))}
        </div>
        <div className="label">Wo trainierst du?</div>
        <div className="segmented">
          <button aria-pressed={location === 'studio'} className={location === 'studio' ? 'active' : ''} onClick={() => setLocation('studio')}>Studio</button>
          <button aria-pressed={location === 'zuhause'} className={location === 'zuhause' ? 'active' : ''} onClick={() => setLocation('zuhause')}>Zuhause</button>
        </div>
        <div className="label">Erfahrung</div>
        <div className="segmented">
          {LEVELS.map((l) => (
            <button key={l.v} aria-pressed={level === l.v} className={level === l.v ? 'active' : ''} onClick={() => setLevel(l.v)}>{l.label}</button>
          ))}
        </div>
        <div className="label">Ziel</div>
        <div className="segmented">
          {(Object.keys(GEN_GOAL_LABELS) as GenGoal[]).map((g) => (
            <button key={g} aria-pressed={goal === g} className={goal === g ? 'active' : ''} onClick={() => setGoal(g)}>{GEN_GOAL_LABELS[g]}</button>
          ))}
        </div>
        {location === 'zuhause' && <p className="muted small">Zuhause geht FitDuo von Kurzhanteln, Widerstandsband und Körpergewicht aus.</p>}
      </div>

      {plans.map((p) => (
        <div className="card stack" key={p.name}>
          <div className="card-title">{p.name}</div>
          <ul className="plain">
            {p.exercises.map((e) => {
              const c = findCatalog(e.name);
              return (
                <li key={e.name}>
                  <span className="gen-ex">
                    {hasDemo(e.name) ? (
                      <button type="button" className="xd-link" onClick={() => setDemoName(e.name)} aria-label={`So geht’s: ${e.name}`}>
                        <Glyph e="▶" />
                        <span>{e.name}</span>
                      </button>
                    ) : (
                      e.name
                    )}
                    {c && <span className="muted small gen-muscles">{c.primary.map((m) => MUSCLE_LABELS[m]).join(', ')}</span>}
                  </span>
                  <span className="muted small nowrap">
                    {e.sets} × {e.rep_min}–{e.rep_max} · {formatClock(e.rest_seconds)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <label className="check-row">
        <input type="checkbox" checked={toCalendar} onChange={(e) => setToCalendar(e.target.checked)} />
        <span>In den Kalender eintragen: {weekdays.map((d) => WEEKDAYS[d - 1]).join(', ')} für die nächsten 4 Wochen</span>
      </label>

      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={create}>{busy ? 'Erstellt …' : `${plans.length} Pläne anlegen`}</button>
      <p className="muted small">Ersetzt keine Trainerberatung. Bei Schmerzen oder Vorerkrankungen bitte ärztlich abklären.</p>
      {demoName && <ExerciseDemoSheet name={demoName} onClose={() => setDemoName(null)} />}
    </>
  );
}
