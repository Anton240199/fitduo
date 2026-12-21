import { useEffect, useMemo, useRef, useState } from 'react';
import Sheet from '../Sheet';
import { CheckinSheet } from './Checkin';
import { supabase, errorText } from '../../lib/supabase';
import { WEEKDAYS, prefersReducedMotion } from '../../lib/habits';
import {
  KIND_EMOJI,
  KIND_LABELS,
  LINK_LABELS,
  ROUTINE_TEMPLATES,
  activeSteps,
  effectiveLink,
  moveStep,
  routineProgress,
  routineStreak,
  stepDone,
  todaysRoutines,
  type Routine,
  type RoutineKind,
  type RoutineStep,
  type StepLink,
} from '../../lib/routines';
import { burst, celebrate } from '../../lib/confetti';
import { newId, type Health } from '../../lib/useHealth';
import { Glyph } from '../Icon';

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

type Draft = { routine?: Routine; template?: (typeof ROUTINE_TEMPLATES)[number] };

export function RoutinesWidget({ health }: { health: Health }) {
  const [manage, setManage] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [guide, setGuide] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [checkin, setCheckin] = useState(false);
  const today = health.today;
  const all = health.data.routines;
  const list = todaysRoutines(all, today);
  const active = all.filter((r) => !r.archived);

  return (
    <section className="card stack" aria-label="Routinen">
      <div className="card-head">
        <div className="card-title"><Glyph e="☀️" /> Routinen</div>
        <button className="btn-link" onClick={() => (active.length ? setManage(true) : setDraft({}))}>{active.length ? 'Verwalten' : '+ Eigene'}</button>
      </div>

      {active.length === 0 && (
        <>
          <p className="muted small">Leg eine Morgen- oder Abendroutine an. Schritte kannst du mit Gewohnheiten, Wasser, Supplements oder dem Check-in verknüpfen.</p>
          <div className="chips">
            {ROUTINE_TEMPLATES.map((t) => (
              <button key={t.kind} className="chip" onClick={() => setDraft({ template: t })}><Glyph e={KIND_EMOJI[t.kind]} /> {t.name}</button>
            ))}
          </div>
        </>
      )}
      {active.length > 0 && list.length === 0 && <p className="muted small">Heute ist keine Routine geplant.</p>}

      {list.map((r) => {
        const p = routineProgress(r, health.data.steps, today, health.ctx);
        const st = routineStreak(r, health.data.steps, health.ctx, today);
        const steps = activeSteps(health.data.steps, r.id, today);
        const open = openId === r.id;
        return (
          <div key={r.id} className={`routine${p.complete ? ' complete' : ''}`}>
            <div className="routine-head">
              <MiniRing done={p.done} total={p.total} />
              <button className="routine-title" onClick={() => setOpenId(open ? null : r.id)} aria-expanded={open}>
                <span className="intake-name"><Glyph e={r.emoji} /> {r.name}</span>
                <span className="muted small">
                  {p.total === 0 ? 'Noch keine Schritte' : p.complete ? 'Geschafft ✓' : `${p.done} von ${p.total} Schritten`}
                  {st.current > 0 ? ` · 🔥 ${st.current}` : ''}
                </span>
              </button>
              {p.total > 0 && !p.complete && (
                <button className="btn small" onClick={() => setGuide(r.id)}>Start</button>
              )}
            </div>
            {open && (
              <ul className="step-list">
                {steps.map((s) => (
                  <StepRow key={s.id} step={s} health={health} onCheckin={() => setCheckin(true)} />
                ))}
              </ul>
            )}
          </div>
        );
      })}

      {manage && !draft && <RoutinesSheet health={health} onClose={() => setManage(false)} onEdit={(r) => setDraft({ routine: r })} onNew={(t) => setDraft({ template: t })} />}
      {draft && <RoutineEditor health={health} draft={draft} onClose={() => setDraft(null)} />}
      {guide && <RoutineGuide health={health} routine={all.find((r) => r.id === guide)!} onClose={() => setGuide(null)} />}
      {checkin && <CheckinSheet health={health} date={today} onClose={() => setCheckin(false)} />}
    </section>
  );
}

function MiniRing({ done, total }: { done: number; total: number }) {
  const R = 16;
  const C = 2 * Math.PI * R;
  const pct = total ? done / total : 0;
  return (
    <div className="ring mini" aria-hidden="true">
      <svg viewBox="0 0 40 40">
        <circle className="ring-bg" cx="20" cy="20" r={R} />
        <circle className="ring-fg" cx="20" cy="20" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
      </svg>
      <span className="ring-text">{total && done === total ? '✓' : `${done}/${total}`}</span>
    </div>
  );
}

function linkHint(s: RoutineStep, health: Health): string | null {
  switch (effectiveLink(s)) {
    case 'habit': {
      const h = health.data.habits.find((x) => x.id === s.habit_id);
      return h ? `hakt „${h.name}“ ab` : 'Gewohnheit';
    }
    case 'supplement': {
      const sp = health.data.supplements.find((x) => x.id === s.supplement_id);
      return sp ? `${sp.name} (${sp.times[s.supplement_slot ?? 0] ?? ''})` : 'Supplement';
    }
    case 'water':
      return `+${s.water_ml}\u00a0ml Wasser`;
    case 'checkin':
      return 'öffnet den Check-in';
    default:
      return s.duration_min ? `${s.duration_min}\u00a0min` : null;
  }
}

function StepRow({ step, health, onCheckin }: { step: RoutineStep; health: Health; onCheckin: () => void }) {
  const done = stepDone(step, health.today, health.ctx);
  const hint = linkHint(step, health);
  async function tap() {
    const r = await health.toggleStep(step, health.today, done);
    if (r === 'checkin') onCheckin();
  }
  return (
    <li>
      <button className={`intake${done ? ' done' : ''}`} aria-pressed={done} onClick={tap}>
        <span className="habit-check" aria-hidden="true">{done ? '✓' : ''}</span>
        <span className="intake-text">
          <span className="intake-name">{step.title}</span>
          {hint && <span className="muted small">{hint}</span>}
        </span>
      </button>
    </li>
  );
}

function RoutinesSheet({ health, onClose, onEdit, onNew }: { health: Health; onClose: () => void; onEdit: (r: Routine) => void; onNew: (t?: (typeof ROUTINE_TEMPLATES)[number]) => void }) {
  const [showArchive, setShowArchive] = useState(false);
  const active = health.data.routines.filter((r) => !r.archived);
  const archived = health.data.routines.filter((r) => r.archived);
  const row = (r: Routine) => {
    const st = routineStreak(r, health.data.steps, health.ctx, health.today);
    const n = activeSteps(health.data.steps, r.id, health.today).length;
    return (
      <li key={r.id}>
        <button className="entry-btn" onClick={() => onEdit(r)}>
          <span className="row-between">
            <span className="intake-name"><Glyph e={r.emoji} /> {r.name}</span>
            <span className="muted small"><Glyph e="🔥" /> {st.current} · längster {st.longest}</span>
          </span>
          <span className="muted small">{KIND_LABELS[r.kind]} · {n} Schritte · {r.days.length === 7 ? 'täglich' : r.days.map((d) => WEEKDAYS[d - 1]).join(', ')}</span>
        </button>
      </li>
    );
  };
  return (
    <Sheet title="Routinen" onClose={onClose} action={<button className="btn-link" onClick={() => onNew()}>+ Neu</button>}>
      <ul className="entry-list">{active.map(row)}</ul>
      <div className="chips">
        {ROUTINE_TEMPLATES.map((t) => (
          <button key={t.kind} className="chip" onClick={() => onNew(t)}>+ {t.name} (Vorlage)</button>
        ))}
      </div>
      <p className="muted small">Der Routinen-Streak zählt Tage, an denen alle Schritte erledigt waren. Der laufende Tag zählt erst, wenn er fertig ist.</p>
      {archived.length > 0 && (
        <div>
          <button className="btn-link" onClick={() => setShowArchive((x) => !x)}>{showArchive ? 'Archiv ausblenden' : `Archiv (${archived.length})`}</button>
          {showArchive && <ul className="entry-list">{archived.map(row)}</ul>}
        </div>
      )}
    </Sheet>
  );
}

interface DraftStep {
  id: string;
  isNew: boolean;
  title: string;
  duration: string;
  link: StepLink;
  habit_id: string | null;
  supplement_id: string | null;
  supplement_slot: number;
  water_ml: string;
  position: number;
}

function RoutineEditor({ health, draft, onClose }: { health: Health; draft: Draft; onClose: () => void }) {
  const r = draft.routine;
  const t = draft.template;
  const today = health.today;
  const [name, setName] = useState(r?.name ?? t?.name ?? '');
  const [kind, setKind] = useState<RoutineKind>(r?.kind ?? t?.kind ?? 'morgen');
  const [emoji, setEmoji] = useState(r?.emoji ?? KIND_EMOJI[t?.kind ?? 'morgen']);
  const [days, setDays] = useState<number[]>(r?.days ?? ALL_DAYS);
  const original = useMemo(() => (r ? activeSteps(health.data.steps, r.id, today) : []), [r, health.data.steps, today]);
  const [steps, setSteps] = useState<DraftStep[]>(() =>
    r
      ? original.map((s, i) => ({
          id: s.id,
          isNew: false,
          title: s.title,
          duration: s.duration_min ? String(s.duration_min) : '',
          link: s.link_kind,
          habit_id: s.habit_id,
          supplement_id: s.supplement_id,
          supplement_slot: s.supplement_slot ?? 0,
          water_ml: s.water_ml ? String(s.water_ml) : '250',
          position: i,
        }))
      : (t?.steps ?? []).map((s, i) => ({
          id: newId(),
          isNew: true,
          title: s.title,
          duration: s.duration_min ? String(s.duration_min) : '',
          link: s.link ?? 'none',
          habit_id: null,
          supplement_id: null,
          supplement_slot: 0,
          water_ml: String(s.water_ml ?? 250),
          position: i,
        })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const habits = health.data.habits.filter((h) => !h.archived);
  const supplements = health.data.supplements.filter((s) => !s.archived);

  const upd = (id: string, change: Partial<DraftStep>) => setSteps((ss) => ss.map((s) => (s.id === id ? { ...s, ...change } : s)));
  const addStep = () =>
    setSteps((ss) => [...ss, { id: newId(), isNew: true, title: '', duration: '', link: 'none', habit_id: null, supplement_id: null, supplement_slot: 0, water_ml: '250', position: ss.length }]);
  const toggleDay = (d: number) => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d].sort()));

  async function save(archive?: boolean) {
    const n = name.trim();
    if (!n) return setError('Bitte gib einen Namen ein.');
    if (days.length === 0) return setError('Bitte mindestens einen Wochentag wählen.');
    const cleaned = steps.filter((s) => s.title.trim());
    for (const s of cleaned) {
      const d = s.duration.trim() ? Number(s.duration) : null;
      if (d !== null && (!Number.isInteger(d) || d < 1 || d > 120)) return setError(`„${s.title}“: Dauer bitte 1–120 Minuten.`);
      if (s.link === 'habit' && !s.habit_id) return setError(`„${s.title}“: Bitte eine Gewohnheit wählen.`);
      if (s.link === 'supplement' && !s.supplement_id) return setError(`„${s.title}“: Bitte ein Supplement wählen.`);
      const w = Number(s.water_ml);
      if (s.link === 'water' && (!Number.isInteger(w) || w < 10 || w > 3000)) return setError(`„${s.title}“: Bitte eine Wassermenge zwischen 10 und 3000\u00a0ml eingeben.`);
    }
    setBusy(true);
    setError(null);
    const row = { name: n, kind, emoji: emoji.trim() || KIND_EMOJI[kind], days, ...(archive !== undefined ? { archived: archive } : {}) };
    const res = r
      ? await supabase.from('routines').update(row).eq('id', r.id).select().single()
      : await supabase.from('routines').insert({ ...row, position: health.data.routines.length }).select().single();
    if (res.error) {
      setBusy(false);
      return setError(errorText(res.error));
    }
    const routine = res.data as Routine;
    const toRow = (s: DraftStep, i: number) => ({
      id: s.id,
      routine_id: routine.id,
      title: s.title.trim(),
      duration_min: s.duration.trim() ? Number(s.duration) : null,
      position: i,
      link_kind: s.link,
      habit_id: s.link === 'habit' ? s.habit_id : null,
      supplement_id: s.link === 'supplement' ? s.supplement_id : null,
      supplement_slot: s.link === 'supplement' ? s.supplement_slot : null,
      water_ml: s.link === 'water' ? Number(s.water_ml) : null,
    });
    const rows = cleaned.map(toRow);
    const removed = original.filter((o) => !cleaned.some((s) => s.id === o.id)).map((o) => o.id);
    const ops = [];
    if (rows.length) ops.push(supabase.from('routine_steps').upsert(rows, { onConflict: 'id' }).select());
    if (removed.length) ops.push(supabase.from('routine_steps').update({ archived_on: today }).in('id', removed).select());
    const results = await Promise.all(ops);
    setBusy(false);
    const err = results.find((x) => x.error)?.error;
    if (err) return setError(errorText(err));
    const changed = results.flatMap((x) => (x.data ?? []) as RoutineStep[]);
    const others = health.data.steps.filter((s) => s.routine_id === routine.id && !changed.some((c) => c.id === s.id));
    health.replaceRoutine(routine, [...others, ...changed]);
    onClose();
  }

  return (
    <Sheet title={r ? 'Routine bearbeiten' : 'Neue Routine'} onClose={onClose} busy={busy}>
      <div className="row">
        <label style={{ flex: '0 0 76px' }}>
          Emoji
          <input value={emoji} maxLength={8} onChange={(e) => setEmoji(e.target.value)} className="emoji-input" />
        </label>
        <label>
          Name
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="z. B. Morgenroutine" />
        </label>
      </div>
      <div className="segmented">
        {(['morgen', 'abend', 'sonstige'] as RoutineKind[]).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? 'active' : ''} onClick={() => setKind(k)}>{k === 'morgen' ? 'Morgen' : k === 'abend' ? 'Abend' : 'Sonstige'}</button>
        ))}
      </div>
      <div className="day-pick">
        {WEEKDAYS.map((w, i) => (
          <button key={w} type="button" className={days.includes(i + 1) ? 'chip active' : 'chip'} aria-pressed={days.includes(i + 1)} onClick={() => toggleDay(i + 1)}>{w}</button>
        ))}
      </div>

      <div className="label">Schritte</div>
      <ol className="step-edit-list">
        {steps.map((s, i) => (
          <li key={s.id} className="step-edit">
            <div className="row">
              <input value={s.title} maxLength={60} onChange={(e) => upd(s.id, { title: e.target.value })} placeholder={`Schritt ${i + 1}`} aria-label={`Schritt ${i + 1}`} />
              <input className="mini-input" inputMode="numeric" value={s.duration} onChange={(e) => upd(s.id, { duration: e.target.value })} placeholder="min" aria-label="Dauer in Minuten" />
            </div>
            <div className="row step-link-row">
              <select value={s.link} onChange={(e) => upd(s.id, { link: e.target.value as StepLink })} aria-label="Verknüpfung">
                {(Object.keys(LINK_LABELS) as StepLink[]).map((k) => (
                  <option key={k} value={k}>{LINK_LABELS[k]}</option>
                ))}
              </select>
              {s.link === 'habit' && (
                <select value={s.habit_id ?? ''} onChange={(e) => upd(s.id, { habit_id: e.target.value || null })} aria-label="Gewohnheit">
                  <option value="">Gewohnheit wählen …</option>
                  {habits.map((h) => <option key={h.id} value={h.id}>{h.emoji} {h.name}</option>)}
                </select>
              )}
              {s.link === 'supplement' && (
                <select
                  value={s.supplement_id ? `${s.supplement_id}|${s.supplement_slot}` : ''}
                  onChange={(e) => {
                    const [id, slot] = e.target.value.split('|');
                    upd(s.id, { supplement_id: id || null, supplement_slot: Number(slot) || 0 });
                  }}
                  aria-label="Supplement"
                >
                  <option value="">Supplement wählen …</option>
                  {supplements.flatMap((sp) => sp.times.map((time, k) => <option key={`${sp.id}|${k}`} value={`${sp.id}|${k}`}>{sp.name} – {time}</option>))}
                </select>
              )}
              {s.link === 'water' && (
                <input className="mini-input" inputMode="numeric" value={s.water_ml} onChange={(e) => upd(s.id, { water_ml: e.target.value })} aria-label="Wasser in ml" />
              )}
            </div>
            {s.link === 'habit' && habits.length === 0 && <p className="muted small">Noch keine Gewohnheit angelegt.</p>}
            {s.link === 'supplement' && supplements.length === 0 && <p className="muted small">Noch kein Supplement angelegt.</p>}
            <div className="row actions">
              <button className="btn-link" disabled={i === 0} onClick={() => setSteps((ss) => moveStep(ss, s.id, -1))} aria-label="Nach oben">↑</button>
              <button className="btn-link" disabled={i === steps.length - 1} onClick={() => setSteps((ss) => moveStep(ss, s.id, 1))} aria-label="Nach unten">↓</button>
              <button className="btn-link danger-text" onClick={() => setSteps((ss) => ss.filter((x) => x.id !== s.id).map((x, k) => ({ ...x, position: k })))}>Entfernen</button>
            </div>
          </li>
        ))}
      </ol>
      <button className="btn secondary" onClick={addStep}>+ Schritt</button>
      <p className="muted small">Verknüpfte Schritte tragen direkt in Gewohnheit, Supplement oder Wasser ein – es gibt keinen doppelten Eintrag. Entfernte Schritte bleiben für vergangene Tage erhalten.</p>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={() => save()}>{busy ? 'Speichert …' : r ? 'Speichern' : 'Anlegen'}</button>
      {r && (
        <button className="btn secondary" disabled={busy} onClick={() => save(!r.archived)}>{r.archived ? 'Wiederherstellen' : 'Archivieren (Streak bleibt sichtbar)'}</button>
      )}
    </Sheet>
  );
}

/** Geführter Modus: ein Schritt nach dem anderen, optional mit Timer */
function RoutineGuide({ health, routine, onClose }: { health: Health; routine: Routine; onClose: () => void }) {
  const today = health.today;
  const steps = activeSteps(health.data.steps, routine.id, today);
  const firstOpen = steps.findIndex((s) => !stepDone(s, today, health.ctx));
  const [index, setIndex] = useState(firstOpen < 0 ? steps.length : firstOpen);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [checkin, setCheckin] = useState(false);
  const finished = useRef(false);
  const step = steps[index];
  const p = routineProgress(routine, health.data.steps, today, health.ctx);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Timer: Zielzeitpunkt als Timestamp, Anzeige wird nur aufgefrischt
  useEffect(() => {
    if (endAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [endAt]);
  const left = endAt === null ? null : Math.max(0, Math.round((endAt - now) / 1000));
  useEffect(() => {
    if (left === 0) navigator.vibrate?.(200);
  }, [left]);

  useEffect(() => {
    if (p.complete && !finished.current) {
      finished.current = true;
      celebrate();
    }
  }, [p.complete]);

  function next() {
    setEndAt(null);
    const after = steps.findIndex((s, i) => i > index && !stepDone(s, today, health.ctx));
    setIndex(after < 0 ? steps.length : after);
  }

  async function complete() {
    if (!step) return;
    const done = stepDone(step, today, health.ctx);
    if (!done) {
      const r = await health.toggleStep(step, today, false);
      if (r === 'checkin') return setCheckin(true);
      if (r === false) return; // Speichern fehlgeschlagen → Fehlermeldung steht oben, Schritt bleibt offen
      if (!prefersReducedMotion()) burst(window.innerWidth / 2, window.innerHeight * 0.45, 16, 0.9);
    }
    next();
  }

  const showFinish = !step || p.complete;
  return (
    <div className="guide" role="dialog" aria-modal="true" aria-label={`${routine.name} geführt`}>
      <div className="guide-top">
        <button className="btn-link" onClick={onClose}>Schließen</button>
        <span className="muted small">{p.done} / {p.total}</span>
      </div>
      <div className="progress-dots">
        {steps.map((s, i) => (
          <span key={s.id} className={stepDone(s, today, health.ctx) ? 'on' : i === index ? 'cur' : ''} />
        ))}
      </div>
      {health.error && <p className="error small" role="alert">{health.error}</p>}
      {showFinish ? (
        <div className="guide-body">
          <div className="milestone-emoji" aria-hidden="true"><Glyph e={p.complete ? '🎉' : routine.emoji} /></div>
          <h2>{p.complete ? `${routine.name} geschafft!` : 'Ende erreicht'}</h2>
          <p className="muted">{p.complete ? 'Stark – das zählt für deinen Routinen-Streak.' : p.total - p.done === 1 ? 'Einen Schritt hast du übersprungen. Du kannst ihn später noch abhaken.' : `${p.total - p.done} Schritte hast du übersprungen. Du kannst sie später noch abhaken.`}</p>
          <button className="btn" onClick={onClose}>Fertig</button>
          {!p.complete && <button className="btn secondary" onClick={() => setIndex(Math.max(0, steps.findIndex((s) => !stepDone(s, today, health.ctx))))}>Zu offenen Schritten</button>}
        </div>
      ) : (
        <div className="guide-body">
          <div className="muted small">Schritt {index + 1} von {steps.length}</div>
          <h2 className="guide-title">{step.title}</h2>
          {linkHint(step, health) && <p className="muted">{linkHint(step, health)}</p>}
          {step.duration_min && (
            <div className="guide-timer">
              {left === null ? (
                <button className="btn secondary" onClick={() => { setNow(Date.now()); setEndAt(Date.now() + step.duration_min! * 60000); }}><Glyph e="⏱" /> {step.duration_min}&nbsp;min starten</button>
              ) : (
                <div className={`timer-value${left === 0 ? ' over' : ''}`} aria-live="polite">
                  {left === 0 ? 'Zeit um ✓' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
                </div>
              )}
            </div>
          )}
          <button className="btn big" onClick={complete}>{stepDone(step, today, health.ctx) ? 'Weiter' : 'Erledigt ✓'}</button>
          <div className="row">
            <button className="btn secondary" disabled={index === 0} onClick={() => { setEndAt(null); setIndex(index - 1); }}>Zurück</button>
            <button className="btn secondary" onClick={next}>Überspringen</button>
          </div>
        </div>
      )}
      {checkin && (
        <CheckinSheet
          health={health}
          date={today}
          onClose={() => {
            setCheckin(false);
            next();
          }}
        />
      )}
    </div>
  );
}

