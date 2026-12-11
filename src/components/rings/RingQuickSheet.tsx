import { useState } from 'react';
import Sheet from '../Sheet';
import type { Health } from '../../lib/useHealth';
import { countsOn, logMap } from '../../lib/habits';
import { activeSteps, stepDone, todaysRoutines } from '../../lib/routines';
import { logKey, todaysIntakes } from '../../lib/supplements';
import { QUICK_AMOUNTS, lastEntry } from '../../lib/water';
import { parseSteps } from '../../lib/steps';
import { formatLiters, isClosed, RING_INFO, type Ring } from '../../lib/rings';

// Schnelleingabe als Bottom Sheet: das Nötigste für den jeweiligen Ring,
// ohne die Startseite zu verlassen. Alles schreibt über die bestehenden
// Tracker (useHealth) – die Ringe aktualisieren sich sofort.

export type GoalField = 'steps_goal' | 'water_goal_ml' | 'protein_goal';

interface Props {
  ring: Ring;
  health: Health;
  onClose: () => void;
  onGoal: (field: GoalField, value: number) => Promise<string | null>;
  onActivity: () => void;
  onDetail: () => void;
  onMeal: () => void;
  onWorkout: () => void;
  /** Eigene Schnellmengen fürs Wasser (Einrichtung) */
  quick?: number[];
}

const GOAL_FIELD: Partial<Record<Ring['id'], { field: GoalField; label: string; unit: string; min: number; max: number }>> = {
  bewegung: { field: 'steps_goal', label: 'Schrittziel', unit: 'Schritte', min: 1000, max: 50000 },
  wasser: { field: 'water_goal_ml', label: 'Wasserziel', unit: 'ml', min: 500, max: 6000 },
  ernaehrung: { field: 'protein_goal', label: 'Eiweißziel', unit: 'g', min: 20, max: 400 },
};

function GoalForm({ ring, onGoal }: { ring: Ring; onGoal: Props['onGoal'] }) {
  const cfg = GOAL_FIELD[ring.id];
  const [value, setValue] = useState(String(ring.goal));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!cfg) return null;
  async function save() {
    const n = Math.round(Number(value.replace(/\./g, '').replace(',', '.')));
    if (!Number.isFinite(n) || n < cfg!.min || n > cfg!.max) return setMsg(`Bitte eine Zahl zwischen ${cfg!.min.toLocaleString('de-DE')} und ${cfg!.max.toLocaleString('de-DE')} eingeben.`);
    setBusy(true);
    const err = await onGoal(cfg!.field, n);
    setBusy(false);
    setMsg(err ?? 'Ziel gespeichert.');
  }
  return (
    <div className="goal-suggest stack">
      {ring.goalSource === 'vorschlag' && <p className="muted small">Noch kein eigenes Ziel – {ring.goal.toLocaleString('de-DE')} {cfg.unit} ist ein Vorschlag{ring.id === 'ernaehrung' ? ' (1,6\u00a0g pro kg Körpergewicht)' : ''}.</p>}
      <label className="field">
        <span>{cfg.label} ({cfg.unit})</span>
        <span className="inline-form">
          <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`${cfg.label} in ${cfg.unit}`} />
          <button className="btn secondary" disabled={busy} aria-busy={busy} onClick={save}>{busy ? 'Speichert …' : 'Als Ziel speichern'}</button>
        </span>
      </label>
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}

function StepsQuick({ health }: { health: Health }) {
  const today = health.today;
  const current = health.data.stepsDays.find((d) => d.day === today)?.steps ?? 0;
  const [value, setValue] = useState(current ? String(current) : '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function save() {
    const n = parseSteps(value);
    if (n === null) return setMsg('Bitte eine Schrittzahl zwischen 0 und 100.000 eingeben.');
    setBusy(true);
    const err = await health.saveSteps(today, n);
    setBusy(false);
    setMsg(err ?? 'Gespeichert.');
  }
  return (
    <div className="stack">
      <label className="field">
        <span>Schritte heute</span>
        <span className="inline-form">
          <input inputMode="numeric" value={value} placeholder="z. B. 6200" onChange={(e) => setValue(e.target.value)} />
          <button className="btn" disabled={busy} aria-busy={busy} onClick={save}>{busy ? 'Speichert …' : 'Speichern'}</button>
        </span>
      </label>
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}

function WaterQuick({ health, quick }: { health: Health; quick?: number[] }) {
  const last = lastEntry(health.data.water, health.today);
  return (
    <div className="stack">
      <div className="quick-amounts">
        {(quick ?? QUICK_AMOUNTS).map((ml) => (
          <button key={ml} className="btn secondary" onClick={() => health.addWater(ml)}>+{ml}&nbsp;ml</button>
        ))}
      </div>
      {last && (
        <button className="btn-link" onClick={() => health.removeWater(last.id)}>Letzten Eintrag ({last.amount_ml}&nbsp;ml) zurücknehmen</button>
      )}
    </div>
  );
}

function HabitsQuick({ health }: { health: Health }) {
  const today = health.today;
  const list = health.data.habits.filter((h) => !h.archived && countsOn(h, logMap(health.data.habitLogs, h.id), today));
  if (!list.length) return <p className="muted small">Heute ist keine Gewohnheit fällig.</p>;
  return (
    <ul className="plain quick-list">
      {list.map((h) => {
        const done = health.data.habitLogs.some((l) => l.habit_id === h.id && l.date === today && l.done);
        return (
          <li key={h.id}>
            <button className={`quick-toggle${done ? ' done' : ''}`} aria-pressed={done} onClick={() => health.setHabitDone(h.id, today, !done)}>
              <span className="quick-box" aria-hidden="true">{done ? '✓' : ''}</span>
              <span>{h.emoji} {h.name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function RoutineQuick({ health, kind, onCheckin }: { health: Health; kind: 'morgen' | 'abend'; onCheckin: () => void }) {
  const today = health.today;
  const routines = todaysRoutines(health.data.routines.filter((r) => r.kind === kind), today);
  if (!routines.length) return <p className="muted small">Heute steht keine {kind === 'morgen' ? 'Morgen' : 'Abend'}routine an.</p>;
  return (
    <div className="stack">
      {routines.map((r) => (
        <div key={r.id} className="stack">
          <div className="small muted">{r.emoji} {r.name}</div>
          <ul className="plain quick-list">
            {activeSteps(health.data.steps, r.id, today).map((s) => {
              const done = stepDone(s, today, health.ctx);
              return (
                <li key={s.id}>
                  <button
                    className={`quick-toggle${done ? ' done' : ''}`}
                    aria-pressed={done}
                    onClick={async () => {
                      if ((await health.toggleStep(s, today, done)) === 'checkin') onCheckin();
                    }}
                  >
                    <span className="quick-box" aria-hidden="true">{done ? '✓' : ''}</span>
                    <span>{s.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function SupplementsQuick({ health }: { health: Health }) {
  const today = health.today;
  const intakes = todaysIntakes(health.data.supplements, today);
  return (
    <ul className="plain quick-list">
      {intakes.map(({ supplement: s, slot, time }) => {
        const done = health.supplementSet.has(logKey(s.id, today, slot));
        return (
          <li key={`${s.id}-${slot}`}>
            <button className={`quick-toggle${done ? ' done' : ''}`} aria-pressed={done} onClick={() => health.toggleIntake(s.id, today, slot)}>
              <span className="quick-box" aria-hidden="true">{done ? '✓' : ''}</span>
              <span>{s.name} <span className="muted small">· {time}</span></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function RingQuickSheet({ ring, health, onClose, onGoal, onActivity, onDetail, onMeal, onWorkout, quick }: Props) {
  const title = `${RING_INFO[ring.id].emoji} ${ring.label}`;
  const status = ring.status === 'einrichten' ? null : (
    <p className="quick-status tnum">
      {ring.id === 'wasser' ? `${formatLiters(ring.value)} von ${formatLiters(ring.goal)}` : ring.text}
      {isClosed(ring.status) && <span className="badge">geschlossen</span>}
    </p>
  );
  let body;
  switch (ring.id) {
    case 'bewegung':
      body = <StepsQuick health={health} />;
      break;
    case 'wasser':
      body = <WaterQuick health={health} quick={quick} />;
      break;
    case 'gewohnheiten':
      body = <HabitsQuick health={health} />;
      break;
    case 'training':
      body = ring.restDay ? (
        <>
          <p className="muted small">Heute ist Ruhetag – der Ring zählt deine Gewohnheiten.</p>
          <HabitsQuick health={health} />
        </>
      ) : (
        <div className="stack">
          <button className="btn" onClick={onActivity}>+ Aktivität eintragen</button>
          <button className="btn secondary" onClick={onWorkout}>{ring.plannedWorkout ? 'Geplantes Workout starten' : 'Workout starten'}</button>
        </div>
      );
      break;
    case 'ernaehrung':
      body = (
        <div className="stack">
          <p className="muted small">Gezählt wird das Eiweiß der für heute eingeplanten Gerichte (eine Portion pro Eintrag).</p>
          <button className="btn" onClick={onMeal}>Mahlzeit einplanen</button>
        </div>
      );
      break;
    case 'routine_morgen':
    case 'routine_abend':
      body = ring.status === 'einrichten' ? null : <RoutineQuick health={health} kind={ring.id === 'routine_morgen' ? 'morgen' : 'abend'} onCheckin={onDetail} />;
      break;
    case 'supplements':
      body = ring.status === 'einrichten' ? null : <SupplementsQuick health={health} />;
      break;
    case 'checkin':
      body = <button className="btn" onClick={onDetail}>{isClosed(ring.status) ? 'Check-in ansehen' : 'Check-in machen'}</button>;
      break;
  }
  return (
    <Sheet title={title} onClose={onClose}>
      {status}
      {body}
      <GoalForm ring={ring} onGoal={onGoal} />
      {ring.id !== 'checkin' && (
        <button className="btn-link center-link" onClick={onDetail}>{ring.status === 'einrichten' ? 'Jetzt einrichten' : 'Alle Details'}</button>
      )}
    </Sheet>
  );
}
