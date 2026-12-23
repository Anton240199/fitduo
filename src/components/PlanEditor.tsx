import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import type { Plan } from '../lib/types';
import { CATALOG, MUSCLE_LABELS, exerciseMeta } from '../lib/exerciseCatalog';
import { formatClock } from '../lib/strength';
import { confirmDialog } from './ConfirmDialog';
import { Glyph } from './Icon';
import ExerciseDemoSheet, { hasDemo } from './training/ExerciseDemo';
import ExercisePicker, { type OwnExercise } from './training/ExercisePicker';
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
  const [own, setOwn] = useState<OwnExercise[]>([]);
  const [demoName, setDemoName] = useState<string | null>(null);
  /** Auswahlfenster offen: für welche Zeile, oder 'new' für eine neue Übung */
  const [picker, setPicker] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ key: string; dy: number } | null>(null);
  const [announce, setAnnounce] = useState('');
  const dragRef = useRef<{ key: string; y0: number; s0: number } | null>(null);
  const cardRefs = useRef(new Map<string, HTMLDivElement>());
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  useEffect(() => {
    supabase
      .from('exercises')
      .select('name, primary_muscles')
      .eq('user_id', userId)
      .order('name')
      .then(({ data }) => setOwn((data ?? []) as OwnExercise[]));
  }, [userId]);

  // Eigene Übungen zuerst, dann die eingebaute Liste
  const suggestions = useMemo(() => {
    const names = own.map((o) => o.name);
    const seen = new Set(names.map((n) => n.toLowerCase()));
    return [...names, ...CATALOG.map((c) => c.name).filter((n) => !seen.has(n.toLowerCase())).sort((a, b) => a.localeCompare(b))];
  }, [own]);

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const move = (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= rows.length) return;
    const copy = [...rows];
    [copy[index], copy[j]] = [copy[j], copy[index]];
    setRows(copy);
    setAnnounce(`${copy[j].name.trim() || 'Übung'} ist jetzt an Position ${j + 1} von ${copy.length}.`);
  };

  // Sortieren per Ziehen am Griff: die Karte folgt dem Finger, Nachbarn tauschen beim Überqueren der Mitte
  const startDrag = (e: React.PointerEvent<HTMLButtonElement>, key: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { key, y0: e.clientY, s0: window.scrollY };
    setDrag({ key, dy: 0 });
  };
  const moveDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d) return;
    // Am Rand mitscrollen
    if (e.clientY < 90) window.scrollBy(0, -10);
    else if (e.clientY > window.innerHeight - 140) window.scrollBy(0, 10);
    let dy = e.clientY - d.y0 + (window.scrollY - d.s0);
    const rs = rowsRef.current;
    const i = rs.findIndex((r) => r.key === d.key);
    const cur = cardRefs.current.get(d.key);
    const next = i < rs.length - 1 ? cardRefs.current.get(rs[i + 1].key) : undefined;
    const prev = i > 0 ? cardRefs.current.get(rs[i - 1].key) : undefined;
    if (cur && next && dy > next.offsetHeight / 2) {
      const step = next.offsetTop - cur.offsetTop;
      const copy = [...rs];
      [copy[i], copy[i + 1]] = [copy[i + 1], copy[i]];
      rowsRef.current = copy;
      setRows(copy);
      d.y0 += step;
      dy -= step;
    } else if (cur && prev && dy < -prev.offsetHeight / 2) {
      const step = cur.offsetTop - prev.offsetTop;
      const copy = [...rs];
      [copy[i], copy[i - 1]] = [copy[i - 1], copy[i]];
      rowsRef.current = copy;
      setRows(copy);
      d.y0 -= step;
      dy += step;
    }
    setDrag({ key: d.key, dy });
  };
  const endDrag = () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    setDrag(null);
    const rs = rowsRef.current;
    const i = rs.findIndex((r) => r.key === d.key);
    if (i >= 0) setAnnounce(`${rs[i].name.trim() || 'Übung'} ist jetzt an Position ${i + 1} von ${rs.length}.`);
  };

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

      {rows.length > 1 && <p className="muted small">Zum Sortieren eine Übung am Griff <span aria-hidden="true">⠿</span> ziehen.</p>}
      <p className="sr-only" aria-live="polite">{announce}</p>
      {rows.map((r, i) => {
        const meta = r.name.trim() ? exerciseMeta(r.name) : null;
        const dragging = drag?.key === r.key;
        return (
          <div
            className={`card stack pe-card${dragging ? ' dragging' : ''}`}
            key={r.key}
            ref={(el) => {
              if (el) cardRefs.current.set(r.key, el);
              else cardRefs.current.delete(r.key);
            }}
            style={dragging ? { transform: `translateY(${drag.dy}px)` } : undefined}
          >
            <div className="pe-head">
              <label htmlFor={`ex-${r.key}`} className="pe-label">Übung {i + 1}</label>
              {rows.length > 1 && (
                <button
                  type="button"
                  className="drag-handle"
                  aria-label={`${r.name.trim() || `Übung ${i + 1}`} verschieben, mit Pfeiltasten`}
                  onPointerDown={(e) => startDrag(e, r.key)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                      e.preventDefault();
                      move(i, e.key === 'ArrowUp' ? -1 : 1);
                    }
                  }}
                >
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                    {[7, 12, 17].map((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" fill="currentColor" />))}
                  </svg>
                </button>
              )}
            </div>
            <div className="pe-name">
              <input id={`ex-${r.key}`} value={r.name} list="exercise-suggestions" onChange={(e) => update(r.key, { name: e.target.value })} placeholder="z. B. Bankdrücken" />
              <button type="button" className="btn secondary small" onClick={() => setPicker(r.key)} aria-label={`Übung ${i + 1} aus der Liste wählen`}>
                Liste
              </button>
            </div>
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
      <button className="btn secondary" onClick={() => setPicker('new')}>+ Übung hinzufügen</button>

      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Plan speichern'}</button>
      {plan && (
        <button className="btn danger" disabled={busy} onClick={remove}>Plan löschen</button>
      )}
      {picker && (
        <ExercisePicker
          own={own}
          allowFree={picker === 'new'}
          onClose={() => setPicker(null)}
          onPick={(picked) => {
            if (picker === 'new') {
              const row = { ...newRow(defaults), name: picked };
              setRows((rs) => [...rs, row]);
              // Neues Feld ansteuern, damit man direkt weitertippen kann
              setTimeout(() => {
                const el = document.getElementById(`ex-${row.key}`);
                el?.scrollIntoView({ block: 'center' });
                if (!picked) el?.focus();
              }, 50);
            } else update(picker, { name: picked });
            setPicker(null);
          }}
        />
      )}
      {demoName && <ExerciseDemoSheet name={demoName} onClose={() => setDemoName(null)} />}
    </>
  );
}
