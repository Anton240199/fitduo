import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import InfoButton from './InfoButton';
import { once } from '../lib/inflight';
import { supabase, errorText } from '../lib/supabase';
import { fetchAll } from '../lib/fetchAll';
import {
  MILESTONES,
  addDaysB,
  berlinToday,
  countsOn,
  formatDateB,
  isMissingTable,
  logMap,
  milestoneText,
  mondayOf,
  prefersReducedMotion,
  scheduleText,
  streakInfo,
  unit,
  weekCount,
  type Habit,
  type HabitLog,
} from '../lib/habits';
import { burst, celebrate } from '../lib/confetti';
import HabitEditor from './HabitEditor';
import HabitDetail from './HabitDetail';
import { HABITS_CHANGED, notifyHabits } from '../lib/useHealth';
import { Glyph } from './Icon';

type Status = 'loading' | 'ready' | 'missing' | 'error';

/** Lädt die eigenen Gewohnheiten (auch archivierte) und alle eigenen Logs. */
export async function loadOwnHabits(userId: string) {
  const [h, l] = await Promise.all([
    once(`habits:${userId}`, () => supabase.from('habits').select('*').eq('user_id', userId).order('created_at')),
    fetchAll<HabitLog>((a, b) =>
      supabase.from('habit_logs').select('habit_id, user_id, date, done', { count: 'exact' }).eq('user_id', userId).order('date').order('habit_id').range(a, b),
    ),
  ]);
  const err = h.error ?? l.error;
  return {
    habits: (h.data ?? []) as Habit[],
    logs: l.data ?? [],
    missing: Boolean(err && isMissingTable(err.code)),
    error: err ? errorText(err) : null,
  };
}

export default function HabitsToday({ userId }: { userId: string }) {
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [today, setToday] = useState(berlinToday());
  const [day, setDay] = useState<'heute' | 'gestern'>('heute');
  const [editor, setEditor] = useState<{ habit?: Habit } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [popId, setPopId] = useState<string | null>(null);
  const [moment, setMoment] = useState<{ emoji: string; text: string } | null>(null);
  const [allDone, setAllDone] = useState(false);
  const ringRef = useRef<HTMLDivElement>(null);
  const queue = useRef<Map<string, Promise<unknown>>>(new Map());
  const shownMilestones = useRef<Set<string>>(new Set());
  const timers = useRef<number[]>([]);

  const load = useCallback(async () => {
    const r = await loadOwnHabits(userId);
    if (r.missing) return setStatus('missing');
    if (r.error) {
      setError(r.error);
      return setStatus('error');
    }
    setHabits(r.habits);
    setLogs(r.logs);
    setStatus('ready');
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  // Routinen-Schritte können Gewohnheiten abhaken → hier nachladen
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent).detail !== 'today') load();
    };
    window.addEventListener(HABITS_CHANGED, on);
    return () => window.removeEventListener(HABITS_CHANGED, on);
  }, [load]);

  // Tageswechsel (Mitternacht in Berlin) mitbekommen, wenn die App offen bleibt
  useEffect(() => {
    const check = () => setToday(berlinToday());
    const id = window.setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const date = day === 'heute' ? today : addDaysB(today, -1);
  const maps = useMemo(() => {
    const m = new Map<string, Map<string, boolean>>();
    for (const h of habits) m.set(h.id, logMap(logs, h.id));
    return m;
  }, [habits, logs]);
  const mapOf = (id: string) => maps.get(id) ?? new Map<string, boolean>();

  const active = habits.filter((h) => !h.archived && h.start_date <= date);
  const archived = habits.filter((h) => h.archived);
  const planned = active.filter((h) => countsOn(h, mapOf(h.id), date));
  const free = active.filter((h) => !planned.includes(h));
  const doneCount = planned.filter((h) => mapOf(h.id).get(date) === true).length;

  function setLog(habitId: string, d: string, value: boolean | undefined) {
    setLogs((ls) => {
      const rest = ls.filter((l) => !(l.habit_id === habitId && l.date === d));
      return value === undefined ? rest : [...rest, { habit_id: habitId, user_id: userId, date: d, done: value }];
    });
  }

  /** Schreibt nacheinander pro Gewohnheit, damit schnelles Doppeltippen in der richtigen Reihenfolge ankommt. */
  function persist(habitId: string, d: string, value: boolean | undefined, previous: boolean | undefined) {
    const key = `${habitId}:${d}`;
    const prev = queue.current.get(key) ?? Promise.resolve();
    const next = prev.then(async () => {
      const { error } =
        value === undefined
          ? await supabase.from('habit_logs').delete().eq('habit_id', habitId).eq('date', d)
          : await supabase
              .from('habit_logs')
              .upsert({ habit_id: habitId, user_id: userId, date: d, done: value }, { onConflict: 'habit_id,date' });
      if (error) {
        setLog(habitId, d, previous);
        setError(`Speichern hat nicht geklappt: ${errorText(error)}`);
      } else notifyHabits('today');
    });
    queue.current.set(key, next);
  }

  function toggle(h: Habit, el: HTMLElement | null) {
    setError(null);
    const map = mapOf(h.id);
    const previous = map.get(date);
    const value = previous === true ? undefined : true;
    const before = streakInfo(h, map, today).current;
    const wasAllDone = planned.length > 0 && doneCount === planned.length;

    setLog(h.id, date, value);
    persist(h.id, date, value, previous);
    if (value !== true) return setAllDone(false);

    // Belohnung: Häkchen-Pop, Funken, ggf. Meilenstein und Tagesabschluss
    setPopId(h.id);
    later(() => setPopId((p) => (p === h.id ? null : p)), 700);
    const check = el?.querySelector('.habit-check')?.getBoundingClientRect();
    if (check) burst(check.left + check.width / 2, check.top + check.height / 2, 16, 0.8);

    const nextMap = new Map(map).set(date, true);
    const after = streakInfo(h, nextMap, today).current;
    const msKey = `${h.id}:${after}`;
    if (after > before && MILESTONES.includes(after) && !shownMilestones.current.has(msKey)) {
      shownMilestones.current.add(msKey);
      later(() => {
        setMoment({ emoji: after >= 30 ? '🏆' : '🔥', text: milestoneText(h, after) });
        celebrate();
      }, 250);
      later(() => setMoment(null), 2400);
    }

    const nowDone = planned.filter((p) => (p.id === h.id ? true : mapOf(p.id).get(date) === true)).length;
    const willBePlanned = planned.some((p) => p.id === h.id);
    if (!wasAllDone && willBePlanned && nowDone === planned.length) {
      later(() => {
        setAllDone(true);
        const r = ringRef.current?.getBoundingClientRect();
        if (r) burst(r.left + r.width / 2, r.top + r.height / 2, 28, 1.2);
      }, 350);
    }
  }

  function relapse(h: Habit) {
    const previous = mapOf(h.id).get(today);
    setLog(h.id, today, false);
    persist(h.id, today, false, previous);
    setAllDone(false);
  }

  if (status === 'missing') {
    return (
      <section className="card stack">
        <div className="card-title">Gewohnheiten sind noch nicht eingerichtet</div>
        <p className="muted small">Bitte Migration 004 (supabase/migrations/004_habits.sql) im Supabase SQL Editor ausführen, dann neu laden.</p>
        <button className="btn secondary" onClick={() => { setStatus('loading'); load(); }}>Erneut laden</button>
      </section>
    );
  }

  const detail = habits.find((h) => h.id === detailId) ?? null;
  const pct = planned.length ? doneCount / planned.length : 0;
  const R = 24;
  const C = 2 * Math.PI * R;
  const complete = planned.length > 0 && doneCount === planned.length;

  return (
    <section className="habits" aria-label="Gewohnheiten">
      <div className="section-head">
        <h2>Gewohnheiten</h2>
        {status === 'ready' && <button className="btn-link" onClick={() => setEditor({})}>+ Neu</button>}
      </div>

      {status === 'loading' && (
        <div className="stack" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="habit-row skeleton-row"><span className="skeleton-line" /></div>
          ))}
        </div>
      )}

      {status === 'error' && (
        <div className="card stack">
          <p className="error">{error}</p>
          <button className="btn secondary" onClick={() => { setStatus('loading'); load(); }}>Erneut laden</button>
        </div>
      )}

      {status === 'ready' && habits.filter((h) => !h.archived).length === 0 && (
        <div className="card stack empty">
          <div className="empty-emoji"><Glyph e="🌱" /></div>
          <p>Noch keine Gewohnheiten – leg die erste an.</p>
          <p className="muted small">Zum Beispiel „Genug Wasser trinken“ oder „Keine Süßigkeiten“ – mit einem Fingertipp.</p>
          <button className="btn" onClick={() => setEditor({})}>+ Gewohnheit anlegen</button>
        </div>
      )}

      {status === 'ready' && habits.some((h) => !h.archived) && (
        <>
          <div className={`card habit-summary${complete ? ' complete' : ''}${allDone ? ' celebrate' : ''}`}>
            <div className="ring" ref={ringRef} aria-hidden="true">
              <svg viewBox="0 0 56 56">
                <circle className="ring-bg" cx="28" cy="28" r={R} />
                <circle className="ring-fg" cx="28" cy="28" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
              </svg>
              <span className="ring-text">{complete ? '✓' : `${doneCount}/${planned.length}`}</span>
            </div>
            <div className="habit-summary-text" aria-live="polite">
              <div className="card-title">
                {planned.length === 0
                  ? 'Heute ist nichts geplant'
                  : complete
                    ? 'Alles geschafft!'
                    : `${doneCount} von ${planned.length} geschafft`}
              </div>
              <div className="muted small">
                {complete && allDone ? 'Stark – der Tag ist erledigt. 🎉' : day === 'heute' ? 'Tippe eine Zeile zum Abhaken.' : `Nachtragen für ${formatDateB(date, { weekday: 'long', day: 'numeric', month: 'long' })}`}{' '}
                <InfoButton topic="streak" />
              </div>
            </div>
          </div>

          <div className="segmented mini" role="group" aria-label="Tag wählen">
            <button aria-pressed={day === 'heute'} className={day === 'heute' ? 'active' : ''} onClick={() => { setDay('heute'); setAllDone(false); }}>Heute</button>
            <button aria-pressed={day === 'gestern'} className={day === 'gestern' ? 'active' : ''} onClick={() => { setDay('gestern'); setAllDone(false); }}>Gestern nachtragen</button>
          </div>

          {error && <p className="error small">{error}</p>}

          <ul className="habit-list">
            {planned.map((h) => (
              <HabitRow
                key={h.id}
                habit={h}
                map={mapOf(h.id)}
                date={date}
                today={today}
                pop={popId === h.id}
                onToggle={(el) => toggle(h, el)}
                onOpen={() => setDetailId(h.id)}
              />
            ))}
          </ul>

          {free.length > 0 && (
            <p className="muted small free-line">
              {day === 'heute' ? 'Heute frei' : 'An diesem Tag frei'}:{' '}
              {free.map((h, i) => (
                <span key={h.id}>
                  {i > 0 && ', '}
                  <button className="link-inline" onClick={() => setDetailId(h.id)}><Glyph e={h.emoji} /> {h.name}</button>
                  {h.schedule.kind === 'weekly' ? ' (Wochenziel erreicht)' : ''}
                </span>
              ))}
            </p>
          )}

          {archived.length > 0 && (
            <div>
              <button className="btn-link" onClick={() => setShowArchive((s) => !s)}>
                {showArchive ? 'Archiv ausblenden' : `Archiv (${archived.length})`}
              </button>
              {showArchive && (
                <ul className="plain">
                  {archived.map((h) => (
                    <li key={h.id}>
                      <button className="link-inline" onClick={() => setDetailId(h.id)}><Glyph e={h.emoji} /> {h.name}</button>
                      <span className="muted small">längster Streak {streakInfo(h, mapOf(h.id), today).longest}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      {moment && (
        <div className="milestone" role="status" aria-live="assertive">
          <div className="milestone-card">
            <div className="milestone-emoji" aria-hidden="true"><Glyph e={moment.emoji} /></div>
            <div className="milestone-text">{moment.text}</div>
            <div className="milestone-sub">Meilenstein erreicht – weiter so!</div>
          </div>
        </div>
      )}

      {detail && !editor && (
        <HabitDetail
          habit={detail}
          map={mapOf(detail.id)}
          today={today}
          onClose={() => setDetailId(null)}
          onEdit={() => setEditor({ habit: detail })}
          onUpdated={(u) => setHabits((hs) => hs.map((x) => (x.id === u.id ? u : x)))}
          onRelapse={() => relapse(detail)}
        />
      )}

      {editor && (
        <HabitEditor
          userId={userId}
          habit={editor.habit}
          existing={habits}
          onClose={(saved) => {
            setEditor(null);
            if (!saved) return;
            notifyHabits('today');
            setHabits((hs) => (hs.some((x) => x.id === saved.id) ? hs.map((x) => (x.id === saved.id ? saved : x)) : [...hs, saved]));
          }}
        />
      )}
    </section>
  );
}

interface RowProps {
  habit: Habit;
  map: Map<string, boolean>;
  date: string;
  today: string;
  pop: boolean;
  onToggle: (el: HTMLElement | null) => void;
  onOpen: () => void;
}

function HabitRow({ habit: h, map, date, today, pop, onToggle, onOpen }: RowProps) {
  const ref = useRef<HTMLLIElement>(null);
  const v = map.get(date);
  const done = v === true;
  const info = streakInfo(h, map, today);
  let sub: string;
  if (h.schedule.kind === 'weekly') sub = `${weekCount(map, mondayOf(date))} von ${h.schedule.times} diese Woche`;
  else if (v === false) sub = 'Neuer Start heute 🌱';
  else if (done) sub = h.type === 'avoid' ? (date === today ? 'Heute durchgehalten' : 'Durchgehalten') : date === today ? 'Heute gemacht' : 'Gemacht';
  else sub = h.type === 'avoid' ? 'Durchgehalten? Antippen' : scheduleText(h.schedule);

  return (
    <li ref={ref} className={`habit-row${done ? ' done' : ''}${v === false ? ' relapse' : ''}${pop ? ' pop' : ''}`}>
      <button className="habit-toggle" aria-pressed={done} onClick={() => onToggle(ref.current)}>
        <span className="habit-check" aria-hidden="true">{done ? '✓' : ''}</span>
        <span className="habit-emoji" aria-hidden="true"><Glyph e={h.emoji} /></span>
        <span className="habit-text">
          <span className="habit-name">{h.name}</span>
          <span className="habit-sub">{sub}</span>
        </span>
        <Streak value={info.current} label={unit(h, info.current)} />
      </button>
      <button className="habit-more" onClick={onOpen} aria-label={`Details zu ${h.name}`}>›</button>
    </li>
  );
}

/** Flamme mit Zahl. Steigt der Wert, zählt sie kurz hoch. */
function Streak({ value, label }: { value: number; label: string }) {
  const [shown, setShown] = useState(value);
  const [bump, setBump] = useState(false);
  const prev = useRef(value);

  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (value <= from || prefersReducedMotion()) {
      setShown(value);
      if (value > from) {
        setBump(true);
        const t = window.setTimeout(() => setBump(false), 400);
        return () => window.clearTimeout(t);
      }
      return;
    }
    // hochzählen: höchstens ~600 ms
    const steps = Math.min(value - from, 8);
    let i = 0;
    setBump(true);
    const id = window.setInterval(() => {
      i++;
      setShown(i >= steps ? value : Math.round(from + ((value - from) * i) / steps));
      if (i >= steps) {
        window.clearInterval(id);
        window.setTimeout(() => setBump(false), 300);
      }
    }, 70);
    return () => window.clearInterval(id);
  }, [value]);

  if (value === 0 && shown === 0) return <span className="streak zero" aria-hidden="true" />;
  return (
    <span className={`streak${bump ? ' bump' : ''}`} aria-label={`Streak: ${value} ${label}`}>
      <span className="flame" aria-hidden="true"><Glyph e="🔥" /></span>
      <span className="streak-num" key={shown}>{shown}</span>
    </span>
  );
}
