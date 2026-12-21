// „Deine Woche“: Mo–So auf einen Blick – geplant, erledigt, Ruhetag – plus
// das selbst gesetzte Wochenziel. Auf „Heute“ und oben im Tab „Training“.
import { useState } from 'react';
import { WEEKDAYS, formatDateB } from '../lib/habits';
import { WEEK_STATE_TEXT, type WeekDayPlan, type WeekOverviewData, type WeekState } from '../lib/week';
import { Glyph } from './Icon';

const MARK: Record<WeekState, string> = { erledigt: '✓', geplant: '', offen: '–', ruhetag: 'R', frei: '' };

interface Props {
  data: WeekOverviewData;
  /** Trainingstage pro Woche speichern; fehlt, wenn die Spalte nicht existiert */
  onGoal?: (days: number) => Promise<string | null>;
  onCalendar: () => void;
}

const dayName = (d: WeekDayPlan) => (d.today ? 'Heute' : formatDateB(d.date, { weekday: 'long', day: 'numeric', month: 'short' }));

export default function WeekOverview({ data, onGoal, onCalendar }: Props) {
  const today = data.days.find((d) => d.today) ?? data.days[0];
  const [date, setDate] = useState(today.date);
  const [editGoal, setEditGoal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const day = data.days.find((d) => d.date === date) ?? today;
  const { goal, doneDays } = data;

  async function choose(n: number) {
    const err = await onGoal!(n);
    setError(err);
    if (!err) setEditGoal(false);
  }

  return (
    <section className="card stack week-overview" aria-label="Deine Woche">
      <div className="card-head">
        <div className="card-title"><Glyph e="🗓️" /> Deine Woche</div>
        <button type="button" className="btn-link" onClick={onCalendar}>Planen</button>
      </div>

      <div className="week-goal">
        <span className="tnum">
          {goal ? (
            <><strong>{doneDays} von {goal}</strong> Trainingstagen{data.reached ? ' · Wochenziel erreicht 🎉' : ''}</>
          ) : (
            <><strong>{doneDays}</strong> {doneDays === 1 ? 'Trainingstag' : 'Trainingstage'} bisher</>
          )}
        </span>
        {onGoal && (
          <button type="button" className="btn-link" aria-expanded={editGoal} onClick={() => setEditGoal(!editGoal)}>
            {goal ? 'Ziel ändern' : 'Wochenziel festlegen'}
          </button>
        )}
      </div>
      {goal && (
        <div className="bar" aria-hidden="true">
          <span style={{ width: `${Math.min(100, (doneDays / goal) * 100)}%` }} />
        </div>
      )}
      {editGoal && (
        <div className="chips" role="group" aria-label="Trainingstage pro Woche">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <button type="button" key={n} className={goal === n ? 'chip active' : 'chip'} aria-pressed={goal === n} aria-label={`${n} ${n === 1 ? 'Trainingstag' : 'Trainingstage'} pro Woche`} onClick={() => choose(n)}>
              {n}
            </button>
          ))}
        </div>
      )}
      {error && <p className="error small" role="alert">{error}</p>}

      <div className="wo-days" role="group" aria-label="Tage dieser Woche">
        {data.days.map((d) => (
          <button
            type="button"
            key={d.date}
            className={`wo-day ${d.state}${d.today ? ' today' : ''}`}
            aria-pressed={d.date === day.date}
            aria-label={`${WEEKDAYS[d.weekday - 1]}, ${formatDateB(d.date, { day: 'numeric', month: 'long' })}${d.today ? ', heute' : ''}: ${WEEK_STATE_TEXT[d.state]}`}
            onClick={() => setDate(d.date)}
          >
            <span className="wo-name">{WEEKDAYS[d.weekday - 1]}</span>
            <span className="wo-mark" aria-hidden="true">{MARK[d.state]}</span>
          </button>
        ))}
      </div>
      <div className="wo-legend muted" aria-hidden="true">
        <span><i className="wo-key erledigt" /> erledigt</span>
        <span><i className="wo-key geplant" /> geplant</span>
        <span><i className="wo-key offen" /> nicht gemacht</span>
        <span>R Ruhetag</span>
      </div>

      <div className="wo-detail" aria-live="polite">
        <strong>{dayName(day)}</strong>
        {day.done.length > 0 && <span>✓ {day.done.join(' · ')}</span>}
        {day.state !== 'erledigt' && day.planned.length > 0 && <span>{day.state === 'offen' ? 'Geplant war' : 'Geplant'}: {day.planned.join(' · ')}</span>}
        {day.state === 'ruhetag' && <span className="muted">Ruhetag</span>}
        {day.other.length > 0 && <span>Termin: {day.other.join(' · ')}</span>}
        {day.state === 'frei' && !day.other.length && (
          <span className="muted">
            {data.empty
              ? 'Noch nichts geplant. Tippe auf „Planen“ und trag im Kalender ein, wann du trainieren willst. Erledigtes erscheint hier von allein.'
              : day.date < today.date ? 'Nichts geplant, nichts eingetragen.' : 'Nichts geplant.'}
          </span>
        )}
        {day.today && day.state !== 'geplant' && data.next && (
          <span className="muted">Als Nächstes: {formatDateB(data.next.date, { weekday: 'long' })}, {data.next.title}</span>
        )}
      </div>
    </section>
  );
}
