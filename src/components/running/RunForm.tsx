import { useState } from 'react';
import { supabase, errorText } from '../../lib/supabase';
import { fetchAll } from '../../lib/fetchAll';
import { parseDecimal, todayISO } from '../../lib/format';
import type { Activity } from '../../lib/types';
import { celebrate } from '../../lib/confetti';
import {
  RUN_ACTIVITY_TYPES,
  RUN_DEFAULT_TYPE,
  RUN_TYPE_LABELS,
  formatDuration,
  formatPace,
  minutesFromSeconds,
  newRunRecords,
  paceSec,
  parseDuration,
  type RunLike,
  type RunType,
} from '../../lib/running';

interface Props {
  userId: string;
  /** Bestehender Lauf zum Bearbeiten, sonst neu */
  initial?: Activity | null;
  /** Typ für neue Läufe (z. B. „Joggen“ aus dem Schnelleintrag) */
  type?: string;
  onSaved: (saved: Activity, records: string[]) => void;
  /** Busy-Status nach außen (Sheet nicht schließen, solange gespeichert wird) */
  onBusy?: (busy: boolean) => void;
}

const RUN_FIELDS = 'id, type, activity_date, duration_min, duration_sec, distance_km';

/** Formular für einen Lauf: Distanz, Zeit, Pace live, Lauftyp, optionale Details. */
export default function RunForm({ userId, initial, type, onSaved, onBusy }: Props) {
  const startSec = initial ? (initial.duration_sec ?? initial.duration_min * 60) : null;
  const [date, setDate] = useState(initial?.activity_date ?? todayISO());
  const [km, setKm] = useState(initial?.distance_km ? String(Number(initial.distance_km)).replace('.', ',') : '');
  const [time, setTime] = useState(startSec ? formatDuration(startSec) : '');
  const [runType, setRunType] = useState<RunType | null>((initial?.run_type as RunType) ?? null);
  const [details, setDetails] = useState(Boolean(initial?.elevation_m || initial?.avg_hr || initial?.note));
  const [elev, setElev] = useState(initial?.elevation_m != null ? String(initial.elevation_m) : '');
  const [hr, setHr] = useState(initial?.avg_hr != null ? String(initial.avg_hr) : '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [busy, setBusyState] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setBusy = (b: boolean) => {
    setBusyState(b);
    onBusy?.(b);
  };

  const sec = parseDuration(time);
  const dist = parseDecimal(km);
  const pace = sec && dist ? paceSec(sec, dist) : null;

  function intOrNull(s: string, min: number, max: number, label: string): number | null | 'bad' {
    if (!s.trim()) return null;
    const n = Number(s.trim());
    if (!Number.isInteger(n) || n < min || n > max) {
      setError(`${label} bitte zwischen ${min} und ${max}.`);
      return 'bad';
    }
    return n;
  }

  async function save() {
    setError(null);
    if (!sec) return setError('Bitte die Zeit angeben, z. B. 28:30 (Minuten:Sekunden) oder 1:05:00.');
    if (km.trim() && (dist === null || dist <= 0 || dist > 300)) return setError('Bitte eine Distanz zwischen 0,01 und 300\u00a0km angeben.');
    if (!km.trim()) return setError('Bitte die Distanz angeben – ohne sie gibt es keine Pace und keine Rekorde.');
    const elevation = intOrNull(elev, 0, 10000, 'Höhenmeter');
    if (elevation === 'bad') return;
    const avgHr = intOrNull(hr, 30, 250, 'Puls');
    if (avgHr === 'bad') return;
    if (date > todayISO()) return setError('Das Datum liegt in der Zukunft.');

    const row = {
      user_id: userId,
      type: initial?.type ?? (type && RUN_ACTIVITY_TYPES.includes(type) ? type : RUN_DEFAULT_TYPE),
      activity_date: date,
      duration_min: minutesFromSeconds(sec),
      duration_sec: sec,
      distance_km: Math.round(dist! * 100) / 100,
      run_type: runType,
      elevation_m: elevation,
      avg_hr: avgHr,
      note: note.trim() || null,
    };

    setBusy(true);
    const res = initial
      ? await supabase.from('activities').update(row).eq('id', initial.id).select().single()
      : await supabase.from('activities').insert(row).select().single();
    if (res.error) {
      setBusy(false);
      return setError(errorText(res.error));
    }
    const saved = res.data as Activity;

    // Rekorde gegen alle bisherigen eigenen Läufe prüfen
    let records: string[] = [];
    const all = await fetchAll<RunLike>((a, b) =>
      supabase.from('activities').select(RUN_FIELDS, { count: 'exact' }).eq('user_id', userId).in('type', RUN_ACTIVITY_TYPES).order('activity_date').order('id').range(a, b),
    );
    if (!all.error) records = newRunRecords(all.data ?? [], saved as RunLike);
    if (records.length) celebrate();
    setBusy(false);
    onSaved(saved, records);
  }

  return (
    <div className="stack">
      <div className="row">
        <label>
          Distanz (km)
          <input inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} placeholder="z. B. 5,2" autoFocus={!initial} />
        </label>
        <label>
          Zeit
          <input inputMode="decimal" value={time} onChange={(e) => setTime(e.target.value)} placeholder="mm:ss" aria-describedby="run-time-hint" />
        </label>
      </div>
      <p className="muted small" id="run-time-hint">
        Zeit als 28:30 oder 28,30 (Minuten, Sekunden), über eine Stunde als 1:05:00.
      </p>
      <div className="run-pace" aria-live="polite">
        <span className="muted small">Pace</span>
        <strong>{pace ? formatPace(pace) : '–'}</strong>
      </div>

      <div>
        <div className="label">Art des Laufs</div>
        <div className="chips">
          {(Object.keys(RUN_TYPE_LABELS) as RunType[]).map((t) => (
            <button key={t} type="button" className={runType === t ? 'chip active' : 'chip'} aria-pressed={runType === t} onClick={() => setRunType(runType === t ? null : t)}>
              {RUN_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      <label>
        Datum
        <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} />
      </label>

      {!details ? (
        <button type="button" className="btn-link align-start" onClick={() => setDetails(true)}>+ Höhenmeter, Puls, Notiz</button>
      ) : (
        <>
          <div className="row">
            <label>
              Höhenmeter
              <input inputMode="numeric" value={elev} onChange={(e) => setElev(e.target.value)} placeholder="optional" />
            </label>
            <label>
              Ø Puls
              <input inputMode="numeric" value={hr} onChange={(e) => setHr(e.target.value)} placeholder="optional" />
            </label>
          </div>
          <label>
            Notiz
            <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="optional, z. B. Strecke" />
          </label>
        </>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : initial ? 'Änderungen speichern' : 'Lauf speichern'}</button>
    </div>
  );
}
