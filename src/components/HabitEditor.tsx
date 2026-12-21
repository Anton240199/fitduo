import { useState } from 'react';
import { useSheet } from './Sheet';
import { supabase, errorText } from '../lib/supabase';
import {
  DAILY,
  EMOJI_CHOICES,
  SUGGESTIONS,
  TYPE_LABELS,
  WEEKDAYS,
  berlinToday,
  type Habit,
  type HabitSchedule,
  type HabitType,
} from '../lib/habits';
import { Glyph } from './Icon';

interface Props {
  userId: string;
  habit?: Habit; // gesetzt = bearbeiten
  existing: Habit[]; // für Vorschläge (bereits angelegte ausblenden)
  onClose: (saved: Habit | null) => void;
}

type Rhythm = 'daily' | 'days' | 'weekly';

/** Gewohnheit anlegen oder bearbeiten (Bottom-Sheet). */
export default function HabitEditor({ userId, habit, existing, onClose }: Props) {
  const [name, setName] = useState(habit?.name ?? '');
  const [emoji, setEmoji] = useState(habit?.emoji ?? '✅');
  const [type, setType] = useState<HabitType>(habit?.type ?? 'do');
  const s = habit?.schedule ?? DAILY;
  const [rhythm, setRhythm] = useState<Rhythm>(s.kind === 'weekly' ? 'weekly' : s.days.length === 7 ? 'daily' : 'days');
  const [days, setDays] = useState<number[]>(s.kind === 'days' && s.days.length < 7 ? s.days : [1, 2, 3, 4, 5]);
  const [times, setTimes] = useState(s.kind === 'weekly' ? s.times : 3);
  const [startDate, setStartDate] = useState(habit?.start_date ?? berlinToday());
  const [note, setNote] = useState(habit?.note ?? '');
  const [shared, setShared] = useState(habit?.shared_with_partner ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sheetRef = useSheet(() => onClose(null), busy);

  const taken = new Set(existing.filter((h) => !h.archived).map((h) => h.name.toLowerCase()));
  const suggestions = SUGGESTIONS.filter((x) => !taken.has(x.name.toLowerCase()));

  async function insert(row: Partial<Habit>) {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.from('habits').insert({ user_id: userId, ...row }).select().single();
    setBusy(false);
    if (error) return setError(errorText(error));
    onClose(data as Habit);
  }

  async function save() {
    const n = name.trim();
    if (!n) return setError('Bitte gib einen Namen ein.');
    if (rhythm === 'days' && days.length === 0) return setError('Bitte mindestens einen Wochentag wählen.');
    const schedule: HabitSchedule =
      rhythm === 'daily' ? DAILY : rhythm === 'days' ? { kind: 'days', days: [...days].sort() } : { kind: 'weekly', times };
    const row = {
      name: n,
      emoji: emoji.trim() || '✅',
      type,
      schedule,
      start_date: startDate || berlinToday(),
      note: note.trim() || null,
      shared_with_partner: shared,
    };
    if (!habit) return insert(row);
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.from('habits').update(row).eq('id', habit.id).select().single();
    setBusy(false);
    if (error) return setError(errorText(error));
    onClose(data as Habit);
  }

  const toggleDay = (d: number) => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d]));

  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose(null)}>
      <div ref={sheetRef} tabIndex={-1} className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={habit ? 'Gewohnheit bearbeiten' : 'Neue Gewohnheit'}>
        <div className="card-head">
          <div className="card-title">{habit ? 'Gewohnheit bearbeiten' : 'Neue Gewohnheit'}</div>
          <button className="btn-link" onClick={() => onClose(null)} disabled={busy}>Schließen</button>
        </div>

        {!habit && suggestions.length > 0 && (
          <div className="stack tight">
            <div className="label">Schnell anlegen – ein Fingertipp genügt</div>
            <div className="chips">
              {suggestions.map((x) => (
                <button
                  key={x.name}
                  className="chip"
                  disabled={busy}
                  onClick={() => insert({ name: x.name, emoji: x.emoji, type: x.type, schedule: DAILY, start_date: berlinToday() })}
                >
                  <Glyph e={x.emoji} /> {x.name}
                </button>
              ))}
            </div>
            <div className="divider-text"><span>oder eigene</span></div>
          </div>
        )}

        <label>
          Name
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="z. B. 10 Minuten lesen" />
        </label>

        <div>
          <div className="label">Emoji</div>
          <div className="emoji-pick">
            {EMOJI_CHOICES.map((e) => (
              <button key={e} type="button" aria-pressed={emoji === e} className={emoji === e ? 'active' : ''} onClick={() => setEmoji(e)} aria-label={`Emoji ${e}`}>
                <Glyph e={e} />
              </button>
            ))}
            <input
              className="emoji-input"
              value={EMOJI_CHOICES.includes(emoji) ? '' : emoji}
              onChange={(e) => setEmoji(e.target.value.slice(0, 8))}
              placeholder="eigenes"
              aria-label="Eigenes Emoji"
            />
          </div>
        </div>

        <div>
          <div className="label">Typ</div>
          <div className="segmented">
            {(['do', 'avoid'] as HabitType[]).map((t) => (
              <button key={t} type="button" aria-pressed={type === t} className={type === t ? 'active' : ''} onClick={() => setType(t)}>
                {TYPE_LABELS[t]}
              </button>
            ))}
          </div>
          <p className="muted small hint">
            {type === 'do' ? 'Abhaken heißt: Heute gemacht.' : 'Abhaken heißt: Heute durchgehalten.'}
          </p>
        </div>

        <div className="stack tight">
          <div className="label">Rhythmus</div>
          <div className="segmented">
            <button type="button" aria-pressed={rhythm === 'daily'} className={rhythm === 'daily' ? 'active' : ''} onClick={() => setRhythm('daily')}>Täglich</button>
            <button type="button" aria-pressed={rhythm === 'days'} className={rhythm === 'days' ? 'active' : ''} onClick={() => setRhythm('days')}>Wochentage</button>
            <button type="button" aria-pressed={rhythm === 'weekly'} className={rhythm === 'weekly' ? 'active' : ''} onClick={() => setRhythm('weekly')}>X-mal pro Woche</button>
          </div>
          {rhythm === 'days' && (
            <div className="day-pick">
              {WEEKDAYS.map((w, i) => (
                <button key={w} type="button" className={days.includes(i + 1) ? 'chip active' : 'chip'} onClick={() => toggleDay(i + 1)} aria-pressed={days.includes(i + 1)}>
                  {w}
                </button>
              ))}
            </div>
          )}
          {rhythm === 'weekly' && (
            <>
              <div className="day-pick">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button key={n} type="button" aria-pressed={times === n} className={times === n ? 'chip active' : 'chip'} onClick={() => setTimes(n)}>
                    {n}×
                  </button>
                ))}
              </div>
              <p className="muted small">An beliebigen Tagen. Der Streak zählt Wochen, in denen du das Ziel erreichst.</p>
            </>
          )}
        </div>

        <label>
          Startdatum
          <input type="date" value={startDate} max={berlinToday()} onChange={(e) => setStartDate(e.target.value)} />
        </label>

        <label>
          Notiz (optional)
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="z. B. warum dir das wichtig ist" />
        </label>

        <label className="switch-row">
          <span>
            <span className="switch-title">Für Partner sichtbar</span>
            <span className="muted small">Name, Emoji und Streak erscheinen im Bereich „Wir“.</span>
          </span>
          <input type="checkbox" className="switch" checked={shared} onChange={(e) => setShared(e.target.checked)} />
        </label>

        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : habit ? 'Speichern' : 'Anlegen'}</button>
      </div>
    </div>
  );
}
