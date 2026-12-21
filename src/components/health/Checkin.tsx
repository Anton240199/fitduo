import { useState } from 'react';
import Sheet from '../Sheet';
import { addDaysB, formatDateB } from '../../lib/habits';
import { CHECKIN_FIELDS, formatAvg, hasAnyValue, periodAverages, type Checkin, type CheckinField } from '../../lib/checkins';
import { numToInput, parseDecimal } from '../../lib/format';
import type { Health } from '../../lib/useHealth';
import { Glyph } from '../Icon';

/** Widget auf "Heute": Check-in starten oder heutigen Eintrag zeigen */
export function CheckinWidget({ health }: { health: Health }) {
  const [edit, setEdit] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const today = health.today;
  const entry = health.data.checkins.find((c) => c.date === today);

  return (
    <section className="card stack" aria-label="Check-in">
      <div className="card-head">
        <div className="card-title"><Glyph e="📝" /> Check-in</div>
        <button className="btn-link" onClick={() => setHistory(true)}>Verlauf</button>
      </div>
      {entry ? (
        <>
          <CheckinChips c={entry} />
          {entry.note && <p className="muted small">„{entry.note}“</p>}
          <button className="btn secondary" onClick={() => setEdit(today)}>Bearbeiten</button>
        </>
      ) : (
        <>
          <p className="muted small">Wie geht’s dir heute? Fünfmal tippen, fertig.</p>
          <button className="btn" onClick={() => setEdit(today)}>Check-in starten</button>
        </>
      )}
      {edit && <CheckinSheet health={health} date={edit} onClose={() => setEdit(null)} />}
      {history && !edit && <CheckinHistory health={health} onClose={() => setHistory(false)} onEdit={setEdit} />}
    </section>
  );
}

export function CheckinChips({ c }: { c: Checkin }) {
  const parts = CHECKIN_FIELDS.filter((f) => c[f.key] != null);
  if (!parts.length && c.sleep_hours == null) return <p className="muted small">Nur Notiz</p>;
  return (
    <div className="checkin-chips">
      {parts.map((f) => (
        <span key={f.key} className="checkin-chip" title={f.label}>
          <span aria-hidden="true"><Glyph e={f.emoji} /></span> {f.label} <b>{c[f.key]}</b>
        </span>
      ))}
      {c.sleep_hours != null && (
        <span className="checkin-chip"><span aria-hidden="true"><Glyph e="🛏️" /></span> <b>{numToInput(c.sleep_hours)}&nbsp;h</b></span>
      )}
    </div>
  );
}

type Values = Record<CheckinField, number | null>;

/** Erfassen/Bearbeiten in einem Sheet: pro Zeile ein Tap (1–5), alles optional */
export function CheckinSheet({ health, date: initialDate, onClose }: { health: Health; date: string; onClose: () => void }) {
  const [date, setDate] = useState(initialDate);
  const existing = health.data.checkins.find((c) => c.date === date);
  const init = (c?: Checkin): Values => ({
    sleep_quality: c?.sleep_quality ?? null,
    energy: c?.energy ?? null,
    mood: c?.mood ?? null,
    stress: c?.stress ?? null,
    soreness: c?.soreness ?? null,
  });
  const [values, setValues] = useState<Values>(init(existing));
  const [hours, setHours] = useState(numToInput(existing?.sleep_hours));
  const [note, setNote] = useState(existing?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function switchDate(d: string) {
    if (!d || d > health.today) return;
    const c = health.data.checkins.find((x) => x.date === d);
    setDate(d);
    setValues(init(c));
    setHours(numToInput(c?.sleep_hours));
    setNote(c?.note ?? '');
  }

  async function save() {
    const h = parseDecimal(hours);
    if (hours.trim() && (h === null || h < 0 || h > 24)) return setError('Schlafdauer bitte zwischen 0 und 24 Stunden.');
    const row = { date, ...values, sleep_hours: h, note: note.trim() || null };
    if (!hasAnyValue(row)) return setError('Bitte mindestens einen Wert antippen.');
    setBusy(true);
    setError(null);
    const err = await health.saveCheckin(row);
    setBusy(false);
    if (err) return setError(err);
    onClose();
  }

  return (
    <Sheet title={date === health.today ? 'Check-in heute' : `Check-in ${formatDateB(date, { weekday: 'short', day: 'numeric', month: 'short' })}`} onClose={onClose} busy={busy}>
      {CHECKIN_FIELDS.map((f) => (
        <div key={f.key} className="scale-row">
          <div className="scale-label">
            <span><span aria-hidden="true"><Glyph e={f.emoji} /></span> {f.label}</span>
            <span className="muted small">{f.low} – {f.high}</span>
          </div>
          <div className="scale" role="radiogroup" aria-label={f.label}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={values[f.key] === n}
                className={values[f.key] === n ? 'active' : ''}
                onClick={() => setValues((v) => ({ ...v, [f.key]: v[f.key] === n ? null : n }))}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="row">
        <label>
          Schlafdauer (optional, Std.)
          <input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="z. B. 7,5" />
        </label>
        <label>
          Datum
          <input type="date" value={date} max={health.today} onChange={(e) => switchDate(e.target.value)} />
        </label>
      </div>
      <label>
        Notiz (optional)
        <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="z. B. schwere Beine nach dem Lauf" />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : existing ? 'Änderungen speichern' : 'Speichern'}</button>
    </Sheet>
  );
}

/** Verlauf: Durchschnitt der Woche und des Monats, Liste der letzten Einträge */
export function CheckinHistory({ health, onClose, onEdit }: { health: Health; onClose: () => void; onEdit: (date: string) => void }) {
  const list = health.data.checkins;
  const { week, month } = periodAverages(list, health.today);
  const recent = [...list].filter((c) => c.date >= addDaysB(health.today, -30)).reverse();

  return (
    <Sheet title="Check-in-Verlauf" onClose={onClose}>
      {list.length === 0 ? (
        <div className="empty stack">
          <div className="empty-emoji"><Glyph e="📝" /></div>
          <p>Noch keine Check-ins.</p>
          <button className="btn" onClick={() => onEdit(health.today)}>Ersten Check-in machen</button>
        </div>
      ) : (
        <>
          <table className="table">
            <thead>
              <tr><th>Durchschnitt</th><th>Woche</th><th>Monat</th></tr>
            </thead>
            <tbody>
              {CHECKIN_FIELDS.map((f) => (
                <tr key={f.key}>
                  <td><Glyph e={f.emoji} /> {f.label}</td>
                  <td>{formatAvg(week[f.key])}</td>
                  <td>{formatAvg(month[f.key])}</td>
                </tr>
              ))}
              <tr>
                <td><Glyph e="🛏️" /> Schlaf (Std.)</td>
                <td>{formatAvg(week.sleep_hours)}</td>
                <td>{formatAvg(month.sleep_hours)}</td>
              </tr>
            </tbody>
          </table>
          <p className="muted small">Skala 1–5. Tage ohne Eintrag oder ohne Wert zählen nicht mit. Die Werte sind deine eigene Einschätzung, keine medizinische Bewertung.</p>
          <div className="label">Letzte 30 Tage</div>
          <ul className="entry-list">
            {recent.map((c) => (
              <li key={c.date}>
                <button className="entry-btn" onClick={() => onEdit(c.date)}>
                  <span className="entry-date">{c.date === health.today ? 'Heute' : formatDateB(c.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <CheckinChips c={c} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <button className="btn secondary" onClick={() => onEdit(health.today)}>Anderen Tag nachtragen</button>
    </Sheet>
  );
}
