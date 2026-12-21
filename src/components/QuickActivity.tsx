import { useEffect, useState } from 'react';
import { useSheet } from './Sheet';
import { supabase, errorText } from '../lib/supabase';
import { DEFAULT_ACTIVITY_TYPES, DISTANCE_TYPES, DURATION_PRESETS } from '../lib/activities';
import { INTENSITY_LABELS, type ActivityType, type Intensity } from '../lib/types';
import { parseDecimal, todayISO } from '../lib/format';
import { isRun } from '../lib/running';
import RunForm from './running/RunForm';
import { Glyph } from './Icon';

interface Props {
  userId: string;
  onClose: (saved: boolean) => void;
}

/**
 * Schnelleintrag: 1. Tap = Typ wählen, 2. Tap = Speichern (Dauer ist vorbelegt).
 * Details (Datum, Distanz, Intensität, Notiz) sind optional aufklappbar.
 */
export default function QuickActivity({ userId, onClose }: Props) {
  const [custom, setCustom] = useState<ActivityType[]>([]);
  const [type, setType] = useState<string | null>(null);
  const [duration, setDuration] = useState(45);
  const [customDuration, setCustomDuration] = useState('');
  const [details, setDetails] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [distance, setDistance] = useState('');
  const [intensity, setIntensity] = useState<Intensity | null>(null);
  const [note, setNote] = useState('');
  const [newType, setNewType] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runRecords, setRunRecords] = useState<string[] | null>(null);

  useEffect(() => {
    supabase
      .from('activity_types')
      .select('*')
      .eq('user_id', userId)
      .order('name')
      .then(({ data }) => setCustom((data as ActivityType[]) ?? []));
  }, [userId]);

  // Hintergrund nicht mitscrollen
  const sheetRef = useSheet(() => onClose(false), busy);

  async function addType() {
    const name = newType?.trim();
    if (!name) return;
    setError(null);
    if (DEFAULT_ACTIVITY_TYPES.includes(name) || custom.some((c) => c.name === name)) {
      setType(name);
      setNewType(null);
      return;
    }
    const { data, error } = await supabase.from('activity_types').insert({ user_id: userId, name }).select().single();
    if (error) return setError(errorText(error));
    setCustom((c) => [...c, data as ActivityType].sort((a, b) => a.name.localeCompare(b.name)));
    setType(name);
    setNewType(null);
  }

  async function save() {
    if (!type) return;
    const minutes = customDuration.trim() ? Math.round(parseDecimal(customDuration) ?? 0) : duration;
    if (!minutes || minutes < 1 || minutes > 1440) return setError('Bitte eine Dauer zwischen 1 und 1440 Minuten angeben.');
    const km = parseDecimal(distance);
    if (distance.trim() && (km === null || km < 0)) return setError('Bitte eine gültige Distanz angeben.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('activities').insert({
      user_id: userId,
      type,
      activity_date: date,
      duration_min: minutes,
      distance_km: km,
      intensity,
      note: note.trim() || null,
    });
    if (error) {
      setBusy(false);
      return setError(errorText(error));
    }
    onClose(true);
  }

  const types = [...DEFAULT_ACTIVITY_TYPES.filter((t) => t !== 'Sonstiges'), ...custom.map((c) => c.name), 'Sonstiges'];

  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose(false)}>
      <div ref={sheetRef} tabIndex={-1} className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Aktivität hinzufügen">
        <div className="card-head">
          <div className="card-title">{type ?? 'Was hast du gemacht?'}</div>
          <button className="btn-link" onClick={() => (runRecords ? onClose(true) : type ? setType(null) : onClose(false))} disabled={busy}>
            {runRecords ? 'Schließen' : type ? '‹ Typ ändern' : 'Schließen'}
          </button>
        </div>

        {!type && (
          <>
            <div className="type-grid">
              {types.map((t) => (
                <button key={t} className="type-btn" onClick={() => setType(t)}>{t}</button>
              ))}
              <button className="type-btn add" onClick={() => setNewType('')}>+ Eigener Typ</button>
            </div>
            {newType !== null && (
              <div className="row">
                <input autoFocus value={newType} maxLength={40} onChange={(e) => setNewType(e.target.value)} placeholder="z. B. Boxen" />
                <button className="btn small" onClick={addType}>OK</button>
              </div>
            )}
          </>
        )}

        {type && isRun({ type }) && !runRecords && (
          <RunForm userId={userId} type={type} onBusy={setBusy} onSaved={(_, rec) => (rec.length ? setRunRecords(rec) : onClose(true))} />
        )}
        {runRecords && (
          <div className="stack">
            <p className="card-title"><Glyph e="🏆" /> Neuer Rekord!</p>
            <p>{runRecords.join(' · ')}</p>
            <button className="btn" onClick={() => onClose(true)}>Fertig</button>
          </div>
        )}

        {type && !isRun({ type }) && (
          <div className="stack">
            <div>
              <div className="label">Dauer</div>
              <div className="chips">
                {DURATION_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={!customDuration && duration === m ? 'chip active' : 'chip'}
                    onClick={() => {
                      setDuration(m);
                      setCustomDuration('');
                    }}
                  >
                    {m}&nbsp;min
                  </button>
                ))}
                <input
                  className="chip-input"
                  inputMode="numeric"
                  placeholder="andere"
                  value={customDuration}
                  onChange={(e) => setCustomDuration(e.target.value)}
                  aria-label="Andere Dauer in Minuten"
                />
              </div>
            </div>

            {!details ? (
              <button className="btn-link" onClick={() => setDetails(true)}>+ Details (Datum, Distanz, Intensität, Notiz)</button>
            ) : (
              <>
                <div className="row">
                  <label>
                    Datum
                    <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} />
                  </label>
                  <label>
                    Distanz (km)
                    <input
                      inputMode="decimal"
                      value={distance}
                      onChange={(e) => setDistance(e.target.value)}
                      placeholder={DISTANCE_TYPES.includes(type) ? 'z. B. 5,2' : 'optional'}
                    />
                  </label>
                </div>
                <div>
                  <div className="label">Intensität</div>
                  <div className="segmented">
                    {(Object.keys(INTENSITY_LABELS) as Intensity[]).map((i) => (
                      <button key={i} type="button" aria-pressed={intensity === i} className={intensity === i ? 'active' : ''} onClick={() => setIntensity(intensity === i ? null : i)}>
                        {INTENSITY_LABELS[i]}
                      </button>
                    ))}
                  </div>
                </div>
                <label>
                  Notiz
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="optional" />
                </label>
              </>
            )}

            {error && <p className="error">{error}</p>}
            <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Speichern'}</button>
          </div>
        )}
        {!type && error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
