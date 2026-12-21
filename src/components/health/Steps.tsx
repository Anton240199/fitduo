import { useMemo, useState } from 'react';
import Sheet from '../Sheet';
import StepsImport from './StepsImport';
import { relativeTime } from '../../lib/format';
import { formatDateB, WEEKDAYS, isoWeekday } from '../../lib/habits';
import { DEFAULT_STEPS_GOAL, parseSteps, stepsSeries, stepsStats } from '../../lib/steps';
import type { Health } from '../../lib/useHealth';
import { goalRangeText, parseGoal } from '../../lib/goals';
import { Glyph } from '../Icon';

export { DEFAULT_STEPS_GOAL };

const fmt = (n: number) => n.toLocaleString('de-DE');

/** Schritte heute: Ring, Ziel, Verlauf, manuelle Eingabe und Import per Kurzbefehl. */
export function StepsWidget({ health, goal, onGoal, userId, ownGoal = true }: { health: Health; goal: number; onGoal: (n: number) => Promise<string | null>; userId: string; /** false = Startwert statt eigenem Ziel */ ownGoal?: boolean }) {
  const [edit, setEdit] = useState(false);
  const [detail, setDetail] = useState(false);
  const entry = health.data.stepsDays.find((d) => d.day === health.today);
  const steps = entry?.steps ?? 0;
  const pct = Math.min(1, steps / goal);
  const R = 24;
  const C = 2 * Math.PI * R;
  const streak = useMemo(() => stepsStats(health.data.stepsDays, goal, 30, health.today).streak, [health.data.stepsDays, goal, health.today]);

  return (
    <section className="card" aria-label="Schritte">
      <div className="card-head">
        <div className="card-title"><Glyph e="👟" /> Schritte</div>
        <div className="sheet-actions">
          <button className="btn-link" onClick={() => setDetail(true)}>Verlauf</button>
          <button className="btn-link" onClick={() => setEdit(true)}>{entry ? 'Ändern' : 'Eintragen'}</button>
        </div>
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
          <div className="water-total">{fmt(steps)}</div>
          <div className="muted small">von {fmt(goal)} Schritten{streak > 1 && <> · <Glyph e="🔥" /> {streak} Tage in Folge</>}</div>
          {!ownGoal && <div className="start-hint">Startwert, noch kein eigenes Ziel</div>}
          <div className="muted small">
            {entry
              ? `${entry.source === 'kurzbefehl' ? 'Vom iPhone' : 'Eingetragen'} ${relativeTime(entry.updated_at)}`
              : 'Heute noch nichts eingetragen'}
          </div>
        </div>
      </div>
      {edit && <StepsSheet health={health} goal={goal} onGoal={onGoal} current={entry?.steps ?? null} onClose={() => setEdit(false)} />}
      {detail && <StepsDetail health={health} goal={goal} userId={userId} onClose={() => setDetail(false)} />}
    </section>
  );
}

function StepsDetail({ health, goal, userId, onClose }: { health: Health; goal: number; userId: string; onClose: () => void }) {
  const [range, setRange] = useState<7 | 30>(7);
  const entries = health.data.stepsDays;
  const series = useMemo(() => stepsSeries(entries, range === 7 ? 7 : 30, health.today), [entries, range, health.today]);
  const week = useMemo(() => stepsStats(entries, goal, 7, health.today), [entries, goal, health.today]);
  const month = useMemo(() => stepsStats(entries, goal, 30, health.today), [entries, goal, health.today]);
  const max = Math.max(goal, ...series.map((p) => p.steps ?? 0));

  return (
    <Sheet title="Schritte" onClose={onClose}>
      <div className="stats">
        <div className="stat">
          <div className="stat-value small-value">{week.avg !== null ? fmt(week.avg) : '–'}</div>
          <div className="stat-label">Ø pro Tag (7 Tage)</div>
        </div>
        <div className="stat">
          <div className="stat-value small-value">{month.avg !== null ? fmt(month.avg) : '–'}</div>
          <div className="stat-label">Ø pro Tag (30 Tage)</div>
        </div>
        <div className="stat">
          <div className="stat-value small-value">{month.goalDays} / 30</div>
          <div className="stat-label">Tage mit Ziel erreicht</div>
        </div>
        <div className="stat">
          <div className="stat-value small-value">{month.streak} {month.streak === 1 ? 'Tag' : 'Tage'}</div>
          <div className="stat-label">in Folge · längste {month.longestStreak}</div>
        </div>
      </div>

      <div className="segmented">
        <button aria-pressed={range === 7} className={range === 7 ? 'active' : ''} onClick={() => setRange(7)}>7 Tage</button>
        <button aria-pressed={range === 30} className={range === 30 ? 'active' : ''} onClick={() => setRange(30)}>30 Tage</button>
      </div>

      <div className={`bars steps-bars${range === 30 ? ' bars-30' : ''}`} role="img" aria-label={`Schritte der letzten ${range} Tage, Ziel ${fmt(goal)}`}>
        {series.map((p, i) => (
          <div className={`bar-col${i === series.length - 1 ? ' active' : ''}`} key={p.day} title={`${formatDateB(p.day)}: ${p.steps === null ? 'kein Eintrag' : fmt(p.steps)}`}>
            <div className="bar-track">
              {p.steps ? <div className={`bar-fill${p.steps >= goal ? ' goal' : ''}`} style={{ height: `${(p.steps / max) * 100}%` }} /> : null}
              <div className="bar-goal steps-goal" style={{ bottom: `${(goal / max) * 100}%` }} />
            </div>
            {range === 7 ? (
              <span className="bar-label">{WEEKDAYS[isoWeekday(p.day) - 1]}</span>
            ) : (
              <span className="bar-label">{(series.length - 1 - i) % 7 === 0 ? formatDateB(p.day, { day: 'numeric' }) : ''}</span>
            )}
          </div>
        ))}
      </div>
      <p className="muted small">
        Gestrichelte Linie = Tagesziel {fmt(goal)}.{month.best ? ` Bester Tag: ${fmt(month.best.steps)} (${formatDateB(month.best.day)}).` : ''} Tage ohne Eintrag zählen nicht in den Durchschnitt.
      </p>

      <StepsImport userId={userId} />
    </Sheet>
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
    const n = parseSteps(value);
    if (n === null) return setMsg('Bitte eine Zahl zwischen 0 und 200.000.');
    setBusy(true);
    const err = await health.saveSteps(date, n);
    setBusy(false);
    if (err) return setMsg(err);
    onClose();
  }

  async function saveGoal() {
    const n = parseGoal('schritte', goalInput);
    if (n === null) return setMsg(goalRangeText('schritte'));
    setMsg((await onGoal(n)) ?? 'Schrittziel gespeichert.');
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
          Schrittziel pro Tag
          <input inputMode="numeric" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} />
        </label>
        <button className="btn secondary small" onClick={saveGoal}>Ziel speichern</button>
      </div>
      {msg && <p className="muted small" role="status">{msg}</p>}
    </Sheet>
  );
}
