import { useEffect, useMemo, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { CATEGORY_LABELS, type Exercise, type ExerciseCategory } from '../lib/types';
import {
  CATALOG,
  EQUIPMENT_LABELS,
  LOCATION_LABELS,
  MUSCLES,
  MUSCLE_LABELS,
  PATTERN_LABELS,
  findCatalog,
  type Equipment,
  type Location,
  type Muscle,
  type Pattern,
} from '../lib/exerciseCatalog';
import Sheet from './Sheet';
import { confirmDialog } from './ConfirmDialog';
import { Glyph } from './Icon';
import ExerciseDemoSheet from './training/ExerciseDemo';
import { demoFor } from '../lib/exerciseDemo';

interface Props {
  userId: string;
  onClose: () => void;
}

interface Draft {
  id: string | null;
  name: string;
  category: ExerciseCategory;
  primary: Muscle[];
  secondary: Muscle[];
  equipment: Equipment | '';
  pattern: Pattern | '';
  location: Location;
}

const emptyDraft = (): Draft => ({ id: null, name: '', category: 'kraft', primary: [], secondary: [], equipment: '', pattern: '', location: 'beide' });

/** Eigene Übungen (mit Muskelgruppen) und die eingebaute Übungsliste. */
export default function ExerciseLibrary({ userId, onClose }: Props) {
  const [items, setItems] = useState<Exercise[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'eigene' | 'liste'>('eigene');
  const [muscle, setMuscle] = useState<Muscle | ''>('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [demoName, setDemoName] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('exercises')
      .select('*')
      .eq('user_id', userId)
      .order('name')
      .then(({ data, error }) => (error ? setError(errorText(error)) : setItems(data as Exercise[])));
  }, [userId]);

  async function remove(x: Exercise) {
    if (!(await confirmDialog(`Übung „${x.name}“ entfernen? Pläne und Verlauf bleiben unverändert.`, { confirmLabel: 'Entfernen' }))) return;
    const { error } = await supabase.from('exercises').delete().eq('id', x.id);
    if (error) return setError(errorText(error));
    setItems((xs) => xs!.filter((y) => y.id !== x.id));
  }

  const grouped = (Object.keys(CATEGORY_LABELS) as ExerciseCategory[])
    .map((c) => ({ c, list: items?.filter((x) => x.category === c) ?? [] }))
    .filter((g) => g.list.length);

  const catalog = useMemo(
    () => CATALOG.filter((c) => !muscle || c.primary.includes(muscle) || c.secondary.includes(muscle)).sort((a, b) => a.name.localeCompare(b.name)),
    [muscle],
  );

  return (
    <>
      <div className="topbar">
        <button className="btn-link" onClick={onClose}>‹ Zurück</button>
      </div>
      <h1>Übungen</h1>
      <div className="segmented">
        <button aria-pressed={tab === 'eigene'} className={tab === 'eigene' ? 'active' : ''} onClick={() => setTab('eigene')}>Meine Übungen</button>
        <button aria-pressed={tab === 'liste'} className={tab === 'liste' ? 'active' : ''} onClick={() => setTab('liste')}>Übungsliste</button>
      </div>
      {error && <p className="error">{error}</p>}

      {tab === 'eigene' && (
        <>
          <button className="btn" onClick={() => setDraft(emptyDraft())}>+ Eigene Übung</button>
          {!items && !error && <div className="skel-block" />}
          {items?.length === 0 && (
            <div className="card muted">
              Noch keine eigenen Übungen. Die {CATALOG.length} Übungen der Übungsliste stehen dir im Plan-Editor schon zur Verfügung.
            </div>
          )}
          {grouped.map(({ c, list }) => (
            <div className="card" key={c}>
              <div className="card-title">{CATEGORY_LABELS[c]}</div>
              <ul className="plain">
                {list.map((x) => (
                  <li key={x.id}>
                    <button
                      className="link-row"
                      onClick={() =>
                        setDraft({
                          id: x.id,
                          name: x.name,
                          category: x.category,
                          primary: (x.primary_muscles ?? []) as Muscle[],
                          secondary: (x.secondary_muscles ?? []) as Muscle[],
                          equipment: (x.equipment as Equipment) ?? '',
                          pattern: (x.pattern as Pattern) ?? '',
                          location: x.location ?? 'beide',
                        })
                      }
                    >
                      <span>{x.name}</span>
                      <span className="muted small">
                        {x.primary_muscles?.length ? x.primary_muscles.map((m) => MUSCLE_LABELS[m as Muscle] ?? m).join(', ') : c === 'kraft' && !findCatalog(x.name) ? 'Muskeln fehlen' : ''}
                      </span>
                    </button>
                    <button className="btn-link danger-text" onClick={() => remove(x)}>Entfernen</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}

      {tab === 'liste' && (
        <>
          <div className="chips scroll-x" role="group" aria-label="Nach Muskel filtern">
            <button className={`chip${muscle === '' ? ' active' : ''}`} onClick={() => setMuscle('')}>Alle</button>
            {MUSCLES.map((m) => (
              <button key={m} className={`chip${muscle === m ? ' active' : ''}`} onClick={() => setMuscle(m)}>
                {MUSCLE_LABELS[m]}
              </button>
            ))}
          </div>
          <p className="muted small">Tippe auf eine Übung, um zu sehen, wie sie geht.</p>
          <div className="card">
            <ul className="plain">
              {catalog.map((c) => (
                <li key={c.id} className="catalog-item">
                  <button type="button" className="catalog-open" onClick={() => setDemoName(c.name)}>
                    <span className="xd-thumb" aria-hidden="true">{demoFor(c.id) && <Glyph e="▶" />}</span>
                    <span className="catalog-text">
                      {c.name}
                      <span className="muted small block">
                        {c.primary.map((m) => MUSCLE_LABELS[m]).join(', ')}
                        {c.secondary.length ? ` (+ ${c.secondary.map((m) => MUSCLE_LABELS[m]).join(', ')})` : ''}
                      </span>
                      <span className="catalog-tags">
                        <span className="tag">{EQUIPMENT_LABELS[c.equipment]}</span>
                        {c.location !== 'beide' && <span className="tag">{LOCATION_LABELS[c.location]}</span>}
                      </span>
                    </span>
                    <span className="tool-chev" aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {demoName && <ExerciseDemoSheet name={demoName} onClose={() => setDemoName(null)} />}

      {draft && (
        <ExerciseEditor
          draft={draft}
          existing={items ?? []}
          userId={userId}
          onClose={() => setDraft(null)}
          onSaved={(x) => {
            setItems((xs) => [...(xs ?? []).filter((y) => y.id !== x.id), x].sort((a, b) => a.name.localeCompare(b.name)));
            setDraft(null);
          }}
        />
      )}
    </>
  );
}

function ExerciseEditor({
  draft,
  existing,
  userId,
  onClose,
  onSaved,
}: {
  draft: Draft;
  existing: Exercise[];
  userId: string;
  onClose: () => void;
  onSaved: (x: Exercise) => void;
}) {
  const [d, setD] = useState<Draft>(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

  const toggleMuscle = (m: Muscle) => {
    if (d.primary.includes(m)) set({ primary: d.primary.filter((x) => x !== m), secondary: [...d.secondary, m].slice(0, 6) });
    else if (d.secondary.includes(m)) set({ secondary: d.secondary.filter((x) => x !== m) });
    else if (d.primary.length < 4) set({ primary: [...d.primary, m] });
    else set({ secondary: [...d.secondary, m].slice(0, 6) });
  };

  async function save() {
    const name = d.name.trim();
    setError(null);
    if (!name) return setError('Bitte gib einen Namen ein.');
    if (existing.some((x) => x.id !== d.id && x.name.toLowerCase() === name.toLowerCase())) return setError(`„${name}“ gibt es schon.`);
    setBusy(true);
    const row = {
      name,
      category: d.category,
      primary_muscles: d.primary,
      secondary_muscles: d.secondary,
      equipment: d.equipment || null,
      pattern: d.pattern || null,
      location: d.location,
    };
    const q = d.id
      ? supabase.from('exercises').update(row).eq('id', d.id).select().single()
      : supabase.from('exercises').insert({ ...row, user_id: userId }).select().single();
    const { data, error } = await q;
    setBusy(false);
    if (error) return setError(errorText(error));
    onSaved(data as Exercise);
  }

  const known = !d.id && d.name.trim() ? findCatalog(d.name) : undefined;

  return (
    <Sheet title={d.id ? 'Übung bearbeiten' : 'Eigene Übung'} onClose={onClose} busy={busy}>
      <label>
        Name
        <input value={d.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} placeholder="z. B. Hip Thrust Maschine" />
      </label>
      {known && <p className="muted small">„{known.name}“ steht schon in der Übungsliste, mit Muskelgruppen. Eine eigene Übung brauchst du dafür nicht.</p>}
      <div className="segmented">
        {(Object.keys(CATEGORY_LABELS) as ExerciseCategory[]).map((c) => (
          <button type="button" key={c} aria-pressed={d.category === c} className={d.category === c ? 'active' : ''} onClick={() => set({ category: c })}>
            {CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>
      {d.category === 'kraft' && (
        <>
          <div className="label">Muskeln – 1× tippen: Hauptmuskel, 2×: Nebenmuskel, 3×: aus</div>
          <div className="chips">
            {MUSCLES.map((m) => {
              const p = d.primary.includes(m);
              const s = d.secondary.includes(m);
              return (
                <button key={m} type="button" className={`chip${p ? ' active' : s ? ' half' : ''}`} onClick={() => toggleMuscle(m)} aria-pressed={p || s}>
                  {MUSCLE_LABELS[m]}
                  {s ? ' (neben)' : ''}
                </button>
              );
            })}
          </div>
          <div className="row">
            <label>
              Equipment
              <select value={d.equipment} onChange={(e) => set({ equipment: e.target.value as Equipment | '' })}>
                <option value="">–</option>
                {(Object.keys(EQUIPMENT_LABELS) as Equipment[]).map((k) => (
                  <option key={k} value={k}>
                    {EQUIPMENT_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bewegung
              <select value={d.pattern} onChange={(e) => set({ pattern: e.target.value as Pattern | '' })}>
                <option value="">–</option>
                {(Object.keys(PATTERN_LABELS) as Pattern[]).map((k) => (
                  <option key={k} value={k}>
                    {PATTERN_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="segmented">
            {(Object.keys(LOCATION_LABELS) as Location[]).map((l) => (
              <button type="button" key={l} aria-pressed={d.location === l} className={d.location === l ? 'active' : ''} onClick={() => set({ location: l })}>
                {LOCATION_LABELS[l]}
              </button>
            ))}
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy || !d.name.trim()} onClick={save}>{busy ? 'Speichert …' : 'Speichern'}</button>
    </Sheet>
  );
}
