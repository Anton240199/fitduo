import { useEffect, useState } from 'react';
import SectionTabs, { useSection, useView } from '../components/SectionTabs';
import InfoButton from '../components/InfoButton';
import Hint from '../components/Hint';
import EmptyState from '../components/EmptyState';
import { VIEW_KEYS } from '../lib/deeplink';
import TogetherStreak from '../components/together/TogetherStreak';
import SharedGoals from '../components/together/SharedGoals';
import Challenges from '../components/together/Challenges';
import SharedCalendar from '../components/together/SharedCalendar';
import Bingo from '../components/together/Bingo';
import WeekTogether from '../components/together/WeekTogether';
import { ReactionBar, useReactions } from '../components/together/Reactions';
import { reminderDue, SHARED_TYPES, type SharedActivityType } from '../lib/together';
import { berlinNowTime } from '../lib/useTogether';
import type { CalendarEvent } from '../lib/types';
import { supabase, errorText } from '../lib/supabase';
import { fetchAll } from '../lib/fetchAll';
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
  addDaysB,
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
import { Glyph } from '../components/Icon';

interface Props {
  profile: Profile;
  partner: Profile | null;
  userId: string;
  /** Gemeinsame Funktionen sind ausgeblendet (Seite z. B. über eine Mitteilung geöffnet) */
  solo?: boolean;
  onSolo?: (solo: boolean) => void;
}

// Vier Bereiche; „Challenges“ (früher eigener Bereich) ist jetzt eine Ansicht unter „Ziele“.
type Section = 'uebersicht' | 'ziele' | 'kalender' | 'bingo';
const GOAL_VIEWS = ['challenges', 'gemeinsam'] as const;
const FEED_STEP = 5;

const NUDGES = ['Los, ab zum Training! 💪', 'Ich war heute schon – du auch?', 'Kurzer Spaziergang zusammen?', 'Stolz auf dich!'];

/** Alle lesbaren Logs einer Person (Streaks und Meilensteine brauchen den ganzen Verlauf) */
const allHabitLogs = (user: string) =>
  fetchAll<HabitLog>((a, b) =>
    supabase.from('habit_logs').select('habit_id, user_id, date, done', { count: 'exact' }).eq('user_id', user).order('date').order('habit_id').range(a, b),
  );

export default function PartnerPage({ profile, partner, userId, solo, onSolo }: Props) {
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
  const [section, chooseSection] = useSection<Section>('wir', 'uebersicht');
  const [goalView, setGoalView] = useView(VIEW_KEYS.ziele, GOAL_VIEWS, 'challenges');
  const [feedCount, setFeedCount] = useState(FEED_STEP);
  const [myHabits, setMyHabits] = useState<Habit[]>([]);
  const [myLogs, setMyLogs] = useState<HabitLog[]>([]);
  const [forYouTick, setForYouTick] = useState(0);
  const refreshForYou = () => setForYouTick((t) => t + 1);
  const [forYou, setForYou] =useState<{ challenges: number; invites: CalendarEvent[]; reminders: CalendarEvent[] }>({ challenges: 0, invites: [], reminders: [] });
  const reactions = useReactions(userId);

  useEffect(() => {
    if (!partner) return;
    (async () => {
      const ids = [userId, partner.id];
      const [acts, wMe, wPartner, ph, hb, hl] = await Promise.all([
        fetchAll<Activity>((a, b) =>
          supabase
            .from('activities')
            .select('*', { count: 'exact' })
            .in('user_id', ids)
            .order('activity_date', { ascending: false })
            .order('created_at', { ascending: false })
            .order('id')
            .range(a, b),
        ),
        supabase.rpc('weight_change_percent', { p_user: userId }),
        supabase.rpc('weight_change_percent', { p_user: partner.id }),
        // RLS liefert vom Partner nur freigegebene Fotos
        supabase.from('progress_photos').select('*').eq('user_id', partner.id).order('taken_on', { ascending: false }).limit(12),
        // RLS liefert vom Partner nur freigegebene Gewohnheiten und deren Logs
        supabase.from('habits').select('*').eq('user_id', partner.id).eq('archived', false).order('created_at'),
        allHabitLogs(partner.id),
      ]);
      // Vor Migration 004 gibt es die Tabellen nicht → einfach leer
      setPartnerHabits(hb.error || hl.error ? [] : (hb.data as Habit[]));
      setPartnerLogs(hb.error || hl.error ? [] : hl.data ?? []);
      if (acts.error) return setError(errorText(acts.error));
      const list = acts.data ?? [];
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

  // Eigene freigegebene Gewohnheiten (für Meilensteine im gemeinsamen Feed)
  useEffect(() => {
    (async () => {
      const [hb, hl] = await Promise.all([
        supabase.from('habits').select('*').eq('user_id', userId).eq('shared_with_partner', true).eq('archived', false),
        allHabitLogs(userId),
      ]);
      if (hb.error || hl.error) return;
      setMyHabits(hb.data as Habit[]);
      setMyLogs(hl.data ?? []);
    })();
  }, [userId]);

  // „Für dich“: offene Einladungen und fällige Erinnerungen (ohne Migration 009 einfach leer)
  useEffect(() => {
    if (!partner) return;
    const today = berlinToday();
    (async () => {
      const [c, e] = await Promise.all([
        supabase.from('challenges').select('id', { count: 'exact', head: true }).eq('opponent', userId).eq('status', 'eingeladen'),
        supabase
          .from('calendar_events')
          .select('*')
          .eq('kind', 'gemeinsam')
          .is('done_at', null)
          .gte('event_date', today)
          .lte('event_date', addDaysB(today, 1))
          .or(`user_id.eq.${userId},invitee.eq.${userId}`),
      ]);
      const evs = e.error ? [] : (e.data as CalendarEvent[]);
      const invites = (await supabase
        .from('calendar_events')
        .select('*')
        .eq('kind', 'gemeinsam')
        .eq('invitee', userId)
        .eq('invite_status', 'offen')
        .gte('event_date', today)).data as CalendarEvent[] | null;
      const now = berlinNowTime();
      setForYou({
        challenges: c.error ? 0 : c.count ?? 0,
        invites: invites ?? [],
        reminders: evs.filter(
          (x) => (x.user_id === userId || x.invite_status === 'angenommen') && reminderDue(
            { event_date: x.event_date, start_time: x.start_time ?? null, remind_min: x.remind_min ?? null, done_at: x.done_at ?? null, invite_status: x.invite_status ?? null },
            today,
            now,
          ),
        ),
      });
    })();
  }, [userId, partner, section, forYouTick]);

  function openChallenges() {
    chooseSection('ziele');
    setGoalView('challenges');
  }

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
        <EmptyState
          emoji="👫"
          title="Zu zweit, wenn du magst"
          second={onSolo ? { label: solo ? 'Gemeinsames wieder einblenden' : 'Gemeinsames ausblenden', onClick: () => onSolo(!solo) } : undefined}
        >
          FitDuo funktioniert komplett allein. Sobald sich eine zweite Person in dieser App registriert, erscheinen hier eure Aktivitäten, gemeinsame Ziele, Challenges und der gemeinsame Streak.
        </EmptyState>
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
        <div className="card stack" role="status" aria-busy="true" aria-label="Lädt">
          <span className="skeleton-line" />
          <span className="skeleton-line short" />
          <span className="skeleton-line" />
        </div>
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
    { label: 'Streak (Tage)', me: String(dayStreak(mine)), partner: String(dayStreak(theirs)) },
    {
      label: 'Streak (Wochen)',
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
  const unit = metric === 'trainings' ? '' : metric === 'km' ? ' km' : ' min';
  const leader = myWeek === theirWeek ? 'Gleichstand' : myWeek > theirWeek ? `${meName} führt` : `${pName} führt`;
  const maxWeek = Math.max(myWeek, theirWeek, 1);

  // Feed: Aktivitäten + Meilensteine freigegebener Gewohnheiten beider, neueste zuerst
  const today = berlinToday();
  type FeedItem =
    | { kind: 'activity'; date: string; sort: string; key: string; owner: string; a: Activity }
    | { kind: 'milestone'; date: string; sort: string; key: string; owner: string; value: number; text: string };
  const milestones = (habits: Habit[], logs: HabitLog[], owner: string) =>
    habits.flatMap((h) =>
      milestoneEvents(h, logMap(logs, h.id), today).map(
        (e): FeedItem => ({ kind: 'milestone', date: e.date, sort: `${e.date}T23:59`, key: `m:${h.id}:${e.value}`, owner, value: e.value, text: milestoneText(h, e.value) }),
      ),
    );
  const feed: FeedItem[] = [
    ...[...theirs, ...mine].map((a): FeedItem => ({ kind: 'activity', date: a.activity_date, sort: a.created_at, key: `a:${a.id}`, owner: a.user_id, a })),
    ...milestones(partnerHabits, partnerLogs, partner.id),
    ...milestones(myHabits, myLogs, userId),
  ].sort((x, y) => (x.date === y.date ? y.sort.localeCompare(x.sort) : y.date.localeCompare(x.date)));
  const who = (owner: string) => (owner === userId ? meName : pName);
  const pending = forYou.challenges + forYou.invites.length;

  return (
    <>
      <h1>Wir</h1>
      <SectionTabs
        label="Bereiche bei Wir"
        active={section}
        onChange={chooseSection}
        items={[
          { id: 'uebersicht', label: 'Übersicht' },
          { id: 'ziele', label: 'Ziele', badge: forYou.challenges },
          { id: 'kalender', label: 'Kalender', badge: forYou.invites.length },
          { id: 'bingo', label: 'Bingo' },
        ]}
      />

      {section === 'ziele' && (
        <>
          <SectionTabs
            variant="sub"
            label="Ansicht"
            items={[
              { id: 'challenges', label: 'Challenges & Duelle', badge: forYou.challenges },
              { id: 'gemeinsam', label: 'Gemeinsame Ziele' },
            ]}
            active={goalView}
            onChange={setGoalView}
          />
          {goalView === 'challenges' ? (
            <Challenges userId={userId} profile={profile} partner={partner} onChanged={refreshForYou} />
          ) : (
            <SharedGoals userId={userId} profile={profile} partner={partner} />
          )}
        </>
      )}
      {section === 'kalender' && <SharedCalendar userId={userId} partner={partner} onChanged={refreshForYou} />}
      {section === 'bingo' && <Bingo userId={userId} partner={partner} />}

      {section === 'uebersicht' && (
        <>
          {(pending > 0 || forYou.reminders.length > 0) && (
            <div className="card stack for-you">
              <div className="card-title">Für dich</div>
              {forYou.reminders.map((e) => (
                <p key={e.id} className="small">
                  <Glyph e="🔔" /> <Glyph e={SHARED_TYPES[e.activity_type as SharedActivityType]?.emoji} /> {e.title || SHARED_TYPES[e.activity_type as SharedActivityType]?.label}{' '}
                  {e.event_date === today ? 'heute' : 'morgen'}
                  {e.start_time ? ` um ${e.start_time.slice(0, 5)}\u00a0Uhr` : ''}
                  {e.location ? ` · ${e.location}` : ''}
                </p>
              ))}
              {forYou.challenges > 0 && (
                <button className="btn secondary" onClick={openChallenges}>
                  <Glyph e="⚔️" /> {forYou.challenges} {forYou.challenges === 1 ? 'Einladung' : 'Einladungen'} zu Challenges ansehen
                </button>
              )}
              {forYou.invites.length > 0 && (
                <button className="btn secondary" onClick={() => chooseSection('kalender')}>
                  <Glyph e="📆" /> {forYou.invites.length} {forYou.invites.length === 1 ? 'Termin-Einladung' : 'Termin-Einladungen'} ansehen
                </button>
              )}
            </div>
          )}

          <Hint id="wir" />
          <WeekTogether userId={userId} partnerId={partner.id} meName={meName} partnerName={pName} activities={[...mine, ...theirs]} />
          <section className="card" aria-label="Was bei euch los war" id="feed">
            <div className="card-title">Was bei euch los war</div>
            {reactions.error && <p className="error small">{reactions.error}</p>}
            {feed.length === 0 ? (
              <p className="muted small">Hier erscheinen eure Trainings, Aktivitäten und Meilensteine. Trag über „+“ deine erste Aktivität ein, dann geht es los.</p>
            ) : (
              <ul className="plain feed">
                {feed.slice(0, feedCount).map((item) => (
                  <li key={item.key} className={item.kind === 'milestone' ? 'feed-item feed-milestone' : 'feed-item'}>
                    <div className="feed-main">
                      {item.kind === 'activity' ? (
                        <span>
                          {item.a.shared_event_id ? '👫 ' : ''}
                          <strong>{who(item.owner)}:</strong> {item.a.type}, {formatMinutes(item.a.duration_min)}
                          {item.a.distance_km ? `, ${formatNumber(Number(item.a.distance_km))}\u00a0km` : ''}
                        </span>
                      ) : (
                        <span>
                          {item.value >= 30 ? '🏆' : '🔥'} <strong>{who(item.owner)}:</strong> {item.text}
                        </span>
                      )}
                      <span className="muted small">
                        {item.kind === 'activity'
                          ? item.a.activity_date === item.a.created_at.slice(0, 10)
                            ? relativeTime(item.a.created_at)
                            : formatDay(item.a.activity_date)
                          : item.date === today
                            ? 'heute'
                            : formatDateB(item.date)}
                      </span>
                    </div>
                    {reactions.available && (
                      <ReactionBar targetKey={item.key} owner={item.owner} userId={userId} rows={reactions.rows} onReact={reactions.react} partnerName={pName} />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {feed.length > feedCount && feedCount < 20 && (
              <button className="btn-link" onClick={() => setFeedCount((n) => Math.min(20, n + FEED_STEP * 3))}>
                Mehr anzeigen
              </button>
            )}
          </section>

          <TogetherStreak userId={userId} profile={profile} partner={partner} />

          <div className="card stack">
            <div className="card-title">{pName} anstupsen</div>
            <div className="chips">
              {NUDGES.map((m) => (
                <button key={m} className="chip" disabled={sending} onClick={() => nudge(m)}>{m}</button>
              ))}
            </div>
            {nudgeMsg && <p className="success small">{nudgeMsg}</p>}
          </div>

          <details className="card disclosure">
            <summary>
              <span className="disc-text">
                <span className="disc-title">Wochenwertung und Vergleich</span>
                <span className="disc-meta">{leader}</span>
              </span>
            </summary>
            <div className="stack">
              <div className="segmented">
                <button aria-pressed={metric === 'trainings'} className={metric === 'trainings' ? 'active' : ''} onClick={() => chooseMetric('trainings')}>Trainings</button>
                <button aria-pressed={metric === 'minuten'} className={metric === 'minuten' ? 'active' : ''} onClick={() => chooseMetric('minuten')}>Minuten</button>
                <button aria-pressed={metric === 'km'} className={metric === 'km' ? 'active' : ''} onClick={() => chooseMetric('km')}>Kilometer</button>
              </div>
              {[
                { name: meName, value: myWeek },
                { name: pName, value: theirWeek },
              ].map((x) => (
                <div key={x.name}>
                  <div className="card-head small">
                    <span>{x.name}</span>
                    <span className="num">{formatNumber(x.value)}{unit}</span>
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
                {lastWeek
                  ? `Gewonnene Wochen (Mo–So) · letzte Woche: ${lastWeek.winner === 'draw' ? 'unentschieden' : `${lastWeek.winner === 'me' ? meName : pName} vorn`} (${formatNumber(lastWeek.me)}${unit}:${formatNumber(lastWeek.partner)}${unit})`
                  : 'Gewonnene Wochen (Mo–So) · erste Wertung nach dem ersten Sonntag'}{' '}
                <InfoButton topic="wochenwertung" />
              </p>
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
              <p className="muted small">Gewicht nur als Veränderung in Prozent, keine absoluten Werte.</p>
            </div>
          </details>

          <details className="card disclosure">
            <summary>
              <span className="disc-text">
                <span className="disc-title">Von {pName} freigegeben</span>
                <span className="disc-meta">{partnerHabits.length} {partnerHabits.length === 1 ? 'Gewohnheit' : 'Gewohnheiten'}, {photos.length} {photos.length === 1 ? 'Foto' : 'Fotos'}</span>
              </span>
            </summary>
            <p className="muted small">
              Du siehst nur, was {pName} ausdrücklich freigibt. Was du selbst teilst, steht unter Profil → Gemeinsames.
            </p>
            {partnerHabits.length === 0 ? (
              <p className="muted small">{pName} hat noch keine Gewohnheit freigegeben.</p>
            ) : (
              <ul className="plain partner-habits">
                {partnerHabits.map((h) => {
                  const info = streakInfo(h, logMap(partnerLogs, h.id), today);
                  return (
                    <li key={h.id}>
                      <span><span aria-hidden="true"><Glyph e={h.emoji} /></span> {h.name}</span>
                      <span className={info.current > 0 ? 'streak' : 'muted small'}>
                        {info.current > 0 ? (
                          <><span className="flame" aria-hidden="true"><Glyph e="🔥" /></span><span className="streak-num">{info.current}</span><span className="muted small"> {habitUnit(h, info.current)}</span></>
                        ) : info.freshStart ? 'Neuer Start 🌱' : 'startet gerade'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {photos.length > 0 && (
              <div className="photo-grid">
                {photos.map((p) => (
                  <div key={p.id} className="thumb">
                    {urls[p.storage_path] ? <img src={urls[p.storage_path]} alt="" loading="lazy" /> : <span className="muted small">…</span>}
                    <span className="thumb-label">{formatShortDate(p.taken_on)} · {PERSPECTIVE_LABELS[p.perspective]}</span>
                  </div>
                ))}
              </div>
            )}
          </details>

          {onSolo && (
            <button className="btn-link center-link" onClick={() => onSolo(!solo)}>{solo ? 'Gemeinsames wieder einblenden' : 'Gemeinsames ausblenden'}</button>
          )}
        </>
      )}
    </>
  );
}
