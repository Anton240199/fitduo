import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errorText } from '../../lib/supabase';
import { fetchAll } from '../../lib/fetchAll';
import type { Activity } from '../../lib/types';
import Sheet from '../Sheet';
import RunForm from './RunForm';
import { addDaysB, berlinToday, formatDateB } from '../../lib/habits';
import { formatNumber } from '../../lib/format';
import {
  RECORD_DISTANCES,
  RUN_ACTIVITY_TYPES,
  RUN_TYPE_LABELS,
  formatDuration,
  formatKm,
  formatPace,
  isApprox,
  paceSec,
  runKm,
  runRecords,
  runSeconds,
  runSummary,
  weeklyRunKm,
  type RunType,
} from '../../lib/running';
import { Glyph } from '../Icon';

type Editing = { kind: 'new' } | { kind: 'edit'; run: Activity } | null;
const PAGE = 15;

/** Laufen: Wochenkilometer, Rekorde (nur echte Distanzen), Liste, Eintragen/Bearbeiten. */
export default function RunSection({ userId, startNew }: { userId: string; /** Schnelleingabe: Formular sofort öffnen */ startNew?: boolean }) {
  const [runs, setRuns] = useState<Activity[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(() => (startNew ? { kind: 'new' } : null));
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [toast, setToast] = useState<string[] | null>(null);
  const [undo, setUndo] = useState<Activity | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  const toastTimer = useRef<number | undefined>(undefined);

  const load = useCallback(async () => {
    const { data, error } = await fetchAll<Activity>((a, b) =>
      supabase
        .from('activities')
        .select('*', { count: 'exact' })
        .eq('user_id', userId)
        .in('type', RUN_ACTIVITY_TYPES)
        .order('activity_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id')
        .range(a, b),
    );
    if (error) return setError(errorText(error));
    setRuns(data);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(
    () => () => {
      window.clearTimeout(undoTimer.current);
      window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const today = berlinToday();
  const stats = useMemo(() => {
    if (!runs) return null;
    const monday = weeklyRunKm(runs, 1, today)[0];
    const last30 = runSummary(runs.filter((r) => r.activity_date >= addDaysB(today, -29) && r.activity_date <= today));
    return { week: monday, last30, weeks: weeklyRunKm(runs, 8, today), records: runRecords(runs) };
  }, [runs, today]);

  function onSaved(saved: Activity, records: string[]) {
    setEditing(null);
    setRuns((rs) => {
      const rest = (rs ?? []).filter((r) => r.id !== saved.id);
      return [saved, ...rest].sort((a, b) => (a.activity_date === b.activity_date ? b.created_at.localeCompare(a.created_at) : b.activity_date.localeCompare(a.activity_date)));
    });
    if (records.length) {
      setToast(records);
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 4000);
    }
  }

  async function remove(run: Activity) {
    setBusy(true);
    const { error } = await supabase.from('activities').delete().eq('id', run.id);
    setBusy(false);
    if (error) return setError(errorText(error));
    setEditing(null);
    setRuns((rs) => (rs ?? []).filter((r) => r.id !== run.id));
    setUndo(run);
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), 8000);
  }

  async function restore() {
    if (!undo) return;
    const run = undo;
    setUndo(null);
    window.clearTimeout(undoTimer.current);
    const { error } = await supabase.from('activities').insert(run);
    if (error) return setError(errorText(error));
    load();
  }

  const maxKm = Math.max(1, ...(stats?.weeks.map((w) => w.km) ?? [1]));

  return (
    <>
      {error && <p className="error">{error}</p>}

      {!runs && !error && (
        <div className="stack">
          <div className="skel-block" />
          <div className="skel-block" />
        </div>
      )}

      {runs && stats && (
        <>
          <div className="stats run-stats">
            <div className="stat">
              <div className="stat-value">{formatKm(stats.week.km)}&nbsp;km</div>
              <div className="stat-label">diese Woche · {stats.week.runs} {stats.week.runs === 1 ? 'Lauf' : 'Läufe'}</div>
            </div>
            <div className="stat">
              <div className="stat-value">{formatKm(stats.last30.km)}&nbsp;km</div>
              <div className="stat-label">30 Tage · Ø {formatPace(stats.last30.pace)}</div>
            </div>
          </div>

          <button className="btn" onClick={() => setEditing({ kind: 'new' })}>+ Lauf eintragen</button>

          {runs.length === 0 && (
            <div className="card stack empty-state">
              <div className="empty-emoji"><Glyph e="🏃" /></div>
              <div className="card-title">Noch keine Läufe</div>
              <p className="muted">Trag Distanz und Zeit ein, die Pace rechnet FitDuo aus. Rekorde entstehen nur aus Läufen, die wirklich so lang waren.</p>
            </div>
          )}

          {runs.length > 0 && (
            <>
              <div className="card stack">
                <div className="card-title">Kilometer pro Woche</div>
                <div className="bars bars-8" role="img" aria-label="Kilometer pro Woche, letzte 8 Wochen">
                  {stats.weeks.map((w, i) => (
                    <div className={`bar-col${i === stats.weeks.length - 1 ? ' active' : ''}`} key={w.monday} title={`Woche ab ${formatDateB(w.monday)}: ${formatKm(w.km)}\u00a0km`}>
                      <span className="bar-value small">{w.km ? formatNumber(Math.round(w.km * 10) / 10) : ''}</span>
                      <div className="bar-track">
                        {w.km > 0 && <div className="bar-fill" style={{ height: `${(w.km / maxKm) * 100}%` }} />}
                      </div>
                      <span className="bar-label">{formatDateB(w.monday, { day: 'numeric', month: 'numeric' })}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card stack">
                <div className="card-title">Rekorde</div>
                <ul className="plain">
                  {RECORD_DISTANCES.map((d) => {
                    const r = stats.records.distances[d.key];
                    return (
                      <li key={d.key}>
                        <span>{d.label}</span>
                        {r ? (
                          <span className="nowrap">
                            <strong>{r.approx ? 'ca. ' : ''}{formatDuration(r.sec)}</strong>
                            <span className="muted small"> · {formatDateB(r.date)}</span>
                          </span>
                        ) : (
                          <span className="muted"><span aria-hidden="true">–</span><span className="sr-only">noch kein Lauf</span></span>
                        )}
                      </li>
                    );
                  })}
                  {stats.records.longest && (
                    <li>
                      <span>Längster Lauf</span>
                      <span className="nowrap">
                        <strong>{formatKm(stats.records.longest.km)}&nbsp;km</strong>
                        <span className="muted small"> · {formatDateB(stats.records.longest.date)}</span>
                      </span>
                    </li>
                  )}
                  {stats.records.fastestPace && (
                    <li>
                      <span>Schnellste Pace (ab 3&nbsp;km)</span>
                      <span className="nowrap">
                        <strong>{stats.records.fastestPace.approx ? 'ca. ' : ''}{formatPace(stats.records.fastestPace.pace)}</strong>
                      </span>
                    </li>
                  )}
                </ul>
                <p className="muted small">Gezählt werden nur Läufe, die mindestens so lang waren (bis 3&nbsp;% länger wegen GPS). Aus längeren Läufen wird nichts hochgerechnet.</p>
              </div>

              <div className="card stack">
                <div className="card-title">Alle Läufe</div>
                <ul className="plain run-list">
                  {runs.slice(0, shown).map((r) => {
                    const km = runKm(r);
                    const sec = runSeconds(r);
                    const approx = isApprox(r);
                    return (
                      <li key={r.id}>
                        <button className="run-row" onClick={() => setEditing({ kind: 'edit', run: r })} aria-label={`Lauf vom ${formatDateB(r.activity_date)} bearbeiten`}>
                          <span className="run-main">
                            <strong>{km ? `${formatKm(km)}\u00a0km` : 'ohne Distanz'}</strong>
                            <span className="muted small">
                              {formatDateB(r.activity_date, { weekday: 'short', day: 'numeric', month: 'short' })}
                              {r.run_type && RUN_TYPE_LABELS[r.run_type as RunType] ? ` · ${RUN_TYPE_LABELS[r.run_type as RunType]}` : ''}
                            </span>
                          </span>
                          <span className="run-side">
                            <span>{approx ? `${r.duration_min}\u00a0min` : formatDuration(sec)}</span>
                            <span className="muted small">{km ? `${approx ? 'ca. ' : ''}${formatPace(paceSec(sec, km))}` : ''}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {runs.length > shown && (
                  <button className="btn secondary" onClick={() => setShown((s) => s + PAGE)}>Mehr anzeigen ({runs.length - shown})</button>
                )}
              </div>
            </>
          )}
        </>
      )}

      {editing && (
        <Sheet
          title={editing.kind === 'new' ? 'Lauf eintragen' : 'Lauf bearbeiten'}
          onClose={() => setEditing(null)}
          busy={busy}
          action={
            editing.kind === 'edit' ? (
              <button className="btn-link danger-text" disabled={busy} onClick={() => remove(editing.run)}>Löschen</button>
            ) : undefined
          }
        >
          <RunForm userId={userId} initial={editing.kind === 'edit' ? editing.run : null} onSaved={onSaved} onBusy={setBusy} />
        </Sheet>
      )}

      {toast && (
        <div className="pr-toast" role="status">
          <strong><Glyph e="🏆" /> Neuer Rekord!</strong>
          <span className="small">{toast.join(' · ')}</span>
        </div>
      )}

      {undo && (
        <div className="undo-toast" role="status">
          <span>Lauf gelöscht</span>
          <button className="btn-link" onClick={restore}>Rückgängig</button>
        </div>
      )}
    </>
  );
}
