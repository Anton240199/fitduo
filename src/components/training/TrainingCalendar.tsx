import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, errorText } from '../../lib/supabase';
import type { CalendarEvent, CalendarKind, Plan, Workout } from '../../lib/types';
import { WEEKDAYS, addDaysB, berlinToday, formatDateB, isoWeekday } from '../../lib/habits';
import { berlinDateOf } from '../../lib/strength';
import { durationMinutes } from '../../lib/format';
import Sheet from '../Sheet';
import { Glyph } from '../Icon';

const KIND_LABELS: Record<CalendarKind, string> = { training: 'Training', ruhetag: 'Ruhetag', termin: 'Termin', gemeinsam: 'Gemeinsam' };
const KIND_EMOJI: Record<CalendarKind, string> = { training: '🏋️', ruhetag: '🛌', termin: '📌', gemeinsam: '👫' };
/** Arten, die hier eingetragen werden – gemeinsame Termine entstehen im „Wir“-Tab */
const ADD_KINDS: CalendarKind[] = ['training', 'ruhetag', 'termin'];

const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
function shiftMonth(first: string, n: number): string {
  const [y, m] = first.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-01`;
}
const monthEnd = (first: string) => addDaysB(shiftMonth(first, 1), -1);

interface Props {
  userId: string;
  plans: Plan[];
  onStart: (plan: Plan) => void;
}

export default function TrainingCalendar({ userId, plans, onStart }: Props) {
  const today = berlinToday();
  const [month, setMonth] = useState(monthStart(today));
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [done, setDone] = useState<Workout[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);

  const load = useCallback(async () => {
    const from = month;
    const to = monthEnd(month);
    // Workouts: etwas großzügiger laden, Zuordnung zum Berliner Tag danach
    const [e, w] = await Promise.all([
      // eigene Einträge + gemeinsame Termine, bei denen ich zugesagt habe
      supabase
        .from('calendar_events')
        .select('*')
        .or(`user_id.eq.${userId},and(invitee.eq.${userId},invite_status.eq.angenommen)`)
        .gte('event_date', from)
        .lte('event_date', to)
        .order('created_at'),
      supabase
        .from('workouts')
        .select('*')
        .eq('user_id', userId)
        .not('finished_at', 'is', null)
        .gte('started_at', `${addDaysB(from, -1)}T00:00:00Z`)
        .lte('started_at', `${addDaysB(to, 1)}T23:59:59Z`),
    ]);
    if (e.error) return setError(errorText(e.error));
    if (w.error) return setError(errorText(w.error));
    setError(null);
    setEvents(e.data as CalendarEvent[]);
    setDone((w.data as Workout[]).filter((x) => {
      const d = berlinDateOf(x.started_at);
      return d >= from && d <= to;
    }));
  }, [userId, month]);

  useEffect(() => {
    load();
  }, [load]);

  const cells = useMemo(() => {
    const lead = isoWeekday(month) - 1;
    const end = monthEnd(month);
    const list: (string | null)[] = Array(lead).fill(null);
    for (let d = month; d <= end; d = addDaysB(d, 1)) list.push(d);
    while (list.length % 7) list.push(null);
    return list;
  }, [month]);

  const byDay = useMemo(() => {
    const m = new Map<string, { events: CalendarEvent[]; workouts: Workout[] }>();
    const get = (d: string) => m.get(d) ?? (m.set(d, { events: [], workouts: [] }), m.get(d)!);
    for (const e of events ?? []) get(e.event_date).events.push(e);
    for (const w of done) get(berlinDateOf(w.started_at)).workouts.push(w);
    return m;
  }, [events, done]);

  const planned = (events ?? []).filter((e) => e.kind === 'training');
  const doneDays = new Set(done.map((w) => berlinDateOf(w.started_at)));
  const plannedPast = planned.filter((e) => e.event_date < today);
  const kept = plannedPast.filter((e) => doneDays.has(e.event_date)).length;

  return (
    <>
      <div className="card stack">
        <div className="card-head">
          <button className="icon-btn" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Vorheriger Monat">‹</button>
          <div className="card-title">{formatDateB(month, { month: 'long', year: 'numeric' })}</div>
          <button className="icon-btn" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Nächster Monat">›</button>
        </div>
        {error && <p className="error">{error}</p>}
        <div className="cal-grid" role="grid" aria-label="Trainingskalender">
          {WEEKDAYS.map((w) => (
            <div className="cal-wd small muted" key={w} role="columnheader">{w}</div>
          ))}
          {cells.map((d, i) => {
            if (!d) return <div key={i} className="cal-cell empty" aria-hidden="true" />;
            const info = byDay.get(d);
            const hasDone = (info?.workouts.length ?? 0) > 0;
            const hasPlan = info?.events.some((e) => e.kind === 'training');
            const rest = info?.events.some((e) => e.kind === 'ruhetag');
            const other = info?.events.some((e) => e.kind === 'termin' || e.kind === 'gemeinsam');
            const label = [
              formatDateB(d, { weekday: 'long', day: 'numeric', month: 'long' }),
              hasDone ? 'Training erledigt' : '',
              hasPlan && !hasDone ? 'Training geplant' : '',
              rest ? 'Ruhetag' : '',
              other ? 'Termin' : '',
            ]
              .filter(Boolean)
              .join(', ');
            return (
              <button
                key={d}
                role="gridcell"
                className={`cal-cell${d === today ? ' today' : ''}${hasDone ? ' done' : ''}${hasPlan && !hasDone ? ' planned' : ''}${d < today && hasPlan && !hasDone ? ' missed' : ''}`}
                onClick={() => setDay(d)}
                aria-label={label}
              >
                <span className="cal-num">{Number(d.slice(8))}</span>
                <span className="cal-marks" aria-hidden="true">
                  {hasDone && '✓'}
                  {rest && '·R'}
                  {other && '•'}
                </span>
              </button>
            );
          })}
        </div>
        <div className="cal-legend small muted">
          <span><i className="cal-key done" /> erledigt</span>
          <span><i className="cal-key planned" /> geplant</span>
          <span>R = Ruhetag</span>
        </div>
        {plannedPast.length > 0 && (
          <p className="small muted">
            Diesen Monat {kept} von {plannedPast.length} geplanten Trainings gemacht.
          </p>
        )}
        {events?.length === 0 && done.length === 0 && (
          <p className="small muted">Tippe auf einen Tag, um ein Training, einen Ruhetag oder einen Termin einzutragen. Erledigte Workouts erscheinen automatisch.</p>
        )}
      </div>

      {day && (
        <DaySheet
          day={day}
          today={today}
          info={byDay.get(day) ?? { events: [], workouts: [] }}
          plans={plans}
          onClose={() => setDay(null)}
          onChanged={load}
          onStart={(p) => {
            setDay(null);
            onStart(p);
          }}
        />
      )}
    </>
  );
}

function DaySheet({
  day,
  today,
  info,
  plans,
  onClose,
  onChanged,
  onStart,
}: {
  day: string;
  today: string;
  info: { events: CalendarEvent[]; workouts: Workout[] };
  plans: Plan[];
  onClose: () => void;
  onChanged: () => void;
  onStart: (p: Plan) => void;
}) {
  const [kind, setKind] = useState<CalendarKind>('training');
  const [planId, setPlanId] = useState<string>(plans[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setError(null);
    if (kind === 'termin' && !title.trim()) return setError('Bitte gib dem Termin einen Namen.');
    setBusy(true);
    const plan = plans.find((p) => p.id === planId);
    const { error } = await supabase.from('calendar_events').insert({
      event_date: day,
      kind,
      plan_id: kind === 'training' && plan ? plan.id : null,
      title: title.trim() || (kind === 'training' ? plan?.name ?? 'Training' : null),
      note: note.trim() || null,
    });
    setBusy(false);
    if (error) return setError(errorText(error));
    setTitle('');
    setNote('');
    onChanged();
  }

  async function remove(e: CalendarEvent) {
    setBusy(true);
    const { error } = await supabase.from('calendar_events').delete().eq('id', e.id);
    setBusy(false);
    if (error) return setError(errorText(error));
    onChanged();
  }

  return (
    <Sheet title={formatDateB(day, { weekday: 'long', day: 'numeric', month: 'long' })} onClose={onClose} busy={busy}>
      {info.workouts.length > 0 && (
        <div className="stack">
          {info.workouts.map((w) => (
            <div className="entry-btn row-between" key={w.id}>
              <span>✓ {w.plan_name ?? 'Workout'}</span>
              <span className="muted small">{durationMinutes(w.started_at, w.finished_at)}&nbsp;Min.</span>
            </div>
          ))}
        </div>
      )}
      {info.events.length > 0 && (
        <div className="stack">
          {info.events.map((e) => {
            const plan = plans.find((p) => p.id === e.plan_id);
            return (
              <div className="entry-btn row-between" key={e.id}>
                <span>
                  <Glyph e={KIND_EMOJI[e.kind]} /> {e.title ?? KIND_LABELS[e.kind]}
                  {e.note && <span className="muted small"> · {e.note}</span>}
                </span>
                <span className="sheet-actions">
                  {plan && day === today && info.workouts.length === 0 && (
                    <button className="btn small" onClick={() => onStart(plan)}>Starten</button>
                  )}
                  {e.kind === 'gemeinsam' ? (
                    <span className="muted small">im „Wir“-Tab</span>
                  ) : (
                    <button className="icon-btn" disabled={busy} onClick={() => remove(e)} aria-label={`${e.title ?? KIND_LABELS[e.kind]} entfernen`}>✕</button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {info.workouts.length === 0 && info.events.length === 0 && <p className="muted">Noch nichts eingetragen.</p>}

      <div className="card-title">Eintragen</div>
      <div className="segmented">
        {ADD_KINDS.map((k) => (
          <button key={k} aria-pressed={kind === k} className={kind === k ? 'active' : ''} onClick={() => setKind(k)}>
            {KIND_LABELS[k]}
          </button>
        ))}
      </div>
      {kind === 'training' && plans.length > 0 && (
        <label>
          Plan
          <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="">Ohne Plan</option>
          </select>
        </label>
      )}
      {(kind === 'termin' || (kind === 'training' && !planId)) && (
        <label>
          {kind === 'termin' ? 'Name' : 'Bezeichnung (optional)'}
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'termin' ? 'z. B. Physio' : 'z. B. Laufen'} />
        </label>
      )}
      <label>
        Notiz (optional)
        <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={add}>{KIND_LABELS[kind]} eintragen</button>
    </Sheet>
  );
}
