import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { celebrate } from '../../lib/confetti';
import { addDaysB, berlinToday, daysBetween, formatDateB, isMissingTable } from '../../lib/habits';
import {
  DUEL_DAYS,
  DUEL_METRICS,
  GOAL_SOURCES,
  compareScores,
  duelScore,
  formatAmount,
  goalStatus,
  periodEnd,
  sourceTotals,
  type DuelMetric,
  type GoalSource,
  type Outcome,
  type SourceData,
} from '../../lib/together';
import { MISSING_009, firstTime, loadSourceData } from '../../lib/useTogether';
import type { Profile } from '../../lib/types';
import InfoButton from '../InfoButton';
import { Glyph } from '../Icon';

type Mode = 'persoenlich' | 'gemeinsam' | 'wettbewerb' | 'duell';
type Status = 'eingeladen' | 'aktiv' | 'abgelehnt' | 'abgebrochen' | 'beendet';

export interface Challenge {
  id: string;
  user_id: string;
  opponent: string | null;
  mode: Mode;
  title: string;
  metric: string;
  target: number | null;
  target_opponent: number | null;
  start_date: string;
  end_date: string;
  reward: string | null;
  status: Status;
  result: { scores?: Record<string, number | null>; winner?: string | null; reached?: boolean } | null;
  cancelled_by: string | null;
  ended_at: string | null;
  created_at: string;
}

const MODE_LABEL: Record<Mode, string> = { persoenlich: 'Persönlich', gemeinsam: 'Gemeinsam', wettbewerb: 'Wettbewerb', duell: 'Duell' };
const MODE_HINT: Record<Mode, string> = {
  persoenlich: 'Nur für dich – ihr seht sie aber beide, damit du angefeuert werden kannst.',
  gemeinsam: 'Ihr sammelt zusammen auf ein Ziel. Es startet, sobald die Einladung angenommen ist.',
  wettbewerb: 'Wer bis zum Ende mehr schafft, gewinnt. Es startet, sobald die Einladung angenommen ist.',
  duell: 'Fair über Zielerreichung: Wer sein eigenes Ziel erreicht, bekommt volle Punkte. Es startet, sobald die Einladung angenommen ist.',
};

interface Props {
  userId: string;
  profile: Profile;
  partner: Profile;
  onChanged?: () => void;
}

export default function Challenges({ userId, profile, partner, onChanged }: Props) {
  const today = berlinToday();
  const [list, setList] = useState<Challenge[] | null>(null);
  const [data, setData] = useState<SourceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const finishing = useRef(new Set<string>());
  const names: Record<string, string> = { [userId]: profile.name || 'Ich', [partner.id]: partner.name || 'Partner' };
  const profiles = useMemo<Record<string, Profile>>(() => ({ [userId]: profile, [partner.id]: partner }), [userId, profile, partner]);

  const load = useCallback(async () => {
    const c = await supabase.from('challenges').select('*').order('created_at', { ascending: false }).limit(100);
    if (c.error) {
      setMissing(isMissingTable(c.error.code));
      return setError(errorText(c.error));
    }
    const rows = (c.data as Challenge[]).map((x) => ({
      ...x,
      target: x.target === null ? null : Number(x.target),
      target_opponent: x.target_opponent === null ? null : Number(x.target_opponent),
    }));
    setList(rows);
    const running = rows.filter((x) => x.status === 'aktiv');
    const from = running.reduce((m, x) => (x.start_date < m ? x.start_date : m), today);
    const res = await loadSourceData(from, today);
    if (res.error) return setError(res.error);
    setData(res.data);
  }, [today]);

  useEffect(() => {
    load();
  }, [load]);

  /** Stand einer laufenden Challenge */
  const standing = useCallback(
    (c: Challenge) => {
      if (!data) return null;
      const people = c.opponent ? [c.user_id, c.opponent] : [c.user_id];
      const to = c.end_date < today ? c.end_date : today;
      if (c.mode === 'duell') {
        const m = c.metric as DuelMetric;
        const scores: Record<string, number | null> = {};
        for (const u of people) {
          const rows = data.metrics.filter((r) => r.user_id === u && r.day >= c.start_date && r.day <= to);
          scores[u] = duelScore(m, rows, {
            trainingDaysPerWeek: profiles[u]?.training_days_per_week ?? null,
            runTarget: u === c.user_id ? c.target : c.target_opponent,
          });
        }
        const out = compareScores(scores[userId] ?? null, scores[people.find((p) => p !== userId)!] ?? null);
        return { kind: 'duell' as const, scores, outcome: out };
      }
      const t = sourceTotals(c.metric as GoalSource, data, people, c.start_date, c.end_date);
      const status = goalStatus(c.mode === 'persoenlich' ? t.perUser[c.user_id] ?? 0 : t.total, c.target ?? 1, c.start_date, c.end_date, today);
      return { kind: 'summe' as const, totals: t, status };
    },
    [data, today, userId, profiles],
  );

  // Abgelaufene oder erreichte Challenges abschließen (Ergebnis wird gespeichert)
  useEffect(() => {
    if (!list || !data) return;
    for (const c of list) {
      if (c.status !== 'aktiv' || finishing.current.has(c.id)) continue;
      const s = standing(c);
      if (!s) continue;
      const over = c.end_date < today;
      const reachedEarly = s.kind === 'summe' && c.mode !== 'wettbewerb' && s.status.reached;
      if (!over && !reachedEarly) continue;
      finishing.current.add(c.id);
      let result: Challenge['result'];
      if (s.kind === 'duell') {
        // Aus Sicht des Erstellers vergleichen: „me“ = user_id, „other“ = opponent
        const o = compareScores(s.scores[c.user_id] ?? null, s.scores[c.opponent!] ?? null);
        result = { scores: s.scores, winner: o === 'draw' ? null : o === 'me' ? c.user_id : c.opponent };
      } else if (c.mode === 'wettbewerb') {
        const a = s.totals.perUser[c.user_id] ?? 0;
        const b = s.totals.perUser[c.opponent!] ?? 0;
        result = { scores: s.totals.perUser, winner: a === b ? null : a > b ? c.user_id : c.opponent };
      } else {
        result = { scores: s.totals.perUser, reached: s.status.reached };
      }
      supabase
        .from('challenges')
        .update({ status: 'beendet', result })
        .eq('id', c.id)
        .eq('status', 'aktiv')
        .then(() => load());
    }
  }, [list, data, standing, today, userId, load]);

  // Abschlussanimation einmal pro Gerät
  useEffect(() => {
    for (const c of list ?? []) {
      if (c.status !== 'beendet' || !c.result || !firstTime(`challenge:${c.id}`)) continue;
      const iWon = c.result.winner === userId;
      const draw = (c.mode === 'duell' || c.mode === 'wettbewerb') && !c.result.winner;
      if (c.result.reached || iWon || draw) celebrate();
      setToast(
        c.mode === 'duell' || c.mode === 'wettbewerb'
          ? draw
            ? `„${c.title}“: Unentschieden – stark von euch beiden!`
            : `„${c.title}“: ${names[c.result.winner ?? ''] ?? '?'} gewinnt.${c.reward ? ` Belohnung: ${c.reward}` : ''}`
          : c.result.reached
            ? `„${c.title}“ geschafft!${c.reward ? ` Belohnung: ${c.reward}` : ''}`
            : `„${c.title}“ ist vorbei – beim nächsten Mal klappt’s.`,
      );
    }
    // names bleibt pro Paar gleich
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, userId]);

  async function setStatus(c: Challenge, status: Status, extra: Record<string, unknown> = {}) {
    setError(null);
    const { error } = await supabase.from('challenges').update({ status, ...extra }).eq('id', c.id);
    if (error) return setError(errorText(error));
    setConfirmCancel(null);
    load();
    onChanged?.();
  }

  if (missing) return <div className="card muted">{MISSING_009}</div>;

  const invitesForMe = (list ?? []).filter((c) => c.status === 'eingeladen' && c.opponent === userId);
  const waiting = (list ?? []).filter((c) => c.status === 'eingeladen' && c.user_id === userId);
  const running = (list ?? []).filter((c) => c.status === 'aktiv' && (c.user_id === userId || c.opponent === userId || c.mode === 'persoenlich'));
  const history = (list ?? []).filter((c) => ['beendet', 'abgebrochen', 'abgelehnt'].includes(c.status));

  return (
    <>
      <button className="btn" onClick={() => setCreating(true)}>+ Challenge oder Duell</button>
      {error && <p className="error">{error}</p>}
      {!list && !error && <div className="skel-block" />}

      {invitesForMe.map((c) => (
        <InviteCard key={c.id} c={c} from={names[c.user_id]} onAccept={(extra) => setStatus(c, 'aktiv', extra)} onDecline={() => setStatus(c, 'abgelehnt')} />
      ))}

      {waiting.map((c) => (
        <div key={c.id} className="card stack">
          <div className="card-head">
            <div className="card-title">{modeEmoji(c.mode)} {c.title}</div>
            <span className="badge">wartet</span>
          </div>
          <p className="muted small">Einladung an {names[c.opponent ?? ''] ?? 'Partner'} · {formatDateB(c.start_date)} – {formatDateB(c.end_date)}</p>
          <button className="btn-link danger-text" onClick={() => setStatus(c, 'abgebrochen')}>Einladung zurückziehen</button>
        </div>
      ))}

      {list && running.length === 0 && invitesForMe.length === 0 && waiting.length === 0 && (
        <div className="card stack empty-state">
          <div className="empty-emoji"><Glyph e="🏁" /></div>
          <div className="card-title">Keine laufende Challenge</div>
          <p className="muted">Fordere {names[partner.id]} zu einem fairen Duell heraus oder setzt euch ein gemeinsames Ziel für die nächsten Tage.</p>
        </div>
      )}

      {running.map((c) => {
        const s = standing(c);
        const daysLeft = c.end_date < today ? 0 : daysBetween(today < c.start_date ? c.start_date : today, c.end_date) + 1;
        const notStarted = today < c.start_date;
        return (
          <div key={c.id} className="card stack">
            <div className="card-head">
              <div>
                <div className="card-title">{modeEmoji(c.mode)} {c.title}</div>
                <div className="muted small">
                  {MODE_LABEL[c.mode]} · {formatDateB(c.start_date)} – {formatDateB(c.end_date)} · {notStarted ? `startet ${formatDateB(c.start_date)}` : daysLeft === 1 ? 'letzter Tag' : `noch ${daysLeft} Tage`}
                </div>
              </div>
            </div>
            {!s && <p className="muted small">Lädt …</p>}
            {s?.kind === 'duell' && (
              <>
                <DuelBars c={c} scores={s.scores} names={names} me={userId} />
                <p className="small">{leaderText(s.outcome, names[partner.id])}</p>
                <p className="muted small">{DUEL_METRICS[c.metric as DuelMetric].rule} <InfoButton topic="duell" /></p>
              </>
            )}
            {s?.kind === 'summe' && (
              <>
                {c.mode === 'wettbewerb' ? (
                  <div className="contrib">
                    {[c.user_id, c.opponent!].map((u) => (
                      <span key={u} className="contrib-item">
                        <span className="muted small">{names[u]}</span>
                        <strong>{formatAmount(s.totals.perUser[u] ?? 0, c.metric)}</strong>
                      </span>
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(s.status.pct)} aria-label={`Fortschritt ${c.title}`}>
                      <span className="goal-fill" style={{ width: `${s.status.pct}%` }} />
                    </div>
                    <div className="muted small">
                      {formatAmount(c.mode === 'persoenlich' ? s.totals.perUser[c.user_id] ?? 0 : s.totals.total, c.metric)} von {formatAmount(c.target ?? 0, c.metric)}{' '}
                      {GOAL_SOURCES[c.metric as GoalSource].unit} · {Math.floor(s.status.pct)}&nbsp;%
                    </div>
                  </>
                )}
              </>
            )}
            {c.reward && <div className="small"><Glyph e="🎁" /> {c.reward}</div>}
            {(c.user_id === userId || c.opponent === userId) &&
              (confirmCancel === c.id ? (
                <div className="row">
                  <button className="btn secondary small" onClick={() => setConfirmCancel(null)}>Weitermachen</button>
                  <button className="btn danger small" onClick={() => setStatus(c, 'abgebrochen')}>Wirklich abbrechen</button>
                </div>
              ) : (
                <button className="btn-link danger-text" onClick={() => setConfirmCancel(c.id)}>Abbrechen</button>
              ))}
          </div>
        );
      })}

      {history.length > 0 && (
        <div className="card">
          <div className="card-title">Verlauf</div>
          <ul className="plain history-list">
            {history.slice(0, 25).map((c) => (
              <li key={c.id}>
                <span>
                  {modeEmoji(c.mode)} {c.title}
                  <span className="muted small"> · {formatDateB(c.end_date)}</span>
                </span>
                <span className="small">{historyText(c, names, userId)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {creating && (
        <ChallengeSheet
          userId={userId}
          partner={partner}
          onClose={(saved) => {
            setCreating(false);
            if (saved) load();
          }}
        />
      )}

      {toast && (
        <div className="pr-toast" role="status">
          <strong><Glyph e="🏁" /> Ergebnis</strong>
          <span className="small">{toast}</span>
          <button className="btn-link" onClick={() => setToast(null)}>Schließen</button>
        </div>
      )}
    </>
  );
}

const modeEmoji = (m: Mode) => (m === 'duell' ? '⚔️' : m === 'wettbewerb' ? '🏆' : m === 'gemeinsam' ? '🤝' : '🎯');

function leaderText(o: Outcome, partnerName: string) {
  return o === 'draw' ? 'Gleichstand – alles offen.' : o === 'me' ? 'Du liegst vorn.' : `${partnerName} liegt vorn.`;
}

function historyText(c: Challenge, names: Record<string, string>, me: string) {
  if (c.status === 'abgelehnt') return 'abgelehnt';
  if (c.status === 'abgebrochen') return c.ended_at && c.cancelled_by ? `abgebrochen` : 'zurückgezogen';
  if (!c.result) return 'beendet';
  if (c.mode === 'duell' || c.mode === 'wettbewerb') return c.result.winner ? (c.result.winner === me ? 'gewonnen 🏆' : `${names[c.result.winner] ?? 'Partner'} gewinnt`) : 'Unentschieden';
  return c.result.reached ? 'geschafft 🎉' : 'nicht ganz';
}

function DuelBars({ c, scores, names, me }: { c: Challenge; scores: Record<string, number | null>; names: Record<string, string>; me: string }) {
  const people = [me, c.user_id === me ? c.opponent! : c.user_id];
  return (
    <div className="stack duel-bars">
      {people.map((u) => {
        const v = scores[u];
        return (
          <div key={u}>
            <div className="card-head small">
              <span>{names[u]}</span>
              <span>{v === null ? 'keine Daten' : `${v.toLocaleString('de-DE')}\u00a0%`}</span>
            </div>
            <div className="bar"><span style={{ width: `${v ?? 0}%` }} /></div>
          </div>
        );
      })}
    </div>
  );
}

function InviteCard({ c, from, onAccept, onDecline }: { c: Challenge; from: string; onAccept: (extra: Record<string, unknown>) => void; onDecline: () => void }) {
  const [km, setKm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const needsTarget = c.mode === 'duell' && c.metric === 'laufen';
  return (
    <div className="card stack invite-card">
      <div className="card-head">
        <div className="card-title">{modeEmoji(c.mode)} Einladung von {from}</div>
        <span className="badge">{MODE_LABEL[c.mode]}</span>
      </div>
      <strong>{c.title}</strong>
      <div className="muted small">{formatDateB(c.start_date)} – {formatDateB(c.end_date)} ({daysBetween(c.start_date, c.end_date) + 1} Tage)</div>
      <div className="rules">
        <div className="small"><strong>Regeln:</strong> {c.mode === 'duell' ? DUEL_METRICS[c.metric as DuelMetric].rule : `${GOAL_SOURCES[c.metric as GoalSource].label}: ${c.mode === 'gemeinsam' ? 'ihr sammelt zusammen' : 'wer mehr schafft, gewinnt'}${c.target ? ` – Ziel ${formatAmount(c.target, c.metric)} ${GOAL_SOURCES[c.metric as GoalSource].unit}` : ''}.`}</div>
        {c.mode === 'duell' && <div className="small muted">Ziel erreicht = 100&nbsp;% – für beide gleich viele Punkte. Gleiche Prozent = Unentschieden.</div>}
        {c.reward && <div className="small"><Glyph e="🎁" /> {c.reward}</div>}
      </div>
      {needsTarget && (
        <label>
          Dein Laufziel für den Zeitraum (km)
          <input inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} placeholder="z. B. 15" />
        </label>
      )}
      {err && <p className="error small">{err}</p>}
      <div className="row">
        <button className="btn secondary" onClick={onDecline}>Ablehnen</button>
        <button
          className="btn"
          onClick={() => {
            const t = Number(km.replace(',', '.'));
            if (needsTarget && !(t > 0 && t <= 1000)) return setErr('Bitte ein Laufziel zwischen 0 und 1000\u00a0km angeben.');
            onAccept(needsTarget ? { target_opponent: t } : {});
          }}
        >
          Annehmen
        </button>
      </div>
    </div>
  );
}

function ChallengeSheet({ userId, partner, onClose }: { userId: string; partner: Profile; onClose: (saved: boolean) => void }) {
  const today = berlinToday();
  const [mode, setMode] = useState<Mode>('duell');
  const [metric, setMetric] = useState<string>('schritte');
  const [days, setDays] = useState<number | 'eigen'>(7);
  const [end, setEnd] = useState(addDaysB(today, 9));
  const [start, setStart] = useState(today);
  const [target, setTarget] = useState('');
  const [title, setTitle] = useState('');
  const [reward, setReward] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDuel = mode === 'duell';
  const metrics = useMemo(
    () => (isDuel ? (Object.keys(DUEL_METRICS) as string[]) : (Object.keys(GOAL_SOURCES) as string[])),
    [isDuel],
  );
  const endDate = days === 'eigen' ? end : periodEnd(start, days);
  const needsTarget = !isDuel || metric === 'laufen';
  const label = isDuel ? DUEL_METRICS[metric as DuelMetric]?.label : GOAL_SOURCES[metric as GoalSource]?.label;

  function chooseMode(m: Mode) {
    setMode(m);
    setMetric(m === 'duell' ? 'schritte' : 'km');
  }

  async function save() {
    setError(null);
    if (!metrics.includes(metric)) return setError('Bitte eine Wertung wählen.');
    const t = Number(target.replace(',', '.'));
    if (needsTarget && !(t > 0)) return setError(isDuel ? 'Bitte dein Laufziel in km angeben.' : 'Bitte einen Zielwert angeben.');
    if (endDate < start) return setError('Das Ende liegt vor dem Start.');
    if (isDuel && daysBetween(start, endDate) > 59) return setError('Duelle dauern höchstens 60 Tage.');
    setBusy(true);
    const { error } = await supabase.from('challenges').insert({
      user_id: userId,
      opponent: mode === 'persoenlich' ? null : partner.id,
      mode,
      metric,
      title: (title.trim() || (isDuel ? `Duell: ${label}` : `${target} ${GOAL_SOURCES[metric as GoalSource].unit}`)).slice(0, 80),
      target: needsTarget ? t : null,
      start_date: start,
      end_date: endDate,
      reward: reward.trim() || null,
    });
    setBusy(false);
    if (error) return setError(errorText(error));
    onClose(true);
  }

  return (
    <Sheet title="Neue Challenge" onClose={() => onClose(false)} busy={busy}>
      <div className="segmented">
        {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
          <button key={m} aria-pressed={mode === m} className={mode === m ? 'active' : ''} onClick={() => chooseMode(m)}>{MODE_LABEL[m]}</button>
        ))}
      </div>
      <p className="muted small">{MODE_HINT[mode]}</p>
      <div className="chips" role="group" aria-label="Wertung">
        {metrics.map((m) => (
          <button key={m} className={metric === m ? 'chip active' : 'chip'} aria-pressed={metric === m} onClick={() => setMetric(m)}>
            {isDuel ? `${DUEL_METRICS[m as DuelMetric].emoji} ${DUEL_METRICS[m as DuelMetric].label}` : `${GOAL_SOURCES[m as GoalSource].emoji} ${GOAL_SOURCES[m as GoalSource].label}`}
          </button>
        ))}
      </div>
      {isDuel && <p className="small rules"><strong>Regel:</strong> {DUEL_METRICS[metric as DuelMetric]?.rule} Gewicht und Kalorien sind bewusst keine Duell-Wertung.</p>}
      {needsTarget && (
        <label>
          {isDuel ? 'Dein Laufziel für den Zeitraum (km)' : `Ziel (${GOAL_SOURCES[metric as GoalSource]?.unit})`}
          <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="z. B. 20" />
        </label>
      )}
      <div className="row">
        <label>
          Start
          <input type="date" value={start} min={today} max={addDaysB(today, 60)} onChange={(e) => setStart(e.target.value)} />
        </label>
      </div>
      <div className="segmented">
        {DUEL_DAYS.map((d) => (
          <button key={d} aria-pressed={days === d} className={days === d ? 'active' : ''} onClick={() => setDays(d)}>{d} Tage</button>
        ))}
        <button aria-pressed={days === 'eigen'} className={days === 'eigen' ? 'active' : ''} onClick={() => setDays('eigen')}>Eigene</button>
      </div>
      {days === 'eigen' && (
        <label>
          Ende
          <input type="date" value={end} min={start} max={addDaysB(start, isDuel ? 59 : 366)} onChange={(e) => setEnd(e.target.value)} />
        </label>
      )}
      <p className="muted small">Zeitraum: {formatDateB(start)} – {formatDateB(endDate)}</p>
      <label>
        Titel (optional)
        <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={isDuel ? `Duell: ${label ?? ''}` : 'z. B. 50\u00a0km im Dezember'} />
      </label>
      {mode !== 'persoenlich' && (
        <label>
          Belohnung (optional)
          <input value={reward} maxLength={120} onChange={(e) => setReward(e.target.value)} placeholder="z. B. Verlierer kocht" />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>
        {busy ? 'Speichert …' : mode === 'persoenlich' ? 'Challenge starten' : `${partner.name || 'Partner'} einladen`}
      </button>
    </Sheet>
  );
}
