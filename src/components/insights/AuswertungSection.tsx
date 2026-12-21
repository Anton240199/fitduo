import { lazy, Suspense, useMemo, useState } from 'react';
import { addDaysB, mondayOf } from '../../lib/habits';
import { insights, weekLine, weekReport } from '../../lib/insights';
import { monthLabel, storyMonths } from '../../lib/story';
import { useDismissed, useRecentDataset } from '../../lib/useInsights';
import type { Profile } from '../../lib/types';
import EmptyState from '../EmptyState';
import { InsightList, WeekReportView, useUndoDismiss, weekTitle } from './parts';
import { Glyph } from '../Icon';

const StoryViewer = lazy(() => import('./StoryViewer'));

const WEEKS = 8;

export default function AuswertungSection({ profile, onToday }: { profile: Profile; onToday?: () => void }) {
  const { status, data, error, reload } = useRecentDataset(profile);
  const { dismissed, dismiss, restore } = useDismissed();
  const { hide, toast } = useUndoDismiss(dismiss, restore);
  const [week, setWeek] = useState(0); // 0 = aktuelle Woche, 1 = Vorwoche …
  const [story, setStory] = useState<string | null>(null);

  const ds = data?.ds ?? null;
  const all = useMemo(() => (ds ? insights(ds) : []), [ds]);
  const visible = all.filter((i) => !dismissed.has(i.key));
  const hiddenCount = all.length - visible.length;

  const mondays = useMemo(() => {
    if (!ds) return [];
    const thisMon = mondayOf(ds.today);
    return Array.from({ length: WEEKS }, (_, k) => addDaysB(thisMon, -7 * k));
  }, [ds]);
  const reports = useMemo(() => (ds ? mondays.map((m) => weekReport(ds, m)) : []), [ds, mondays]);
  const report = reports[week];
  const months = useMemo(() => (ds ? storyMonths(data!.firstData, ds.today) : []), [ds, data]);

  if (status === 'loading')
    return (
      <div className="stack" aria-busy="true">
        <div className="skel-block" />
        <div className="skel-block tall" />
      </div>
    );
  if (status === 'error' || !ds)
    return (
      <div className="card stack">
        <p className="error">{error ?? 'Auswertung konnte nicht geladen werden.'}</p>
        <button className="btn secondary" onClick={reload}>Erneut laden</button>
      </div>
    );

  if (!visible.length && !hiddenCount && !months.length && !reports.some((r) => r.hasData))
    return (
      <EmptyState emoji="💡" title="Deine Wochen im Rückblick" action={onToday ? { label: 'Heute etwas eintragen', onClick: onToday } : undefined}>
        Sobald du Schritte, Wasser, Trainings oder Check-ins einträgst, fasst FitDuo hier jede Woche zusammen. Nach etwa einer Woche kommen Auffälligkeiten dazu.
      </EmptyState>
    );

  return (
    <div className="stack">
      {toast}
      {error && <p className="error small" role="alert">{error}</p>}

      <section className="card stack">
        <div className="card-head">
          <div className="card-title"><Glyph e="💡" /> Für dich entdeckt</div>
          {hiddenCount > 0 && (
            <button className="btn-link" onClick={() => restore()}>
              {hiddenCount} ausgeblendet – zeigen
            </button>
          )}
        </div>
        {visible.length ? (
          <InsightList items={visible} onDismiss={hide} />
        ) : (
          <p className="muted small">
            Noch keine Auffälligkeiten. Hinweise erscheinen, sobald genug Daten da sind – z. B. eine Woche Schritte, ein paar Check-ins oder ein neuer Rekord.
          </p>
        )}
        <p className="muted small">Berechnet aus deinen Einträgen. Zusammenhänge sind Beobachtungen, keine Ursachen und keine medizinische Bewertung.</p>
      </section>

      {report && (
        <section className="card stack">
          <div className="card-head">
            <div className="card-title"><Glyph e="📅" /> Wochenreport</div>
          </div>
          <div className="week-switch">
            <button className="icon-btn ghost" aria-label="Ältere Woche" disabled={week >= WEEKS - 1} onClick={() => setWeek(week + 1)}>‹</button>
            <strong className="small">{week === 0 ? 'Diese Woche' : week === 1 ? 'Letzte Woche' : weekTitle(report)}</strong>
            <button className="icon-btn ghost" aria-label="Neuere Woche" disabled={week === 0} onClick={() => setWeek(week - 1)}>›</button>
          </div>
          {week < 2 && <p className="muted small">{weekTitle(report)}</p>}
          <WeekReportView r={report} />
        </section>
      )}

      {reports.slice(1).some((r) => r.hasData) && (
        <section className="card stack">
          <div className="card-title">Verlauf</div>
          <ul className="plain history-list">
            {reports.map((r, k) =>
              k === 0 || !r.hasData ? null : (
                <li key={r.monday}>
                  <span>
                    {weekTitle(r)}
                    <br />
                    <span className="muted small">{weekLine(r)}</span>
                  </span>
                  <button className="btn-link" onClick={() => { setWeek(k); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Ansehen</button>
                </li>
              ),
            )}
          </ul>
        </section>
      )}

      <section className="card stack">
        <div className="card-title"><Glyph e="🎞️" /> Monatsrückblick</div>
        {months.length ? (
          <>
            <p className="muted small">Dein Monat als Story zum Durchwischen – persönlich oder gemeinsam, jede Seite auch als Bild.</p>
            <button className="btn" onClick={() => setStory(months[0])}>{monthLabel(months[0])} ansehen</button>
            {months.length > 1 && (
              <div className="chips scroll-x" aria-label="Frühere Monate">
                {months.slice(1).map((m) => (
                  <button key={m} className="chip" onClick={() => setStory(m)}>{monthLabel(m)}</button>
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="muted small">Der erste Rückblick erscheint am Anfang des nächsten Monats – über alles, was du bis dahin einträgst.</p>
        )}
      </section>

      {story && (
        <Suspense fallback={null}>
          <StoryViewer profile={profile} month={story} onClose={() => setStory(null)} />
        </Suspense>
      )}
    </div>
  );
}
