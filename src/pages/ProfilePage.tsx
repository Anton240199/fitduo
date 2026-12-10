import { useState, type FormEvent } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { GOAL_LABELS, type Goal, type Profile } from '../lib/types';
import { parseDecimal } from '../lib/format';

interface Props {
  profile: Profile;
  email: string;
  onSaved: (p: Profile) => void;
}

const toStr = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

export default function ProfilePage({ profile, email, onSaved }: Props) {
  const [name, setName] = useState(profile.name ?? '');
  const [goal, setGoal] = useState<Goal | ''>(profile.goal ?? '');
  const [targetWeight, setTargetWeight] = useState(toStr(profile.target_weight));
  const [calories, setCalories] = useState(toStr(profile.calorie_goal));
  const [protein, setProtein] = useState(toStr(profile.protein_goal));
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
    const { data, error } = await supabase
      .from('profiles')
      .update({
        name: name.trim() || null,
        goal: goal || null,
        target_weight: parseDecimal(targetWeight),
        calorie_goal: intOrNull(calories),
        protein_goal: intOrNull(protein),
      })
      .eq('id', profile.id)
      .select()
      .single();
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorText(error) });
    onSaved(data as Profile);
    setMsg({ ok: true, text: 'Gespeichert.' });
  }

  return (
    <>
      <h1>Profil</h1>
      <form className="card stack" onSubmit={save}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <div>
          <div className="label">Ziel</div>
          <div className="segmented">
            {(Object.keys(GOAL_LABELS) as Goal[]).map((g) => (
              <button type="button" key={g} className={goal === g ? 'active' : ''} onClick={() => setGoal(g)}>
                {GOAL_LABELS[g]}
              </button>
            ))}
          </div>
        </div>

        <label>
          Zielgewicht (kg)
          <input inputMode="decimal" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} placeholder="z. B. 75" />
        </label>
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

        {msg && <p className={msg.ok ? 'success' : 'error'}>{msg.text}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
      </form>

      <div className="card stack">
        <div className="muted">Angemeldet als {email}</div>
        <button className="btn secondary" onClick={() => supabase.auth.signOut()}>Abmelden</button>
      </div>
    </>
  );
}
