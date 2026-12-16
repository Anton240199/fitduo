import { useEffect, useRef, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { PERSPECTIVE_LABELS, type Perspective, type PhotoVisibility, type ProgressPhoto } from '../lib/types';
import { formatDay, formatShortDate, todayISO } from '../lib/format';
import { compressImage } from '../lib/images';
import { PHOTO_BUCKET, signedUrls } from '../lib/photos';
import { confirmDialog } from './ConfirmDialog';
import EmptyState from './EmptyState';

interface Pending {
  blob: Blob;
  preview: string;
}

/** Fortschrittsfotos: Upload, Zeitleiste, Vergleich. */
export default function PhotoSection({ userId }: { userId: string }) {
  const [photos, setPhotos] = useState<ProgressPhoto[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [perspective, setPerspective] = useState<Perspective>('vorne');
  const [visibility, setVisibility] = useState<PhotoVisibility>('privat');
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<ProgressPhoto | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [picked, setPicked] = useState<ProgressPhoto[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    const { data, error } = await supabase
      .from('progress_photos')
      .select('*')
      .eq('user_id', userId)
      .order('taken_on', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) return setError(errorText(error));
    const list = data as ProgressPhoto[];
    setPhotos(list);
    setUrls(await signedUrls(list.map((p) => p.storage_path)));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Vorschau-URL aufräumen
  useEffect(() => () => {
    if (pending) URL.revokeObjectURL(pending.preview);
  }, [pending]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy('Bild wird verkleinert …');
    try {
      const blob = await compressImage(file);
      setPending({ blob, preview: URL.createObjectURL(blob) });
      setDate(todayISO());
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function upload() {
    if (!pending) return;
    setBusy('Lädt hoch …');
    setError(null);
    const path = `${userId}/${date}-${perspective}-${Date.now()}.jpg`;
    const up = await supabase.storage.from(PHOTO_BUCKET).upload(path, pending.blob, { contentType: 'image/jpeg' });
    if (up.error) {
      setBusy(null);
      return setError(errorText(up.error));
    }
    const { error } = await supabase
      .from('progress_photos')
      .insert({ user_id: userId, taken_on: date, storage_path: path, perspective, visibility });
    if (error) {
      await supabase.storage.from(PHOTO_BUCKET).remove([path]); // aufräumen
      setBusy(null);
      return setError(errorText(error));
    }
    setPending(null);
    setBusy(null);
    load();
  }

  async function toggleVisibility(p: ProgressPhoto) {
    const next: PhotoVisibility = p.visibility === 'privat' ? 'partner' : 'privat';
    const { error } = await supabase.from('progress_photos').update({ visibility: next }).eq('id', p.id);
    if (error) return setError(errorText(error));
    const updated = { ...p, visibility: next };
    setPhotos((ps) => ps!.map((x) => (x.id === p.id ? updated : x)));
    setSelected(updated);
  }

  async function remove(p: ProgressPhoto) {
    if (!(await confirmDialog('Das Foto wird endgültig gelöscht.', { title: 'Foto löschen?' }))) return;
    const { error } = await supabase.from('progress_photos').delete().eq('id', p.id);
    if (error) return setError(errorText(error));
    await supabase.storage.from(PHOTO_BUCKET).remove([p.storage_path]);
    setPhotos((ps) => ps!.filter((x) => x.id !== p.id));
    setSelected(null);
  }

  function tapPhoto(p: ProgressPhoto) {
    if (!compareMode) return setSelected(p);
    setPicked((ps) => (ps.some((x) => x.id === p.id) ? ps.filter((x) => x.id !== p.id) : [...ps.slice(-1), p]));
  }

  // ---------- Vergleich ----------
  if (compareMode && picked.length === 2) {
    const [a, b] = [...picked].sort((x, y) => x.taken_on.localeCompare(y.taken_on));
    return <CompareView before={a} after={b} urls={urls} onClose={() => setPicked([])} />;
  }

  // ---------- Einzelansicht ----------
  if (selected) {
    return (
      <>
        <div className="topbar">
          <button className="btn-link" onClick={() => setSelected(null)}>‹ Zurück</button>
        </div>
        <div className="card stack">
          <img className="photo-full" src={urls[selected.storage_path]} alt={`Foto ${PERSPECTIVE_LABELS[selected.perspective]}`} />
          <div className="muted small">{formatShortDate(selected.taken_on)} · {PERSPECTIVE_LABELS[selected.perspective]}</div>
          <div className="segmented">
            <button aria-pressed={selected.visibility === 'privat'} className={selected.visibility === 'privat' ? 'active' : ''} onClick={() => selected.visibility !== 'privat' && toggleVisibility(selected)}>
              Nur ich
            </button>
            <button aria-pressed={selected.visibility === 'partner'} className={selected.visibility === 'partner' ? 'active' : ''} onClick={() => selected.visibility !== 'partner' && toggleVisibility(selected)}>
              Für Partner sichtbar
            </button>
          </div>
          {error && <p className="error">{error}</p>}
          <button className="btn danger" onClick={() => remove(selected)}>Foto löschen</button>
        </div>
      </>
    );
  }

  // ---------- Upload-Formular ----------
  if (pending) {
    return (
      <div className="card stack">
        <img className="photo-full" src={pending.preview} alt="Vorschau" />
        <div className="muted small">{Math.round(pending.blob.size / 1024)} KB nach Komprimierung</div>
        <div>
          <div className="label">Perspektive</div>
          <div className="segmented">
            {(Object.keys(PERSPECTIVE_LABELS) as Perspective[]).map((p) => (
              <button key={p} aria-pressed={perspective === p} className={perspective === p ? 'active' : ''} onClick={() => setPerspective(p)}>{PERSPECTIVE_LABELS[p]}</button>
            ))}
          </div>
        </div>
        <div>
          <div className="label">Sichtbarkeit</div>
          <div className="segmented">
            <button aria-pressed={visibility === 'privat'} className={visibility === 'privat' ? 'active' : ''} onClick={() => setVisibility('privat')}>Nur ich</button>
            <button aria-pressed={visibility === 'partner'} className={visibility === 'partner' ? 'active' : ''} onClick={() => setVisibility('partner')}>Für Partner</button>
          </div>
        </div>
        <label>
          Datum
          <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value || todayISO())} />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={!!busy} onClick={upload}>{busy ?? 'Hochladen'}</button>
        <button className="btn secondary" disabled={!!busy} onClick={() => setPending(null)}>Abbrechen</button>
      </div>
    );
  }

  // ---------- Zeitleiste ----------
  const byDate = (photos ?? []).reduce<Map<string, ProgressPhoto[]>>((m, p) => {
    m.set(p.taken_on, [...(m.get(p.taken_on) ?? []), p]);
    return m;
  }, new Map());

  return (
    <>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <button className="btn" disabled={!!busy} onClick={() => fileRef.current?.click()}>
        {busy ?? '📷 Foto aufnehmen oder auswählen'}
      </button>
      <p className="muted small">Fotos sind standardmäßig nur für dich sichtbar. Sie werden vor dem Hochladen auf ca. 300 KB verkleinert.</p>
      {error && <p className="error">{error}</p>}

      {photos && photos.length >= 2 && (
        <button
          className={compareMode ? 'btn' : 'btn secondary'}
          onClick={() => {
            setCompareMode(!compareMode);
            setPicked([]);
          }}
        >
          {compareMode ? `Vergleich: ${picked.length}/2 gewählt – Abbrechen` : 'Zwei Fotos vergleichen'}
        </button>
      )}

      {!photos && !error && <p className="muted">Lädt …</p>}
      {photos?.length === 0 && (
        <EmptyState emoji="📷" title="Dein Vorher-Bild">
          Nimm über den Knopf oben je ein Foto von vorne, von der Seite und von hinten auf. Ab dem zweiten Termin kannst du hier zwei Fotos direkt vergleichen.
        </EmptyState>
      )}

      {[...byDate].map(([day, list]) => (
        <div className="card" key={day}>
          <div className="card-title">{formatDay(day)}</div>
          <div className="photo-grid">
            {list.map((p) => {
              const isPicked = picked.some((x) => x.id === p.id);
              return (
                <button key={p.id} className={isPicked ? 'thumb picked' : 'thumb'} onClick={() => tapPhoto(p)}>
                  {urls[p.storage_path] ? <img src={urls[p.storage_path]} alt="" loading="lazy" /> : <span className="muted small">…</span>}
                  <span className="thumb-label">
                    {PERSPECTIVE_LABELS[p.perspective]}
                    {p.visibility === 'partner' ? ' · 👥' : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

function CompareView({ before, after, urls, onClose }: { before: ProgressPhoto; after: ProgressPhoto; urls: Record<string, string>; onClose: () => void }) {
  const [mode, setMode] = useState<'side' | 'slider'>('side');
  const [pos, setPos] = useState(50);

  return (
    <>
      <div className="topbar">
        <button className="btn-link" onClick={onClose}>‹ Andere Fotos wählen</button>
      </div>
      <div className="segmented">
        <button aria-pressed={mode === 'side'} className={mode === 'side' ? 'active' : ''} onClick={() => setMode('side')}>Nebeneinander</button>
        <button aria-pressed={mode === 'slider'} className={mode === 'slider' ? 'active' : ''} onClick={() => setMode('slider')}>Schieberegler</button>
      </div>

      {mode === 'side' ? (
        <div className="compare-side">
          {[before, after].map((p) => (
            <figure key={p.id}>
              <img src={urls[p.storage_path]} alt="" />
              <figcaption className="muted small">{formatShortDate(p.taken_on)}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <>
          <div className="compare-slider">
            <img src={urls[before.storage_path]} alt="Vorher" />
            <img src={urls[after.storage_path]} alt="Nachher" className="overlay" style={{ clipPath: `inset(0 0 0 ${pos}%)` }} />
            <div className="divider" style={{ left: `${pos}%` }} />
          </div>
          <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Überblendung" />
          <div className="card-head muted small">
            <span>Vorher · {formatShortDate(before.taken_on)}</span>
            <span>Nachher · {formatShortDate(after.taken_on)}</span>
          </div>
        </>
      )}
    </>
  );
}
