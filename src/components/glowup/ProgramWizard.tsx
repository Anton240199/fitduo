import { useMemo, useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { addDaysB, formatDateB, WEEKDAYS } from '../../lib/habits';
import {
  AREAS,
  LENGTHS,
  MAX_DAYS,
  MAX_GOALS,
  MIN_DAYS,
  SUGGESTIONS,
  areaInfo,
  defaultTitle,
  startOptions,
  validLength,
  type Area,
} from '../../lib/glowup';
import TaskPicker, { draftKey, type TaskDraft } from './TaskPicker';
import { Glyph } from '../Icon';

const EMOJIS = ['✨', '🌸', '🔥', '🌱', '💪', '🌞', '💎', '🦋'];
const STEPS = ['Dauer', 'Bereiche', 'Aufgaben', 'Ziele'] as const;

interface Props {
  userId: string;
  today: string;
  onClose: () => void;
  onCreated: () => void;
}

/** Neues Programm in vier kurzen Schritten anlegen */
export default function ProgramWizard({ userId, today, onClose, onCreated }: Props) {
  const [step, setStep] = useState(0);
  const [lengthChoice, setLengthChoice] = useState<number | 'eigen'>(30);
  const [customLength, setCustomLength] = useState('21');
  const [start, setStart] = useState(today);
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('✨');
  const [areas, setAreas] = useState<Area[]>([]);
  const [drafts, setDrafts] = useState<TaskDraft[]>([]);
  const [goals, setGoals] = useState<string[]>(['']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const length = lengthChoice === 'eigen' ? Number(customLength) : lengthChoice;
  const lengthOk = validLength(length);
  const chosen = useMemo(() => new Set(drafts.map(draftKey)), [drafts]);
  const options = startOptions(today);

  function toggleArea(a: Area) {
    const next = areas.includes(a) ? areas.filter((x) => x !== a) : [...areas, a];
    setAreas(next);
    // Aufgaben aus abgewählten Bereichen entfernen
    setDrafts((ds) => ds.filter((d) => next.includes(d.area)));
  }

  function goToTasks() {
    // Beim ersten Mal je Bereich den ersten Vorschlag vorauswählen
    if (!drafts.length) {
      const pre: TaskDraft[] = [];
      for (const a of areas) {
        const s = SUGGESTIONS.find((x) => x.area === a);
        if (s) pre.push({ ...s, ref_id: null });
      }
      setDrafts(pre.slice(0, 6));
    }
    setStep(2);
  }

  const canNext = [lengthOk && Boolean(start), areas.length > 0, drafts.length > 0, true][step];

  async function create() {
    setBusy(true);
    setError(null);
    const cleanGoals = goals.map((g) => g.trim()).filter(Boolean).slice(0, MAX_GOALS);
    const ins = await supabase
      .from('glowup_programs')
      .insert({ user_id: userId, title: (title.trim() || defaultTitle(length)).slice(0, 60), emoji, length_days: length, start_date: start, areas, goals: cleanGoals })
      .select('id')
      .single();
    if (ins.error) {
      setBusy(false);
      return setError(ins.error.code === '23505' ? 'Es läuft schon ein Programm. Beende es zuerst.' : errorText(ins.error));
    }
    const id = ins.data.id as string;
    const t = await supabase.from('glowup_tasks').insert(
      drafts.map((d, i) => ({ program_id: id, user_id: userId, title: d.title, emoji: d.emoji, area: d.area, kind: d.kind, ref_id: d.ref_id, days: d.days, position: i, created_on: start })),
    );
    if (t.error) {
      // Ohne Aufgaben kein halbes Programm stehen lassen
      await supabase.from('glowup_programs').delete().eq('id', id);
      setBusy(false);
      return setError(errorText(t.error));
    }
    setBusy(false);
    onCreated();
  }

  return (
    <Sheet title="Glow-up starten" onClose={onClose} busy={busy}>
      <div className="stack">
        <ol className="wizard-steps" aria-label="Schritte">
          {STEPS.map((s, i) => (
            <li key={s} className={i === step ? 'active' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
              {s}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <>
            <div className="label">
              Dauer
              <div className="segmented">
                {LENGTHS.map((n) => (
                  <button key={n} aria-pressed={lengthChoice === n} className={lengthChoice === n ? 'active' : ''} onClick={() => setLengthChoice(n)}>
                    {n} Tage
                  </button>
                ))}
                <button aria-pressed={lengthChoice === 'eigen'} className={lengthChoice === 'eigen' ? 'active' : ''} onClick={() => setLengthChoice('eigen')}>
                  Eigene
                </button>
              </div>
            </div>
            {lengthChoice === 'eigen' && (
              <label>
                Anzahl Tage ({MIN_DAYS}–{MAX_DAYS})
                <input inputMode="numeric" value={customLength} onChange={(e) => setCustomLength(e.target.value.replace(/\D/g, '').slice(0, 3))} />
                {!lengthOk && <span className="error small">Bitte {MIN_DAYS} bis {MAX_DAYS} Tage.</span>}
              </label>
            )}
            <div className="label">
              Start
              <div className="chips">
                {options.map((o) => (
                  <button key={o.date} className={`chip${start === o.date ? ' active' : ''}`} onClick={() => setStart(o.date)}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
            <label>
              Oder Datum wählen
              <input type="date" value={start} min={today} max={addDaysB(today, 60)} onChange={(e) => e.target.value && setStart(e.target.value)} />
            </label>
            <label>
              Name (optional)
              <input value={title} maxLength={60} placeholder={defaultTitle(lengthOk ? length : 30)} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="label">
              Symbol
              <div className="emoji-pick emoji-chips">
                {EMOJIS.map((e) => (
                  <button key={e} className={`chip${emoji === e ? ' active' : ''}`} aria-pressed={emoji === e} onClick={() => setEmoji(e)}>
                    {e}
                  </button>
                ))}
              </div>
            </div>
            {lengthOk && (
              <p className="muted small">
                {formatDateB(start, { weekday: 'short', day: 'numeric', month: 'short' })} bis {formatDateB(addDaysB(start, length - 1), { weekday: 'short', day: 'numeric', month: 'short' })} · Pausen verlängern das Programm.
              </p>
            )}
          </>
        )}

        {step === 1 && (
          <>
            <p className="muted small">Worauf möchtest du achten? Wähle so viele Bereiche, wie sich gut anfühlen – zwei bis vier sind ein guter Start.</p>
            <div className="area-grid">
              {AREAS.map((a) => {
                const on = areas.includes(a.id);
                return (
                  <button key={a.id} className={`area-tile${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggleArea(a.id)}>
                    <span className="area-emoji" aria-hidden="true"><Glyph e={a.emoji} /></span>
                    {a.label}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            {drafts.length > 0 && (
              <div className="stack">
                <div className="card-title small-title">Deine Aufgaben</div>
                <ul className="plain chosen-list">
                  {drafts.map((d) => (
                    <li key={draftKey(d)}>
                      <span className="chosen-text">
                        <Glyph e={d.emoji} /> {d.title}
                        <span className="muted small">
                          {areaInfo(d.area).label} · {d.days.length === 7 ? 'täglich' : [...d.days].sort((a, b) => a - b).map((x) => WEEKDAYS[x - 1]).join(', ')}
                        </span>
                      </span>
                      <button className="icon-btn ghost" aria-label={`${d.title} entfernen`} onClick={() => setDrafts(drafts.filter((x) => draftKey(x) !== draftKey(d)))}>
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <TaskPicker
              userId={userId}
              areas={areas}
              chosen={chosen}
              count={drafts.length}
              onAdd={(d) => !chosen.has(draftKey(d)) && setDrafts([...drafts, d])}
              onRemove={(k) => setDrafts(drafts.filter((x) => draftKey(x) !== k))}
            />
          </>
        )}

        {step === 3 && (
          <>
            <p className="muted small">Optional: Was möchtest du am Ende spüren oder geschafft haben? Kurz und positiv, z. B. „Mehr Energie am Morgen“.</p>
            {goals.map((g, i) => (
              <label key={i}>
                Ziel {i + 1}
                <input value={g} maxLength={80} onChange={(e) => setGoals(goals.map((x, j) => (j === i ? e.target.value : x)))} />
              </label>
            ))}
            {goals.length < MAX_GOALS && (
              <button className="btn-link align-start" onClick={() => setGoals([...goals, ''])}>
                + Weiteres Ziel
              </button>
            )}
            <div className="rules">
              <strong>{emoji} {title.trim() || defaultTitle(length)}</strong>
              <span>{length} Tage ab {formatDateB(start, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
              <span>{areas.map((a) => areaInfo(a).label).join(', ')}</span>
              <span>{drafts.length} {drafts.length === 1 ? 'Aufgabe' : 'Aufgaben'} · ein Tag gilt ab 80&nbsp;% als geschafft</span>
            </div>
          </>
        )}

        {error && <p className="error" role="alert">{error}</p>}

        <div className="row between">
          {step > 0 ? (
            <button className="btn secondary" onClick={() => setStep(step - 1)} disabled={busy}>
              Zurück
            </button>
          ) : (
            <span />
          )}
          {step < 3 ? (
            <button className="btn" disabled={!canNext} onClick={() => (step === 1 ? goToTasks() : setStep(step + 1))}>
              Weiter
            </button>
          ) : (
            <button className="btn" disabled={busy || !drafts.length} onClick={create}>
              {busy ? 'Startet …' : 'Programm starten'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
