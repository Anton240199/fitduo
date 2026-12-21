import { useState } from 'react';
import { useSheet } from './Sheet';
import { supabase, errorText } from '../lib/supabase';
import {
  TYPE_LABELS,
  WEEKDAYS,
  addDaysB,
  formatDateB,
  isScheduledDay,
  mondayOf,
  scheduleText,
  streakInfo,
  unit,
  weekCount,
  type Habit,
} from '../lib/habits';
import { Glyph } from './Icon';

interface Props {
  habit: Habit;
  map: Map<string, boolean>;
  today: string;
  onEdit: () => void;
  onUpdated: (h: Habit) => void;
  onRelapse: () => void;
  onClose: () => void;
}

const WEEKS = 12;

/** Detailansicht einer Gewohnheit: Streaks, Quote und Kalender-Raster. */
export default function HabitDetail({ habit, map, today, onEdit, onUpdated, onRelapse, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const info = streakInfo(habit, map, today);
  const weekly = habit.schedule.kind === 'weekly';

  const sheetRef = useSheet(() => onClose(), busy);

  async function patch(fields: Partial<Habit>) {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.from('habits').update(fields).eq('id', habit.id).select().single();
    setBusy(false);
    if (error) return setError(errorText(error));
    onUpdated(data as Habit);
  }

  // Raster: Spalten = Wochen (älteste links), Zeilen = Mo–So
  const firstMonday = addDaysB(mondayOf(today), -7 * (WEEKS - 1));
  const columns = Array.from({ length: WEEKS }, (_, w) => addDaysB(firstMonday, w * 7));

  function cellClass(d: string): string {
    if (d > today) return 'hm-cell future';
    const v = map.get(d);
    if (v === true) return 'hm-cell done';
    if (v === false) return 'hm-cell relapse';
    if (!isScheduledDay(habit, d) || weekly) return 'hm-cell off';
    if (d === today) return 'hm-cell open';
    return 'hm-cell miss';
  }

  const thisWeek = weekly ? weekCount(map, mondayOf(today)) : 0;

  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose()}>
      <div ref={sheetRef} tabIndex={-1} className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={habit.name}>
        <div className="card-head">
          <button className="btn-link" onClick={onClose}>‹ Zurück</button>
          <button className="btn-link" onClick={onEdit} disabled={busy}>Bearbeiten</button>
        </div>

        <div className="habit-hero">
          <span className="habit-hero-emoji" aria-hidden="true"><Glyph e={habit.emoji} /></span>
          <div>
            <h2 className="habit-h2">{habit.name}</h2>
            <div className="muted small">
              {TYPE_LABELS[habit.type]} · {scheduleText(habit.schedule)} · seit {formatDateB(habit.start_date, { day: 'numeric', month: 'short', year: 'numeric' })}
            </div>
          </div>
        </div>
        {habit.note && <p className="muted">{habit.note}</p>}

        {info.freshStart && (
          <div className="card fresh-start">
            <Glyph e="🌱" /> <strong>Neuer Start heute.</strong> Passiert jedem – dein bester Lauf von {info.longest} {unit(habit, info.longest)} bleibt.
          </div>
        )}

        <div className="stats three">
          <div className="stat">
            <div className="stat-value"><Glyph e="🔥" /> {info.current}</div>
            <div className="stat-label">Aktuell ({unit(habit, info.current)})</div>
          </div>
          <div className="stat">
            <div className="stat-value">{info.longest}</div>
            <div className="stat-label">Längster Streak</div>
          </div>
          <div className="stat">
            <div className="stat-value">{info.rate30 === null ? '–' : `${info.rate30}\u00A0%`}</div>
            <div className="stat-label">Quote 30 Tage</div>
          </div>
        </div>
        {weekly && habit.schedule.kind === 'weekly' && (
          <p className="muted small">Diese Woche: {thisWeek} von {habit.schedule.times} geschafft.</p>
        )}

        <div className="card">
          <div className="card-title">Letzte {WEEKS} Wochen</div>
          <div className="heatmap" role="img" aria-label={`Kalender der letzten ${WEEKS} Wochen`}>
            <div className="hm-labels">
              {WEEKDAYS.map((w, i) => (
                <span key={w}>{i % 2 === 0 ? w : ''}</span>
              ))}
            </div>
            {columns.map((mon) => (
              <div className="hm-col" key={mon}>
                {Array.from({ length: 7 }, (_, i) => {
                  const d = addDaysB(mon, i);
                  return <span key={d} className={cellClass(d) + (d === today ? ' today' : '')} title={formatDateB(d)} />;
                })}
              </div>
            ))}
          </div>
          <div className="hm-legend muted small">
            <span><i className="hm-cell done" /> {habit.type === 'avoid' ? 'durchgehalten' : 'erledigt'}</span>
            {!weekly && <span><i className="hm-cell miss" /> offen geblieben</span>}
            {habit.type === 'avoid' && <span><i className="hm-cell relapse" /> Neustart</span>}
            <span><i className="hm-cell off" /> {weekly ? 'kein Eintrag' : 'nicht geplant'}</span>
          </div>
        </div>

        <label className="switch-row">
          <span>
            <span className="switch-title">Für Partner sichtbar</span>
            <span className="muted small">Ohne Freigabe sieht niemand außer dir etwas davon, auch nicht den Namen.</span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={habit.shared_with_partner}
            disabled={busy}
            onChange={(e) => patch({ shared_with_partner: e.target.checked })}
          />
        </label>

        {habit.type === 'avoid' && !info.freshStart && !habit.archived && (
          <button className="btn secondary" disabled={busy} onClick={onRelapse}>
            Heute nicht geklappt – neu starten
          </button>
        )}

        {error && <p className="error">{error}</p>}
        <button className="btn secondary" disabled={busy} onClick={() => patch({ archived: !habit.archived })}>
          {habit.archived ? 'Wiederherstellen' : 'Archivieren'}
        </button>
        {!habit.archived && (
          <p className="muted small">Archivierte Gewohnheiten verschwinden von „Heute“, der Verlauf bleibt erhalten.</p>
        )}
      </div>
    </div>
  );
}
