import { useEffect, useState, type FormEvent } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { MEASURE_FIELDS, type BodyMeasurement, type MeasureKey, type Profile } from '../lib/types';
import { formatDay, formatNumber, formatShortDate, parseDecimal, todayISO } from '../lib/format';
import WeightChart from './WeightChart';
import { confirmDialog } from './ConfirmDialog';
import { NBSP } from '../lib/text';

type Field = 'weight' | MeasureKey;
const ALL_FIELDS: { key: Field; label: string; unit: string }[] = [
  { key: 'weight', label: 'Gewicht', unit: 'kg' },
  ...MEASURE_FIELDS.map((f) => ({ key: f.key as Field, label: f.label, unit: 'cm' })),
];

const emptyForm = () => ({ weight: '', chest: '', waist: '', hips: '', upper_arm: '', thigh: '' }) as Record<Field, string>;

/** Gewicht & Maße: Eintrag, Kurve, Start-vs-aktuell. Nur für mich sichtbar. */
export default function BodySection({ profile }: { profile: Profile }) {
  const [entries, setEntries] = useState<BodyMeasurement[] | null>(null);
  const [date, setDate] = useState(todayISO());
  const [form, setForm] = useState(emptyForm());
  const [showMeasures, setShowMeasures] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function load() {
    const { data, error } = await supabase
      .from('body_measurements')
      .select('*')
      .eq('user_id', profile.id)
      .order('measured_on', { ascending: true });
    if (error) return setError(errorText(error));
    setEntries(data as BodyMeasurement[]);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    // Nur ausgefüllte Felder senden → vorhandene Werte desselben Tages bleiben erhalten
    const patch: Record<string, number> = {};
    for (const f of ALL_FIELDS) {
      const v = parseDecimal(form[f.key]);
      if (form[f.key].trim() && (v === null || v <= 0)) return setError(`${f.label}: Bitte gib eine gültige Zahl ein.`);
      const [lo, hi] = f.key === 'weight' ? [20, 400] : [10, 300];
      if (v !== null && (v < lo || v > hi)) return setError(`${f.label}: Bitte einen Wert zwischen ${lo} und ${hi}${NBSP}${f.unit} eingeben.`);
      if (v !== null) patch[f.key] = v;
    }
    if (!Object.keys(patch).length) return setError('Bitte mindestens einen Wert eintragen.');
    setBusy(true);
    const { error } = await supabase
      .from('body_measurements')
      .upsert({ ...patch, user_id: profile.id, measured_on: date }, { onConflict: 'user_id,measured_on' });
    setBusy(false);
    if (error) return setError(errorText(error));
    setForm(emptyForm());
    setSaved(true);
    load();
  }

  async function remove(m: BodyMeasurement) {
    if (!(await confirmDialog(`Eintrag vom ${formatShortDate(m.measured_on)} löschen?`))) return;
    const { error } = await supabase.from('body_measurements').delete().eq('id', m.id);
    if (error) return setError(errorText(error));
    setEntries((xs) => xs!.filter((x) => x.id !== m.id));
  }

  const weights = (entries ?? []).filter((e) => e.weight !== null).map((e) => ({ date: e.measured_on, value: Number(e.weight) }));

  // Start = ältester Wert, aktuell = neuester Wert je Feld
  const compare = ALL_FIELDS.map((f) => {
    const withValue = (entries ?? []).filter((e) => e[f.key] !== null);
    if (!withValue.length) return null;
    const first = withValue[0];
    const last = withValue[withValue.length - 1];
    return { ...f, start: Number(first[f.key]), current: Number(last[f.key]), startDate: first.measured_on, same: first === last };
  }).filter(Boolean) as { key: Field; label: string; unit: string; start: number; current: number; startDate: string; same: boolean }[];

  return (
    <>
      <form className="card stack" onSubmit={save}>
        <div className="card-title">Eintragen</div>
        <div className="row">
          <label>
            Gewicht (kg)
            <input inputMode="decimal" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} placeholder="z. B. 72,4" />
          </label>
          <label>
            Datum
            <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} />
          </label>
        </div>
        {!showMeasures ? (
          <button type="button" className="btn-link" onClick={() => setShowMeasures(true)}>+ Körpermaße (cm)</button>
        ) : (
          <div className="grid-2">
            {MEASURE_FIELDS.map((f) => (
              <label key={f.key}>
                {f.label}
                <input inputMode="decimal" value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
              </label>
            ))}
          </div>
        )}
        {error && <p className="error">{error}</p>}
        {saved && <p className="success">Gespeichert.</p>}
        <button className="btn" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
      </form>

      {!entries && !error && <p className="muted">Lädt …</p>}

      {entries && (
        <div className="card">
          <div className="card-title">Gewichtsverlauf</div>
          {weights.length === 0 ? (
            <p className="muted small">Noch kein Gewicht eingetragen.</p>
          ) : weights.length === 1 ? (
            <p className="muted small">Ab dem zweiten Eintrag erscheint hier deine Kurve. Start: {formatNumber(weights[0].value)}&nbsp;kg.</p>
          ) : (
            <WeightChart points={weights} target={profile.target_weight} />
          )}
        </div>
      )}

      {compare.length > 0 && (
        <div className="card">
          <div className="card-title">Vorher / Nachher</div>
          <table className="table">
            <thead>
              <tr>
                <th />
                <th>Start</th>
                <th>Aktuell</th>
                <th>Δ</th>
              </tr>
            </thead>
            <tbody>
              {compare.map((c) => {
                const diff = Math.round((c.current - c.start) * 10) / 10;
                return (
                  <tr key={c.key}>
                    <td>{c.label}</td>
                    <td>{formatNumber(c.start)}</td>
                    <td>{c.same ? '–' : formatNumber(c.current)}</td>
                    <td className={diff < 0 ? 'down' : diff > 0 ? 'up' : ''}>
                      {c.same ? '' : `${diff > 0 ? '+' : ''}${formatNumber(diff)} ${c.unit}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small">Start = dein erster Eintrag. Nur du siehst diese Werte.</p>
        </div>
      )}

      {entries && entries.length > 0 && (
        <div className="card">
          <div className="card-title">Einträge</div>
          <ul className="plain">
            {[...entries].reverse().map((m) => (
              <li key={m.id}>
                <span>
                  {formatDay(m.measured_on)}
                  <span className="muted small">
                    {' '}
                    {[
                      m.weight !== null ? `${formatNumber(Number(m.weight))}\u00a0kg` : null,
                      ...MEASURE_FIELDS.filter((f) => m[f.key] !== null).map((f) => `${f.label} ${formatNumber(Number(m[f.key]))}`),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <button className="btn-link danger-text" onClick={() => remove(m)} aria-label="Eintrag löschen">✕</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
