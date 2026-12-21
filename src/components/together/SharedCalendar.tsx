import { useCallback, useEffect, useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { celebrate } from '../../lib/confetti';
import { addDaysB, berlinToday, formatDateB } from '../../lib/habits';
import { REMIND_OPTIONS, SHARED_TYPES, eventState, seriesDates, type SharedActivityType } from '../../lib/together';
import { MISSING_009 } from '../../lib/useTogether';
import type { CalendarEvent, Profile } from '../../lib/types';
import { Glyph } from '../Icon';

interface Props {
  userId: string;
  partner: Profile;
  onChanged?: () => void;
}

const DURATIONS = [30, 45, 60, 90, 120];
const time = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);

/** Gemeinsamer Aktivitätskalender auf Basis von calendar_events (Phase 2) */
export default function SharedCalendar({ userId, partner, onChanged }: Props) {
  const today = berlinToday();
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | 'new' | null>(null);
  const [completing, setCompleting] = useState<CalendarEvent | null>(null);
  const [undo, setUndo] = useState<{ text: string; run: () => Promise<void> } | null>(null);
  const [busy, setBusy] = useState(false);
  const pName = partner.name || 'Partner';

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('calendar_events')
      .select('*')
      .eq('kind', 'gemeinsam')
      .gte('event_date', addDaysB(today, -60))
      .lte('event_date', addDaysB(today, 120))
      .order('event_date')
      .order('start_time', { nullsFirst: true });
    if (error) {
      setMissing(error.code === '42703' || error.code === '22P02' || error.code === '23514');
      return setError(errorText(error));
    }
    setEvents(data as CalendarEvent[]);
  }, [today]);

  useEffect(() => {
    load();
  }, [load]);

  function changed() {
    load();
    onChanged?.();
  }

  function offerUndo(text: string, run: () => Promise<void>) {
    setUndo({ text, run });
    window.setTimeout(() => setUndo((u) => (u?.text === text ? null : u)), 8000);
  }

  async function respond(e: CalendarEvent, accept: boolean) {
    setBusy(true);
    const { error } = await supabase.rpc('respond_calendar_invite', { p_id: e.id, p_accept: accept });
    setBusy(false);
    if (error) return setError(errorText(error));
    changed();
  }

  async function remove(e: CalendarEvent) {
    setBusy(true);
    const { error } = await supabase.from('calendar_events').delete().eq('id', e.id);
    setBusy(false);
    if (error) return setError(errorText(error));
    const copy = { ...e };
    offerUndo('Termin gelöscht', async () => {
      const { id: _id, created_at: _c, invite_status: _s, done_at: _d, ...rest } = copy;
      void _id; void _c; void _s; void _d;
      const { error } = await supabase.from('calendar_events').insert(rest);
      if (error) setError(errorText(error));
      changed();
    });
    changed();
  }

  async function reopen(e: CalendarEvent) {
    setBusy(true);
    const { error } = await supabase.rpc('reopen_shared_event', { p_id: e.id });
    setBusy(false);
    if (error) return setError(errorText(error));
    changed();
  }

  if (missing) return <div className="card muted">{MISSING_009}</div>;

  const mineOrAccepted = (e: CalendarEvent) => e.user_id === userId || e.invitee === userId;
  const relevant = (events ?? []).filter(mineOrAccepted);
  const invites = relevant.filter((e) => e.invitee === userId && e.invite_status === 'offen' && !e.done_at && e.event_date >= today);
  const upcoming = relevant.filter((e) => !e.done_at && e.event_date >= today && !invites.includes(e) && !(e.invitee === userId && e.invite_status === 'abgelehnt'));
  const overdue = relevant.filter((e) => eventState(e as never, today) === 'nachtragen' && e.invite_status !== 'abgelehnt' && (e.user_id === userId || e.invite_status === 'angenommen'));
  const done = relevant.filter((e) => e.done_at).sort((a, b) => b.event_date.localeCompare(a.event_date));
  const partnerOnly = (events ?? []).filter((e) => !mineOrAccepted(e) && !e.done_at && e.event_date >= today);

  return (
    <>
      <button className="btn" onClick={() => setEditing('new')}>+ Gemeinsame Aktivität planen</button>
      {error && <p className="error">{error}</p>}
      {!events && !error && <div className="skel-block" />}

      {invites.map((e) => (
        <div key={e.id} className="card stack invite-card">
          <div className="card-head">
            <div className="card-title"><Glyph e={SHARED_TYPES[e.activity_type as SharedActivityType]?.emoji} /> Einladung von {pName}</div>
          </div>
          <EventLine e={e} />
          <div className="row">
            <button className="btn secondary" disabled={busy} onClick={() => respond(e, false)}>Absagen</button>
            <button className="btn" disabled={busy} onClick={() => respond(e, true)}>Zusagen</button>
          </div>
        </div>
      ))}

      {overdue.length > 0 && (
        <div className="card stack">
          <div className="card-title">Nachtragen</div>
          <p className="muted small">Habt ihr das gemacht? Beim Abschließen entsteht für jeden, der zugesagt hat, eine Aktivität – in gemeinsamen Zielen zählt sie nur einmal.</p>
          {overdue.map((e) => (
            <div key={e.id} className="event-row">
              <EventLine e={e} />
              <div className="row">
                <button className="btn small" disabled={busy} onClick={() => setCompleting(e)}>Abschließen</button>
                {e.user_id === userId && <button className="btn-link danger-text" disabled={busy} onClick={() => remove(e)}>Fiel aus</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {events && upcoming.length === 0 && invites.length === 0 && overdue.length === 0 && (
        <div className="card stack empty-state">
          <div className="empty-emoji"><Glyph e="📆" /></div>
          <div className="card-title">Nichts gemeinsam geplant</div>
          <p className="muted">Plant einen Spaziergang, eine Runde Tennis oder einen Kochabend – mit Uhrzeit, Ort und Erinnerung.</p>
        </div>
      )}

      {upcoming.length > 0 && (
        <div className="card stack">
          <div className="card-title">Demnächst</div>
          {upcoming.map((e) => (
            <div key={e.id} className="event-row">
              <EventLine e={e} />
              <div className="muted small">
                {e.invitee
                  ? e.user_id === userId
                    ? e.invite_status === 'angenommen'
                      ? `${pName} hat zugesagt ✓`
                      : e.invite_status === 'abgelehnt'
                        ? `${pName} hat abgesagt`
                        : `wartet auf ${pName}`
                    : 'du hast zugesagt ✓'
                  : 'ohne Einladung'}
              </div>
              <div className="row">
                {e.event_date === today && <button className="btn small" disabled={busy} onClick={() => setCompleting(e)}>Abschließen</button>}
                {e.user_id === userId && (
                  <>
                    <button className="btn-link" disabled={busy} onClick={() => setEditing(e)}>Verschieben</button>
                    <button className="btn-link danger-text" disabled={busy} onClick={() => remove(e)}>Löschen</button>
                  </>
                )}
                {e.invitee === userId && e.invite_status === 'angenommen' && (
                  <button className="btn-link" disabled={busy} onClick={() => respond(e, false)}>Doch absagen</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {partnerOnly.length > 0 && (
        <p className="muted small">{pName} hat außerdem {partnerOnly.length} eigene gemeinsame {partnerOnly.length === 1 ? 'Aktivität' : 'Aktivitäten'} ohne Einladung geplant.</p>
      )}

      {done.length > 0 && (
        <div className="card">
          <div className="card-title">Erledigt</div>
          <ul className="plain history-list">
            {done.slice(0, 15).map((e) => (
              <li key={e.id}>
                <span>
                  <Glyph e={SHARED_TYPES[e.activity_type as SharedActivityType]?.emoji} /> {e.title || SHARED_TYPES[e.activity_type as SharedActivityType]?.label}
                  <span className="muted small"> · {formatDateB(e.event_date)}</span>
                </span>
                {(e.user_id === userId || e.invite_status === 'angenommen') && e.done_at && Date.now() - Date.parse(e.done_at) < 7 * 86400000 ? (
                  <button className="btn-link" disabled={busy} onClick={() => reopen(e)}>Zurücknehmen</button>
                ) : (
                  <span className="success small">✓</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing && (
        <EventSheet
          userId={userId}
          partner={partner}
          event={editing === 'new' ? null : editing}
          onClose={(saved) => {
            setEditing(null);
            if (saved) changed();
          }}
        />
      )}
      {completing && (
        <CompleteSheet
          event={completing}
          onClose={(ok) => {
            setCompleting(null);
            if (ok) {
              celebrate();
              changed();
            }
          }}
        />
      )}
      {undo && (
        <div className="undo-toast" role="status">
          <span>{undo.text}</span>
          <button
            className="btn-link"
            onClick={async () => {
              const u = undo;
              setUndo(null);
              await u.run();
            }}
          >
            Rückgängig
          </button>
        </div>
      )}
    </>
  );
}

function EventLine({ e }: { e: CalendarEvent }) {
  const t = SHARED_TYPES[e.activity_type as SharedActivityType] ?? SHARED_TYPES.sonstiges;
  return (
    <div className="event-line">
      <strong><Glyph e={t.emoji} /> {e.title || t.label}</strong>
      <span className="muted small">
        {formatDateB(e.event_date, { weekday: 'short', day: 'numeric', month: 'short' })}
        {time(e.start_time) ? `, ${time(e.start_time)}\u00a0Uhr` : ''}
        {e.duration_min ? ` · ${e.duration_min}\u00a0min` : ''}
        {e.location ? ` · 📍 ${e.location}` : ''}
        {e.series_id ? ' · 🔁' : ''}
        {e.remind_min !== null && e.remind_min !== undefined ? ' · 🔔' : ''}
      </span>
      {e.note && <span className="small">{e.note}</span>}
    </div>
  );
}

function EventSheet({ userId, partner, event, onClose }: { userId: string; partner: Profile; event: CalendarEvent | null; onClose: (saved: boolean) => void }) {
  const today = berlinToday();
  const [type, setType] = useState<SharedActivityType>((event?.activity_type as SharedActivityType) ?? 'spaziergang');
  const [title, setTitle] = useState(event?.title ?? '');
  const [date, setDate] = useState(event?.event_date ?? today);
  const [start, setStart] = useState(time(event?.start_time) ?? '18:00');
  const [duration, setDuration] = useState(event?.duration_min ?? 60);
  const [location, setLocation] = useState(event?.location ?? '');
  const [note, setNote] = useState(event?.note ?? '');
  const [invite, setInvite] = useState(event ? !!event.invitee : true);
  const [repeat, setRepeat] = useState(1);
  const [remind, setRemind] = useState<number | null>(event ? event.remind_min ?? null : 60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (date < today) return setError('Bitte ein Datum ab heute wählen.');
    setBusy(true);
    const base = {
      user_id: userId,
      kind: 'gemeinsam' as const,
      activity_type: type,
      title: title.trim() || null,
      start_time: start || null,
      duration_min: duration,
      location: location.trim() || null,
      note: note.trim() || null,
      invitee: invite ? partner.id : null,
      remind_min: remind,
    };
    let error;
    if (event) {
      ({ error } = await supabase.from('calendar_events').update({ ...base, event_date: date }).eq('id', event.id));
    } else {
      const dates = seriesDates(date, repeat);
      const series = dates.length > 1 ? crypto.randomUUID() : null;
      ({ error } = await supabase.from('calendar_events').insert(dates.map((d) => ({ ...base, event_date: d, series_id: series }))));
    }
    setBusy(false);
    if (error) return setError(errorText(error));
    onClose(true);
  }

  return (
    <Sheet title={event ? 'Verschieben oder ändern' : 'Gemeinsame Aktivität'} onClose={() => onClose(false)} busy={busy}>
      <div className="chips" role="group" aria-label="Art">
        {(Object.keys(SHARED_TYPES) as SharedActivityType[]).map((t) => (
          <button key={t} className={type === t ? 'chip active' : 'chip'} aria-pressed={type === t} onClick={() => setType(t)}>
            <Glyph e={SHARED_TYPES[t].emoji} /> {SHARED_TYPES[t].label}
          </button>
        ))}
      </div>
      <label>
        Titel (optional)
        <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={`z. B. ${SHARED_TYPES[type].label} am See`} />
      </label>
      <div className="row">
        <label>
          Datum
          <input type="date" value={date} min={today} max={addDaysB(today, 365)} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Uhrzeit
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
      </div>
      <div className="chips" role="group" aria-label="Dauer">
        {DURATIONS.map((d) => (
          <button key={d} className={duration === d ? 'chip active' : 'chip'} aria-pressed={duration === d} onClick={() => setDuration(d)}>{d} Min</button>
        ))}
      </div>
      <label>
        Ort (optional)
        <input value={location} maxLength={80} onChange={(e) => setLocation(e.target.value)} placeholder="z. B. Stadtpark" />
      </label>
      <label>
        Beschreibung (optional)
        <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="check-row">
        <input type="checkbox" checked={invite} onChange={(e) => setInvite(e.target.checked)} />
        {partner.name || 'Partner'} einladen
      </label>
      {event && invite && <p className="muted small">Wird Datum oder Uhrzeit geändert, muss {partner.name || 'dein Partner'} neu zusagen.</p>}
      {!event && (
        <label>
          Wiederholen
          <select value={repeat} onChange={(e) => setRepeat(Number(e.target.value))}>
            <option value={1}>Nicht wiederholen</option>
            {[2, 4, 6, 8, 12].map((n) => (
              <option key={n} value={n}>Wöchentlich, {n} Termine</option>
            ))}
          </select>
        </label>
      )}
      <label>
        Erinnerung
        <select value={remind === null ? '' : String(remind)} onChange={(e) => setRemind(e.target.value === '' ? null : Number(e.target.value))}>
          {REMIND_OPTIONS.map((o) => (
            <option key={o.label} value={o.value === null ? '' : String(o.value)}>{o.label}</option>
          ))}
        </select>
      </label>
      <p className="muted small">Erinnerungen erscheinen in der App unter der Glocke und – wenn du sie aktiviert hast – als Push-Mitteilung.</p>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : event ? 'Änderung speichern' : invite ? 'Planen und einladen' : 'Planen'}</button>
    </Sheet>
  );
}

function CompleteSheet({ event, onClose }: { event: CalendarEvent; onClose: (ok: boolean) => void }) {
  const t = SHARED_TYPES[event.activity_type as SharedActivityType] ?? SHARED_TYPES.sonstiges;
  const [duration, setDuration] = useState(String(event.duration_min ?? 60));
  const [km, setKm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    const d = Number(duration);
    if (!(Number.isInteger(d) && d >= 1 && d <= 600)) return setError('Dauer bitte in ganzen Minuten (1–600).');
    const k = km.trim() ? Number(km.replace(',', '.')) : null;
    if (k !== null && !(k >= 0 && k <= 1000)) return setError('Distanz bitte zwischen 0 und 1000\u00a0km.');
    setBusy(true);
    const { error } = await supabase.rpc('complete_shared_event', { p_id: event.id, p_duration: d, p_distance: k });
    setBusy(false);
    if (error) return setError(errorText(error));
    onClose(true);
  }

  return (
    <Sheet title={`${t.emoji} Abschließen`} onClose={() => onClose(false)} busy={busy}>
      <p className="muted small">
        {event.activity_type === 'kochen'
          ? 'Kochen wird als erledigt markiert, aber nicht als Sport gezählt.'
          : 'Für jeden, der zugesagt hat, entsteht eine Aktivität. In gemeinsamen Zielen zählt sie nur einmal.'}
      </p>
      {event.activity_type !== 'kochen' && (
        <label>
          Dauer (min)
          <input inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
      )}
      {t.distance && (
        <label>
          Distanz (km, optional)
          <input inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} placeholder="z. B. 4,5" />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Erledigt ✓'}</button>
    </Sheet>
  );
}
