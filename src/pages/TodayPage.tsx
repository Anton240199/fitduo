import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { GOAL_LABELS, type Profile, type Tab, type Workout } from '../lib/types';
import { formatDate, formatNumber, startOfWeek } from '../lib/format';

interface Props {
  profile: Profile;
  userId: string;
  onNavigate: (t: Tab) => void;
}

export default function TodayPage({ profile, userId, onNavigate }: Props) {
  const [active, setActive] = useState<Workout | null>(null);
  const [last, setLast] = useState<Workout | null>(null);
  const [weekCount, setWeekCount] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const [a, l, w] = await Promise.all([
        supabase.from('workouts').select('*').eq('user_id', userId).is('finished_at', null).order('started_at', { ascending: false }).limit(1),
        supabase.from('workouts').select('*').eq('user_id', userId).not('finished_at', 'is', null).order('started_at', { ascending: false }).limit(1),
        supabase
          .from('workouts')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .not('finished_at', 'is', null)
          .gte('started_at', startOfWeek().toISOString()),
      ]);
      setActive((a.data?.[0] as Workout) ?? null);
      setLast((l.data?.[0] as Workout) ?? null);
      setWeekCount(w.count ?? 0);
    })();
  }, [userId]);

  const today = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const goalsMissing = !profile.goal && !profile.calorie_goal && !profile.protein_goal && !profile.target_weight;

  return (
    <>
      <p className="muted small">{today}</p>
      <h1>Hallo{profile.name ? `, ${profile.name}` : ''}!</h1>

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
            <div className="card-title">Bereit fürs Training?</div>
            <button className="btn" onClick={() => onNavigate('training')}>Training starten</button>
          </>
        )}
      </div>

      <div className="stats">
        <div className="stat">
          <div className="stat-value">{weekCount ?? '–'}</div>
          <div className="stat-label">Trainings diese Woche</div>
        </div>
        <div className="stat">
          <div className="stat-value small-value">{last ? formatDate(last.started_at) : '–'}</div>
          <div className="stat-label">{last ? `Zuletzt: ${last.plan_name ?? 'Training'}` : 'Noch kein Training'}</div>
        </div>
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
    </>
  );
}
