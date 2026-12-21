import { useEffect, useMemo, useRef, useState } from 'react';
import { errorText, supabase } from '../../lib/supabase';
import { fetchAll } from '../../lib/fetchAll';
import { berlinToday, isMissingTable } from '../../lib/habits';
import { celebrate } from '../../lib/confetti';
import type { WorkoutLike } from '../../lib/strength';
import type { RunLike } from '../../lib/running';
import { enduranceRecords, isFresh, seenKey, sortRecords, strengthRecords, toCelebrate, type RecordGroup, type RecordItem } from '../../lib/records';
import { Glyph } from '../Icon';

const SEEN_KEY = 'rekorde-gesehen';
const SHOW = 5;

function readSeen(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw === null ? null : new Set(JSON.parse(raw) as string[]);
  } catch {
    return null;
  }
}
function writeSeen(list: RecordItem[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(list.map(seenKey).slice(-300)));
  } catch {
    /* egal */
  }
}

const shortDate = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4) === berlinToday().slice(0, 4) ? '' : d.slice(0, 4)}`;

/** Persönliche Rekorde: Kraft je Übung, Laufen, Schritte, längste Einheit – mit kleiner Feier bei neuen */
export default function RecordsCard({ userId }: { userId: string }) {
  const today = berlinToday();
  const [records, setRecords] = useState<RecordItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState<RecordGroup>('kraft');
  const [all, setAll] = useState(false);
  const [party, setParty] = useState<RecordItem[]>([]);
  const celebrated = useRef(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [wo, acts, best, days] = await Promise.all([
        supabase
          .from('workouts')
          .select('id, started_at, finished_at, sets(exercise_name, weight, reps, is_warmup)')
          .eq('user_id', userId)
          .not('finished_at', 'is', null)
          .order('started_at')
          .limit(1000),
        fetchAll<RunLike>((a, b) => supabase.from('activities').select('*', { count: 'exact' }).eq('user_id', userId).order('activity_date').order('id').range(a, b)),
        supabase.from('steps').select('day, steps').eq('user_id', userId).gt('steps', 0).order('steps', { ascending: false }).limit(1),
        supabase.from('steps').select('day', { count: 'exact', head: true }).eq('user_id', userId).gt('steps', 0),
      ]);
      if (!alive) return;
      const err = (wo.error && !isMissingTable(wo.error.code) ? wo.error : null) ?? acts.error;
      if (err) return setError(errorText(err));
      const stepRow = best.error ? null : ((best.data ?? [])[0] as { day: string; steps: number } | undefined) ?? null;
      const list = sortRecords([
        ...strengthRecords((wo.data ?? []) as WorkoutLike[]),
        ...enduranceRecords({ activities: acts.data ?? [], bestSteps: stepRow, stepDays: days.error ? 0 : days.count ?? 0 }),
      ]);
      setRecords(list);
      // Kraft zuerst, außer es gibt nur Ausdauer-Rekorde
      if (!list.some((r) => r.group === 'kraft') && list.length) setGroup('ausdauer');
    })();
    return () => {
      alive = false;
    };
  }, [userId, today]);

  // Neue Rekorde seit dem letzten Besuch einmal feiern
  useEffect(() => {
    if (!records || celebrated.current) return;
    celebrated.current = true;
    const fresh = toCelebrate(records, readSeen(), today);
    writeSeen(records);
    if (fresh.length) {
      setParty(fresh);
      celebrate();
    }
  }, [records, today]);

  const shown = useMemo(() => (records ?? []).filter((r) => r.group === group), [records, group]);

  if (error) return <div className="card"><p className="error small">Rekorde konnten nicht geladen werden: {error}</p></div>;
  if (!records) {
    return (
      <div className="card stack" role="status" aria-busy="true" aria-label="Rekorde werden geladen">
        <span className="skeleton-line" />
        <span className="skeleton-line short" />
      </div>
    );
  }
  if (!records.length) {
    return (
      <section className="card stack" aria-label="Deine Rekorde">
        <div className="card-title"><Glyph e="🏆" /> Deine Rekorde</div>
        <p className="muted small">Sobald du ein Krafttraining abschließt oder einen Lauf einträgst, erscheinen hier deine Bestwerte. Jeder neue Rekord wird gefeiert.</p>
      </section>
    );
  }

  const kraft = records.filter((r) => r.group === 'kraft').length;
  const ausdauer = records.length - kraft;

  return (
    <section className="card stack records-card" aria-label="Deine Rekorde">
      <div className="card-title"><Glyph e="🏆" /> Deine Rekorde</div>

      {party.length > 0 && (
        <div className="record-party" role="status">
          <div className="record-party-title"><Glyph e="🎉" /> {party.length === 1 ? 'Neuer Rekord!' : `${party.length} neue Rekorde!`}</div>
          <ul className="plain">
            {party.slice(0, 3).map((r) => (
              <li key={r.key}>{r.title}: <strong>{r.value}</strong></li>
            ))}
          </ul>
        </div>
      )}

      {kraft > 0 && ausdauer > 0 && (
        <div className="segmented" role="group" aria-label="Art der Rekorde">
          <button aria-pressed={group === 'kraft'} className={group === 'kraft' ? 'active' : ''} onClick={() => { setGroup('kraft'); setAll(false); }}>Kraft ({kraft})</button>
          <button aria-pressed={group === 'ausdauer'} className={group === 'ausdauer' ? 'active' : ''} onClick={() => { setGroup('ausdauer'); setAll(false); }}>Ausdauer ({ausdauer})</button>
        </div>
      )}

      <ul className="plain record-list">
        {(all ? shown : shown.slice(0, SHOW)).map((r) => (
          <li key={r.key} className="record-row">
            <span className="record-icon" aria-hidden="true"><Glyph e={r.icon} /></span>
            <span className="record-main">
              <span className="record-title">
                {r.title}
                {isFresh(r, today) && !r.first && <span className="record-new">Neu</span>}
              </span>
              {r.detail && <span className="muted small">{r.detail}</span>}
            </span>
            <span className="record-side">
              <span className="record-value">{r.value}</span>
              <span className="muted small">{shortDate(r.date)}</span>
            </span>
          </li>
        ))}
      </ul>
      {shown.length > SHOW && (
        <button className="btn-link" onClick={() => setAll(!all)}>{all ? 'Weniger anzeigen' : `Alle ${shown.length} anzeigen`}</button>
      )}
    </section>
  );
}
