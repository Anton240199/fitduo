import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { GOAL_LABELS, type Activity, type Nudge, type Profile, type Tab, type Workout } from '../lib/types';
import { formatDay, formatNumber, relativeTime, startOfWeek, todayISO, toISODate } from '../lib/format';
import QuickActivity from '../components/QuickActivity';
import HabitsToday from '../components/HabitsToday';

interface Props {
  profile: Profile;
  partner: Profile | null;
  userId: string;
  onNavigate: (t: Tab) => void;
}

export default function TodayPage({ profile, partner, userId, onNavigate }: Props) {
  const [active, setActive] = useState<Workout | null>(null);
  const [recent, setRecent] = useState<Activity[] | null>(null);
  const [weekCount, setWeekCount] = useState<number | null>(null);
  const [nudges, setNudges] = useState<Nudge[]>([]);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [a, r, w, n] = await Promise.all([
      supabase.from('workouts').select('*').eq('user_id', userId).is('finished_at', null).order('started_at', { ascending: false }).limit(1),
      supabase.from('activities').select('*').eq('user_id', userId).order('activity_date', { ascending: false }).order('created_at', { ascending: false }).limit(5),
      supabase
        .from('activities')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('activity_date', toISODate(startOfWeek())),
      supabase.from('nudges').select('*').eq('to_user_id', userId).is('read_at', null).order('created_at', { ascending: false }).limit(5),
    ]);
    setActive((a.data?.[0] as Workout) ?? null);
    // Vor Migration 002 gibt es activities/nudges noch nicht → leer anzeigen
    setRecent(r.error ? [] : (r.data as Activity[]));
    setWeekCount(w.error ? 0 : w.count ?? 0);
    setNudges(n.error ? [] : (n.data as Nudge[]));
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function markRead(id: string) {
    setNudges((ns) => ns.filter((x) => x.id !== id));
    await supabase.from('nudges').update({ read_at: new Date().toISOString() }).eq('id', id);
  }

  const today = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const goalsMissing = !profile.goal && !profile.calorie_goal && !profile.protein_goal && !profile.target_weight;
  const todays = recent?.filter((a) => a.activity_date === todayISO()) ?? [];
  const target = profile.training_days_per_week;

  return (
    <>
      <p className="muted small">{today}</p>
      <h1>Hallo{profile.name ? `, ${profile.name}` : ''}!</h1>

      {nudges.map((n) => (
        <div className="card nudge" key={n.id}>
          <div>
            <div className="card-title">{partner?.name ?? 'Dein Partner'} hat dich angestupst</div>
            <div>{n.message}</div>
            <div className="muted small">{relativeTime(n.created_at)}</div>
          </div>
          <button className="btn small secondary" onClick={() => markRead(n.id)}>OK</button>
        </div>
      ))}

      <button className="btn big" onClick={() => setAdding(true)}>+ Aktivität hinzufügen</button>
      {toast && <p className="success">{toast}</p>}

      <HabitsToday userId={userId} />

      <div className="card stack">
        {active ? (
          <>
            <div>
              <div className="card-title">Workout läuft</div>
              <div className="muted">{active.plan_name ?? 'Freies Training'}</div>
            </div>
            <button className="btn" onClick={() => onNavigate('training')}>Workout fortsetzen</button>
          </>
        ) : (
          <>
            <div className="card-title">Krafttraining mit Plan</div>
            <button className="btn secondary" onClick={() => onNavigate('training')}>Workout starten</button>
          </>
        )}
      </div>

      <div className="stats">
        <div className="stat">
          <div className="stat-value">
            {weekCount ?? '–'}
            {target ? <span className="stat-of"> / {target}</span> : null}
          </div>
          <div className="stat-label">Aktivitäten diese Woche</div>
        </div>
        <div className="stat">
          <div className="stat-value">{todays.reduce((s, a) => s + a.duration_min, 0)}</div>
          <div className="stat-label">Aktivminuten heute</div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Zuletzt</div>
        {!recent && <p className="muted">Lädt …</p>}
        {recent?.length === 0 && <p className="muted small">Noch nichts eingetragen. Leg mit „Aktivität hinzufügen“ los.</p>}
        {recent && recent.length > 0 && (
          <ul className="plain">
            {recent.map((a) => (
              <li key={a.id}>
                <span>{a.type}</span>
                <span className="muted">{formatDay(a.activity_date)} · {a.duration_min} min</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <div className="card-title">Deine Ziele</div>
        {goalsMissing ? (
          <button className="btn secondary" onClick={() => onNavigate('profil')}>Ziele im Profil festlegen</button>
        ) : (
          <dl className="kv">
            <dt>Ziel</dt>
            <dd>{profile.goal ? GOAL_LABELS[profile.goal] : '–'}</dd>
            <dt>Zielgewicht</dt>
            <dd>{profile.target_weight ? `${formatNumber(profile.target_weight)} kg` : '–'}</dd>
            <dt>Kalorien</dt>
            <dd>{profile.calorie_goal ? `${formatNumber(profile.calorie_goal)} kcal` : '–'}</dd>
            <dt>Eiweiß</dt>
            <dd>{profile.protein_goal ? `${formatNumber(profile.protein_goal)} g` : '–'}</dd>
          </dl>
        )}
      </div>

      {adding && (
        <QuickActivity
          userId={userId}
          onClose={(saved) => {
            setAdding(false);
            if (saved) {
              setToast('Gespeichert.');
              setTimeout(() => setToast(null), 2500);
              load();
            }
          }}
        />
      )}
    </>
  );
}
