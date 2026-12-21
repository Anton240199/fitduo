import { useEffect, useMemo, useRef, useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { addDaysB, formatDateB } from '../../lib/habits';
import { celebrate } from '../../lib/confetti';
import { firstTime } from '../../lib/useTogether';
import { loadProgramDetails, MISSING_010, useGlowup } from '../../lib/useGlowup';
import {
  areaInfo,
  dayResult,
  dueReflections,
  openPause,
  programStreak,
  timeline,
  todayText,
  type Pause,
  type Program,
  type Reflection,
  type Task,
} from '../../lib/glowup';
import ProgramWizard from './ProgramWizard';
import TaskPicker, { draftKey, type TaskDraft } from './TaskPicker';
import { PhotoPair, PhotoPickSheet, ProgramCalendar, ReflectionList, ReflectionSheet, Ring, SummaryView, TaskList, usePhotos } from './parts';
import { Glyph } from '../Icon';

interface Props {
  userId: string;
  /** Zum Bereich „Fotos“ wechseln (für Vorher-/Nachher-Fotos) */
  onPhotos: () => void;
}

export default function GlowupSection({ userId, onPhotos }: Props) {
  const g = useGlowup(userId);
  const { data, tl, today } = g;
  const p = data.current;
  const [wizard, setWizard] = useState(false);
  const [day, setDay] = useState<'heute' | 'gestern'>('heute');
  const [pop, setPop] = useState<string | null>(null);
  const [reflect, setReflect] = useState<{ week: number; existing: Reflection | null } | null>(null);
  const [manage, setManage] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [undoEnd, setUndoEnd] = useState<Program | null>(null);
  const [pick, setPick] = useState<'before' | 'after' | null>(null);
  const [history, setHistory] = useState<Program | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const finishing = useRef(new Set<string>());
  const photos = usePhotos(userId, [p?.before_photo_id ?? null, p?.after_photo_id ?? null]);

  // Programm ist durch → als abgeschlossen markieren (einmal) und feiern
  useEffect(() => {
    if (!p || !tl || tl.state !== 'vorbei' || finishing.current.has(p.id)) return;
    finishing.current.add(p.id);
    supabase
      .from('glowup_programs')
      .update({ status: 'abgeschlossen' })
      .eq('id', p.id)
      .eq('status', 'aktiv')
      .then(({ error }) => {
        if (error) return g.setError(errorText(error));
        if (firstTime(`glowup-ende:${p.id}`)) {
          celebrate();
          setToast(`${p.emoji} ${p.title} abgeschlossen – stark durchgezogen!`);
        }
        g.reload();
      });
  }, [p, tl, g]);

  const yesterday = addDaysB(today, -1);
  const canYesterday = Boolean(tl && tl.days.includes(yesterday));
  const date = day === 'gestern' && canYesterday ? yesterday : today;
  const result = useMemo(() => dayResult(data.tasks, date, data.done), [data.tasks, date, data.done]);
  const streak = useMemo(() => (tl ? programStreak(tl, data.tasks, data.done, today) : { current: 0, longest: 0 }), [tl, data.tasks, data.done, today]);
  const due = useMemo(() => (tl ? dueReflections(tl, data.reflections, today) : []), [tl, data.reflections, today]);
  const finished = data.programs.filter((x) => x.status !== 'aktiv');
  // Gerade beendetes Programm (letzte 14 Tage) direkt mit Übersicht zeigen
  const recent = [...finished].sort((a, b) => (b.ended_on ?? '').localeCompare(a.ended_on ?? ''))[0];
  const recentShown = recent && recent.ended_on && recent.ended_on >= addDaysB(today, -14) ? recent : null;

  async function onToggle(t: Task) {
    const before = dayResult(data.tasks, date, data.done);
    const nowDone = await g.toggle(t, date);
    if (nowDone) {
      setPop(t.id);
      window.setTimeout(() => setPop(null), 500);
      // Tag zum ersten Mal geschafft → kleine Feier (einmal pro Tag)
      const after = before.done + 1;
      if (p && before.total && after / before.total >= 0.8 && !before.ok && firstTime(`glowup-tag:${p.id}:${date}`)) celebrate();
    }
  }

  async function pause() {
    if (!p) return;
    setBusy(true);
    const { error } = await supabase.from('glowup_pauses').insert({ program_id: p.id, user_id: userId, start_date: today });
    setBusy(false);
    if (error) return g.setError(errorText(error));
    g.reload();
  }

  async function resume(open: Pause) {
    setBusy(true);
    // Heute begonnen → einfach entfernen; sonst endet die Pause gestern
    const { error } =
      open.start_date === today
        ? await supabase.from('glowup_pauses').delete().eq('id', open.id)
        : await supabase.from('glowup_pauses').update({ end_date: yesterday }).eq('id', open.id);
    setBusy(false);
    if (error) return g.setError(errorText(error));
    g.reload();
  }

  async function end() {
    if (!p) return;
    setBusy(true);
    const { error } = await supabase.from('glowup_programs').update({ status: 'beendet' }).eq('id', p.id);
    setBusy(false);
    setConfirmEnd(false);
    if (error) return g.setError(errorText(error));
    setUndoEnd(p);
    window.setTimeout(() => setUndoEnd((u) => (u?.id === p.id ? null : u)), 8000);
    g.reload();
  }

  async function undo() {
    if (!undoEnd) return;
    const { error } = await supabase.from('glowup_programs').update({ status: 'aktiv' }).eq('id', undoEnd.id);
    setUndoEnd(null);
    if (error) return g.setError(errorText(error));
    g.reload();
  }

  async function setPhoto(which: 'before' | 'after', id: string | null) {
    if (!p) return;
    const { error } = await supabase.from('glowup_programs').update(which === 'before' ? { before_photo_id: id } : { after_photo_id: id }).eq('id', p.id);
    if (error) return g.setError(errorText(error));
    setPick(null);
    g.reload();
  }

  if (g.status === 'missing') return <div className="card muted">{MISSING_010}</div>;
  if (g.status === 'loading')
    return (
      <div className="stack" aria-busy="true">
        <div className="skel-block tall" />
        <div className="skel-block" />
      </div>
    );
  if (g.status === 'error')
    return (
      <div className="card stack">
        <p className="error">{g.error}</p>
        <button className="btn secondary" onClick={g.reload}>Erneut laden</button>
      </div>
    );

  const open = openPause(data.pauses);
  const before = photos.photos?.find((x) => x.id === p?.before_photo_id) ?? null;
  const after = photos.photos?.find((x) => x.id === p?.after_photo_id) ?? null;

  return (
    <div className="stack">
      {toast && (
        <div className="pr-toast" role="status">
          <span>{toast}</span>
          <button className="btn-link" onClick={() => setToast(null)}>OK</button>
        </div>
      )}
      {undoEnd && (
        <div className="undo-toast" role="status">
          <span>Programm beendet.</span>
          <button className="btn-link" onClick={undo}>Rückgängig</button>
        </div>
      )}
      {g.error && <p className="error small" role="alert">{g.error}</p>}

      {!p && !recentShown && (
        <section className="card stack glow-intro">
          <div className="empty-emoji" aria-hidden="true"><Glyph e="✨" /></div>
          <div className="card-title">Dein Glow-up-Programm</div>
          <p className="muted small">
            14, 30 oder 90 Tage für dich: Fitness, Schlaf, Hautpflege, Lesen und mehr. Verknüpfe deine Gewohnheiten und Routinen – was du dort abhakst, zählt automatisch. Ein Tag gilt ab 80&nbsp;% als geschafft, Pausen sind jederzeit möglich.
          </p>
          <button className="btn" onClick={() => setWizard(true)}>Programm starten</button>
        </section>
      )}

      {p && tl && (
        <>
          <section className="card stack glow-head">
            <div className="row between align-start">
              <div>
                <div className="card-title"><Glyph e={p.emoji} /> {p.title}</div>
                <div className="muted small">
                  {tl.state === 'geplant'
                    ? `Start am ${formatDateB(p.start_date, { weekday: 'long', day: 'numeric', month: 'long' })}`
                    : tl.state === 'pausiert'
                      ? `Pausiert · ${tl.elapsed} von ${p.length_days} Tagen`
                      : `Tag ${tl.dayNo ?? tl.elapsed} von ${p.length_days} · bis ${formatDateB(tl.endDate, { day: 'numeric', month: 'short' })}`}
                </div>
              </div>
              <span className="badge">{p.areas.map((a) => areaInfo(a).emoji).join(' ')}</span>
            </div>
            <div className="bar" aria-label={`${tl.elapsed} von ${p.length_days} Tagen`}>
              <span style={{ width: `${Math.min(100, (tl.elapsed / p.length_days) * 100)}%` }} />
            </div>
            <div className="glow-today">
              <Ring done={result.done} total={result.total} icon={tl.state === 'pausiert' ? '⏸' : tl.state === 'geplant' ? '⏳' : undefined} />
              <div>
                <div className="card-title">
                  {tl.state === 'pausiert' ? 'Heute: Pause' : tl.state === 'geplant' ? 'Startet bald' : `${date === today ? 'Heute' : 'Gestern'}: ${result.done} von ${result.total}`}
                </div>
                <div className="muted small" aria-live="polite">{todayText(result, tl.state)}</div>
              </div>
            </div>
            <div className="stats three">
              <div className="stat">
                <div className="stat-value">{streak.current}</div>
                <div className="stat-label">Serie</div>
              </div>
              <div className="stat">
                <div className="stat-value">{streak.longest}</div>
                <div className="stat-label">längste</div>
              </div>
              <div className="stat">
                <div className="stat-value">{tl.pausedDays}</div>
                <div className="stat-label">Pausen&shy;tage</div>
              </div>
            </div>
          </section>

          {due.length > 0 && tl.state !== 'geplant' && (
            <section className="card stack invite-card">
              <div className="card-title"><Glyph e="📝" /> Woche {due[0]} geschafft</div>
              <p className="muted small">Zwei Minuten Rückblick: Was lief gut, was war schwierig, worauf achtest du als Nächstes?</p>
              <button className="btn" onClick={() => setReflect({ week: due[0], existing: null })}>Reflexion schreiben</button>
            </section>
          )}

          {tl.state !== 'geplant' && tl.state !== 'pausiert' && (
            <section className="card stack">
              <div className="card-head">
                <div className="card-title">Aufgaben</div>
                {canYesterday && (
                  <div className="segmented small-seg">
                    <button aria-pressed={day === 'heute'} className={day === 'heute' ? 'active' : ''} onClick={() => setDay('heute')}>Heute</button>
                    <button aria-pressed={day === 'gestern'} className={day === 'gestern' ? 'active' : ''} onClick={() => setDay('gestern')}>Gestern</button>
                  </div>
                )}
              </div>
              <TaskList tasks={data.tasks} day={date} done={data.done} pop={pop} onToggle={onToggle} />
            </section>
          )}

          {tl.state === 'pausiert' && open && (
            <section className="card stack">
              <div className="card-title"><Glyph e="⏸" /> Pause seit {formatDateB(open.start_date, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
              <p className="muted small">Kein Druck – Pausentage zählen nicht und verlängern das Programm. Weiter geht es, wann du willst.</p>
              <button className="btn" disabled={busy} onClick={() => resume(open)}>Ab heute fortsetzen</button>
            </section>
          )}

          {tl.state !== 'geplant' && (
            <section className="card stack">
              <div className="card-title">Kalender</div>
              <ProgramCalendar tl={tl} pauses={data.pauses} tasks={data.tasks} done={data.done} today={today} />
            </section>
          )}

          {p.goals.length > 0 && (
            <section className="card stack">
              <div className="card-title">Deine Ziele</div>
              <ul className="plain goal-list">
                {p.goals.map((x) => (
                  <li key={x}><Glyph e="🎯" /> {x}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="card stack">
            <div className="card-title">Vorher / Nachher (optional)</div>
            {photos.photos && photos.photos.length === 0 ? (
              <>
                <p className="muted small">Noch keine Fortschrittsfotos. Nimm im Bereich „Fotos“ eines auf und wähle es dann hier aus.</p>
                <button className="btn secondary" onClick={onPhotos}>Zu den Fotos</button>
              </>
            ) : (
              <>
                {(before || after) && <PhotoPair before={before} after={after} urls={photos.urls} />}
                <div className="row">
                  <button className="btn secondary small" onClick={() => setPick('before')}>{before ? 'Vorher ändern' : 'Vorher wählen'}</button>
                  <button className="btn secondary small" onClick={() => setPick('after')}>{after ? 'Nachher ändern' : 'Nachher wählen'}</button>
                </div>
              </>
            )}
          </section>

          {data.reflections.length > 0 && (
            <section className="card stack">
              <div className="card-title">Reflexionen</div>
              <ReflectionList items={[...data.reflections].reverse()} onOpen={(r) => setReflect({ week: r.week_no, existing: r })} />
            </section>
          )}

          <section className="card stack">
            <button className="btn secondary" onClick={() => setManage(true)}>Aufgaben anpassen</button>
            {tl.state === 'laeuft' && !open && (
              <button className="btn secondary" disabled={busy} onClick={pause}>Pausieren</button>
            )}
            <button className="btn-link danger-text" onClick={() => setConfirmEnd(true)}>Programm beenden</button>
          </section>
        </>
      )}

      {!p && recentShown && (
        <section className="card stack">
          <div className="card-title"><Glyph e={recentShown.status === 'abgeschlossen' ? '🎉' : '🌱'} /> <Glyph e={recentShown.emoji} /> {recentShown.title}</div>
          <ProgramSummary userId={userId} program={recentShown} today={today} />
          <button className="btn" onClick={() => setWizard(true)}>Neues Programm starten</button>
        </section>
      )}

      {finished.length > 0 && (
        <section className="card stack">
          <div className="card-title">{p ? 'Frühere Programme' : 'Deine Programme'}</div>
          <ul className="plain history-list">
            {finished.map((x) => (
              <li key={x.id}>
                <span><Glyph e={x.emoji} /> {x.title}<br /><span className="muted small">{formatDateB(x.start_date)} – {formatDateB(x.ended_on ?? x.start_date)} · {x.status === 'abgeschlossen' ? 'abgeschlossen' : 'beendet'}</span></span>
                <button className="btn-link" onClick={() => setHistory(x)}>Übersicht</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {wizard && <ProgramWizard userId={userId} today={today} onClose={() => setWizard(false)} onCreated={() => { setWizard(false); g.reload(); }} />}
      {reflect && p && tl && (
        <ReflectionSheet
          program={p}
          tl={tl}
          week={reflect.week}
          existing={reflect.existing}
          userId={userId}
          onClose={() => setReflect(null)}
          onSaved={() => { setReflect(null); g.reload(); }}
        />
      )}
      {manage && p && <ManageTasks userId={userId} program={p} tasks={data.tasks} today={today} onClose={() => setManage(false)} onChanged={g.reload} />}
      {confirmEnd && p && (
        <Sheet title="Programm beenden?" onClose={() => setConfirmEnd(false)} busy={busy}>
          <div className="stack">
            <p>Dein Fortschritt bleibt erhalten und du siehst eine Abschlussübersicht. Wenn du nur eine Auszeit brauchst, ist „Pausieren“ die bessere Wahl.</p>
            <button className="btn danger" disabled={busy} onClick={end}>Beenden</button>
            <button className="btn secondary" onClick={() => setConfirmEnd(false)}>Weitermachen</button>
          </div>
        </Sheet>
      )}
      {pick && photos.photos && (
        <PhotoPickSheet
          title={pick === 'before' ? 'Vorher-Foto' : 'Nachher-Foto'}
          photos={photos.photos}
          urls={photos.urls}
          selected={(pick === 'before' ? p?.before_photo_id : p?.after_photo_id) ?? null}
          onPick={(id) => setPhoto(pick, id)}
          onClose={() => setPick(null)}
        />
      )}
      {history && <HistorySheet userId={userId} program={history} today={today} onClose={() => setHistory(null)} />}
      {!p && !recentShown && finished.length > 0 && (
        <button className="btn secondary" onClick={() => setWizard(true)}>Neues Programm starten</button>
      )}
    </div>
  );
}

// ---------- Aufgaben während des Programms anpassen ----------

function ManageTasks({ userId, program, tasks, today, onClose, onChanged }: {
  userId: string;
  program: Program;
  tasks: Task[];
  today: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = tasks.filter((t) => t.archived_on === null || t.archived_on > today);
  const chosen = useMemo(() => new Set(active.map((t) => draftKey(t))), [active]);
  const started = program.start_date <= today;

  async function add(d: TaskDraft) {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.from('glowup_tasks').insert({
      program_id: program.id, user_id: userId, title: d.title, emoji: d.emoji, area: d.area, kind: d.kind, ref_id: d.ref_id, days: d.days,
      position: tasks.length, created_on: started ? today : program.start_date,
    });
    setBusy(false);
    if (e) return setError(errorText(e));
    onChanged();
  }

  async function remove(t: Task) {
    setBusy(true);
    setError(null);
    // Noch nie gezählt → löschen, sonst ab heute archivieren (Vergangenheit bleibt)
    const { error: e } =
      t.created_on >= today
        ? await supabase.from('glowup_tasks').delete().eq('id', t.id)
        : await supabase.from('glowup_tasks').update({ archived_on: today }).eq('id', t.id);
    setBusy(false);
    if (e) return setError(errorText(e));
    onChanged();
  }

  return (
    <Sheet title="Aufgaben anpassen" onClose={onClose} busy={busy}>
      <div className="stack">
        <p className="muted small">Änderungen gelten ab heute – vergangene Tage bleiben, wie sie waren.</p>
        <ul className="plain chosen-list">
          {active.map((t) => (
            <li key={t.id}>
              <span className="chosen-text">
                <Glyph e={t.emoji} /> {t.title}
                <span className="muted small">{areaInfo(t.area).label}</span>
              </span>
              <button className="icon-btn ghost" aria-label={`${t.title} entfernen`} disabled={busy || active.length <= 1} onClick={() => remove(t)}>✕</button>
            </li>
          ))}
        </ul>
        {error && <p className="error" role="alert">{error}</p>}
        <TaskPicker
          userId={userId}
          areas={program.areas}
          chosen={chosen}
          count={active.length}
          onAdd={(d) => !busy && !chosen.has(draftKey(d)) && add(d)}
        />
      </div>
    </Sheet>
  );
}

// ---------- Übersicht eines früheren Programms ----------

function ProgramSummary({ userId, program, today }: { userId: string; program: Program; today: string }) {
  const [d, setD] = useState<Awaited<ReturnType<typeof loadProgramDetails>> | null>(null);
  useEffect(() => {
    loadProgramDetails(program).then(setD);
  }, [program]);
  // Ende = Tag des Beendens (bei vorzeitigem Ende) bzw. heute
  const last = program.ended_on && program.ended_on < today ? program.ended_on : today;
  const tl = d && d.error === null ? timeline(program, d.pauses!, last) : null;
  if (!d) return <div className="skel-block tall" aria-busy="true" />;
  if (d.error !== null) return <p className="error">{d.error}</p>;
  return tl ? <SummaryView program={program} tl={tl} tasks={d.tasks!} done={d.done!} reflections={d.reflections!} today={last} userId={userId} /> : null;
}

function HistorySheet({ userId, program, today, onClose }: { userId: string; program: Program; today: string; onClose: () => void }) {
  return (
    <Sheet title={`${program.emoji} ${program.title}`} onClose={onClose}>
      <ProgramSummary userId={userId} program={program} today={today} />
    </Sheet>
  );
}
