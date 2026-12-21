import { useState } from 'react';
import { formatDateB } from '../../lib/habits';
import { fmt1, fmtInt, formatMinutes, isoWeekNo, prText, type Insight, type WeekReport } from '../../lib/insights';
import { Glyph } from '../Icon';

// ---------- Insights ----------

export function InsightList({ items, onDismiss }: { items: Insight[]; onDismiss: (i: Insight) => void }) {
  return (
    <ul className="plain insight-list">
      {items.map((i) => (
        <li key={i.key} className="insight">
          <span className="insight-emoji" aria-hidden="true"><Glyph e={i.emoji} /></span>
          <div className="insight-text">
            <strong>{i.title}</strong>
            <span className="small">{i.text}</span>
          </div>
          <button className="icon-btn ghost" aria-label={`„${i.title}“ ausblenden`} onClick={() => onDismiss(i)}>✕</button>
        </li>
      ))}
    </ul>
  );
}

/** Ausblenden mit Rückgängig */
export function useUndoDismiss(dismiss: (k: string) => void, restore: (k?: string) => void) {
  const [last, setLast] = useState<Insight | null>(null);
  const hide = (i: Insight) => {
    dismiss(i.key);
    setLast(i);
    window.setTimeout(() => setLast((l) => (l?.key === i.key ? null : l)), 6000);
  };
  const toast = last ? (
    <div className="undo-toast" role="status">
      <span>Ausgeblendet.</span>
      <button className="btn-link" onClick={() => { restore(last.key); setLast(null); }}>Rückgängig</button>
    </div>
  ) : null;
  return { hide, toast };
}

// ---------- Wochenreport ----------

export const weekTitle = (r: WeekReport) =>
  `KW ${isoWeekNo(r.monday)} · ${formatDateB(r.monday, { day: 'numeric', month: 'short' })} – ${formatDateB(r.sunday, { day: 'numeric', month: 'short' })}`;

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function WeekReportView({ r }: { r: WeekReport }) {
  if (!r.hasData)
    return (
      <div className="empty-state">
        <div className="empty-emoji" aria-hidden="true"><Glyph e="🗓️" /></div>
        <p className="muted small">In dieser Woche ist noch nichts eingetragen. Trainings, Schritte, Wasser, Gewohnheiten und Check-ins erscheinen hier automatisch.</p>
      </div>
    );
  const tiles: { value: string; label: string }[] = [
    { value: r.trainings.planned ? `${r.trainings.done}/${r.trainings.planned}` : String(r.trainings.done), label: r.trainings.planned ? (r.trainings.plannedFrom === 'kalender' ? 'Trainings (Kalender)' : 'Trainings (Ziel)') : 'Trainings' },
  ];
  if (r.minutes) tiles.push({ value: formatMinutes(r.minutes), label: 'aktive Zeit' });
  if (r.runKm) tiles.push({ value: `${fmt1(r.runKm)}\u00a0km`, label: `${r.runs} ${r.runs === 1 ? 'Lauf' : 'Läufe'}` });
  if (r.steps.avg !== null) tiles.push({ value: fmtInt(r.steps.avg), label: `Ø Schritte · Ziel ${r.steps.goalDays}×` });
  if (r.water.days) tiles.push({ value: `${r.water.goalDays}×`, label: 'Trinkziel erreicht' });
  if (r.habits.pct !== null) tiles.push({ value: `${r.habits.pct}\u00a0%`, label: `Gewohnheiten (${r.habits.done}/${r.habits.planned})` });
  if (r.routines.pct !== null) tiles.push({ value: `${r.routines.pct}\u00a0%`, label: `Routinen (${r.routines.done}/${r.routines.planned})` });
  if (r.prs.length) tiles.push({ value: String(r.prs.length), label: r.prs.length === 1 ? 'Rekord' : 'Rekorde' });

  return (
    <div className="stack">
      {r.partial && <p className="muted small">Die Woche läuft noch – Stand heute.</p>}
      {r.highlight && <div className="week-highlight">{r.highlight}</div>}
      <div className="stats three">
        {tiles.map((t) => (
          <Tile key={t.label} {...t} />
        ))}
      </div>
      {r.checkin.count > 0 && (
        <p className="small">
          <span className="muted">Check-ins ({r.checkin.count}): </span>
          {[
            r.checkin.sleep !== null && `Schlaf ${fmt1(r.checkin.sleep)}`,
            r.checkin.energy !== null && `Energie ${fmt1(r.checkin.energy)}`,
            r.checkin.mood !== null && `Stimmung ${fmt1(r.checkin.mood)}`,
            r.checkin.stress !== null && `Stress ${fmt1(r.checkin.stress)}`,
          ]
            .filter(Boolean)
            .join(' · ') || 'nur Notizen'}
          <span className="muted"> (Ø, Skala 1–5)</span>
        </p>
      )}
      {r.positives.length > 0 && (
        <div className="stack tight">
          <div className="card-title small-title">Das lief gut</div>
          <ul className="plain check-list">
            {r.positives.map((p) => (
              <li key={p}>✓ {p}</li>
            ))}
          </ul>
        </div>
      )}
      {r.prs.length > 0 && (
        <div className="stack tight">
          <div className="card-title small-title">Rekorde</div>
          <ul className="plain check-list">
            {r.prs.slice(0, 5).map((p) => (
              <li key={`${p.date}:${p.exercise}`}><Glyph e="🏆" /> {prText(p)} <span className="muted small">({formatDateB(p.date, { weekday: 'short' })})</span></li>
            ))}
          </ul>
        </div>
      )}
      {r.goals.length > 0 && (
        <div className="stack tight">
          <div className="card-title small-title">Gemeinsame Ziele</div>
          {r.goals.map((g) => (
            <div key={g.title}>
              <div className="row between small">
                <span>{g.reached ? '🎉 ' : ''}{g.title}</span>
                <span>{fmt1(g.pct)}&nbsp;%</span>
              </div>
              <div className="bar"><span style={{ width: `${Math.min(100, g.pct)}%` }} /></div>
            </div>
          ))}
        </div>
      )}
      {r.potential && (
        <div className="stack tight">
          <div className="card-title small-title">Potenzial</div>
          <p className="small"><Glyph e="💡" /> {r.potential}</p>
        </div>
      )}
      {r.compare.length > 0 && (
        <div className="stack tight">
          <div className="card-title small-title">Vergleich zur Vorwoche</div>
          <ul className="plain compare-list">
            {r.compare.map((c) => (
              <li key={c.label}>
                <span>{c.label}</span>
                <span>
                  <strong>{c.now}</strong> <span className="muted small">statt {c.prev}</span>{' '}
                  <span className={`trend ${c.diff > 0 ? 'up' : c.diff < 0 ? 'down' : ''}`} aria-label={c.diff > 0 ? 'mehr' : c.diff < 0 ? 'weniger' : 'gleich'}>
                    {c.diff > 0 ? '↑' : c.diff < 0 ? '↓' : '='}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
