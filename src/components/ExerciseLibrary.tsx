import { useEffect, useState, type FormEvent } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { CATEGORY_LABELS, type Exercise, type ExerciseCategory } from '../lib/types';

interface Props {
  userId: string;
  onClose: () => void;
}

/** Eigene Übungen anlegen (Name + Kategorie). Sie erscheinen als Vorschläge im Plan-Editor. */
export default function ExerciseLibrary({ userId, onClose }: Props) {
  const [items, setItems] = useState<Exercise[] | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExerciseCategory>('kraft');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('exercises')
      .select('*')
      .eq('user_id', userId)
      .order('name')
      .then(({ data, error }) => (error ? setError(errorText(error)) : setItems(data as Exercise[])));
  }, [userId]);

  async function add(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    if (items?.some((x) => x.name.toLowerCase() === n.toLowerCase())) return setError(`„${n}“ gibt es schon.`);
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.from('exercises').insert({ user_id: userId, name: n, category }).select().single();
    setBusy(false);
    if (error) return setError(errorText(error));
    setItems((xs) => [...(xs ?? []), data as Exercise].sort((a, b) => a.name.localeCompare(b.name)));
    setName('');
  }

  async function remove(x: Exercise) {
    if (!confirm(`Übung „${x.name}“ entfernen? Pläne und Verlauf bleiben unverändert.`)) return;
    const { error } = await supabase.from('exercises').delete().eq('id', x.id);
    if (error) return setError(errorText(error));
    setItems((xs) => xs!.filter((y) => y.id !== x.id));
  }

  const grouped = (Object.keys(CATEGORY_LABELS) as ExerciseCategory[])
    .map((c) => ({ c, list: items?.filter((x) => x.category === c) ?? [] }))
    .filter((g) => g.list.length);

  return (
    <>
      <div className="topbar">
        <button className="btn-link" onClick={onClose}>‹ Zurück</button>
      </div>
      <h1>Meine Übungen</h1>

      <form className="card stack" onSubmit={add}>
        <label>
          Neue Übung
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="z. B. Hip Thrust" />
        </label>
        <div className="segmented">
          {(Object.keys(CATEGORY_LABELS) as ExerciseCategory[]).map((c) => (
            <button type="button" key={c} className={category === c ? 'active' : ''} onClick={() => setCategory(c)}>
              {CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy || !name.trim()}>Hinzufügen</button>
      </form>

      {!items && !error && <p className="muted">Lädt …</p>}
      {items?.length === 0 && <div className="card muted">Noch keine eigenen Übungen.</div>}
      {grouped.map(({ c, list }) => (
        <div className="card" key={c}>
          <div className="card-title">{CATEGORY_LABELS[c]}</div>
          <ul className="plain">
            {list.map((x) => (
              <li key={x.id}>
                <span>{x.name}</span>
                <button className="btn-link danger-text" onClick={() => remove(x)}>Entfernen</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
