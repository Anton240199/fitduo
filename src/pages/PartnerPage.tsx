import { useEffect, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { PERSPECTIVE_LABELS, type Activity, type Profile, type ProgressPhoto } from '../lib/types';
import { formatDay, formatMinutes, formatNumber, formatPercent, formatShortDate, relativeTime } from '../lib/format';
import {
  dayStreak,
  inLastDays,
  metricValue,
  thisWeek,
  totalMinutes,
  weeklyResults,
  weekStreak,
  type ChallengeMetric,
} from '../lib/activities';
import { signedUrls } from '../lib/photos';
import {
  berlinToday,
  formatDateB,
  logMap,
  milestoneEvents,
  milestoneText,
  streakInfo,
  unit as habitUnit,
  type Habit,
  type HabitLog,
} from '../lib/habits';

interface Props {
  profile: Profile;
  partner: Profile | null;
  userId: string;
}

const NUDGES = ['Los, ab zum Training! 💪', 'Ich war heute schon – du auch?', 'Kurzer Spaziergang zusammen?', 'Stolz auf dich!'];

export default function PartnerPage({ profile, partner, userId }: Props) {
  const [mine, setMine] = useState<Activity[] | null>(null);
  const [theirs, setTheirs] = useState<Activity[] | null>(null);
  const [weightChange, setWeightChange] = useState<{ me: number | null; partner: number | null }>({ me: null, partner: null });
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [metric, setMetric] = useState<ChallengeMetric>(() => {
    try {
      return (localStorage.getItem('challenge-metrik') as ChallengeMetric) || 'trainings';
    } catch {
      return 'trainings';
    }
  });
  const [partnerHabits, setPartnerHabits] = useState<Habit[]>([]);
  const [partnerLogs, setPartnerLogs] = useState<HabitLog[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [nudgeMsg, setNudgeMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!partner) return;
    (async () => {
      const ids = [userId, partner.id];
      const [acts, wMe, wPartner, ph, hb, hl] = await Promise.all([
        supabase.from('activities').select('*').in('user_id', ids).order('activity_date', { ascending: false }).order('created_at', { ascending: false }).limit(2000),
        supabase.rpc('weight_change_percent', { p_user: userId }),
        supabase.rpc('weight_change_percent', { p_user: partner.id }),
        // RLS liefert vom Partner nur freigegebene Fotos
        supabase.from('progress_photos').select('*').eq('user_id', partner.id).order('taken_on', { ascending: false }).limit(12),
        // RLS liefert vom Partner nur freigegebene Gewohnheiten und deren Logs
        supabase.from('habits').select('*').eq('user_id', partner.id).eq('archived', false).order('created_at'),
        supabase.from('habit_logs').select('habit_id, user_id, date, done').eq('user_id', partner.id).order('date').limit(10000),
      ]);
      // Vor Migration 004 gibt es die Tabellen nicht → einfach leer
      setPartnerHabits(hb.error || hl.error ? [] : (hb.data as Habit[]));
      setPartnerLogs(hb.error || hl.error ? [] : (hl.data as HabitLog[]));
      if (acts.error) return setError(errorText(acts.error));
      const list = acts.data as Activity[];
      setMine(list.filter((a) => a.user_id === userId));
      setTheirs(list.filter((a) => a.user_id === partner.id));
      setWeightChange({
        me: wMe.data === null || wMe.data === undefined ? null : Number(wMe.data),
        partner: wPartner.data === null || wPartner.data === undefined ? null : Number(wPartner.data),
      });
      const shared = ph.error ? [] : (ph.data as ProgressPhoto[]);
      setPhotos(shared);
      setUrls(await signedUrls(shared.map((p) => p.storage_path)));
    })();
  }, [userId, partner]);

  function chooseMetric(m: ChallengeMetric) {
    setMetric(m);
    try {
      localStorage.setItem('challenge-metrik', m);
    } catch {
      /* egal */
    }
  }

  async function nudge(message: string) {
    if (!partner) return;
    setSending(true);
    setNudgeMsg(null);
    const { error } = await supabase.from('nudges').insert({ user_id: userId, to_user_id: partner.id, message });
    setSending(false);
    setNudgeMsg(error ? errorText(error) : `Angestupst! ${partner.name ?? 'Dein Partner'} sieht es beim nächsten Öffnen.`);
  }

  if (!partner) {
    return (
      <>
        <h1>Wir</h1>
        <div className="card muted">
          Sobald sich die zweite Person registriert hat, erscheinen hier euer Vergleich, die Wochen-Challenge und ihre Aktivitäten.
        </div>
      </>
    );
  }

  const meName = profile.name || 'Ich';
  const pName = partner.name || 'Partner';

  if (error) {
    return (
      <>
        <h1>Wir</h1>
        <p className="error">{error}</p>
      </>
    );
  }
  if (!mine || !theirs) {
    return (
      <>
        <h1>Wir</h1>
        <p className="muted">Lädt …</p>
      </>
    );
  }

  const rows: { label: string; me: string; partner: string }[] = [7, 30].flatMap((d) => {
    const m = inLastDays(mine, d);
    const t = inLastDays(theirs, d);
    return [
      { label: `Trainings ${d} Tage`, me: String(m.length), partner: String(t.length) },
      { label: `Minuten ${d} Tage`, me: formatNumber(totalMinutes(m)), partner: formatNumber(totalMinutes(t)) },
    ];
  });
  rows.push(
    { label: 'Streak Tage', me: String(dayStreak(mine)), partner: String(dayStreak(theirs)) },
    {
      label: 'Streak Wochen',
      me: profile.training_days_per_week ? String(weekStreak(mine, profile.training_days_per_week)) : '–',
      partner: partner.training_days_per_week ? String(weekStreak(theirs, partner.training_days_per_week)) : '–',
    },
    { label: 'Gewicht seit Start', me: formatPercent(weightChange.me), partner: formatPercent(weightChange.partner) },
  );

  // Wochen-Challenge
  const myWeek = metricValue(thisWeek(mine), metric);
  const theirWeek = metricValue(thisWeek(theirs), metric);
  const results = weeklyResults(mine, theirs, metric);
  const myPoints = results.filter((r) => r.winner === 'me').length;
  const theirPoints = results.filter((r) => r.winner === 'partner').length;
  const lastWeek = results[results.length - 1];
  const unit = metric === 'trainings' ? '' : ' min';
  const leader = myWeek === theirWeek ? 'Gleichstand' : myWeek > theirWeek ? `${meName} führt` : `${pName} führt`;
  const maxWeek = Math.max(myWeek, theirWeek, 1);

  // Feed: Aktivitäten + Meilensteine freigegebener Gewohnheiten, neueste zuerst
  const today = berlinToday();
  type FeedItem =
    | { kind: 'activity'; date: string; sort: string; a: Activity }
    | { kind: 'milestone'; date: string; sort: string; key: string; value: number; text: string };
  const feed: FeedItem[] = [
    ...theirs.map((a): FeedItem => ({ kind: 'activity', date: a.activity_date, sort: a.created_at, a })),
    ...partnerHabits.flatMap((h) =>
      milestoneEvents(h, logMap(partnerLogs, h.id), today).map(
        (e): FeedItem => ({ kind: 'milestone', date: e.date, sort: `${e.date}T23:59`, key: `${h.id}:${e.value}`, value: e.value, text: milestoneText(h, e.value) }),
      ),
    ),
  ].sort((x, y) => (x.date === y.date ? y.sort.localeCompare(x.sort) : y.date.localeCompare(x.date)));

  return (
    <>
      <h1>Wir</h1>

      <div className="card stack">
        <div className="card-head">
          <div className="card-title">Wochen-Challenge</div>
          <span className="muted small">{leader}</span>
        </div>
        <div className="segmented">
          <button className={metric === 'trainings' ? 'active' : ''} onClick={() => chooseMetric('trainings')}>Trainings</button>
          <button className={metric === 'minuten' ? 'active' : ''} onClick={() => chooseMetric('minuten')}>Aktivminuten</button>
        </div>
        {[
          { name: meName, value: myWeek },
          { name: pName, value: theirWeek },
        ].map((x) => (
          <div key={x.name}>
            <div className="card-head small">
              <span>{x.name}</span>
              <span>{formatNumber(x.value)}{unit}</span>
            </div>
            <div className="bar"><span style={{ width: `${(x.value / maxWeek) * 100}%` }} /></div>
          </div>
        ))}
        <div className="score">
          <div><div className="stat-value">{myPoints}</div><div className="stat-label">{meName}</div></div>
          <div className="muted">:</div>
          <div><div className="stat-value">{theirPoints}</div><div className="stat-label">{pName}</div></div>
        </div>
        <p className="muted small">
          Punktestand: gewonnene Wochen (Mo–So).
          {lastWeek
            ? ` Letzte Woche: ${lastWeek.winner === 'draw' ? 'Unentschieden' : `${lastWeek.winner === 'me' ? meName : pName} gewinnt`} (${formatNumber(lastWeek.me)}${unit} : ${formatNumber(lastWeek.partner)}${unit}).`
            : ' Die erste Wertung gibt es nach dem ersten Sonntag.'}
        </p>
      </div>

      <div className="card">
        <div className="card-title">Vergleich</div>
        <table className="table">
          <thead>
            <tr>
              <th />
              <th>{meName}</th>
              <th>{pName}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{r.me}</td>
                <td>{r.partner}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Gewicht nur als Veränderung in Prozent, keine absoluten Werte. Wochen-Streak zählt Wochen, in denen die eigenen Trainingstage erreicht wurden.</p>
      </div>

      <div className="card stack">
        <div className="card-title">{pName} anstupsen</div>
        <div className="chips">
          {NUDGES.map((m) => (
            <button key={m} className="chip" disabled={sending} onClick={() => nudge(m)}>{m}</button>
          ))}
        </div>
        {nudgeMsg && <p className="success small">{nudgeMsg}</p>}
      </div>

      <div className="card">
        <div className="card-title">Gewohnheiten von {pName}</div>
        {partnerHabits.length === 0 ? (
          <p className="muted small">{pName} hat noch keine Gewohnheit freigegeben.</p>
        ) : (
          <ul className="plain partner-habits">
            {partnerHabits.map((h) => {
              const info = streakInfo(h, logMap(partnerLogs, h.id), today);
              return (
                <li key={h.id}>
                  <span><span aria-hidden="true">{h.emoji}</span> {h.name}</span>
                  <span className={info.current > 0 ? 'streak' : 'muted small'}>
                    {info.current > 0 ? (
                      <><span className="flame" aria-hidden="true">🔥</span><span className="streak-num">{info.current}</span><span className="muted small"> {habitUnit(h, info.current)}</span></>
                    ) : info.freshStart ? 'Neuer Start 🌱' : 'startet gerade'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="muted small">Hier erscheinen nur Gewohnheiten, die {pName} für dich freigegeben hat.</p>
      </div>

      <div className="card">
        <div className="card-title">Was {pName} zuletzt gemacht hat</div>
        {feed.length === 0 ? (
          <p className="muted small">Noch keine Aktivitäten.</p>
        ) : (
          <ul className="plain feed">
            {feed.slice(0, 15).map((item) =>
              item.kind === 'activity' ? (
                <li key={item.a.id}>
                  <span>
                    <strong>{pName}:</strong> {item.a.type}, {formatMinutes(item.a.duration_min)}
                    {item.a.distance_km ? `, ${formatNumber(Number(item.a.distance_km))} km` : ''}
                  </span>
                  <span className="muted small">{item.a.activity_date === item.a.created_at.slice(0, 10) ? relativeTime(item.a.created_at) : formatDay(item.a.activity_date)}</span>
                </li>
              ) : (
                <li key={item.key} className="feed-milestone">
                  <span>
                    {item.value >= 30 ? '🏆' : '🔥'} <strong>{pName}:</strong> {item.text}
                  </span>
                  <span className="muted small">{item.date === today ? 'heute' : formatDateB(item.date)}</span>
                </li>
              ),
            )}
          </ul>
        )}
      </div>

      {photos.length > 0 && (
        <div className="card">
          <div className="card-title">Von {pName} freigegebene Fotos</div>
          <div className="photo-grid">
            {photos.map((p) => (
              <div key={p.id} className="thumb">
                {urls[p.storage_path] ? <img src={urls[p.storage_path]} alt="" loading="lazy" /> : <span className="muted small">…</span>}
                <span className="thumb-label">{formatShortDate(p.taken_on)} · {PERSPECTIVE_LABELS[p.perspective]}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
