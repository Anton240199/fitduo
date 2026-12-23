import { useEffect, useMemo, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import type { Plan } from '../lib/types';
import { CATALOG, MUSCLE_LABELS, exerciseMeta } from '../lib/exerciseCatalog';
import { formatClock } from '../lib/strength';
import { confirmDialog } from './ConfirmDialog';
import { Glyph } from './Icon';
import ExerciseDemoSheet, { hasDemo } from './training/ExerciseDemo';
import { trainingDefaults, type TrainingDefaults } from '../lib/setup';

interface Row {
  key: string;
  id: string | null;
  name: string;
  sets: string;
  repMin: string;
  repMax: string;
  rest: number;
}

interface Props {
  userId: string;
  plan: Plan | null;
  onClose: (changed: boolean) => void;
  /** Standardwerte aus der Einrichtung */
  defaults?: TrainingDefaults;
}

const REST_CHOICES = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

let counter = 0;
const newRow = (d: TrainingDefaults = trainingDefaults(null)): Row => ({ key: `new-${counter++}`, id: null, name: '', sets: '3', repMin: String(d.repMin), repMax: String(d.repMax), rest: d.rest });

export default function PlanEditor({ userId, plan, onClose, defaults }: Props) {
  const [name, setName] = useState(plan?.name ?? '');
  const [rows, setRows] = useState<Row[]>(
    plan && plan.plan_exercises.length > 0
      ? plan.plan_exercises.map((e) => ({
          key: e.id,
          id: e.id,
          name: e.name,
          sets: String(e.sets),
          repMin: String(e.rep_min ?? e.reps),
          repMax: String(e.rep_max ?? e.rep_min ?? e.reps),
          rest: e.rest_seconds ?? 90,
        }))
      : [newRow(defaults)],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [own, setOwn] = useState<string[]>([]);
  const [demoName, setDemoName] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('exercises')
      .select('name')
      .eq('user_id', userId)
      .order('name')
      .then(({ data }) => setOwn((data ?? []).map((x: { name: string }) => x.name)));
  }, [userId]);

  // Eigene Übungen zuerst, dann die eingebaute Liste
  const suggestions = useMemo(() => {
    const seen = new Set(own.map((n) => n.toLowerCase()));
    return [...own, ...CATALOG.map((c) => c.name).filter((n) => !seen.has(n.toLowerCase())).sort((a, b) => a.localeCompare(b))];
  }, [own]);

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const move = (index: number, dir: -1 | 1) =>
    setRows((rs) => {
      const j = index + dir;
      if (j < 0 || j >= rs.length) return rs;
      const copy = [...rs];
      [copy[index], copy[j]] = [copy[j], copy[index]];
      return copy;
    });

  async function save() {
    setError(null);
    const clean = rows.filter((r) => r.name.trim());
    if (!name.trim()) return setError('Bitte gib dem Plan einen Namen.');
    if (clean.length === 0) return setError('Bitte füge mindestens eine Übung hinzu.');
    for (const r of clean) {
      const s = Number(r.sets), lo = Number(r.repMin), hi = Number(r.repMax);
      if (!Number.isInteger(s) || s < 1 || s > 20) return setError(`„${r.name}“: Sätze müssen zwischen 1 und 20 liegen.`);
      if (!Number.isInteger(lo) || lo < 1 || lo > 100 || !Number.isInteger(hi) || hi < 1 || hi > 100)
        return setError(`„${r.name}“: Wiederholungen müssen zwischen 1 und 100 liegen.`);
      if (lo > hi) return setError(`„${r.name}“: „von“ darf nicht größer als „bis“ sein.`);
    }

    setBusy(true);
    try {
      let planId = plan?.id;
      if (planId) {
        const { error } = await supabase.from('plans').update({ name: name.trim() }).eq('id', planId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('plans').insert({ user_id: userId, name: name.trim() }).select().single();
        if (error) throw error;
        planId = data.id as string;
      }

      const keepIds = clean.filter((r) => r.id).map((r) => r.id as string);
      const removed = (plan?.plan_exercises ?? []).filter((e) => !keepIds.includes(e.id)).map((e) => e.id);
      if (removed.length) {
        const { error } = await supabase.from('plan_exercises').delete().in('id', removed);
        if (error) throw error;
      }

      const toRecord = (r: Row, position: number) => ({
        plan_id: planId,
        user_id: userId,
        name: r.name.trim(),
        sets: Number(r.sets),
        reps: Number(r.repMin),
        rep_min: Number(r.repMin),
        rep_max: Number(r.repMax),
        rest_seconds: r.rest,
        position,
      });
      const indexed = clean.map((r, i) => ({ r, i }));
      const existing = indexed.filter(({ r }) => r.id).map(({ r, i }) => ({ id: r.id as string, ...toRecord(r, i) }));
      const fresh = indexed.filter(({ r }) => !r.id).map(({ r, i }) => toRecord(r, i));
      if (existing.length) {
        const { error } = await supabase.from('plan_exercises').upsert(existing);
        if (error) throw error;
      }
      if (fresh.length) {
        const { error } = await supabase.from('plan_exercises').insert(fresh);
        if (error) throw error;
      }
      onClose(true);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  async function remove() {
    if (!plan || !(await confirmDialog(`Plan „${plan.name}“ wirklich löschen? Bisherige Workouts bleiben im Verlauf.`))) return;
    setBusy(true);
    const { error } = await supabase.from('plans').delete().eq('id', plan.id);
    if (error) {
      setError(errorText(error));
      setBusy(false);
    } else onClose(true);
  }

  return (
    <>
      <div className="topbar">
        <button className="btn-link" onClick={() => onClose(false)}>‹ Zurück</button>
      </div>
      <h1>{plan ? 'Plan bearbeiten' : 'Neuer Plan'}</h1>

      <div className="card">
        <label>
          Name des Plans
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Oberkörper A" />
        </label>
      </div>

      {rows.map((r, i) => {
        const meta = r.name.trim() ? exerciseMeta(r.name) : null;
        return (
          <div className="card stack" key={r.key}>
            <label>
              Übung {i + 1}
              <input value={r.name} list="exercise-suggestions" onChange={(e) => update(r.key, { name: e.target.value })} placeholder="z. B. Bankdrücken" />
            </label>
            {meta && <div className="muted small">Trainiert: {meta.primary.map((m) => MUSCLE_LABELS[m]).join(', ')}</div>}
            {meta && hasDemo(r.name) && (
              <button type="button" className="xd-link" onClick={() => setDemoName(r.name)} aria-label={`So geht’s: ${r.name.trim()}`}>
                <Glyph e="▶" />
                <span>So geht’s</span>
              </button>
            )}
            <div className="row">
              <label>
                Sätze
                <input inputMode="numeric" value={r.sets} onChange={(e) => update(r.key, { sets: e.target.value })} />
              </label>
              <label>
                Wdh. von
                <input inputMode="numeric" value={r.repMin} onChange={(e) => update(r.key, { repMin: e.target.value })} />
              </label>
              <label>
                bis
                <input inputMode="numeric" value={r.repMax} onChange={(e) => update(r.key, { repMax: e.target.value })} />
              </label>
            </div>
            <label>
              Satzpause
              <select value={r.rest} onChange={(e) => update(r.key, { rest: Number(e.target.value) })}>
                {REST_CHOICES.map((s) => (
                  <option key={s} value={s}>
                    {formatClock(s)}&nbsp;min
                  </option>
                ))}
              </select>
            </label>
            <div className="row actions">
              <button type="button" className="btn small secondary" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Nach oben">↑</button>
              <button type="button" className="btn small secondary" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Nach unten">↓</button>
              <button type="button" className="btn small danger" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>Entfernen</button>
            </div>
          </div>
        );
      })}

      <datalist id="exercise-suggestions">
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <p className="muted small">
        Wiederholungsbereich: Schaffst du in allen Sätzen „bis“, schlägt FitDuo beim nächsten Mal mehr Gewicht vor. Gleiche Zahl bei „von“ und „bis“ = feste
        Wiederholungen.
      </p>
      <button className="btn secondary" onClick={() => setRows((rs) => [...rs, newRow(defaults)])}>+ Übung hinzufügen</button>

      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Plan speichern'}</button>
      {plan && (
        <button className="btn danger" disabled={busy} onClick={remove}>Plan löschen</button>
      )}
      {demoName && <ExerciseDemoSheet name={demoName} onClose={() => setDemoName(null)} />}
    </>
  );
}
