import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { fetchAll } from '../lib/fetchAll';
import { MEASURE_FIELDS, type BodyMeasurement, type MeasureKey, type Profile } from '../lib/types';
import { formatDay, formatNumber, formatShortDate, numToInput, parseDecimal, todayISO } from '../lib/format';
import WeightChart from './WeightChart';
import { confirmDialog } from './ConfirmDialog';
import { showToast } from './Toast';
import { NBSP } from '../lib/text';

type Field = 'weight' | MeasureKey;
const ALL_FIELDS: { key: Field; label: string; unit: string }[] = [
  { key: 'weight', label: 'Gewicht', unit: 'kg' },
  ...MEASURE_FIELDS.map((f) => ({ key: f.key as Field, label: f.label, unit: 'cm' })),
];

const emptyForm = () => ({ weight: '', chest: '', waist: '', hips: '', upper_arm: '', thigh: '' }) as Record<Field, string>;

interface Props {
  profile: Profile;
  /** Schnelleingabe: Gewichtsfeld fokussieren */
  focusWeight?: boolean;
  onFocused?: () => void;
}

/**
 * Gewicht & Maße. Oben nur das Eintragen (Gewicht vorbelegt mit dem letzten
 * Wert, ± 0,1 kg per Knopf) und die Kurve; Maße, Datum, Vorher/Nachher und
 * die Liste aller Einträge sind eingeklappt. Nur für mich sichtbar.
 */
export default function BodySection({ profile, focusWeight, onFocused }: Props) {
  const [entries, setEntries] = useState<BodyMeasurement[] | null>(null);
  const [date, setDate] = useState(todayISO());
  const [form, setForm] = useState(emptyForm());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const prefilled = useRef(false);

  async function load() {
    const { data, error } = await fetchAll<BodyMeasurement>((a, b) =>
      supabase.from('body_measurements').select('*', { count: 'exact' }).eq('user_id', profile.id).order('measured_on', { ascending: true }).range(a, b),
    );
    if (error) return setError(errorText(error));
    const list = data ?? [];
    setEntries(list);
    // Letzten Wert einmalig vorbelegen (schneller als Tippen, meist ändert sich nur wenig)
    if (!prefilled.current) {
      prefilled.current = true;
      const last = [...list].reverse().find((e) => e.weight !== null);
      if (last) setForm((f) => (f.weight ? f : { ...f, weight: numToInput(Number(last.weight)) }));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id]);

  useEffect(() => {
    if (!focusWeight || !entries) return;
    weightRef.current?.focus({ preventScroll: true });
    weightRef.current?.scrollIntoView({ block: 'center' });
    onFocused?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusWeight, entries !== null]);

  function step(delta: number) {
    const cur = parseDecimal(form.weight);
    const lastW = [...(entries ?? [])].reverse().find((e) => e.weight !== null);
    const base = cur ?? (lastW ? Number(lastW.weight) : 70);
    const next = Math.round((base + delta) * 10) / 10;
    setForm({ ...form, weight: numToInput(Math.min(400, Math.max(20, next))) });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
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
    const before = entries?.find((x) => x.measured_on === date) ?? null;
    setBusy(true);
    const { error } = await supabase
      .from('body_measurements')
      .upsert({ ...patch, user_id: profile.id, measured_on: date }, { onConflict: 'user_id,measured_on' });
    setBusy(false);
    if (error) return setError(errorText(error));
    setForm({ ...emptyForm(), weight: form.weight });
    load();
    const savedDate = date;
    showToast(patch.weight ? `${formatNumber(patch.weight)}${NBSP}kg gespeichert.` : 'Maße gespeichert.', {
      undo: async () => {
        // Vorherigen Stand des Tages wiederherstellen bzw. neuen Eintrag entfernen
        const q = before
          ? supabase
              .from('body_measurements')
              .update(Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as Field]])))
              .eq('id', before.id)
          : supabase.from('body_measurements').delete().eq('user_id', profile.id).eq('measured_on', savedDate);
        const { error } = await q;
        if (error) setError(errorText(error));
        load();
      },
    });
  }

  async function remove(m: BodyMeasurement) {
    if (!(await confirmDialog(`Eintrag vom ${formatShortDate(m.measured_on)} löschen? Gewicht und Maße dieses Tages werden entfernt.`))) return;
    const { error } = await supabase.from('body_measurements').delete().eq('id', m.id);
    if (error) return setError(errorText(error));
    setEntries((xs) => xs!.filter((x) => x.id !== m.id));
    showToast('Eintrag gelöscht.');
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
        <label htmlFor="weight-input" className="card-title">Gewicht (kg)</label>
        <div className="stepper">
          <button type="button" className="btn secondary stepper-btn" onClick={() => step(-0.1)} aria-label={'0,1\u00a0kg weniger'}>−</button>
          <input
            id="weight-input"
            ref={weightRef}
            inputMode="decimal"
            enterKeyHint="done"
            value={form.weight}
            onChange={(e) => setForm({ ...form, weight: e.target.value })}
            placeholder="z. B. 72,4"
          />
          <button type="button" className="btn secondary stepper-btn" onClick={() => step(0.1)} aria-label={'0,1\u00a0kg mehr'}>+</button>
        </div>
        <details className="more-fields">
          <summary>Weitere Angaben: Datum, Körpermaße</summary>
          <div className="stack">
            <label>
              Datum
              <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} />
            </label>
            <div className="grid-2">
              {MEASURE_FIELDS.map((f) => (
                <label key={f.key}>
                  {f.label} (cm)
                  <input inputMode="decimal" value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                </label>
              ))}
            </div>
          </div>
        </details>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
      </form>

      {!entries && !error && (
        <div className="card stack" aria-busy="true">
          <span className="skeleton-line" />
          <span className="skeleton-line short" />
        </div>
      )}

      {entries && (
        <div className="card">
          <div className="card-title">Gewichtsverlauf</div>
          {weights.length === 0 ? (
            <p className="muted small">Trag oben dein heutiges Gewicht ein und tippe auf „Speichern“. Ab dem zweiten Eintrag siehst du hier deine Kurve.</p>
          ) : weights.length === 1 ? (
            <p className="muted small">Ab dem zweiten Eintrag erscheint hier deine Kurve. Start: {formatNumber(weights[0].value)}&nbsp;kg.</p>
          ) : (
            <WeightChart points={weights} target={profile.target_weight} />
          )}
        </div>
      )}

      {entries && entries.length > 0 && (
        <details className="card disclosure">
          <summary>
            Alle Einträge ({entries.length}) und Vorher/Nachher
          </summary>
          {compare.length > 0 && (
            <>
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
                          {c.same ? '' : `${diff > 0 ? '+' : ''}${formatNumber(diff)}\u00a0${c.unit}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="muted small">Start = dein erster Eintrag. Nur du siehst diese Werte.</p>
            </>
          )}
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
        </details>
      )}
    </>
  );
}
