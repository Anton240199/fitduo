// Schritte 6–8: Supplements, Gewohnheiten, Routinen – legt Einträge in den bestehenden Tabellen an.
import { useCallback, useEffect, useState } from 'react';
import { supabase, errorText } from '../../lib/supabase';
import { SUPPLEMENT_TEMPLATES, TIME_CHOICES, type Supplement } from '../../lib/supplements';
import { DAILY, TYPE_LABELS, WEEKDAYS, berlinToday, type Habit, type HabitSchedule, type HabitType } from '../../lib/habits';
import { KIND_EMOJI, KIND_LABELS, ROUTINE_TEMPLATES, type Routine, type RoutineKind, type StepLink } from '../../lib/routines';
import { fmt } from '../../lib/setup';
import { ChipPick, StepError, StepSkeleton, useRegister, type StepProps, type StepResult } from './ui';
import { Glyph } from '../Icon';

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
let counter = 0;
const key = () => `n${++counter}`;

/** Lädt bestehende Einträge einer Tabelle (nicht archiviert) */
function useExisting<T>(table: string, userId: string, columns = '*') {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    const { data, error } = await supabase.from(table).select(columns).eq('user_id', userId).eq('archived', false).order('created_at');
    if (error) return setError(errorText(error));
    setItems((data ?? []) as T[]);
  }, [table, userId, columns]);
  useEffect(() => {
    load();
  }, [load]);
  return { items, setItems, error, reload: load };
}

// ---------------------------------------------------------------------
// 6. Supplements
// ---------------------------------------------------------------------

interface SuppDraft {
  key: string;
  name: string;
  dosage: string;
  times: string[];
  days: number[];
}

export function SupplementsStep({ userId, register }: StepProps) {
  const existing = useExisting<Supplement>('supplements', userId);
  const [drafts, setDrafts] = useState<SuppDraft[]>([]);
  const [custom, setCustom] = useState('');

  useRegister(register, async (): Promise<StepResult> => {
    const list = drafts.filter((d) => d.name.trim());
    if (list.length) {
      const base = existing.items?.length ?? 0;
      const { data, error } = await supabase
        .from('supplements')
        .insert(
          list.map((d, i) => ({
            name: d.name.trim().slice(0, 60),
            dosage: d.dosage.trim().slice(0, 80) || null,
            times: d.times.length ? d.times : ['Morgens'],
            days: d.days.length ? d.days : ALL_DAYS,
            position: base + i,
          })),
        )
        .select();
      if (error) throw error;
      existing.setItems((x) => [...(x ?? []), ...((data ?? []) as Supplement[])]);
      setDrafts([]);
    }
    return list.length || existing.items?.length ? 'erledigt' : 'uebersprungen';
  });

  if (existing.error) return <StepError text={existing.error} onRetry={existing.reload} />;
  if (!existing.items) return <StepSkeleton />;

  const taken = new Set([...existing.items.map((s) => s.name.toLowerCase()), ...drafts.map((d) => d.name.toLowerCase())]);
  const add = (name: string, times: string[]) => setDrafts((d) => [...d, { key: key(), name, dosage: '', times, days: ALL_DAYS }]);
  const change = (k: string, patch: Partial<SuppDraft>) => setDrafts((ds) => ds.map((d) => (d.key === k ? { ...d, ...patch } : d)));

  return (
    <div className="stack">
      <p className="muted small">
        Überspringen ist völlig in Ordnung. FitDuo schlägt keine Dosierungen vor – trag ein, was auf der Packung steht oder was mit deiner Ärztin oder deinem Arzt besprochen ist.
      </p>
      {existing.items.length > 0 && (
        <div className="card stack tight">
          <div className="label">Schon angelegt</div>
          <div className="chips">
            {existing.items.map((s) => (
              <span key={s.id} className="chip static"><Glyph e="💊" /> {s.name}</span>
            ))}
          </div>
        </div>
      )}
      <div className="card stack">
        <div className="label">Vorlagen antippen</div>
        <div className="chips">
          {SUPPLEMENT_TEMPLATES.filter((t) => !taken.has(t.name.toLowerCase())).map((t) => (
            <button type="button" key={t.name} className="chip" onClick={() => add(t.name, t.times)}>+ {t.name}</button>
          ))}
        </div>
        <form
          className="row align-end"
          onSubmit={(e) => {
            e.preventDefault();
            const n = custom.trim();
            if (!n || taken.has(n.toLowerCase())) return;
            add(n.slice(0, 60), ['Morgens']);
            setCustom('');
          }}
        >
          <label className="setup-field">
            Eigenes Supplement
            <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="z. B. Eisen" maxLength={60} />
          </label>
          <button className="btn small secondary" disabled={!custom.trim()}>Hinzufügen</button>
        </form>
      </div>

      {drafts.map((d) => (
        <div className="card stack" key={d.key}>
          <div className="row between">
            <div className="card-title"><Glyph e="💊" /> {d.name}</div>
            <button type="button" className="btn-link" onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))} aria-label={`${d.name} entfernen`}>Entfernen</button>
          </div>
          <label className="setup-field">
            Dosierung (eigene Angabe)
            <input value={d.dosage} onChange={(e) => change(d.key, { dosage: e.target.value })} placeholder="z. B. 1 Kapsel" maxLength={80} />
          </label>
          <ChipPick
            label="Einnahmezeit"
            options={TIME_CHOICES.map((t) => ({ value: t, label: t }))}
            selected={d.times}
            onToggle={(t) => change(d.key, { times: d.times.includes(t) ? d.times.filter((x) => x !== t) : [...d.times, t].slice(0, 6) })}
          />
          <ChipPick
            label="Rhythmus"
            options={WEEKDAYS.map((w, i) => ({ value: i + 1, label: w }))}
            selected={d.days}
            onToggle={(n) => change(d.key, { days: d.days.includes(n) ? d.days.filter((x) => x !== n) : [...d.days, n].sort() })}
          />
          <p className="muted small">{d.days.length === 7 ? 'Täglich' : d.days.length ? `${d.days.length}× pro Woche` : 'Bitte mindestens einen Tag wählen (sonst täglich)'}</p>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// 7. Gewohnheiten
// ---------------------------------------------------------------------

const HABIT_IDEAS: { name: string; emoji: string; type: HabitType }[] = [
  { name: 'Keine Süßigkeiten', emoji: '🍬', type: 'avoid' },
  { name: 'Kein Alkohol', emoji: '🍷', type: 'avoid' },
  { name: '10 Minuten dehnen', emoji: '🧘', type: 'do' },
  { name: 'Früh schlafen gehen', emoji: '😴', type: 'do' },
  { name: 'Kein Handy nach 22\u00a0Uhr', emoji: '📵', type: 'avoid' },
  { name: 'Genug Wasser trinken', emoji: '💧', type: 'do' },
  { name: '10 Minuten lesen', emoji: '📖', type: 'do' },
  { name: 'Spazieren gehen', emoji: '🚶', type: 'do' },
];

type Rhythm = 'taeglich' | 'werktags' | 'woche';
interface HabitDraft {
  key: string;
  name: string;
  emoji: string;
  type: HabitType;
  rhythm: Rhythm;
  times: number;
}

export function scheduleOf(d: Pick<HabitDraft, 'rhythm' | 'times'>): HabitSchedule {
  if (d.rhythm === 'werktags') return { kind: 'days', days: [1, 2, 3, 4, 5] };
  if (d.rhythm === 'woche') return { kind: 'weekly', times: d.times };
  return DAILY;
}

export function GewohnheitenStep({ userId, register }: StepProps) {
  const existing = useExisting<Habit>('habits', userId);
  const [drafts, setDrafts] = useState<HabitDraft[]>([]);
  const [custom, setCustom] = useState('');

  useRegister(register, async (): Promise<StepResult> => {
    if (drafts.length) {
      const today = berlinToday();
      const { data, error } = await supabase
        .from('habits')
        .insert(drafts.map((d) => ({ user_id: userId, name: d.name.trim().slice(0, 40), emoji: d.emoji, type: d.type, schedule: scheduleOf(d), start_date: today })))
        .select();
      if (error) throw error;
      existing.setItems((x) => [...(x ?? []), ...((data ?? []) as Habit[])]);
      setDrafts([]);
    }
    return drafts.length || existing.items?.length ? 'erledigt' : 'uebersprungen';
  });

  if (existing.error) return <StepError text={existing.error} onRetry={existing.reload} />;
  if (!existing.items) return <StepSkeleton />;

  const taken = new Set([...existing.items.map((h) => h.name.toLowerCase()), ...drafts.map((d) => d.name.toLowerCase())]);
  const add = (name: string, emoji: string, type: HabitType) => setDrafts((d) => [...d, { key: key(), name, emoji, type, rhythm: 'taeglich', times: 3 }]);
  const change = (k: string, patch: Partial<HabitDraft>) => setDrafts((ds) => ds.map((d) => (d.key === k ? { ...d, ...patch } : d)));

  return (
    <div className="stack">
      <p className="muted small">Klein anfangen wirkt: Zwei, drei Gewohnheiten reichen für den Start. Sie füllen den Gewohnheiten-Ring.</p>
      {existing.items.length > 0 && (
        <div className="card stack tight">
          <div className="label">Schon dabei</div>
          <div className="chips">
            {existing.items.map((h) => (
              <span key={h.id} className="chip static"><Glyph e={h.emoji} /> {h.name}</span>
            ))}
          </div>
        </div>
      )}
      <div className="card stack">
        <div className="label">Vorschläge antippen</div>
        <div className="chips">
          {HABIT_IDEAS.filter((h) => !taken.has(h.name.toLowerCase())).map((h) => (
            <button type="button" key={h.name} className="chip" onClick={() => add(h.name, h.emoji, h.type)}>+ <Glyph e={h.emoji} /> {h.name}</button>
          ))}
        </div>
        <form
          className="row align-end"
          onSubmit={(e) => {
            e.preventDefault();
            const n = custom.trim();
            if (!n || taken.has(n.toLowerCase())) return;
            add(n.slice(0, 40), '✅', 'do');
            setCustom('');
          }}
        >
          <label className="setup-field">
            Eigene Gewohnheit
            <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="z. B. Obst essen" maxLength={40} />
          </label>
          <button className="btn small secondary" disabled={!custom.trim()}>Hinzufügen</button>
        </form>
      </div>

      {drafts.map((d) => (
        <div className="card stack" key={d.key}>
          <div className="row between">
            <div className="card-title"><Glyph e={d.emoji} /> {d.name}</div>
            <button type="button" className="btn-link" onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))} aria-label={`${d.name} entfernen`}>Entfernen</button>
          </div>
          <div className="segmented small-seg" role="group" aria-label={`${d.name}: Typ`}>
            {(['do', 'avoid'] as HabitType[]).map((t) => (
              <button type="button" key={t} className={d.type === t ? 'active' : ''} aria-pressed={d.type === t} onClick={() => change(d.key, { type: t })}>
                {TYPE_LABELS[t]}
              </button>
            ))}
          </div>
          <div className="segmented small-seg" role="group" aria-label={`${d.name}: Rhythmus`}>
            {([['taeglich', 'Täglich'], ['werktags', 'Mo–Fr'], ['woche', 'X-mal pro Woche']] as [Rhythm, string][]).map(([r, l]) => (
              <button type="button" key={r} className={d.rhythm === r ? 'active' : ''} aria-pressed={d.rhythm === r} onClick={() => change(d.key, { rhythm: r })}>
                {l}
              </button>
            ))}
          </div>
          {d.rhythm === 'woche' && (
            <ChipPick
              label="Wie oft pro Woche?"
              options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `${n}×` }))}
              selected={[d.times]}
              onToggle={(n) => change(d.key, { times: n })}
            />
          )}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// 8. Routinen
// ---------------------------------------------------------------------

interface StepDraft {
  key: string;
  title: string;
  on: boolean;
  /** none | checkin | water | h:<habit-id> | s:<supplement-id>:<slot> */
  link: string;
  duration?: number;
}

const EVENING = ['Abends', 'Zur Nacht'];

/** Schritte aus der Vorlage plus passende Verknüpfungen zu vorhandenen Gewohnheiten und Supplements */
export function routineDraft(kind: 'morgen' | 'abend', habits: Habit[], supplements: Supplement[]): StepDraft[] {
  const tpl = ROUTINE_TEMPLATES.find((t) => t.kind === kind)!;
  const findHabit = (re: RegExp) => habits.find((h) => re.test(h.name));
  const steps: StepDraft[] = tpl.steps.map((s) => {
    let link: string = s.link ?? 'none';
    if (/dehnen/i.test(s.title)) {
      const h = findHabit(/dehn/i);
      if (h) link = `h:${h.id}`;
    }
    if (/handy/i.test(s.title)) {
      const h = findHabit(/handy/i);
      if (h) link = `h:${h.id}`;
    }
    if (/lesen/i.test(s.title)) {
      const h = findHabit(/lesen/i);
      if (h) link = `h:${h.id}`;
    }
    return { key: key(), title: s.title, on: true, link, duration: s.duration_min };
  });
  for (const sup of supplements) {
    const slot = sup.times.findIndex((t) => (kind === 'morgen' ? t === 'Morgens' : EVENING.includes(t)));
    if (slot >= 0) steps.push({ key: key(), title: `${sup.name} nehmen`.slice(0, 60), on: true, link: `s:${sup.id}:${slot}` });
  }
  return steps;
}

export function RoutinenStep({ profile, userId, register }: StepProps) {
  const routines = useExisting<Routine>('routines', userId);
  const habits = useExisting<Habit>('habits', userId);
  const supplements = useExisting<Supplement>('supplements', userId);
  const [use, setUse] = useState<Record<'morgen' | 'abend', boolean>>({ morgen: false, abend: false });
  const [steps, setSteps] = useState<Record<'morgen' | 'abend', StepDraft[]> | null>(null);
  const [custom, setCustom] = useState<Record<'morgen' | 'abend', string>>({ morgen: '', abend: '' });
  const glass = profile.water_glass_ml ?? 250;

  const ready = routines.items && habits.items && supplements.items;
  useEffect(() => {
    if (ready && !steps) setSteps({ morgen: routineDraft('morgen', habits.items!, supplements.items!), abend: routineDraft('abend', habits.items!, supplements.items!) });
  }, [ready, steps, habits.items, supplements.items]);

  const has = (k: RoutineKind) => !!routines.items?.some((r) => r.kind === k);

  useRegister(register, async (): Promise<StepResult> => {
    let created = 0;
    for (const kind of ['morgen', 'abend'] as const) {
      if (!use[kind] || has(kind) || !steps) continue;
      const list = steps[kind].filter((s) => s.on && s.title.trim());
      const { data, error } = await supabase
        .from('routines')
        .insert({ name: KIND_LABELS[kind], kind, emoji: KIND_EMOJI[kind], days: ALL_DAYS, position: (routines.items?.length ?? 0) + created })
        .select()
        .single();
      if (error) throw error;
      const r = data as Routine;
      routines.setItems((x) => [...(x ?? []), r]);
      created++;
      if (list.length) {
        const rows = list.map((s, i) => {
          const [k, id, slot] = s.link.split(':');
          const link_kind: StepLink = k === 'h' ? 'habit' : k === 's' ? 'supplement' : (k as StepLink);
          return {
            routine_id: r.id,
            title: s.title.trim().slice(0, 60),
            duration_min: s.duration ?? null,
            position: i,
            link_kind,
            habit_id: k === 'h' ? id : null,
            supplement_id: k === 's' ? id : null,
            supplement_slot: k === 's' ? Number(slot) : null,
            water_ml: k === 'water' ? glass : null,
          };
        });
        const { error: e2 } = await supabase.from('routine_steps').insert(rows);
        if (e2) throw e2;
      }
    }
    return created || routines.items?.some((r) => r.kind === 'morgen' || r.kind === 'abend') ? 'erledigt' : 'uebersprungen';
  });

  const err = routines.error ?? habits.error ?? supplements.error;
  if (err)
    return (
      <StepError
        text={err}
        onRetry={() => {
          routines.reload();
          habits.reload();
          supplements.reload();
        }}
      />
    );
  if (!ready || !steps) return <StepSkeleton />;

  const linkOptions = [
    { value: 'none', label: 'Einfach abhaken' },
    { value: 'checkin', label: 'Check-in ausfüllen' },
    { value: 'water', label: `Wasser (${fmt.ml(glass)})` },
    ...habits.items!.map((h) => ({ value: `h:${h.id}`, label: `Gewohnheit: ${h.name}` })),
    ...supplements.items!.flatMap((s) => s.times.map((t, i) => ({ value: `s:${s.id}:${i}`, label: `Supplement: ${s.name} (${t})` }))),
  ];

  function move(kind: 'morgen' | 'abend', i: number, dir: -1 | 1) {
    setSteps((all) => {
      if (!all) return all;
      const list = [...all[kind]];
      const j = i + dir;
      if (j < 0 || j >= list.length) return all;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...all, [kind]: list };
    });
  }
  const patch = (kind: 'morgen' | 'abend', k: string, p: Partial<StepDraft>) =>
    setSteps((all) => (all ? { ...all, [kind]: all[kind].map((s) => (s.key === k ? { ...s, ...p } : s)) } : all));

  return (
    <div className="stack">
      <p className="muted small">Routinen bündeln mehrere kleine Schritte. Verknüpfte Schritte haken sich von selbst ab, wenn du z. B. Wasser einträgst oder ein Supplement nimmst.</p>
      {(['morgen', 'abend'] as const).map((kind) => (
        <div className="card stack" key={kind}>
          <div className="card-title"><Glyph e={KIND_EMOJI[kind]} /> {KIND_LABELS[kind]}</div>
          {has(kind) ? (
            <p className="muted small">✓ Schon angelegt. Ändern kannst du sie im Routinen-Widget auf „Heute“.</p>
          ) : (
            <>
              <label className="check-row">
                <input type="checkbox" checked={use[kind]} onChange={(e) => setUse((u) => ({ ...u, [kind]: e.target.checked }))} />
                <span>{KIND_LABELS[kind]} anlegen</span>
              </label>
              {use[kind] && (
                <>
                  <ol className="routine-draft">
                    {steps[kind].map((s, i) => (
                      <li key={s.key} className={s.on ? '' : 'off'}>
                        <label className="check-row">
                          <input type="checkbox" checked={s.on} onChange={(e) => patch(kind, s.key, { on: e.target.checked })} />
                          <span>{s.title}{s.duration ? ` · ${s.duration}\u00a0min` : ''}</span>
                        </label>
                        <div className="routine-draft-tools">
                          <select value={s.link} onChange={(e) => patch(kind, s.key, { link: e.target.value })} aria-label={`${s.title}: verknüpfen mit`}>
                            {linkOptions.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                          <button type="button" className="icon-btn" disabled={i === 0} onClick={() => move(kind, i, -1)} aria-label={`${s.title} nach oben`}>↑</button>
                          <button type="button" className="icon-btn" disabled={i === steps[kind].length - 1} onClick={() => move(kind, i, 1)} aria-label={`${s.title} nach unten`}>↓</button>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <form
                    className="row align-end"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const t = custom[kind].trim();
                      if (!t) return;
                      setSteps((all) => (all ? { ...all, [kind]: [...all[kind], { key: key(), title: t.slice(0, 60), on: true, link: 'none' }] } : all));
                      setCustom((c) => ({ ...c, [kind]: '' }));
                    }}
                  >
                    <label className="setup-field">
                      Eigener Schritt
                      <input value={custom[kind]} onChange={(e) => setCustom((c) => ({ ...c, [kind]: e.target.value }))} placeholder="z. B. Bett machen" maxLength={60} />
                    </label>
                    <button className="btn small secondary" disabled={!custom[kind].trim()}>Hinzufügen</button>
                  </form>
                </>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  );
}
