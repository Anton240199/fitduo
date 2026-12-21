import { useState } from 'react';
import Sheet from '../Sheet';
import { supabase, errorText } from '../../lib/supabase';
import { WEEKDAYS, addDaysB, berlinToday, formatDateB } from '../../lib/habits';
import {
  SUPPLEMENT_TEMPLATES,
  TIME_CHOICES,
  adherence,
  isPlannedDay,
  logKey,
  supplementStreak,
  takenCount,
  todaysIntakes,
  type Supplement,
} from '../../lib/supplements';
import type { Health } from '../../lib/useHealth';
import { Glyph } from '../Icon';

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

export function SupplementsWidget({ health }: { health: Health }) {
  const [manage, setManage] = useState(false);
  const [pop, setPop] = useState<string | null>(null);
  const today = health.today;
  const active = health.data.supplements.filter((s) => !s.archived);
  const intakes = todaysIntakes(active, today);
  const taken = intakes.filter((i) => health.supplementSet.has(logKey(i.supplement.id, today, i.slot))).length;

  async function tap(id: string, slot: number) {
    const nowTaken = await health.toggleIntake(id, today, slot);
    if (nowTaken) {
      setPop(`${id}:${slot}`);
      window.setTimeout(() => setPop(null), 500);
    }
  }

  return (
    <section className="card stack" aria-label="Supplements">
      <div className="card-head">
        <div className="card-title"><Glyph e="💊" /> Supplements</div>
        <button className="btn-link" onClick={() => setManage(true)}>{active.length ? 'Verwalten' : '+ Anlegen'}</button>
      </div>
      {active.length === 0 ? (
        <p className="muted small">Trag ein, was du nimmst – dann hakst du es hier mit einem Fingertipp ab.</p>
      ) : intakes.length === 0 ? (
        <p className="muted small">Heute steht nichts an.</p>
      ) : (
        <>
          <div className="muted small" aria-live="polite">{taken === intakes.length ? 'Alles genommen ✓' : `${taken} von ${intakes.length} genommen`}</div>
          <ul className="intake-list">
            {intakes.map(({ supplement: s, slot, time }) => {
              const done = health.supplementSet.has(logKey(s.id, today, slot));
              return (
                <li key={`${s.id}:${slot}`}>
                  <button className={`intake${done ? ' done' : ''}${pop === `${s.id}:${slot}` ? ' pop' : ''}`} aria-pressed={done} onClick={() => tap(s.id, slot)}>
                    <span className="habit-check" aria-hidden="true">{done ? '✓' : ''}</span>
                    <span className="intake-text">
                      <span className="intake-name">{s.name}</span>
                      <span className="muted small">{time}{s.dosage ? ` · ${s.dosage}` : ''}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {manage && <SupplementsSheet health={health} onClose={() => setManage(false)} />}
    </section>
  );
}

function SupplementsSheet({ health, onClose }: { health: Health; onClose: () => void }) {
  const [editor, setEditor] = useState<{ s?: Supplement; template?: (typeof SUPPLEMENT_TEMPLATES)[number] } | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const list = health.data.supplements;
  const active = list.filter((s) => !s.archived);
  const archived = list.filter((s) => s.archived);
  const taken = new Set(active.map((s) => s.name.toLowerCase()));
  const templates = SUPPLEMENT_TEMPLATES.filter((t) => !taken.has(t.name.toLowerCase()));

  if (editor) return <SupplementEditor health={health} supplement={editor.s} template={editor.template} onClose={() => setEditor(null)} />;

  return (
    <Sheet title="Supplements" onClose={onClose} action={<button className="btn-link" onClick={() => setEditor({})}>+ Neu</button>}>
      {active.length === 0 && <p className="muted small">Noch keine Supplements angelegt.</p>}
      <ul className="entry-list">
        {active.map((s) => (
          <SupplementRow key={s.id} s={s} health={health} onOpen={() => setEditor({ s })} />
        ))}
      </ul>
      {templates.length > 0 && (
        <div className="stack tight">
          <div className="label">Vorlagen (Dosierung trägst du selbst ein)</div>
          <div className="chips">
            {templates.map((t) => (
              <button key={t.name} className="chip" onClick={() => setEditor({ template: t })}>+ {t.name}</button>
            ))}
          </div>
        </div>
      )}
      <p className="muted small">FitDuo gibt keine Dosierungsempfehlungen. Halte dich an die Packungsangabe oder an ärztlichen Rat.</p>
      {archived.length > 0 && (
        <div>
          <button className="btn-link" onClick={() => setShowArchive((x) => !x)}>{showArchive ? 'Archiv ausblenden' : `Archiv (${archived.length})`}</button>
          {showArchive && (
            <ul className="entry-list">
              {archived.map((s) => (
                <SupplementRow key={s.id} s={s} health={health} onOpen={() => setEditor({ s })} />
              ))}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Eintrag mit Quote (30 Tage), Streak und den letzten 14 Tagen als Punkte */
function SupplementRow({ s, health, onOpen }: { s: Supplement; health: Health; onOpen: () => void }) {
  const today = health.today;
  const a = adherence(s, health.supplementSet, today);
  const st = supplementStreak(s, health.supplementSet, today);
  const days = Array.from({ length: 14 }, (_, i) => addDaysB(today, i - 13));
  return (
    <li>
      <button className="entry-btn" onClick={onOpen}>
        <span className="row-between">
          <span className="intake-name">{s.name}{s.brand ? <span className="muted"> · {s.brand}</span> : null}</span>
          <span className="muted small">{a.pct === null ? 'noch keine Daten' : `${a.pct}\u00a0% (30 Tage)`}</span>
        </span>
        <span className="muted small">
          {s.times.join(', ')} · {s.days.length === 7 ? 'täglich' : s.days.map((d) => WEEKDAYS[d - 1]).join(', ')}
          {s.dosage ? ` · ${s.dosage}` : ''}
          {st.current > 1 ? ` · 🔥 ${st.current} Tage komplett` : ''}
        </span>
        <span className="dots" aria-label="Letzte 14 Tage">
          {days.map((d) => {
            const planned = isPlannedDay(s, d);
            const n = takenCount(s, health.supplementSet, d);
            const cls = !planned ? 'off' : n >= s.times.length ? 'done' : n > 0 ? 'part' : d === today ? 'open' : 'miss';
            return <span key={d} className={`wk-dot ${cls}`} title={`${formatDateB(d)}: ${planned ? `${n}/${s.times.length}` : 'nicht geplant'}`} />;
          })}
        </span>
      </button>
    </li>
  );
}

function SupplementEditor({
  health,
  supplement,
  template,
  onClose,
}: {
  health: Health;
  supplement?: Supplement;
  template?: { name: string; times: string[] };
  onClose: () => void;
}) {
  const [name, setName] = useState(supplement?.name ?? template?.name ?? '');
  const [brand, setBrand] = useState(supplement?.brand ?? '');
  const [dosage, setDosage] = useState(supplement?.dosage ?? '');
  const [times, setTimes] = useState<string[]>(supplement?.times ?? template?.times ?? ['Morgens']);
  const [customTime, setCustomTime] = useState('');
  const [days, setDays] = useState<number[]>(supplement?.days ?? ALL_DAYS);
  const [start, setStart] = useState(supplement?.start_date ?? berlinToday());
  const [note, setNote] = useState(supplement?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTime = (t: string) => setTimes((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t].slice(0, 6)));
  const toggleDay = (d: number) => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d].sort()));

  async function write(row: Partial<Supplement>) {
    setBusy(true);
    setError(null);
    const q = supplement
      ? supabase.from('supplements').update(row).eq('id', supplement.id).select().single()
      : supabase.from('supplements').insert({ ...row, position: health.data.supplements.length }).select().single(); // user_id = auth.uid() per Standardwert
    const { data, error } = await q;
    setBusy(false);
    if (error) return setError(errorText(error));
    health.upsertSupplement(data as Supplement);
    onClose();
  }

  function save() {
    const n = name.trim();
    if (!n) return setError('Bitte gib einen Namen ein.');
    if (times.length === 0) return setError('Bitte mindestens eine Einnahmezeit wählen.');
    if (days.length === 0) return setError('Bitte mindestens einen Wochentag wählen.');
    write({ name: n, brand: brand.trim() || null, dosage: dosage.trim() || null, times, days, start_date: start || berlinToday(), note: note.trim() || null });
  }

  const extraTimes = times.filter((t) => !TIME_CHOICES.includes(t));
  return (
    <Sheet title={supplement ? 'Supplement bearbeiten' : 'Neues Supplement'} onClose={onClose} busy={busy}>
      <label>
        Name
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="z. B. Magnesium" />
      </label>
      <div className="row">
        <label>
          Marke (optional)
          <input value={brand} maxLength={60} onChange={(e) => setBrand(e.target.value)} />
        </label>
        <label>
          Dosierung (Freitext)
          <input value={dosage} maxLength={80} onChange={(e) => setDosage(e.target.value)} placeholder="laut Packung" />
        </label>
      </div>
      <div className="stack tight">
        <div className="label">Einnahmezeiten – mehrere bedeuten mehrmals täglich</div>
        <div className="chips">
          {[...TIME_CHOICES, ...extraTimes].map((t) => (
            <button key={t} type="button" className={`chip${times.includes(t) ? ' active' : ''}`} aria-pressed={times.includes(t)} onClick={() => toggleTime(t)}>{t}</button>
          ))}
        </div>
        <div className="row align-end">
          <label>
            Eigene Zeit
            <input value={customTime} maxLength={20} onChange={(e) => setCustomTime(e.target.value)} placeholder="z. B. 07:30" />
          </label>
          <button
            className="btn secondary small"
            type="button"
            disabled={!customTime.trim() || times.length >= 6}
            onClick={() => {
              const t = customTime.trim();
              if (t && !times.includes(t)) setTimes((ts) => [...ts, t]);
              setCustomTime('');
            }}
          >
            Hinzufügen
          </button>
        </div>
      </div>
      <div className="stack tight">
        <div className="label">Wochentage</div>
        <div className="day-pick">
          {WEEKDAYS.map((w, i) => (
            <button key={w} type="button" className={days.includes(i + 1) ? 'chip active' : 'chip'} aria-pressed={days.includes(i + 1)} onClick={() => toggleDay(i + 1)}>{w}</button>
          ))}
        </div>
      </div>
      <label>
        Start
        <input type="date" value={start} max={berlinToday()} onChange={(e) => setStart(e.target.value)} />
      </label>
      <label>
        Notiz (optional)
        <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : supplement ? 'Speichern' : 'Anlegen'}</button>
      {supplement && (
        <button className="btn secondary" disabled={busy} onClick={() => write({ archived: !supplement.archived })}>
          {supplement.archived ? 'Wiederherstellen' : 'Archivieren (Verlauf bleibt erhalten)'}
        </button>
      )}
    </Sheet>
  );
}
