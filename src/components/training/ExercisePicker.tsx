import { useMemo, useState } from 'react';
import Sheet from '../Sheet';
import { Glyph } from '../Icon';
import ExerciseDemoSheet, { hasDemo } from './ExerciseDemo';
import { CATALOG, EQUIPMENT_LABELS, MUSCLES, MUSCLE_LABELS, normalizeName, type Muscle } from '../../lib/exerciseCatalog';

export interface OwnExercise {
  name: string;
  primary_muscles?: string[] | null;
}

interface Item {
  name: string;
  muscles: string[];
  sub: string;
  keys: string[];
  own: boolean;
}

/**
 * Übung für einen Plan auswählen: Suche, Muskel-Filter, eigene Übungen zuerst.
 * ▶ zeigt die Animation, bevor man sich entscheidet. Freies Eintippen bleibt möglich.
 */
export default function ExercisePicker({
  own,
  onPick,
  onClose,
  allowFree,
}: {
  own: OwnExercise[];
  onPick: (name: string) => void;
  onClose: () => void;
  /** Knopf „Selbst eintippen“ anzeigen (beim Hinzufügen einer neuen Übung) */
  allowFree?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | ''>('');
  const [demoName, setDemoName] = useState<string | null>(null);

  const items = useMemo<Item[]>(() => {
    const seen = new Set(own.map((o) => normalizeName(o.name)));
    const mine: Item[] = own.map((o) => ({
      name: o.name,
      muscles: o.primary_muscles ?? [],
      sub: 'Eigene Übung',
      keys: [normalizeName(o.name)],
      own: true,
    }));
    const cat: Item[] = CATALOG.filter((c) => !seen.has(normalizeName(c.name)))
      .map((c) => ({
        name: c.name,
        muscles: [...c.primary, ...c.secondary],
        sub: EQUIPMENT_LABELS[c.equipment],
        keys: [c.name, ...(c.aliases ?? [])].map(normalizeName),
        own: false,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return [...mine, ...cat];
  }, [own]);

  const q = normalizeName(query);
  const shown = items.filter((x) => (!muscle || x.muscles.includes(muscle)) && (!q || x.keys.some((k) => k.includes(q))));
  const label = (x: Item) => x.muscles.slice(0, 3).map((m) => MUSCLE_LABELS[m as Muscle] ?? m).join(', ');

  return (
    <Sheet title="Übung auswählen" onClose={onClose}>
      <input type="search" enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Übung suchen" aria-label="Übung suchen" />
      <div className="chips scroll-x" role="group" aria-label="Nach Muskel filtern">
        <button type="button" className={`chip${muscle === '' ? ' active' : ''}`} aria-pressed={muscle === ''} onClick={() => setMuscle('')}>Alle</button>
        {MUSCLES.map((m) => (
          <button type="button" key={m} className={`chip${muscle === m ? ' active' : ''}`} aria-pressed={muscle === m} onClick={() => setMuscle(m)}>
            {MUSCLE_LABELS[m]}
          </button>
        ))}
      </div>
      <p className="muted small" aria-live="polite">{shown.length === 1 ? '1 Übung' : `${shown.length} Übungen`}</p>
      <ul className="plain xp-list">
        {shown.map((x) => (
          <li key={(x.own ? 'own:' : '') + x.name}>
            <button type="button" className="xp-pick" onClick={() => onPick(x.name)}>
              <span className="xp-name">{x.name}</span>
              <span className="muted small">
                {label(x)}
                {label(x) ? ' · ' : ''}
                {x.sub}
              </span>
            </button>
            {hasDemo(x.name) && (
              <button type="button" className="xp-demo" onClick={() => setDemoName(x.name)} aria-label={`So geht’s: ${x.name}`}>
                <Glyph e="▶" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="muted">Nichts gefunden.{allowFree ? ' Du kannst die Übung auch selbst eintippen.' : ''}</p>}
      {allowFree && (
        <button type="button" className="btn secondary" onClick={() => onPick(query.trim())}>
          {query.trim() ? `„${query.trim().slice(0, 40)}“ übernehmen` : 'Selbst eintippen'}
        </button>
      )}
      {demoName && <ExerciseDemoSheet name={demoName} onClose={() => setDemoName(null)} />}
    </Sheet>
  );
}
