import { useEffect, useMemo, useState } from 'react';
import { addDaysB, berlinToday, mondayOf } from '../../lib/habits';
import { loadSourceData } from '../../lib/useTogether';
import type { DailyMetric } from '../../lib/together';
import {
  defaultReviewWeek,
  formatKmShort,
  formatMin,
  formatSteps,
  reviewMonday,
  weekHeadline,
  weekTogether,
  type PersonWeek,
  type WeekAct,
} from '../../lib/weekTogether';
import { Glyph } from '../Icon';

interface Props {
  userId: string;
  partnerId: string;
  meName: string;
  partnerName: string;
  /** Aktivitäten beider (lädt die Wir-Seite ohnehin) */
  activities: WeekAct[];
}

const shortDate = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.`;

type Row = { label: string; get: (p: PersonWeek) => string; has: (p: PersonWeek) => boolean };
const ROWS: Row[] = [
  { label: 'Trainings', get: (p) => String(p.trainings), has: (p) => p.trainings > 0 },
  { label: 'Aktive Zeit', get: (p) => (p.minutes ? formatMin(p.minutes) : '–'), has: (p) => p.minutes > 0 },
  { label: 'Gelaufen', get: (p) => (p.runKm ? `${formatKmShort(p.runKm)}\u00a0km` : '–'), has: (p) => p.runKm > 0 },
  { label: 'Ø Schritte', get: (p) => (p.stepsAvg === null ? '–' : formatSteps(p.stepsAvg)), has: (p) => p.stepsAvg !== null },
  { label: 'Schrittziel', get: (p) => `${p.stepGoalDays}\u00a0${p.stepGoalDays === 1 ? 'Tag' : 'Tage'}`, has: (p) => p.stepGoalDays > 0 },
  { label: 'Trinkziel', get: (p) => `${p.waterGoalDays}\u00a0${p.waterGoalDays === 1 ? 'Tag' : 'Tage'}`, has: (p) => p.waterGoalDays > 0 },
  { label: 'Gewohnheiten', get: (p) => (p.habitsPct === null ? '–' : `${p.habitsPct}\u00a0%`), has: (p) => p.habitsPct !== null },
];

/** Gemeinsamer Wochenrückblick: beide nebeneinander, dazu Highlights der Woche */
export default function WeekTogether({ userId, partnerId, meName, partnerName, activities }: Props) {
  const today = berlinToday();
  const [which, setWhich] = useState<'letzte' | 'diese'>(() => defaultReviewWeek(today));
  const [metrics, setMetrics] = useState<DailyMetric[] | null>(null);

  useEffect(() => {
    let alive = true;
    // Vorwoche der letzten Woche bis heute (für den Vergleich reichen Aktivitäten)
    loadSourceData(addDaysB(mondayOf(today), -7), today).then((r) => {
      if (alive) setMetrics(r.data?.metrics ?? []);
    });
    return () => {
      alive = false;
    };
  }, [today]);

  const week = useMemo(
    () =>
      weekTogether({
        me: userId,
        partner: partnerId,
        meName,
        partnerName,
        activities,
        metrics: metrics ?? [],
        monday: reviewMonday(today, which),
        today,
      }),
    [userId, partnerId, meName, partnerName, activities, metrics, today, which],
  );

  const rows = ROWS.filter((r) => r.has(week.me) || r.has(week.partner));

  return (
    <section className="card stack week-together" aria-label="Euer Wochenrückblick">
      <div className="card-head">
        <div className="card-title"><Glyph e="📅" /> Euer Wochenrückblick</div>
        <span className="muted small">{shortDate(week.monday)}–{shortDate(week.sunday)}</span>
      </div>
      <div className="segmented" role="group" aria-label="Woche">
        <button aria-pressed={which === 'letzte'} className={which === 'letzte' ? 'active' : ''} onClick={() => setWhich('letzte')}>Letzte Woche</button>
        <button aria-pressed={which === 'diese'} className={which === 'diese' ? 'active' : ''} onClick={() => setWhich('diese')}>Diese Woche</button>
      </div>

      <p className="week-headline">{weekHeadline(week)}</p>
      {week.partial && week.hasData && <p className="muted small">Stand heute, die Woche läuft noch bis Sonntag.</p>}

      {week.totalMinutes > 0 && (
        <div className="duo">
          <div className="duo-people">
            {([[meName, week.me, 'me'], [partnerName, week.partner, 'partner']] as const).map(([name, p, who]) => (
              <div key={who} className={`duo-person ${who}`}>
                <span className="duo-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
                <span className="duo-text">
                  <span className="duo-name">{name}</span>
                  <span className="duo-value num">{p.minutes}&nbsp;min</span>
                  <span className="muted small">{p.trainings === 1 ? '1 Einheit' : `${p.trainings} Einheiten`}</span>
                </span>
              </div>
            ))}
          </div>
          <div className="duo-bar" role="img" aria-label={`Aktive Minuten: ${meName} ${week.me.minutes}, ${partnerName} ${week.partner.minutes}`}>
            <span className="me" style={{ flexGrow: week.me.minutes }} />
            <span className="partner" style={{ flexGrow: week.partner.minutes }} />
          </div>
        </div>
      )}

      {week.highlights.length > 0 && (
        <ul className="plain week-highlights">
          {week.highlights.map((h) => (
            <li key={h}>
              <span className="week-hl-icon" aria-hidden="true"><Glyph e="✨" /></span>
              <span>{h}</span>
            </li>
          ))}
        </ul>
      )}

      {rows.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th />
              <th>{meName}</th>
              <th>{partnerName}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{r.get(week.me)}</td>
                <td>{r.get(week.partner)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {metrics !== null && !week.hasMetrics && week.hasData && (
        <p className="muted small">Schritte, Wasser und Gewohnheiten erscheinen hier, sobald ihr sie eintragt.</p>
      )}
    </section>
  );
}
