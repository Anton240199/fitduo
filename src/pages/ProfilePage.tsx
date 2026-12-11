import { useEffect, useState, type FormEvent } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { GOAL_LABELS, LEVEL_LABELS, type ActivityType, type FitnessLevel, type Goal, type Profile } from '../lib/types';
import { numToInput, parseDecimal, softHyphen } from '../lib/format';
import NotificationSettings from '../components/NotificationSettings';
import { confirmDialog } from '../components/ConfirmDialog';
import SetupCard from '../components/setup/SetupCard';
import type { SetupStepId } from '../lib/setup';

interface Props {
  profile: Profile;
  email: string;
  onSaved: (p: Profile) => void;
  /** Einrichtung öffnen (nur mit Migration 013) */
  onSetup?: (step?: SetupStepId) => void;
}

export default function ProfilePage({ profile, email, onSaved, onSetup }: Props) {
  // Spalten aus Migration 002 vorhanden?
  const extended = 'onboarding_done' in profile;

  const [name, setName] = useState(profile.name ?? '');
  const [goal, setGoal] = useState<Goal | ''>(profile.goal ?? '');
  const [targetWeight, setTargetWeight] = useState(numToInput(profile.target_weight));
  const [targetDate, setTargetDate] = useState(profile.target_date ?? '');
  const [calories, setCalories] = useState(numToInput(profile.calorie_goal));
  const [protein, setProtein] = useState(numToInput(profile.protein_goal));
  const [height, setHeight] = useState(numToInput(profile.height_cm));
  const [level, setLevel] = useState<FitnessLevel | ''>(profile.fitness_level ?? '');
  const [days, setDays] = useState<number | null>(profile.training_days_per_week ?? null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const intOrNull = (s: string) => {
      const n = parseDecimal(s);
      return n === null ? null : Math.round(n);
    };
    const patch: Record<string, unknown> = {
      name: name.trim() || null,
      goal: goal || null,
      target_weight: parseDecimal(targetWeight),
      calorie_goal: intOrNull(calories),
      protein_goal: intOrNull(protein),
    };
    if (extended) {
      Object.assign(patch, {
        target_date: targetDate || null,
        height_cm: parseDecimal(height),
        fitness_level: level || null,
        training_days_per_week: days,
      });
    }
    const { data, error } = await supabase.from('profiles').update(patch).eq('id', profile.id).select().single();
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorText(error) });
    onSaved(data as Profile);
    setMsg({ ok: true, text: 'Gespeichert.' });
  }

  async function restartOnboarding() {
    const { data, error } = await supabase.from('profiles').update({ onboarding_done: false }).eq('id', profile.id).select().single();
    if (error) return setMsg({ ok: false, text: errorText(error) });
    onSaved(data as Profile);
  }

  return (
    <>
      <h1>Profil</h1>
      {onSetup && <SetupCard profile={profile} onOpen={onSetup} detailed />}
      <form className="card stack" onSubmit={save}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <div>
          <div className="label">Ziel</div>
          <div className="segmented">
            {(Object.keys(GOAL_LABELS) as Goal[]).filter((g) => onSetup || g !== 'fitness').map((g) => (
              <button type="button" key={g} aria-pressed={goal === g} className={goal === g ? 'active' : ''} onClick={() => setGoal(g)}>
                {softHyphen(GOAL_LABELS[g])}
              </button>
            ))}
          </div>
        </div>

        <div className="row">
          <label>
            Zielgewicht (kg)
            <input inputMode="decimal" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} placeholder="z. B. 75" />
          </label>
          {extended && (
            <label>
              Zieldatum
              <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </label>
          )}
        </div>
        <div className="row">
          <label>
            Kalorien (kcal/Tag)
            <input inputMode="numeric" value={calories} onChange={(e) => setCalories(e.target.value)} placeholder="z. B. 2500" />
          </label>
          <label>
            Eiweiß (g/Tag)
            <input inputMode="numeric" value={protein} onChange={(e) => setProtein(e.target.value)} placeholder="z. B. 150" />
          </label>
        </div>

        {extended && (
          <>
            <label>
              Größe (cm)
              <input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
            </label>
            <div>
              <div className="label">Fitnesslevel</div>
              <div className="segmented">
                {(Object.keys(LEVEL_LABELS) as FitnessLevel[]).map((l) => (
                  <button type="button" key={l} aria-pressed={level === l} className={level === l ? 'active' : ''} onClick={() => setLevel(l)}>
                    {softHyphen(LEVEL_LABELS[l])}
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
          </>
        )}

        {msg && <p className={msg.ok ? 'success' : 'error'}>{msg.text}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
      </form>

      <NotificationSettings userId={profile.id} />

      {extended && <CustomTypes userId={profile.id} />}

      <div className="card stack">
        <div className="muted">Angemeldet als {email}</div>
        {extended && !onSetup && (
          <button className="btn secondary" onClick={restartOnboarding}>Einrichtung erneut durchlaufen</button>
        )}
        <button className="btn secondary" onClick={() => supabase.auth.signOut()}>Abmelden</button>
      </div>
    </>
  );
}

/** Eigene Aktivitätstypen verwalten (anlegen geht auch direkt beim Eintragen) */
function CustomTypes({ userId }: { userId: string }) {
  const [types, setTypes] = useState<ActivityType[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('activity_types')
      .select('*')
      .eq('user_id', userId)
      .order('name')
      .then(({ data, error }) => (error ? setError(errorText(error)) : setTypes(data as ActivityType[])));
  }, [userId]);

  async function remove(t: ActivityType) {
    if (!(await confirmDialog(`Typ „${t.name}“ entfernen? Bereits eingetragene Aktivitäten bleiben erhalten.`, { confirmLabel: 'Entfernen' }))) return;
    const { error } = await supabase.from('activity_types').delete().eq('id', t.id);
    if (error) return setError(errorText(error));
    setTypes((ts) => ts!.filter((x) => x.id !== t.id));
  }

  return (
    <div className="card stack">
      <div className="card-title">Eigene Aktivitätstypen</div>
      {error && <p className="error">{error}</p>}
      {!types && !error && <p className="muted">Lädt …</p>}
      {types?.length === 0 && <p className="muted small">Noch keine. Eigene Typen legst du beim Eintragen einer Aktivität an.</p>}
      {types && types.length > 0 && (
        <ul className="plain">
          {types.map((t) => (
            <li key={t.id}>
              <span>{t.name}</span>
              <button className="btn-link danger-text" onClick={() => remove(t)}>Entfernen</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
