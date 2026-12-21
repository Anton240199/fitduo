// Tagesziele festlegen: Schritte, Trainingsdauer, Eiweiß, Trinken.
// Vorschläge stehen im Feld, gelten aber erst nach „Übernehmen“ oder einer
// eigenen Änderung als Ziel. Gespeichert wird nur, was bestätigt wurde.
import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../../lib/supabase';
import type { Profile } from '../../lib/types';
import { dayGoals, formatGoal, goalPatch, goalRangeText, parseGoal, type DayGoal, type GoalId } from '../../lib/goals';
import { Stepper, StepSkeleton } from '../setup/ui';
import { Glyph } from '../Icon';

interface Props {
  profile: Profile;
  onSave: (patch: Partial<Profile>) => Promise<string | null>;
  /** Nach erfolgreichem Speichern, mit der Zahl der geänderten Ziele */
  onDone?: (count: number) => void;
  /** Weitere Knöpfe unter „Speichern“, z. B. „Überspringen“ */
  children?: ReactNode;
}

export default function GoalsForm(props: Props) {
  const [weight, setWeight] = useState<number | null | undefined>(undefined);
  const userId = props.profile.id;
  useEffect(() => {
    let alive = true;
    supabase
      .from('body_measurements')
      .select('weight')
      .eq('user_id', userId)
      .not('weight', 'is', null)
      .order('measured_on', { ascending: false })
      .limit(1)
      // Ohne Gewicht (oder bei einem Fehler) gibt es allgemeine Vorschläge
      .then(({ data }) => alive && setWeight(Number(data?.[0]?.weight) || null));
    return () => {
      alive = false;
    };
  }, [userId]);
  if (weight === undefined) return <StepSkeleton />;
  return <Form {...props} goals={dayGoals(props.profile, weight)} />;
}

interface Row {
  text: string;
  /** bestätigt: übernommen oder selbst geändert */
  set: boolean;
  removed: boolean;
}

const initial = (g: DayGoal): Row => ({ text: String(g.own ?? g.suggestion), set: g.own !== null, removed: false });

function Form({ profile, onSave, onDone, children, goals }: Props & { goals: DayGoal[] }) {
  const [rows, setRows] = useState(() => Object.fromEntries(goals.map((g) => [g.id, initial(g)])) as Record<GoalId, Row>);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const patchRow = (id: GoalId, change: Partial<Row>) => {
    setMsg(null);
    setRows((r) => ({ ...r, [id]: { ...r[id], ...change } }));
  };

  const changed = goals.filter((g) => {
    const r = rows[g.id];
    return r.removed ? g.own !== null : r.set && parseGoal(g.id, r.text) !== g.own;
  });
  const openRows = goals.filter((g) => !rows[g.id].set);

  async function save() {
    const change: Partial<Record<GoalId, number | null>> = {};
    for (const g of changed) {
      const r = rows[g.id];
      const n = r.removed ? null : parseGoal(g.id, r.text);
      if (!r.removed && n === null) return setMsg({ ok: false, text: goalRangeText(g.id) });
      change[g.id] = n;
    }
    const count = changed.length;
    setBusy(true);
    const err = await onSave(goalPatch(profile, change));
    setBusy(false);
    if (err) return setMsg({ ok: false, text: err });
    setRows((rs) => {
      const next = { ...rs };
      for (const g of goals) if (next[g.id].removed) next[g.id] = { text: String(g.suggestion), set: false, removed: false };
      return next;
    });
    setMsg({ ok: true, text: count === 1 ? 'Ziel gespeichert.' : 'Ziele gespeichert.' });
    onDone?.(count);
  }

  return (
    <div className="stack">
      <ul className="goal-rows">
        {goals.map((g) => {
          const r = rows[g.id];
          const own = r.set && !r.removed;
          return (
            <li key={g.id} className={own ? 'goal-row own' : 'goal-row'}>
              <div className="goal-row-head">
                <span className="goal-row-title"><span aria-hidden="true"><Glyph e={g.emoji} /></span> {g.label}</span>
                <span className={own ? 'goal-badge own' : 'goal-badge'}>{own ? '✓ Dein Ziel' : 'Vorschlag'}</span>
              </div>
              <Stepper label={`${g.label} pro Tag`} unit={g.unit} value={r.text} onChange={(v) => patchRow(g.id, { text: v, set: true, removed: false })} step={g.step} min={g.min} max={g.max} />
              {own ? (
                g.own !== null && (
                  <button type="button" className="btn-link goal-row-link" aria-label={`Ziel entfernen: ${g.label}`} onClick={() => patchRow(g.id, { text: String(g.suggestion), set: false, removed: true })}>
                    Ziel entfernen
                  </button>
                )
              ) : (
                <>
                  <p className="muted small">
                    {g.why}
                    {g.suggestion !== g.counted && g.own === null ? ` Bis du etwas festlegst, zählt der Startwert ${formatGoal(g.id, g.counted)}.` : ''}
                  </p>
                  <button type="button" className="btn small secondary goal-row-apply" aria-label={`Übernehmen: ${g.label} ${formatGoal(g.id, parseGoal(g.id, r.text) ?? g.suggestion)}`} onClick={() => patchRow(g.id, { set: true, removed: false })}>
                    Übernehmen
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {openRows.length > 1 && (
        <button
          type="button"
          className="btn secondary"
          onClick={() => {
            setMsg(null);
            setRows((rs) => Object.fromEntries(Object.entries(rs).map(([id, r]) => [id, { ...r, set: true, removed: false }])) as Record<GoalId, Row>);
          }}
        >
          Alle {openRows.length} Vorschläge übernehmen
        </button>
      )}
      <p className="muted small">Vorschläge sind Richtwerte zur Orientierung, keine medizinische Empfehlung. Du kannst alles jederzeit ändern.</p>
      {msg && <p className={msg.ok ? 'success' : 'error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      <button type="button" className="btn" disabled={busy || !changed.length} aria-busy={busy} onClick={save}>
        {busy ? 'Speichert …' : changed.length > 1 ? `${changed.length} Ziele speichern` : 'Ziel speichern'}
      </button>
      {children}
    </div>
  );
}
