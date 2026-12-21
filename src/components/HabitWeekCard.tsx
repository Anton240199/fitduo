import { useEffect, useState } from 'react';
import {
  WEEKDAYS,
  addDaysB,
  berlinToday,
  formatDateB,
  isScheduledDay,
  logMap,
  mondayOf,
  streakInfo,
  weekCount,
  type Habit,
  type HabitLog,
} from '../lib/habits';
import { loadOwnHabits } from './HabitsToday';
import { Glyph } from './Icon';

/** Kurze Wochenübersicht aller aktiven Gewohnheiten (Tab "Fortschritt"). */
export default function HabitWeekCard({ userId }: { userId: string }) {
  const [data, setData] = useState<{ habits: Habit[]; logs: HabitLog[] } | null>(null);

  useEffect(() => {
    loadOwnHabits(userId).then((r) => {
      // Ohne Migration 004 oder bei Fehlern einfach nichts anzeigen
      if (!r.error) setData({ habits: r.habits.filter((h) => !h.archived), logs: r.logs });
    });
  }, [userId]);

  if (!data || data.habits.length === 0) return null;

  const today = berlinToday();
  const monday = mondayOf(today);
  const days = Array.from({ length: 7 }, (_, i) => addDaysB(monday, i));

  return (
    <div className="card">
      <div className="card-head">
        <div className="card-title">Gewohnheiten</div>
        <span className="muted small">Woche {formatDateB(monday)} – {formatDateB(days[6])}</span>
      </div>
      <table className="week-table">
        <thead>
          <tr>
            <th />
            {WEEKDAYS.map((w, i) => (
              <th key={w} className={days[i] === today ? 'is-today' : ''}>{w}</th>
            ))}
            <th aria-label="Streak">🔥</th>
          </tr>
        </thead>
        <tbody>
          {data.habits.map((h) => {
            const map = logMap(data.logs, h.id);
            const info = streakInfo(h, map, today);
            return (
              <tr key={h.id}>
                <td className="wk-name">
                  <span aria-hidden="true"><Glyph e={h.emoji} /></span> {h.name}
                  {h.schedule.kind === 'weekly' && (
                    <span className="muted small"> · {weekCount(map, monday)}/{h.schedule.times}</span>
                  )}
                </td>
                {days.map((d) => {
                  const v = map.get(d);
                  let cls = 'wk-dot';
                  if (v === true) cls += ' done';
                  else if (v === false) cls += ' relapse';
                  else if (d > today || d < h.start_date) cls += ' future';
                  else if (h.schedule.kind === 'days' && !isScheduledDay(h, d)) cls += ' off';
                  else if (d < today && h.schedule.kind === 'days') cls += ' miss';
                  return (
                    <td key={d}>
                      <span className={cls} title={formatDateB(d, { weekday: 'long', day: 'numeric', month: 'short' })} />
                    </td>
                  );
                })}
                <td className="wk-streak">{info.current}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
