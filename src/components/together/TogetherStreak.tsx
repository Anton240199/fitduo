import { useCallback, useEffect, useMemo, useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { celebrate } from '../../lib/confetti';
import { STATUS_DAYS, fetchRange } from '../../lib/fetchAll';
import { berlinDateOf } from '../../lib/strength';
import { addDaysB, berlinToday, formatDateB, isMissingTable } from '../../lib/habits';
import { STREAK_MILESTONES, streakRestartText, togetherStreak } from '../../lib/together';
import { firstTime } from '../../lib/useTogether';
import type { Profile } from '../../lib/types';
import InfoButton from '../InfoButton';
import { Glyph } from '../Icon';

type Kind = 'schritte' | 'wasser' | 'training' | 'checkin' | 'routine' | 'gewohnheit';

interface Requirement {
  id: string;
  user_id: string;
  kind: Kind;
  ref_id: string | null;
  label: string;
  created_at: string;
}

interface StatusRow {
  user_id: string;
  day: string;
  requirement_id: string;
  fulfilled: boolean;
}

interface Pause {
  id: string;
  user_id: string;
  day: string;
}

const KIND_LABEL: Record<Kind, string> = {
  schritte: 'Schrittziel erreicht',
  wasser: 'Trinkziel erreicht',
  training: 'Aktivität eingetragen',
  checkin: 'Check-in gemacht',
  routine: 'Routine erledigt',
  gewohnheit: 'Gewohnheit erledigt',
};
const KIND_EMOJI: Record<Kind, string> = { schritte: '👟', wasser: '💧', training: '💪', checkin: '📝', routine: '☀️', gewohnheit: '✅' };

interface Props {
  userId: string;
  profile: Profile;
  partner: Profile;
}

/** Gemeinsamer Streak: steigt, wenn beide ihre eigenen Tagesanforderungen erfüllen. */
export default function TogetherStreak({ userId, profile, partner }: Props) {
  const today = berlinToday();
  const [reqs, setReqs] = useState<Requirement[] | null>(null);
  const [rows, setRows] = useState<StatusRow[]>([]);
  const [pauses, setPauses] = useState<Pause[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [milestone, setMilestone] = useState<number | null>(null);
  const names: Record<string, string> = { [userId]: profile.name || 'Ich', [partner.id]: partner.name || 'Partner' };

  const load = useCallback(async () => {
    const [r, p] = await Promise.all([
      supabase.from('streak_requirements').select('*').order('created_at'),
      supabase.from('streak_pauses').select('*').order('day'),
    ]);
    if (r.error) {
      setMissing(isMissingTable(r.error.code));
      return setError(errorText(r.error));
    }
    const list = r.data as Requirement[];
    setReqs(list);
    setPauses(p.error ? [] : (p.data as Pause[]));
    const start = streakStart(list, [userId, partner.id]);
    if (!start) return setRows([]);
    const s = await fetchRange<StatusRow>(start, today, STATUS_DAYS, (a, b) => supabase.rpc('together_status', { p_from: a, p_to: b }));
    if (s.error) return setError(errorText(s.error));
    setRows(s.data ?? []);
  }, [today, userId, partner.id]);

  useEffect(() => {
    load();
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [load]);

  const start = reqs ? streakStart(reqs, [userId, partner.id]) : null;
  const pauseSet = useMemo(() => new Set(pauses.map((p) => p.day)), [pauses]);

  const byDayUser = useMemo(() => {
    const m = new Map<string, boolean>(); // `${day}|${user}` → alle erfüllt
    for (const r of rows) {
      const k = `${r.day}|${r.user_id}`;
      m.set(k, (m.get(k) ?? true) && r.fulfilled);
    }
    return m;
  }, [rows]);

  const streak = useMemo(() => {
    if (!start) return null;
    const dayOk = (d: string) => byDayUser.get(`${d}|${userId}`) === true && byDayUser.get(`${d}|${partner.id}`) === true;
    return togetherStreak(dayOk, pauseSet, start, today);
  }, [start, byDayUser, pauseSet, today, userId, partner.id]);

  useEffect(() => {
    if (!streak || !start) return;
    const hit = [...STREAK_MILESTONES].reverse().find((m) => streak.current >= m);
    if (hit && firstTime(`streak:${start}:${streak.runs[0]?.start}:${hit}`)) {
      setMilestone(hit);
      celebrate();
    }
  }, [streak, start]);

  if (missing) return null;

  const mine = (reqs ?? []).filter((r) => r.user_id === userId);
  const theirs = (reqs ?? []).filter((r) => r.user_id === partner.id);
  const todayState = (u: string) => byDayUser.get(`${today}|${u}`);
  const paused = pauseSet.has(today);
  const nextMs = streak ? STREAK_MILESTONES.find((m) => m > streak.current) : null;

  return (
    <div className="card stack streak-card">
      <div className="card-head">
        <div className="card-title"><Glyph e="🔥" /> Gemeinsamer Streak</div>
        <button className="btn-link" onClick={() => setEditing(true)}>Anpassen</button>
      </div>
      {error && <p className="error small">{error}</p>}
      {!reqs && !error && <div className="skel-block" />}

      {reqs && (mine.length === 0 || theirs.length === 0) && (
        <p className="muted small">
          {mine.length === 0 ? 'Lege fest, was für dich jeden Tag zählt – tippe auf „Anpassen“.' : `${names[partner.id]} hat noch nichts festgelegt.`}{' '}
          <InfoButton topic="gemeinsamer-streak" />
        </p>
      )}

      {streak && (
        <>
          <div className="stats">
            <div className="stat">
              <div className="stat-value">{streak.current}</div>
              <div className="stat-label">{streak.current === 1 ? 'Tag' : 'Tage'} aktuell</div>
            </div>
            <div className="stat">
              <div className="stat-value">{streak.longest}</div>
              <div className="stat-label">längster</div>
            </div>
          </div>
          {streak.current === 0 && <p className="small">{streakRestartText(streak.longest)}</p>}
          {nextMs && streak.current > 0 && <p className="muted small">Nächster Meilenstein: {nextMs} Tage</p>}
          <div className="streak-today">
            {[userId, partner.id].map((u) => (
              <div key={u} className="streak-person">
                <strong className="small">{names[u]}</strong>
                <ul className="plain">
                  {(reqs ?? [])
                    .filter((r) => r.user_id === u)
                    .map((r) => {
                      const ok = rows.find((x) => x.requirement_id === r.id && x.day === today)?.fulfilled;
                      return (
                        <li key={r.id} className="small">
                          <span aria-hidden="true">{ok ? '✅' : '⬜'}</span> {r.label}
                          <span className="sr-only">{ok ? ' erfüllt' : ' offen'}</span>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>
          <p className="muted small">
            {paused
              ? 'Heute ist ein Pausentag – er zählt nicht und bricht nichts.'
              : streak.todayDone
                ? 'Heute habt ihr beide alles geschafft. 🎉'
                : todayState(userId) && !todayState(partner.id)
                  ? `Du bist durch – jetzt fehlt nur noch ${names[partner.id]}. Der Tag läuft noch.`
                  : 'Der heutige Tag läuft noch und zählt erst, wenn ihr beide fertig seid.'}
          </p>
          {streak.runs.length > 0 && (
            <button className="btn-link" onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>
              {showHistory ? '▾' : '▸'} Verlauf
            </button>
          )}
          {showHistory && (
            <ul className="plain history-list">
              {streak.runs.slice(0, 10).map((r) => (
                <li key={r.start}>
                  <span>{formatDateB(r.start)} – {formatDateB(r.end)}</span>
                  <span className="small">{r.length} {r.length === 1 ? 'Tag' : 'Tage'}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editing && (
        <RequirementsSheet
          userId={userId}
          mine={mine}
          pauses={pauses}
          onClose={() => setEditing(false)}
          onChanged={load}
        />
      )}

      {milestone && (
        <div className="pr-toast" role="status">
          <strong><Glyph e="🔥" /> {milestone} Tage gemeinsam!</strong>
          <span className="small">Ihr habt {milestone} Tage in Folge beide alles geschafft.</span>
          <button className="btn-link" onClick={() => setMilestone(null)}>Schließen</button>
        </div>
      )}
    </div>
  );
}

/** Ab wann gezählt wird: ab dem Tag, an dem beide eine Anforderung haben */
function streakStart(reqs: Requirement[], users: string[]): string | null {
  let start: string | null = null;
  for (const u of users) {
    const first = reqs.filter((r) => r.user_id === u).map((r) => berlinDateOf(r.created_at)).sort()[0];
    if (!first) return null;
    if (!start || first > start) start = first;
  }
  return start;
}

interface Option {
  kind: Kind;
  ref_id: string | null;
  label: string;
}

function RequirementsSheet({
  userId,
  mine,
  pauses,
  onClose,
  onChanged,
}: {
  userId: string;
  mine: Requirement[];
  pauses: Pause[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const today = berlinToday();
  const [options, setOptions] = useState<Option[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pauseDay, setPauseDay] = useState(addDaysB(today, 1));

  useEffect(() => {
    (async () => {
      const [h, r] = await Promise.all([
        supabase.from('habits').select('id, name, emoji, schedule').eq('user_id', userId).eq('archived', false),
        supabase.from('routines').select('id, name, emoji').eq('user_id', userId).eq('archived', false),
      ]);
      const base: Option[] = (['schritte', 'wasser', 'training', 'checkin'] as Kind[]).map((k) => ({ kind: k, ref_id: null, label: KIND_LABEL[k] }));
      const habits: Option[] = h.error
        ? []
        : (h.data as { id: string; name: string; emoji: string; schedule: { kind: string } }[])
            .filter((x) => x.schedule.kind === 'days')
            .map((x) => ({ kind: 'gewohnheit', ref_id: x.id, label: `${x.emoji} ${x.name}` }));
      const routines: Option[] = r.error ? [] : (r.data as { id: string; name: string; emoji: string }[]).map((x) => ({ kind: 'routine', ref_id: x.id, label: `${x.emoji} ${x.name}` }));
      setOptions([...base, ...routines, ...habits]);
    })();
  }, [userId]);

  const has = (o: Option) => mine.some((r) => r.kind === o.kind && r.ref_id === o.ref_id);

  async function add(o: Option) {
    setError(null);
    setBusy(true);
    const { error } = await supabase.from('streak_requirements').insert({ user_id: userId, kind: o.kind, ref_id: o.ref_id, label: o.label.slice(0, 60) });
    setBusy(false);
    if (error) return setError(errorText(error));
    onChanged();
  }

  async function remove(r: Requirement) {
    setBusy(true);
    const { error } = await supabase.from('streak_requirements').delete().eq('id', r.id);
    setBusy(false);
    if (error) return setError(errorText(error));
    onChanged();
  }

  async function addPause() {
    setError(null);
    setBusy(true);
    const { error } = await supabase.from('streak_pauses').insert({ user_id: userId, day: pauseDay });
    setBusy(false);
    if (error) return setError(error.code === '23505' ? 'Dieser Tag ist schon ein Pausentag.' : errorText(error));
    onChanged();
  }

  async function removePause(p: Pause) {
    setBusy(true);
    const { error } = await supabase.from('streak_pauses').delete().eq('id', p.id);
    setBusy(false);
    if (error) return setError(errorText(error));
    onChanged();
  }

  const upcoming = pauses.filter((p) => p.day >= today);

  return (
    <Sheet title="Gemeinsamer Streak" onClose={onClose} busy={busy}>
      <div className="card-title">Deine Tagesanforderungen ({mine.length}/3)</div>
      <p className="muted small">Die andere Person sieht nur die Bezeichnung und ob sie heute erfüllt ist – keine Werte.</p>
      <ul className="plain">
        {mine.map((r) => (
          <li key={r.id} className="row between">
            <span><Glyph e={KIND_EMOJI[r.kind]} /> {r.label}</span>
            <button className="icon-btn ghost" disabled={busy} onClick={() => remove(r)} aria-label={`${r.label} entfernen`}>✕</button>
          </li>
        ))}
      </ul>
      {mine.length < 3 && (
        <div className="chips" role="group" aria-label="Anforderung hinzufügen">
          {options.filter((o) => !has(o)).map((o) => (
            <button key={`${o.kind}:${o.ref_id ?? ''}`} className="chip" disabled={busy} onClick={() => add(o)}>
              + <Glyph e={KIND_EMOJI[o.kind]} /> {o.label}
            </button>
          ))}
        </div>
      )}

      <div className="card-title">Pausentage</div>
      <p className="muted small">Für Krankheit, Reisen oder bewusste Erholung. Pausentage zählen nicht und brechen den Streak nicht. Höchstens 4 pro Monat, nur für heute oder später.</p>
      <div className="row align-end">
        <label>
          Tag
          <input type="date" value={pauseDay} min={today} max={addDaysB(today, 60)} onChange={(e) => setPauseDay(e.target.value)} />
        </label>
        <button className="btn secondary" disabled={busy} onClick={addPause}>Pause eintragen</button>
      </div>
      {upcoming.length > 0 && (
        <ul className="plain">
          {upcoming.map((p) => (
            <li key={p.id} className="row between">
              <span><Glyph e="⏸️" /> {formatDateB(p.day, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              {p.user_id === userId && (
                <button className="icon-btn ghost" disabled={busy} onClick={() => removePause(p)} aria-label="Pausentag entfernen">✕</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error">{error}</p>}
    </Sheet>
  );
}
