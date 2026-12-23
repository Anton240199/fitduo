import { useEffect, useState } from 'react';
import { errorText, supabase } from '../../lib/supabase';

const EFFORT = ['Locker', 'Moderat', 'Fordernd', 'Hart', 'Am Limit'];
const FORM = ['Schwach', 'Mäßig', 'Okay', 'Gut', 'Top'];

function Scale({ label, names, value, onChange }: { label: string; names: string[]; value: number | null; onChange: (v: number) => void }) {
  return (
    <div className="fb-scale" role="group" aria-label={label}>
      <div className="small fb-label">{label}</div>
      <div className="fb-options">
        {names.map((n, i) => (
          <button key={n} type="button" className={`fb-opt${value === i + 1 ? ' active' : ''}`} aria-pressed={value === i + 1} onClick={() => onChange(i + 1)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Kurzes Feedback nach dem Training (Migration 015). Ohne die neuen Spalten
 * erscheint die Karte nicht – es geht also nichts verloren.
 */
export default function WorkoutFeedback({ workoutId }: { workoutId: string }) {
  const [available, setAvailable] = useState(false);
  const [effort, setEffort] = useState<number | null>(null);
  const [form, setForm] = useState<number | null>(null);
  const [feeling, setFeeling] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    supabase
      .from('workouts')
      // „*“ statt einzelner Spalten: ohne Migration 015 gibt es so keinen Fehler, nur keine Felder
      .select('*')
      .eq('id', workoutId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive || error || !data || !('effort' in data)) return;
        const row = data as { effort: number | null; day_form: number | null; feeling: string | null };
        setEffort(row?.effort ?? null);
        setForm(row?.day_form ?? null);
        setFeeling(row?.feeling ?? '');
        setAvailable(true);
      });
    return () => {
      alive = false;
    };
  }, [workoutId]);

  if (!available) return null;

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    if (state === 'saved') setState('idle');
  };
  async function save() {
    setState('busy');
    setError(null);
    const { error } = await supabase.from('workouts').update({ effort, day_form: form, feeling: feeling.trim() || null }).eq('id', workoutId);
    if (error) {
      setError(errorText(error));
      setState('idle');
    } else setState('saved');
  }

  return (
    <div className="card stack fb-card">
      <div className="card-title">Wie war’s?</div>
      <Scale label="Wie anstrengend war das Training?" names={EFFORT} value={effort} onChange={change(setEffort)} />
      <Scale label="Wie war deine Tagesform?" names={FORM} value={form} onChange={change(setForm)} />
      <label className="small">
        Wie fühlst du dich jetzt? (optional)
        <input value={feeling} maxLength={200} placeholder="z. B. müde, aber zufrieden" onChange={(e) => change(setFeeling)(e.target.value)} />
      </label>
      {error && <p className="error small" role="alert">{error}</p>}
      <button className="btn secondary" disabled={state === 'busy' || (effort === null && form === null && !feeling.trim())} onClick={save}>
        {state === 'saved' ? 'Gespeichert ✓' : 'Feedback speichern'}
      </button>
      <p className="muted small" aria-live="polite">{state === 'saved' ? 'Danke! Das hilft dir später, Leistung und Tagesform zu vergleichen.' : 'Freiwillig – du kannst es auch überspringen.'}</p>
    </div>
  );
}
