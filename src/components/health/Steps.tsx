import { useState } from 'react';
import Sheet from '../Sheet';
import { relativeTime } from '../../lib/format';
import type { Health } from '../../lib/useHealth';

export const DEFAULT_STEPS_GOAL = 8000;

/** Schritte heute: Ring, Ziel, manuelle Eingabe. Import per Kurzbefehl folgt in Phase 3. */
export function StepsWidget({ health, goal, onGoal }: { health: Health; goal: number; onGoal: (n: number) => Promise<string | null> }) {
  const [edit, setEdit] = useState(false);
  const entry = health.data.stepsDays.find((d) => d.day === health.today);
  const steps = entry?.steps ?? 0;
  const pct = Math.min(1, steps / goal);
  const R = 24;
  const C = 2 * Math.PI * R;

  return (
    <section className="card" aria-label="Schritte">
      <div className="card-head">
        <div className="card-title">👟 Schritte</div>
        <button className="btn-link" onClick={() => setEdit(true)}>{entry ? 'Ändern' : 'Eintragen'}</button>
      </div>
      <div className="water-main">
        <div className={`ring${steps >= goal ? ' done' : ''}`} aria-hidden="true">
          <svg viewBox="0 0 56 56">
            <circle className="ring-bg" cx="28" cy="28" r={R} />
            <circle className="ring-fg" cx="28" cy="28" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
          </svg>
          <span className="ring-text">{Math.round(pct * 100)}%</span>
        </div>
        <div className="water-text">
          <div className="water-total">{steps.toLocaleString('de-DE')}</div>
          <div className="muted small">von {goal.toLocaleString('de-DE')} Schritten</div>
          <div className="muted small">{entry ? `Zuletzt aktualisiert ${relativeTime(entry.updated_at)}` : 'Heute noch nichts eingetragen'}</div>
        </div>
      </div>
      {edit && <StepsSheet health={health} goal={goal} onGoal={onGoal} current={entry?.steps ?? null} onClose={() => setEdit(false)} />}
    </section>
  );
}

function StepsSheet({ health, goal, onGoal, current, onClose }: { health: Health; goal: number; onGoal: (n: number) => Promise<string | null>; current: number | null; onClose: () => void }) {
  const [date, setDate] = useState(health.today);
  const [value, setValue] = useState(current === null ? '' : String(current));
  const [goalInput, setGoalInput] = useState(String(goal));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  function pick(d: string) {
    if (!d || d > health.today) return;
    setDate(d);
    const e = health.data.stepsDays.find((x) => x.day === d);
    setValue(e ? String(e.steps) : '');
  }

  async function save() {
    const n = Math.round(Number(value.replace(/\./g, '')));
    if (!Number.isFinite(n) || n < 0 || n > 200000) return setMsg('Bitte eine Zahl zwischen 0 und 200.000.');
    setBusy(true);
    const err = await health.saveSteps(date, n);
    setBusy(false);
    if (err) return setMsg(err);
    onClose();
  }

  async function saveGoal() {
    const n = Math.round(Number(goalInput.replace(/\./g, '')));
    if (!Number.isFinite(n) || n < 1000 || n > 100000) return setMsg('Schrittziel bitte zwischen 1.000 und 100.000.');
    setMsg((await onGoal(n)) ?? 'Ziel gespeichert.');
  }

  return (
    <Sheet title="Schritte eintragen" onClose={onClose} busy={busy}>
      <div className="row">
        <label>
          Schritte
          <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} placeholder="z. B. 7500" autoFocus />
        </label>
        <label>
          Tag
          <input type="date" value={date} max={health.today} onChange={(e) => pick(e.target.value)} />
        </label>
      </div>
      <p className="muted small">Der Wert ersetzt den bisherigen Tageswert (er wird nicht addiert).</p>
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Speichern'}</button>
      <div className="row align-end">
        <label>
          Tagesziel
          <input inputMode="numeric" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} />
        </label>
        <button className="btn secondary small" onClick={saveGoal}>Ziel speichern</button>
      </div>
      {msg && <p className="muted small">{msg}</p>}
    </Sheet>
  );
}
