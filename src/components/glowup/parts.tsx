import { useEffect, useMemo, useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { WEEKDAYS, formatDateB } from '../../lib/habits';
import { signedUrls } from '../../lib/photos';
import type { ProgressPhoto } from '../../lib/types';
import {
  KIND_HINT,
  areaInfo,
  calendar,
  dayResult,
  doneKey,
  summary,
  tasksOn,
  weekRange,
  type CellState,
  type Pause,
  type Program,
  type ProgramTimeline,
  type Reflection,
  type Task,
} from '../../lib/glowup';

const R = 24;
const C = 2 * Math.PI * R;

/** Fortschrittsring; mit icon (Pause, Start folgt) ohne Füllung */
export function Ring({ done, total, icon }: { done: number; total: number; icon?: string }) {
  const pct = icon || !total ? 0 : done / total;
  const complete = !icon && total > 0 && done === total;
  return (
    <div className={`ring${complete ? ' done' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 56 56">
        <circle className="ring-bg" cx="28" cy="28" r={R} />
        <circle className="ring-fg" cx="28" cy="28" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
      </svg>
      <span className="ring-text">{icon ?? (complete ? '✓' : `${done}/${total}`)}</span>
    </div>
  );
}

// ---------- Aufgabenliste eines Tages ----------

interface TaskListProps {
  tasks: Task[];
  day: string;
  done: Set<string>;
  pop: string | null;
  onToggle: (t: Task) => void;
}

export function TaskList({ tasks, day, done, pop, onToggle }: TaskListProps) {
  const list = tasksOn(tasks, day);
  if (!list.length) return <p className="muted small">Für diesen Tag sind keine Aufgaben geplant.</p>;
  return (
    <ul className="plain habit-list">
      {list.map((t) => {
        const isDone = done.has(doneKey(t.id, day));
        const cls = `habit-row${isDone ? ' done' : ''}${pop === t.id ? ' pop' : ''}${t.kind !== 'eigen' ? ' auto' : ''}`;
        const inner = (
          <>
            <span className="habit-check" aria-hidden="true">{isDone ? '✓' : ''}</span>
            <span className="habit-emoji" aria-hidden="true">{t.emoji}</span>
            <span className="habit-text">
              <span className="habit-name">{t.title}</span>
              <span className="habit-sub">
                {areaInfo(t.area).label} · {t.kind === 'eigen' ? (isDone ? 'erledigt' : 'antippen zum Abhaken') : isDone ? 'automatisch erledigt' : KIND_HINT[t.kind]}
              </span>
            </span>
          </>
        );
        return (
          <li key={t.id} className={cls}>
            {t.kind === 'eigen' ? (
              <button className="habit-toggle" aria-pressed={isDone} onClick={() => onToggle(t)}>
                {inner}
              </button>
            ) : (
              <div className="habit-toggle" role="status" aria-label={`${t.title}: ${isDone ? 'erledigt' : 'noch offen'}`}>
                {inner}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// ---------- Kalender ----------

const CELL_LABEL: Record<CellState, string> = {
  aussen: '',
  pause: 'Pause',
  zukunft: 'kommt noch',
  frei: 'frei',
  voll: 'alles erledigt',
  gut: 'geschafft',
  teil: 'teilweise',
  offen: 'heute, läuft noch',
  leer: 'nicht geschafft',
};

export function ProgramCalendar({ tl, pauses, tasks, done, today }: { tl: ProgramTimeline; pauses: Pause[]; tasks: Task[]; done: Set<string>; today: string }) {
  const weeks = useMemo(() => calendar(tl, pauses, tasks, done, today), [tl, pauses, tasks, done, today]);
  return (
    <div className="stack">
      <div className="gcal" role="grid" aria-label="Programmkalender">
        <div className="gcal-row gcal-head" role="row">
          {WEEKDAYS.map((w) => (
            <span key={w} role="columnheader">{w}</span>
          ))}
        </div>
        {weeks.map((row) => (
          <div className="gcal-row" role="row" key={row[0].date}>
            {row.map((c) => (
              <span
                key={c.date}
                role="gridcell"
                className={`gcal-cell ${c.state}${c.today ? ' today' : ''}`}
                aria-label={c.state === 'aussen' ? undefined : `${formatDateB(c.date, { day: 'numeric', month: 'long' })}: ${CELL_LABEL[c.state]}${c.pct && c.state !== 'zukunft' ? `, ${c.pct} %` : ''}`}
              >
                {c.state === 'aussen' ? '' : c.state === 'pause' ? '⏸' : Number(c.date.slice(8))}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="gcal-legend muted small">
        <span><i className="gcal-dot voll" /> alles</span>
        <span><i className="gcal-dot gut" /> geschafft (≥ 80 %)</span>
        <span><i className="gcal-dot teil" /> teilweise</span>
        <span><i className="gcal-dot pause" /> Pause</span>
      </div>
    </div>
  );
}

// ---------- Wochenreflexion ----------

const MOODS = ['😣', '😕', '😐', '🙂', '😄'];

export function ReflectionSheet({ program, tl, week, existing, userId, onClose, onSaved }: {
  program: Program;
  tl: ProgramTimeline;
  week: number;
  existing: Reflection | null;
  userId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [mood, setMood] = useState<number | null>(existing?.mood ?? null);
  const [good, setGood] = useState(existing?.good ?? '');
  const [hard, setHard] = useState(existing?.hard ?? '');
  const [next, setNext] = useState(existing?.next_focus ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const range = weekRange(tl, week);

  async function save() {
    setBusy(true);
    setError(null);
    const row = { mood, good: good.trim() || null, hard: hard.trim() || null, next_focus: next.trim() || null };
    const { error: e } = existing
      ? await supabase.from('glowup_reflections').update(row).eq('id', existing.id)
      : await supabase.from('glowup_reflections').insert({ ...row, program_id: program.id, user_id: userId, week_no: week });
    setBusy(false);
    if (e) return setError(errorText(e));
    onSaved();
  }

  const empty = mood === null && !good.trim() && !hard.trim() && !next.trim();

  return (
    <Sheet title={`Woche ${week} – Rückblick`} onClose={onClose} busy={busy}>
      <div className="stack">
        {range && <p className="muted small">{formatDateB(range.from)} – {formatDateB(range.to)} · nur für dich sichtbar</p>}
        <div className="label">
          Wie war die Woche?
          <div className="mood-row" role="group" aria-label="Stimmung">
            {MOODS.map((m, i) => (
              <button key={m} className={`chip${mood === i + 1 ? ' active' : ''}`} aria-pressed={mood === i + 1} aria-label={`Stimmung ${i + 1} von 5`} onClick={() => setMood(mood === i + 1 ? null : i + 1)}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <label>
          Was lief gut?
          <textarea rows={2} maxLength={500} value={good} onChange={(e) => setGood(e.target.value)} />
        </label>
        <label>
          Was war schwierig?
          <textarea rows={2} maxLength={500} value={hard} onChange={(e) => setHard(e.target.value)} />
        </label>
        <label>
          Worauf achtest du nächste Woche?
          <textarea rows={2} maxLength={500} value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy || empty} onClick={save}>
          {busy ? 'Speichert …' : 'Speichern'}
        </button>
      </div>
    </Sheet>
  );
}

export function ReflectionList({ items, onOpen }: { items: Reflection[]; onOpen?: (r: Reflection) => void }) {
  if (!items.length) return null;
  return (
    <ul className="plain reflection-list">
      {items.map((r) => (
        <li key={r.id}>
          <div className="row between">
            <strong>Woche {r.week_no} {r.mood ? MOODS[r.mood - 1] : ''}</strong>
            {onOpen && (
              <button className="btn-link" onClick={() => onOpen(r)}>
                Bearbeiten
              </button>
            )}
          </div>
          {r.good && <p className="small"><span className="muted">Gut: </span>{r.good}</p>}
          {r.hard && <p className="small"><span className="muted">Schwierig: </span>{r.hard}</p>}
          {r.next_focus && <p className="small"><span className="muted">Nächster Fokus: </span>{r.next_focus}</p>}
        </li>
      ))}
    </ul>
  );
}

// ---------- Vorher-/Nachher-Fotos ----------

export function usePhotos(userId: string, ids: (string | null)[]) {
  const [photos, setPhotos] = useState<ProgressPhoto[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = ids.join(',');
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('progress_photos').select('*').eq('user_id', userId).order('taken_on', { ascending: false }).limit(60);
      if (error) return setPhotos([]);
      const list = data as ProgressPhoto[];
      setPhotos(list);
      setUrls(await signedUrls(list.map((p) => p.storage_path)));
    })();
  }, [userId, key]);
  return { photos, urls };
}

export function PhotoPair({ before, after, urls }: { before: ProgressPhoto | null; after: ProgressPhoto | null; urls: Record<string, string> }) {
  return (
    <div className="photo-pair">
      {[['Vorher', before], ['Nachher', after]].map(([label, p]) => {
        const ph = p as ProgressPhoto | null;
        return (
          <figure key={label as string}>
            {ph && urls[ph.storage_path] ? <img src={urls[ph.storage_path]} alt={`${label} – ${formatDateB(ph.taken_on)}`} /> : <div className="photo-empty">–</div>}
            <figcaption className="muted small">{label as string}{ph ? ` · ${formatDateB(ph.taken_on)}` : ''}</figcaption>
          </figure>
        );
      })}
    </div>
  );
}

export function PhotoPickSheet({ title, photos, urls, selected, onPick, onClose }: {
  title: string;
  photos: ProgressPhoto[];
  urls: Record<string, string>;
  selected: string | null;
  onPick: (id: string | null) => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  async function pick(id: string | null) {
    setBusy(true);
    await onPick(id);
    setBusy(false);
  }
  return (
    <Sheet title={title} onClose={onClose} busy={busy}>
      <div className="stack">
        <p className="muted small">Aus deinen Fortschrittsfotos. Sie bleiben privat, außer du hast sie dort für deinen Partner freigegeben.</p>
        <div className="photo-pick-grid">
          {photos.map((p) => (
            <button key={p.id} className={`photo-pick${selected === p.id ? ' on' : ''}`} aria-pressed={selected === p.id} disabled={busy} onClick={() => pick(p.id)}>
              {urls[p.storage_path] ? <img src={urls[p.storage_path]} alt="" /> : <span className="photo-empty">…</span>}
              <span className="small">{formatDateB(p.taken_on)}</span>
            </button>
          ))}
        </div>
        {selected && (
          <button className="btn secondary" disabled={busy} onClick={() => pick(null)}>
            Auswahl entfernen
          </button>
        )}
      </div>
    </Sheet>
  );
}

// ---------- Abschlussübersicht ----------

export function SummaryView({ program, tl, tasks, done, reflections, today, userId }: {
  program: Program;
  tl: ProgramTimeline;
  tasks: Task[];
  done: Set<string>;
  reflections: Reflection[];
  today: string;
  userId: string;
}) {
  const s = useMemo(() => summary(tl, tasks, done, today), [tl, tasks, done, today]);
  const { urls, photos } = usePhotos(userId, [program.before_photo_id, program.after_photo_id]);
  const before = photos?.find((p) => p.id === program.before_photo_id) ?? null;
  const after = photos?.find((p) => p.id === program.after_photo_id) ?? null;
  const last = program.ended_on && program.ended_on < tl.endDate ? program.ended_on : tl.endDate;
  return (
    <div className="stack">
      <p className="muted small">
        {formatDateB(tl.days[0] ?? program.start_date)} – {formatDateB(last)}
        {program.status === 'beendet' ? ' · vorzeitig beendet' : ''}
        {tl.pausedDays ? ` · ${tl.pausedDays} Pausentage` : ''}
      </p>
      <div className="stats three">
        <div className="stat">
          <div className="stat-value">{s.successDays}<span className="stat-of"> / {s.plannedDays}</span></div>
          <div className="stat-label">Tage geschafft</div>
        </div>
        <div className="stat">
          <div className="stat-value">{s.rate ?? '–'}{s.rate !== null ? ' %' : ''}</div>
          <div className="stat-label">Aufgaben erledigt</div>
        </div>
        <div className="stat">
          <div className="stat-value">{s.longestStreak}</div>
          <div className="stat-label">längste Serie</div>
        </div>
      </div>
      {s.best && (
        <p>
          🏅 Am beständigsten: <strong>{s.best.task.emoji} {s.best.task.title}</strong> ({s.best.done} von {s.best.planned} Tagen)
        </p>
      )}
      {s.perArea.length > 0 && (
        <div className="stack">
          <div className="card-title small-title">Bereiche</div>
          {s.perArea.map((a) => (
            <div key={a.area}>
              <div className="row between small">
                <span>{areaInfo(a.area).emoji} {areaInfo(a.area).label}</span>
                <span>{a.rate} %</span>
              </div>
              <div className="bar"><span style={{ width: `${a.rate}%` }} /></div>
            </div>
          ))}
        </div>
      )}
      {s.perTask.length > 0 && (
        <details>
          <summary className="btn-link">Alle Aufgaben</summary>
          <ul className="plain">
            {s.perTask.map((t) => (
              <li key={t.task.id}>
                <span>{t.task.emoji} {t.task.title}</span>
                <span className="muted">{t.done}/{t.planned}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {program.goals.length > 0 && (
        <div className="stack">
          <div className="card-title small-title">Deine Ziele</div>
          <ul className="plain goal-list">
            {program.goals.map((g) => (
              <li key={g}>🎯 {g}</li>
            ))}
          </ul>
        </div>
      )}
      {(before || after) && <PhotoPair before={before} after={after} urls={urls} />}
      {reflections.length > 0 && (
        <div className="stack">
          <div className="card-title small-title">Deine Reflexionen</div>
          <ReflectionList items={reflections} />
        </div>
      )}
    </div>
  );
}

/** Heutiges Ergebnis kompakt (für Kopf und Widget) */
export function todayInfo(tasks: Task[], day: string, done: Set<string>) {
  return dayResult(tasks, day, done);
}
