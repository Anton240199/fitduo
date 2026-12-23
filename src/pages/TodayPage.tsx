import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { GOAL_LABELS, type Activity, type Nudge, type Profile, type Tab, type Workout } from '../lib/types';
import { formatDay, formatNumber, relativeTime, todayISO, weekKey } from '../lib/format';
import { weekOverview } from '../lib/week';
import { goalPatch, openGoals, type GoalId } from '../lib/goals';
import { withPrefs, resolvePrefs } from '../lib/prefs';
import { ACTION_WIDGETS, arrangeToday, resolveLayout, serializeLayout, widgetInfo, type LayoutItem, type WidgetId, type WidgetState } from '../lib/dashboard';
import { showToast } from '../components/Toast';
import Hint from '../components/Hint';
import { hintSeen } from '../lib/help';
import { TODAY_COUNT, loadUsage, rankActions, recordUse, type QuickActionId } from '../lib/quickadd';
import Sheet from '../components/Sheet';
import GoalsForm from '../components/goals/GoalsForm';
import WeekOverview from '../components/WeekOverview';
import { dayRings, nextStep, plannedCount, closedCount, resolveHero, ringStreak, weekRings, type NextStep, type Ring, type RingId } from '../lib/rings';
import { useRingData } from '../lib/useRingData';
import { ownSource, partnerSource } from '../lib/ringSource';
import { prefersReducedMotion } from '../lib/habits';
import RingsHero from '../components/rings/RingsHero';
import RingQuickSheet from '../components/rings/RingQuickSheet';
import { NextUp, NextWorkout, PartnerRings, StreakWeek } from '../components/rings/TodayParts';
import { useHealth } from '../lib/useHealth';
import { DEFAULT_WATER_GOAL, quickAmounts } from '../lib/water';
import SetupCard from '../components/setup/SetupCard';
import type { SetupStepId } from '../lib/setup';
import QuickActivity from '../components/QuickActivity';
import HabitsToday from '../components/HabitsToday';
import DashboardEditor from '../components/DashboardEditor';
import { CheckinWidget } from '../components/health/Checkin';
import { WaterWidget } from '../components/health/Water';
import { SupplementsWidget } from '../components/health/Supplements';
import { RoutinesWidget } from '../components/health/Routines';
import { DEFAULT_STEPS_GOAL, StepsWidget } from '../components/health/Steps';
import { Glyph } from '../components/Icon';
// Glow-up wird erst geladen, wenn das Widget sichtbar ist (kleineres Start-Bundle)
const GlowupWidget = lazy(() => import('../components/glowup/GlowupWidget'));
const InsightsWidget = lazy(() => import('../components/insights/InsightsWidget'));

interface Props {
  profile: Profile;
  partner: Profile | null;
  userId: string;
  onNavigate: (t: Tab) => void;
  onProfile: (p: Profile) => void;
  /** Einrichtung öffnen (nur mit Migration 013) */
  onSetup?: (step?: SetupStepId) => void;
  /** Gemeinsame Funktionen ausgeblendet: keine Partner-Karte, keine Anstupser */
  solo?: boolean;
  /** Häufige Aktion antippen (gleicher Weg wie im „+“-Sheet) */
  onAction: (id: QuickActionId) => void;
  /** Schnelleingabe („+“): Aktion, die diese Seite einmal ausführen soll */
  intent?: QuickActionId | null;
  onIntentDone?: () => void;
}

const HEALTH_WIDGETS: WidgetId[] = ['checkin', 'wasser', 'supplements', 'routinen', 'schritte'];

/** Welches Widget zeigt die Details eines Rings? */
const RING_WIDGET: Partial<Record<RingId, WidgetId>> = {
  bewegung: 'schritte',
  wasser: 'wasser',
  gewohnheiten: 'gewohnheiten',
  routine_morgen: 'routinen',
  routine_abend: 'routinen',
  checkin: 'checkin',
  supplements: 'supplements',
};

/** Welcher Einrichtungsschritt gehört zu einem noch nicht eingerichteten Ring? */
const RING_SETUP: Partial<Record<RingId, SetupStepId>> = {
  gewohnheiten: 'gewohnheiten',
  routine_morgen: 'routinen',
  routine_abend: 'routinen',
  supplements: 'supplements',
  wasser: 'wasser',
  bewegung: 'schritte',
  ernaehrung: 'ernaehrung',
};

const berlinHour = () => Number(new Intl.DateTimeFormat('de-DE', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Berlin' }).format(new Date()));

export default function TodayPage({ profile, partner: anyPartner, solo, onAction, userId, onNavigate, onProfile, onSetup, intent, onIntentDone }: Props) {
  const partner = solo ? null : anyPartner;
  const [goalsOpen, setGoalsOpen] = useState(false);
  // Reihenfolge bleibt während des Besuchs gleich, damit nichts unter dem Finger wegrutscht
  const [topActions] = useState(() => rankActions(loadUsage()).slice(0, TODAY_COUNT));
  const [active, setActive] = useState<Workout | null>(null);
  const [recent, setRecent] = useState<Activity[] | null>(null);
  const [partnerRecent, setPartnerRecent] = useState<Activity[] | null>(null);
  const [weekCount, setWeekCount] = useState<number | null>(null);
  const [nudges, setNudges] = useState<Nudge[]>([]);
  const [adding, setAdding] = useState(false);
  // Ausgeklappte Widgets (erledigte Zeile angetippt oder per Schnelleingabe angesteuert)
  const [expanded, setExpanded] = useState<Set<WidgetId>>(() => new Set());
  const [showMore, setShowMore] = useState(false);
  const [editLayout, setEditLayout] = useState(false);
  const [quick, setQuick] = useState<RingId | null>(null);
  const health = useHealth(userId);
  const layout = resolveLayout(profile.dashboard_layout);
  const hero = resolveHero(profile.dashboard_layout);
  const heroKey = hero.join();

  const partnerId = partner?.id;
  const rings = useRingData(userId, partnerId, !profile.protein_goal);
  const load = useCallback(async () => {
    const [a, r, w, n, p] = await Promise.all([
      supabase.from('workouts').select('*').eq('user_id', userId).is('finished_at', null).order('started_at', { ascending: false }).limit(1),
      supabase.from('activities').select('*').eq('user_id', userId).order('activity_date', { ascending: false }).order('created_at', { ascending: false }).limit(5),
      supabase
        .from('activities')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('activity_date', weekKey(todayISO())),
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
  const healthReady = health.status === 'ready';
  const firstHealth = layout.find((l) => l.visible && HEALTH_WIDGETS.includes(l.id))?.id;

  // Ohne Migration 005 gibt es weder Trinkziel noch dashboard_layout → Anpassen ausblenden
  const canCustomize = 'water_goal_ml' in profile;
  const missingGoals = canCustomize ? openGoals(profile) : [];
  const askGoals = missingGoals.length > 0 && !resolvePrefs(profile.dashboard_layout).goalsLater;

  // ---------- Ringe ----------
  const day0 = health.today;
  const src = useMemo(
    () => (healthReady && rings.raw ? ownSource(profile, health.data, health.ctx, health.supplementSet, rings.raw) : null),
    [healthReady, rings.raw, profile, health.data, health.ctx, health.supplementSet],
  );
  const dayR = useMemo(() => (src ? dayRings(day0, src, hero) : null), [src, day0, heroKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const streak = useMemo(() => (src ? ringStreak(src, hero, day0) : null), [src, day0, heroKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const week = useMemo(() => (src ? weekRings(src, hero, day0) : null), [src, day0, heroKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const partnerRings = useMemo(() => {
    if (!partner || !rings.raw?.partner) return null;
    return dayRings(day0, partnerSource(partner, rings.raw.partner, rings.raw.protein), resolveHero(partner.dashboard_layout)).big;
  }, [partner, rings.raw, day0]);
  const allRings = dayR ? [...dayR.big, ...dayR.chips] : [];
  const glass = profile.water_glass_ml ?? 250;
  const waterQuick = quickAmounts(profile.water_quick);
  const next = dayR ? nextStep(allRings, berlinHour(), glass) : null;
  const allClosed = !!dayR && plannedCount(dayR.big) > 0 && closedCount(dayR.big) === plannedCount(dayR.big);
  const heroStatus: 'loading' | 'ready' | 'error' =
    health.status === 'error' || health.status === 'missing' || rings.status === 'error' ? 'error' : dayR ? 'ready' : 'loading';
  const heroError = health.status === 'missing' ? 'Bitte Migration 005 im Supabase SQL Editor ausführen.' : health.status === 'error' ? health.error : rings.error;
  const quickRing = quick ? allRings.find((r) => r.id === quick) ?? null : null;

  function go(t: Tab, section?: [string, string]) {
    if (section) {
      try {
        localStorage.setItem(section[0], section[1]);
      } catch {
        /* egal */
      }
    }
    onNavigate(t);
    window.scrollTo(0, 0);
  }

  function scrollToWidget(id: WidgetId) {
    // .widget ist display: contents → das eigentliche Element ist das erste Kind
    const el = document.getElementById(`widget-${id}`)?.firstElementChild as HTMLElement | null | undefined;
    if (!el) return false;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
    return true;
  }

  /** Sichtbares Widget ausklappen (auch aus „Mehr“ oder der erledigten Zeile) und hinscrollen */
  function reveal(id: WidgetId) {
    if (!layout.some((l) => l.id === id && l.visible)) return false;
    setExpanded((s) => (s.has(id) ? s : new Set(s).add(id)));
    window.setTimeout(() => scrollToWidget(id), 60);
    return true;
  }

  /** Ring-Schnelleingabe öffnen, sonst das Widget, sonst die Einrichtung */
  function openRing(id: RingId, widget: WidgetId) {
    const r = allRings.find((x) => x.id === id);
    if (r && r.status !== 'einrichten') return setQuick(id);
    if (reveal(widget)) return;
    const step = RING_SETUP[id];
    if (onSetup && step) return onSetup(step);
    setQuick(null);
  }

  async function addGlass() {
    const row = await health.addWater(glass);
    if (row) showToast(`${glass}\u00a0ml Wasser eingetragen.`, { undo: () => health.removeWater(row.id) });
  }

  // Schnelleingabe aus dem „+“-Sheet: einmal ausführen, sobald die Daten da sind
  const handled = useRef<QuickActionId | null>(null);
  useEffect(() => {
    if (!intent) {
      handled.current = null;
      return;
    }
    if (handled.current === intent) return;
    const needsHealth = intent !== 'aktivitaet';
    if (needsHealth && (!healthReady || !dayR)) return;
    handled.current = intent;
    onIntentDone?.();
    switch (intent) {
      case 'wasser':
        return void addGlass();
      case 'aktivitaet':
        return setAdding(true);
      case 'gewohnheit':
        return openRing('gewohnheiten', 'gewohnheiten');
      case 'schritte':
        return openRing('bewegung', 'schritte');
      case 'supplement':
        return openRing('supplements', 'supplements');
      case 'checkin':
        return openRing('checkin', 'checkin');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent, healthReady, !!dayR]);

  /** Antippen eines Rings: zur Detailansicht (Widget auf "Heute" oder eigener Tab) */
  async function openDetail(r: Ring) {
    setQuick(null);
    // Noch nicht eingerichtet: direkt in den passenden Schritt der Einrichtung
    const setupStep = RING_SETUP[r.id];
    if (r.status === 'einrichten' && onSetup && setupStep) return onSetup(setupStep);
    if (r.id === 'ernaehrung') return go('rezepte', ['rezepte-bereich', 'woche']);
    if (r.id === 'training' && !r.restDay) return go('training', ['training-bereich', r.plannedWorkout ? 'plaene' : 'kalender']);
    const w = r.id === 'training' ? 'gewohnheiten' : RING_WIDGET[r.id];
    if (!w) return;
    if (reveal(w)) return;
    // Widget ausgeblendet: beim Einrichten einblenden, sonst Schnelleingabe zeigen
    if (r.status === 'einrichten') {
      const err = await updateProfile({ dashboard_layout: serializeLayout(layout.map((l) => (l.id === w ? { ...l, visible: true } : l)), hero, profile.dashboard_layout) });
      if (!err) window.setTimeout(() => scrollToWidget(w), 50);
      return;
    }
    setQuick(r.id);
  }

  function runNext(n: NextStep) {
    switch (n.action) {
      case 'wasser250':
        return addGlass();
      case 'aktivitaet':
        return setAdding(true);
      case 'workout':
        return go('training', ['training-bereich', 'plaene']);
      case 'mahlzeit':
        return go('rezepte', ['rezepte-bereich', 'woche']);
      case 'checkin':
        return openDetail(n.ring);
      default:
        return setQuick(n.ring.id);
    }
  }

  const plannedNext = useMemo(() => {
    if (!rings.raw || !src) return null;
    const doneToday = src.workoutDays.has(day0);
    const e = rings.raw.events.find((x) => x.kind === 'training' && (x.event_date > day0 || (x.event_date === day0 && !doneToday)));
    return e ? { date: e.event_date, title: e.title, planId: e.plan_id } : null;
  }, [rings.raw, src, day0]);

  // ---------- Deine Woche: Kalender, Trainingstage, Erledigtes, Wochenziel ----------
  const week2 = useMemo(
    () => (rings.raw ? weekOverview(day0, { ...rings.raw, weekdays: profile.training_weekdays, daysPerWeek: profile.training_days_per_week }) : null),
    [rings.raw, day0, profile.training_weekdays, profile.training_days_per_week],
  );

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
            quick={waterQuick}
            ownGoal={!!profile.water_goal_ml}
          />
        );
      case 'supplements':
        return <SupplementsWidget health={health} />;
      case 'routinen':
        return <RoutinesWidget health={health} />;
      case 'schritte':
        return <StepsWidget userId={userId} health={health} goal={profile.steps_goal ?? DEFAULT_STEPS_GOAL} ownGoal={!!profile.steps_goal} onGoal={(n) => updateProfile({ steps_goal: n })} />;
      case 'streak':
        if (!streak || !week) return null;
        return <StreakWeek week={week} streak={streak.current} longest={streak.longest} capped={streak.capped} today={day0} />;
      case 'naechstes':
        if (!dayR) return null;
        return <NextUp next={next} allClosed={allClosed} onAction={runNext} />;
      case 'wochenblick':
        if (!week2) return null;
        return <WeekOverview data={week2} onGoal={'training_days_per_week' in profile ? (n) => updateProfile({ training_days_per_week: n }) : undefined} onCalendar={() => go('training', ['training-bereich', 'kalender'])} />;
      case 'workout':
        return (
          <NextWorkout
            running={active ? active.plan_name : false}
            planned={plannedNext}
            doneToday={!!src?.workoutDays.has(day0)}
            today={day0}
            onStart={() => go('training', ['training-bereich', 'plaene'])}
            onPlan={() => go('training', ['training-bereich', 'kalender'])}
          />
        );
      case 'woche':
        return (
          <div className="stats">
            <div className="stat">
              <div className="stat-value">
                {weekCount ?? '–'}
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
        if (!partnerRecent || rings.status === 'loading')
          return (
            <div className="card stack" aria-busy="true">
              <span className="skeleton-line" />
              <span className="skeleton-line short" />
            </div>
          );
        return <PartnerRings name={partner.name ?? 'Partner'} rings={partnerRings} last={partnerRecent[0] ?? null} onOpen={() => go('wir')} />;
      case 'zuletzt':
        return (
          <div className="card">
            <div className="card-title">Zuletzt</div>
            {!recent && <p className="muted">Lädt …</p>}
            {recent?.length === 0 && <p className="muted small">Noch nichts eingetragen. Tippe unten rechts auf „+“ und wähle „Aktivität“.</p>}
            {recent && recent.length > 0 && (
              <ul className="plain">
                {recent.map((a) => (
                  <li key={a.id}>
                    <span>{a.type}</span>
                    <span className="muted">{formatDay(a.activity_date)} · {a.duration_min}&nbsp;min</span>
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
            <div className="card-head">
              <div className="card-title">Deine Ziele</div>
              {canCustomize && <button className="btn-link" onClick={() => setGoalsOpen(true)}>Tagesziele</button>}
            </div>
            {goalsMissing ? (
              <button className="btn secondary" onClick={() => (onSetup ? onSetup('profil') : onNavigate('profil'))}>Ziele festlegen</button>
            ) : (
              <dl className="kv">
                <dt>Ziel</dt>
                <dd>{profile.goal ? GOAL_LABELS[profile.goal] : '–'}</dd>
                <dt>Zielgewicht</dt>
                <dd>{profile.target_weight ? `${formatNumber(profile.target_weight)}\u00a0kg` : '–'}</dd>
                <dt>Kalorien</dt>
                <dd>{profile.calorie_goal ? `${formatNumber(profile.calorie_goal)}\u00a0kcal` : '–'}</dd>
                <dt>Eiweiß</dt>
                <dd>{profile.protein_goal ? `${formatNumber(profile.protein_goal)}\u00a0g` : '–'}</dd>
              </dl>
            )}
          </div>
        );
    }
  }


  // ---------- Anordnung: Offenes zuerst, Erledigtes kompakt ----------
  const ringOf = (id: RingId) => allRings.find((r) => r.id === id);
  const WIDGET_RINGS: Partial<Record<WidgetId, RingId[]>> = {
    wasser: ['wasser'],
    gewohnheiten: ['gewohnheiten'],
    checkin: ['checkin'],
    supplements: ['supplements'],
    schritte: ['bewegung'],
    routinen: ['routine_morgen', 'routine_abend'],
    workout: ['training'],
  };
  // Was einmal als offene Karte zu sehen war, bleibt bis zum nächsten Öffnen eine
  // Karte (kein Wegspringen direkt nach dem Abhaken)
  const seenOpen = useRef(new Set<WidgetId>());
  function widgetState(id: WidgetId): WidgetState {
    const s = rawState(id);
    return s === 'erledigt' && seenOpen.current.has(id) ? 'offen' : s;
  }
  function rawState(id: WidgetId): WidgetState {
    if (!ACTION_WIDGETS.includes(id)) return 'info';
    if (id === 'workout' && active) return 'offen'; // laufendes Workout immer zeigen
    const rs = (WIDGET_RINGS[id] ?? []).map(ringOf).filter((r): r is Ring => !!r);
    if (!rs.length) return id === 'workout' && src?.workoutDays.has(day0) ? 'erledigt' : 'offen';
    if (rs.some((r) => r.status === 'einrichten')) return 'info';
    return rs.every((r) => r.status === 'geschlossen' || r.status === 'uebererfuellt' || r.status === 'nicht_geplant') ? 'erledigt' : 'offen';
  }
  function doneText(id: WidgetId): string {
    const rs = (WIDGET_RINGS[id] ?? []).map(ringOf).filter((r): r is Ring => !!r);
    if (id === 'workout') return src?.workoutDays.has(day0) ? 'erledigt' : 'heute frei';
    return rs.map((r) => r.text).join(' · ');
  }
  const nodes = new Map<WidgetId, ReactNode>();
  for (const l of layout) {
    if (!l.visible) continue;
    const node = render(l.id);
    if (node) nodes.set(l.id, node);
  }
  const arrangement = arrangeToday([...nodes.keys()], widgetState, expanded);
  if (dayR) for (const id of [...arrangement.cards, ...(showMore ? arrangement.more : [])]) if (rawState(id) === 'offen') seenOpen.current.add(id);
  const card = (id: WidgetId) => (
    <div key={id} id={`widget-${id}`} className="widget">
      {nodes.get(id)}
    </div>
  );

  // Höchstens ein Hinweis auf einmal: offene Tagesziele vor den Einführungs-Tipps
  const promptCard: ReactNode = askGoals ? (
    <section className="card stack goals-card" aria-label="Tagesziele festlegen">
      <div className="card-title">Lege deine Tagesziele fest</div>
      <p className="muted small">
        {missingGoals.length === 4 ? 'Bisher rechnet FitDuo mit Startwerten.' : `${4 - missingGoals.length} von 4 Zielen hast du festgelegt, für den Rest gelten Startwerte.`} Schau dir die Vorschläge an und entscheide selbst.
      </p>
      <div className="action-row">
        <button className="btn small" onClick={() => setGoalsOpen(true)}>Vorschläge ansehen</button>
        <button className="btn-link" onClick={() => updateProfile({ dashboard_layout: withPrefs(profile.dashboard_layout, { goalsLater: true }) }).then((err) => showToast(err ?? 'Okay. Du findest die Tagesziele unter Profil → Ziele.'))}>Später</button>
      </div>
    </section>
  ) : (
    <Hint id={hintSeen('schnell') ? 'ringe' : 'schnell'} key={hintSeen('schnell') ? 'ringe' : 'schnell'} />
  );

  return (
    <>
      <RingsHero
        userId={userId}
        today={day0}
        dateText={today}
        greeting={`Hallo${profile.name ? `, ${profile.name}` : ''}!`}
        status={heroStatus}
        error={heroError}
        onRetry={() => {
          health.reload();
          rings.reload();
        }}
        big={dayR?.big ?? []}
        chips={dayR?.chips ?? []}
        streak={streak?.current ?? 0}
        actions={
          <section className="today-actions" aria-label="Häufige Aktionen">
            {topActions.map((a) => (
              <button
                key={a.id}
                className="today-action"
                onClick={() => {
                  recordUse(a.id);
                  onAction(a.id);
                }}
              >
                <span className="today-action-emoji" aria-hidden="true"><Glyph e={a.emoji} /></span>
                <span>{a.id === 'wasser' ? `+${glass}\u00a0ml` : a.label}{a.id === 'wasser' && <span className="sr-only"> Wasser eintragen</span>}</span>
              </button>
            ))}
          </section>
        }
        onOpen={openDetail}
        onQuick={(r) => setQuick(r.id)}
      />

      {!solo && nudges.map((n) => (
        <div className="card nudge" key={n.id}>
          <div>
            <div className="card-title">{partner?.name ?? 'Dein Partner'} hat dich angestupst</div>
            <div>{n.message}</div>
            <div className="muted small">{relativeTime(n.created_at)}</div>
          </div>
          <button className="btn small secondary" onClick={() => markRead(n.id)}>OK</button>
        </div>
      ))}

      {healthReady && health.error && <p className="error small" role="alert">{health.error}</p>}

      <div className="today-head">
        <h2>Dein Tag</h2>
        {canCustomize && (
          <button className="btn-link" onClick={() => setEditLayout(true)} aria-label="Dashboard anpassen"><Glyph e="⚙︎" /> Anpassen</button>
        )}
      </div>

      {/* Das Wichtigste zuerst, danach höchstens ein Hinweis, dann der Rest */}
      {arrangement.cards.slice(0, 1).map(card)}
      {promptCard}
      {arrangement.cards.slice(1).map(card)}

      {arrangement.done.length > 0 && (
        <section className="card done-list" aria-label="Heute erledigt">
          <ul className="plain">
            {arrangement.done.map((id) => (
              <li key={id}>
                <button className="done-row" onClick={() => reveal(id)} aria-label={`${widgetInfo(id).title}: erledigt, Details zeigen`}>
                  <span className="done-check" aria-hidden="true">✓</span>
                  <span className="done-title">{widgetInfo(id).title}</span>
                  <span className="muted small num">{doneText(id)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {arrangement.more.length > 0 &&
        (showMore ? (
          arrangement.more.map(card)
        ) : (
          <button className="btn secondary" onClick={() => setShowMore(true)}>
            Mehr anzeigen ({arrangement.more.length})
          </button>
        ))}

      {onSetup && <SetupCard profile={profile} onOpen={onSetup} />}

      {goalsOpen && (
        <Sheet title="Deine Tagesziele" onClose={() => setGoalsOpen(false)}>
          <GoalsForm
            profile={profile}
            onSave={updateProfile}
            onDone={(n) => {
              setGoalsOpen(false);
              showToast(n === 1 ? 'Ziel gespeichert.' : `${n} Ziele gespeichert.`);
            }}
          />
        </Sheet>
      )}

      {editLayout && (
        <DashboardEditor
          layout={layout}
          hero={hero}
          onSave={(l: LayoutItem[], h: RingId[]) => updateProfile({ dashboard_layout: serializeLayout(l, h, profile.dashboard_layout) })}
          solo={solo || !partner}
          onClose={(saved) => {
            setEditLayout(false);
            if (saved) showToast('Deine Karten sind gespeichert.');
          }}
        />
      )}

      {quickRing && healthReady && (
        <RingQuickSheet
          ring={quickRing}
          health={health}
          onClose={() => setQuick(null)}
          onGoal={(id: GoalId, value: number) => updateProfile(goalPatch(profile, { [id]: value }))}
          onActivity={() => {
            setQuick(null);
            setAdding(true);
          }}
          onDetail={() => openDetail(quickRing)}
          onMeal={() => go('rezepte', ['rezepte-bereich', 'woche'])}
          onWorkout={() => go('training', ['training-bereich', 'plaene'])}
          quick={waterQuick}
        />
      )}

      {adding && (
        <QuickActivity
          userId={userId}
          onClose={(saved) => {
            setAdding(false);
            if (saved) {
              showToast('Aktivität gespeichert.');
              load();
              rings.reload();
            }
          }}
        />
      )}
    </>
  );
}
