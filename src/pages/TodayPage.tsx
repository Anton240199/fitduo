import { Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { GOAL_LABELS, type Activity, type Nudge, type Profile, type Tab, type Workout } from '../lib/types';
import { formatDay, formatNumber, relativeTime, startOfWeek, todayISO, toISODate } from '../lib/format';
import { resolveLayout, type LayoutItem, type WidgetId } from '../lib/dashboard';
import { useHealth } from '../lib/useHealth';
import { DEFAULT_WATER_GOAL } from '../lib/water';
import QuickActivity from '../components/QuickActivity';
import HabitsToday from '../components/HabitsToday';
import DashboardEditor from '../components/DashboardEditor';
import { CheckinWidget } from '../components/health/Checkin';
import { WaterWidget } from '../components/health/Water';
import { SupplementsWidget } from '../components/health/Supplements';
import { RoutinesWidget } from '../components/health/Routines';
import { DEFAULT_STEPS_GOAL, StepsWidget } from '../components/health/Steps';
// Glow-up wird erst geladen, wenn das Widget sichtbar ist (kleineres Start-Bundle)
const GlowupWidget = lazy(() => import('../components/glowup/GlowupWidget'));
const InsightsWidget = lazy(() => import('../components/insights/InsightsWidget'));

interface Props {
  profile: Profile;
  partner: Profile | null;
  userId: string;
  onNavigate: (t: Tab) => void;
  onProfile: (p: Profile) => void;
}

const HEALTH_WIDGETS: WidgetId[] = ['checkin', 'wasser', 'supplements', 'routinen', 'schritte'];

export default function TodayPage({ profile, partner, userId, onNavigate, onProfile }: Props) {
  const [active, setActive] = useState<Workout | null>(null);
  const [recent, setRecent] = useState<Activity[] | null>(null);
  const [partnerRecent, setPartnerRecent] = useState<Activity[] | null>(null);
  const [weekCount, setWeekCount] = useState<number | null>(null);
  const [nudges, setNudges] = useState<Nudge[]>([]);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [editLayout, setEditLayout] = useState(false);
  const health = useHealth(userId);
  const layout = resolveLayout(profile.dashboard_layout);

  const partnerId = partner?.id;
  const load = useCallback(async () => {
    const [a, r, w, n, p] = await Promise.all([
      supabase.from('workouts').select('*').eq('user_id', userId).is('finished_at', null).order('started_at', { ascending: false }).limit(1),
      supabase.from('activities').select('*').eq('user_id', userId).order('activity_date', { ascending: false }).order('created_at', { ascending: false }).limit(5),
      supabase
        .from('activities')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('activity_date', toISODate(startOfWeek())),
      supabase.from('nudges').select('*').eq('to_user_id', userId).is('read_at', null).order('created_at', { ascending: false }).limit(5),
      partnerId
        ? supabase.from('activities').select('*').eq('user_id', partnerId).order('activity_date', { ascending: false }).order('created_at', { ascending: false }).limit(3)
        : Promise.resolve({ data: [], error: null }),
    ]);
    setActive((a.data?.[0] as Workout) ?? null);
    // Vor Migration 002 gibt es activities/nudges noch nicht → leer anzeigen
    setRecent(r.error ? [] : (r.data as Activity[]));
    setWeekCount(w.error ? 0 : w.count ?? 0);
    setNudges(n.error ? [] : (n.data as Nudge[]));
    setPartnerRecent(p.error ? [] : ((p.data ?? []) as Activity[]));
  }, [userId, partnerId]);

  useEffect(() => {
    load();
  }, [load]);

  async function markRead(id: string) {
    setNudges((ns) => ns.filter((x) => x.id !== id));
    await supabase.from('nudges').update({ read_at: new Date().toISOString() }).eq('id', id);
  }

  /** Profilfelder speichern (Wasserziel, Schrittziel, Dashboard-Layout) */
  async function updateProfile(change: Partial<Profile>): Promise<string | null> {
    const { data, error } = await supabase.from('profiles').update(change).eq('id', userId).select().single();
    if (error) return errorText(error);
    onProfile(data as Profile);
    return null;
  }

  const today = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' });
  const goalsMissing = !profile.goal && !profile.calorie_goal && !profile.protein_goal && !profile.target_weight;
  const todays = recent?.filter((a) => a.activity_date === todayISO()) ?? [];
  const target = profile.training_days_per_week;
  const healthReady = health.status === 'ready';
  const firstHealth = layout.find((l) => l.visible && HEALTH_WIDGETS.includes(l.id))?.id;

  function healthPlaceholder(id: WidgetId): ReactNode {
    if (id !== firstHealth) return null;
    if (health.status === 'loading')
      return (
        <div className="card stack" aria-busy="true">
          <span className="skeleton-line" />
          <span className="skeleton-line short" />
        </div>
      );
    if (health.status === 'missing')
      return (
        <section className="card stack">
          <div className="card-title">Check-in, Wasser, Supplements und Routinen sind noch nicht eingerichtet</div>
          <p className="muted small">Bitte Migration 005 (supabase/migrations/005_gesundheit_dashboard.sql) im Supabase SQL Editor ausführen, dann neu laden.</p>
          <button className="btn secondary" onClick={health.reload}>Erneut laden</button>
        </section>
      );
    return (
      <section className="card stack">
        <p className="error">{health.error}</p>
        <button className="btn secondary" onClick={health.reload}>Erneut laden</button>
      </section>
    );
  }

  function render(id: WidgetId): ReactNode {
    if (HEALTH_WIDGETS.includes(id) && !healthReady) return healthPlaceholder(id);
    switch (id) {
      case 'gewohnheiten':
        return <HabitsToday userId={userId} />;
      case 'checkin':
        return <CheckinWidget health={health} />;
      case 'wasser':
        return (
          <WaterWidget
            health={health}
            goal={profile.water_goal_ml ?? DEFAULT_WATER_GOAL}
            onGoal={(ml) => updateProfile({ water_goal_ml: ml })}
          />
        );
      case 'supplements':
        return <SupplementsWidget health={health} />;
      case 'routinen':
        return <RoutinesWidget health={health} />;
      case 'schritte':
        return <StepsWidget userId={userId} health={health} goal={profile.steps_goal ?? DEFAULT_STEPS_GOAL} onGoal={(n) => updateProfile({ steps_goal: n })} />;
      case 'workout':
        return (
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
                <div className="card-title">🏋️ Krafttraining mit Plan</div>
                <button className="btn secondary" onClick={() => onNavigate('training')}>Workout starten</button>
              </>
            )}
          </div>
        );
      case 'woche':
        return (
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
        );
      case 'partner':
        if (!partner) return null;
        return (
          <div className="card">
            <div className="card-head">
              <div className="card-title">👫 {partner.name ?? 'Partner'}</div>
              <button className="btn-link" onClick={() => onNavigate('wir')}>Mehr</button>
            </div>
            {!partnerRecent && <p className="muted">Lädt …</p>}
            {partnerRecent?.length === 0 && <p className="muted small">Noch keine Aktivitäten.</p>}
            {partnerRecent && partnerRecent.length > 0 && (
              <ul className="plain">
                {partnerRecent.map((a) => (
                  <li key={a.id}>
                    <span>{a.type}</span>
                    <span className="muted">{formatDay(a.activity_date)} · {a.duration_min} min</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      case 'zuletzt':
        return (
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
        );
      case 'glowup':
        return (
          <Suspense fallback={null}>
            <GlowupWidget
              userId={userId}
              onOpen={() => {
                try {
                  localStorage.setItem('fortschritt-bereich', 'glowup');
                } catch {
                  /* egal */
                }
                onNavigate('fortschritt');
                window.scrollTo(0, 0);
              }}
            />
          </Suspense>
        );
      case 'insights':
        return (
          <Suspense fallback={null}>
            <InsightsWidget
              profile={profile}
              onOpen={() => {
                try {
                  localStorage.setItem('fortschritt-bereich', 'auswertung');
                } catch {
                  /* egal */
                }
                onNavigate('fortschritt');
                window.scrollTo(0, 0);
              }}
            />
          </Suspense>
        );
      case 'ziele':
        return (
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
        );
    }
  }

  // Ohne Migration 005 gibt es die Spalte dashboard_layout nicht → Anpassen ausblenden
  const canCustomize = 'water_goal_ml' in profile;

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
      {healthReady && health.error && <p className="error small" role="alert">{health.error}</p>}

      {layout.filter((l) => l.visible).map((l) => {
        const node = render(l.id);
        return node ? <div key={l.id} className="widget">{node}</div> : null;
      })}

      {canCustomize && (
        <button className="btn-link center-link" onClick={() => setEditLayout(true)}>⚙︎ Dashboard anpassen</button>
      )}

      {editLayout && (
        <DashboardEditor
          layout={layout}
          onSave={(l: LayoutItem[]) => updateProfile({ dashboard_layout: l })}
          onClose={() => setEditLayout(false)}
        />
      )}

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
