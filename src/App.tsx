import { Fragment, Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import QuickAdd from './components/QuickAdd';
import CompactHeader from './components/CompactHeader';
import { ToastHost, showToast } from './components/Toast';
import { resolvePrefs, withPrefs } from './lib/prefs';
import { actionTab, type QuickActionId } from './lib/quickadd';
import type { Session } from '@supabase/supabase-js';
import { isConfigured, supabase, errorText } from './lib/supabase';
import type { Profile, Tab } from './lib/types';
import TabBar from './components/TabBar';
import Onboarding from './components/Onboarding';
import AuthPage from './pages/AuthPage';
import TodayPage from './pages/TodayPage';
import { parseDeepLink } from './lib/deeplink';
import { ConfirmHost } from './components/ConfirmDialog';
import { setupSupported, type SetupStepId } from './lib/setup';
import { Glyph } from './components/Icon';
const GoalsStart = lazy(() => import('./components/goals/GoalsStart'));
const SetupWizard = lazy(() => import('./components/setup/SetupWizard'));
const NotificationBell = lazy(() => import('./components/NotificationBell'));
// Größere Seiten werden erst nach dem Start geladen (kleineres Start-Bundle).
// Sobald „Heute“ steht, holt die App sie im Hintergrund, damit Tabs sofort da sind.
const loadTraining = () => import('./pages/TrainingPage');
const loadProgress = () => import('./pages/ProgressPage');
const loadPartner = () => import('./pages/PartnerPage');
const loadProfile = () => import('./pages/ProfilePage');
const loadRecipes = () => import('./pages/RecipesPage');
const TrainingPage = lazy(loadTraining);
const ProgressPage = lazy(loadProgress);
const PartnerPage = lazy(loadPartner);
const ProfilePage = lazy(loadProfile);
const RecipesPage = lazy(loadRecipes);
const TABS: Tab[] = ['heute', 'training', 'rezepte', 'fortschritt', 'wir', 'profil'];
const PAGE_TITLES: Record<Tab, string> = { heute: 'Heute', training: 'Training', rezepte: 'Rezepte', fortschritt: 'Fortschritt', wir: 'Wir', profil: 'Profil' };

/** Platzhalter beim Nachladen: Titel sofort, Inhalt als ruhiges Skelett */
function PageFallback({ tab }: { tab: Tab }) {
  return (
    <div className="page-skeleton" aria-busy="true">
      <h1>{PAGE_TITLES[tab]}</h1>
      <span className="skel-block" style={{ height: 52, borderRadius: 16 }} />
      <div className="card stack">
        <span className="skeleton-line" />
        <span className="skeleton-line short" />
      </div>
    </div>
  );
}

/** Übrige Seiten im Leerlauf vorladen (einmal pro App-Start) */
function usePrefetchPages() {
  useEffect(() => {
    const run = () => {
      for (const load of [loadTraining, loadRecipes, loadProgress, loadPartner, loadProfile]) load().catch(() => {});
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 4000 });
    else window.setTimeout(run, 2500);
  }, []);
}

export default function App() {
  return isConfigured ? <Main /> : <SetupHint />;
}

function SetupHint() {
  return (
    <div className="page center">
      <h1>FitDuo</h1>
      <div className="card">
        <p>Supabase ist noch nicht verbunden.</p>
        <p className="muted">
          Lege eine Datei <code>.env</code> an (Vorlage: <code>.env.example</code>) und trage
          <code> VITE_SUPABASE_URL</code> und <code>VITE_SUPABASE_ANON_KEY</code> ein. Danach den
          Dev-Server neu starten.
        </p>
      </div>
    </div>
  );
}

function Main() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      // Beim Abmelden lokal gemerkte Profile entfernen
      if (event === 'SIGNED_OUT') Object.keys(localStorage).filter((k) => k.startsWith('fitduo-profiles-')).forEach((k) => localStorage.removeItem(k));
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (loading) return <div className="page center muted">Lädt …</div>;
  if (!session) return <AuthPage />;
  return <Shell key={session.user.id} session={session} />;
}

function Shell({ session }: { session: Session }) {
  const userId = session.user.id;
  // Aktueller Tab übersteht ein Neuladen (sessionStorage), ein neuer App-Start beginnt mit „Heute“
  const [tab, setTab] = useState<Tab>(() => {
    const saved = sessionStorage.getItem('fitduo-tab');
    return saved && TABS.includes(saved as Tab) ? (saved as Tab) : 'heute';
  });
  useEffect(() => {
    sessionStorage.setItem('fitduo-tab', tab);
  }, [tab]);

  // Scrollposition je Tab merken: Zurück zu einem Tab landet dort, wo man war.
  // Erneutes Antippen des aktiven Tabs (oder ein gezielter Sprung) geht nach oben.
  const scrollPos = useRef<Partial<Record<Tab, number>>>({});
  const restoreTo = useRef<number | null>(null);
  const changeTab = useCallback(
    (next: Tab, opts: { top?: boolean } = {}) => {
      setTab((cur) => {
        scrollPos.current[cur] = window.scrollY;
        restoreTo.current = next === cur || opts.top ? 0 : scrollPos.current[next] ?? 0;
        return next;
      });
    },
    [],
  );
  useLayoutEffect(() => {
    const y = restoreTo.current;
    if (y === null) return;
    restoreTo.current = null;
    // Nachgeladene Seiten sind evtl. noch nicht hoch genug: ein paar Frames nachfassen
    let tries = 0;
    const go = () => {
      window.scrollTo(0, y);
      if (Math.abs(window.scrollY - y) > 2 && tries++ < 20) requestAnimationFrame(go);
    };
    go();
  }, [tab]);

  // Weicher Übergang beim Tab-Wechsel (nicht beim Start, nicht bei „Bewegung reduzieren“)
  const mainRef = useRef<HTMLElement>(null);
  const prevTab = useRef(tab);
  useLayoutEffect(() => {
    if (prevTab.current === tab) return;
    const from = TABS.indexOf(prevTab.current);
    prevTab.current = tab;
    const el = mainRef.current;
    if (!el?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const dx = TABS.indexOf(tab) > from ? 14 : -14;
    el.animate(
      [
        { opacity: 0, transform: `translateX(${dx}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }, [tab]);

  // Schnelleingabe: Aktion merken, Ziel-Tab öffnen; die Seite führt sie einmal aus
  const [intent, setIntent] = useState<QuickActionId | null>(null);
  const clearIntent = useCallback(() => setIntent(null), []);
  const quickAction = useCallback(
    (id: QuickActionId) => {
      setIntent(id);
      changeTab(actionTab(id), { top: true });
    },
    [changeTab],
  );
  const [profile, setProfile] = useState<Profile | null>(null);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Erhöht sich bei Deep Links, damit die Seite den neuen Bereich übernimmt
  const [navKey, setNavKey] = useState(0);
  // Einrichtungsassistent: offen (optional mit Startschritt) oder zu
  const [setup, setSetup] = useState<{ step?: SetupStepId } | null>(null);
  const openSetup = useCallback((step?: SetupStepId) => {
    setSetup({ step });
    window.scrollTo(0, 0);
  }, []);
  // Erster Start ohne Migration 013: statt der kurzen Ziele den bisherigen Ablauf zeigen
  const [oldSetup, setOldSetup] = useState(false);

  /** Profilfelder speichern; liefert den Fehlertext oder null */
  const saveProfile = useCallback(
    async (change: Partial<Profile>): Promise<string | null> => {
      const { data, error } = await supabase.from('profiles').update(change).eq('id', userId).select().single();
      if (error) return errorText(error);
      setProfile(data as Profile);
      return null;
    },
    [userId],
  );

  const openLink = useCallback((url: string) => {
    const link = parseDeepLink(url);
    if (!link) return;
    for (const s of [link.section, link.view]) {
      if (!s) continue;
      try {
        localStorage.setItem(s.key, s.value);
      } catch {
        /* privater Modus */
      }
    }
    changeTab(link.tab, { top: true });
    setNavKey((k) => k + 1);
  }, [changeTab]);

  const openNotifySettings = useCallback(() => {
    try {
      sessionStorage.setItem('profil-gruppe', 'erinnerungen');
    } catch {
      /* egal */
    }
    changeTab('profil', { top: true });
    setNavKey((k) => k + 1);
    const start = Date.now();
    const find = () => {
      const el = document.getElementById('benachrichtigungen');
      if (el) el.scrollIntoView({ block: 'start' });
      else if (Date.now() - start < 3000) window.setTimeout(find, 100);
    };
    window.setTimeout(find, 50);
  }, [changeTab]);

  // Push geöffnet: App startet mit ?tab=… oder bekommt eine Nachricht vom Service Worker
  useEffect(() => {
    if (/[?&]tab=/.test(window.location.search)) {
      openLink(window.location.search);
      window.history.replaceState(null, '', window.location.pathname);
    }
    const onMsg = (e: MessageEvent) => e.data?.type === 'fitduo-navigate' && openLink(String(e.data.url ?? ''));
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, [openLink]);

  // Profile lokal merken: Die App startet sofort (auch offline) und lädt im Hintergrund nach
  const cacheKey = `fitduo-profiles-${userId}`;
  useEffect(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as { me: Profile; partner: Profile | null } | null;
      if (cached?.me?.id === userId) {
        setProfile((p) => p ?? cached.me);
        setPartner((p) => p ?? cached.partner);
      }
    } catch {
      /* defekter Cache: einfach neu laden */
    }
  }, [cacheKey, userId]);
  useEffect(() => {
    if (profile) localStorage.setItem(cacheKey, JSON.stringify({ me: profile, partner }));
  }, [cacheKey, profile, partner]);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      // Alle Profile laden (es gibt nur zwei): meins und das des Partners
      const { data, error } = await supabase.from('profiles').select('*');
      if (!alive) return;
      if (error) return setError(errorText(error));
      setError(null);
      const all = (data ?? []) as Profile[];
      // Unveränderte Profile behalten ihre Identität (kein unnötiges Neuladen der Seiten)
      const same = <T,>(next: T) => (prev: T) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
      setPartner(same(all.find((p) => p.id !== userId) ?? null));
      const mine = all.find((p) => p.id === userId);
      if (mine) return setProfile(same<Profile | null>(mine));
      // Fallback, falls der Trigger kein Profil angelegt hat
      const name = (session.user.user_metadata?.name as string | undefined) ?? null;
      const ins = await supabase.from('profiles').insert({ id: userId, name }).select().single();
      if (ins.error) setError(errorText(ins.error));
      else setProfile(ins.data as Profile);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, attempt]);

  // Verbindung zurück: Profile frisch laden; offline ein Hinweisband zeigen
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      setAttempt((a) => a + 1);
    };
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  usePrefetchPages();

  if (error && !profile) {
    const offline = !navigator.onLine || /fetch|network|netz/i.test(error);
    return (
      <div className="page center">
        <div className="card stack empty-state" role="alert">
          <div className="empty-emoji" aria-hidden="true"><Glyph e={offline ? '📡' : '⚠️'} /></div>
          <div className="card-title">{offline ? 'Keine Internetverbindung' : 'Profil konnte nicht geladen werden'}</div>
          <p className="muted">
            {offline
              ? 'FitDuo braucht eine Verbindung, um eure Daten zu laden. Sobald du wieder online bist, geht es automatisch weiter.'
              : error}
          </p>
          <button className="btn" onClick={() => setAttempt((a) => a + 1)}>Erneut versuchen</button>
          {!offline && (
            <button className="btn-link" onClick={() => supabase.auth.signOut()}>Abmelden</button>
          )}
        </div>
      </div>
    );
  }
  if (!profile) return <div className="page center muted">Lädt …</div>;

  // Ausführliche Einrichtung (Migration 013), auf Wunsch
  const canSetup = setupSupported(profile);
  if (canSetup && setup) {
    return (
      <main className="page setup-page">
        <Suspense fallback={<div className="card stack" aria-busy="true"><span className="skeleton-line" /><span className="skeleton-line short" /></div>}>
          <SetupWizard
            profile={profile}
            partner={partner}
            userId={userId}
            start={setup?.step}
            onProfile={setProfile}
            onClose={(finished) => {
              setSetup(null);
              if (finished) setTab('heute');
              window.scrollTo(0, 0);
            }}
          />
        </Suspense>
        <ConfirmHost />
      </main>
    );
  }

  // Erster Start: ein Bildschirm mit den vier Tageszielen (ohne Migration 005 gibt es
  // die Ziel-Spalten nicht, dann direkt der bisherige Ablauf)
  if (profile.onboarding_done === false) {
    if ('water_goal_ml' in profile && !oldSetup)
      return (
        <main className="page setup-page">
          <Suspense fallback={<div className="card stack" aria-busy="true"><span className="skeleton-line" /><span className="skeleton-line short" /></div>}>
            <GoalsStart profile={profile} onSave={saveProfile} onDetails={() => (canSetup ? openSetup() : setOldSetup(true))} />
          </Suspense>
        </main>
      );
    return (
      <main className="page">
        <Onboarding profile={profile} onDone={setProfile} />
      </main>
    );
  }

  // Gemeinsame Funktionen ein- oder ausblenden (löscht und teilt nichts)
  const prefs = resolvePrefs(profile.dashboard_layout);
  const setSolo = async (solo: boolean) => {
    const err = await saveProfile({ dashboard_layout: withPrefs(profile.dashboard_layout, { solo }) });
    if (err) return showToast(err);
    if (solo && tab === 'wir') changeTab('heute', { top: true });
    showToast(solo ? 'Gemeinsames ist ausgeblendet. Einblenden unter Profil → Gemeinsames.' : 'Gemeinsames ist wieder da.');
  };
  const canSolo = 'dashboard_layout' in profile;

  return (
    <>
      {!online && (
        <div className="offline-banner" role="status">Offline – Änderungen werden erst mit Verbindung gespeichert.</div>
      )}
      <main className="page" ref={mainRef}>
        {tab !== 'profil' && (
          <button
            className="profile-btn"
            onClick={() => changeTab('profil', { top: true })}
            aria-label="Profil öffnen"
          >
            {(profile.name?.trim()[0] ?? '•').toUpperCase()}
          </button>
        )}
        <Suspense fallback={null}>
          <NotificationBell onOpen={openLink} onSettings={openNotifySettings} shifted={tab !== 'profil'} />
        </Suspense>
        <Fragment key={navKey}>
        {tab === 'heute' && (
          <TodayPage
            profile={profile}
            partner={partner}
            userId={userId}
            onNavigate={(t) => changeTab(t, { top: true })}
            onProfile={setProfile}
            onSetup={canSetup ? openSetup : undefined}
            solo={prefs.solo}
            onAction={quickAction}
            intent={intent}
            onIntentDone={clearIntent}
          />
        )}
        <Suspense fallback={<PageFallback tab={tab} />}>
        {tab === 'training' && <TrainingPage userId={userId} profile={profile} onSave={saveProfile} intent={intent} onIntentDone={clearIntent} />}
        {tab === 'rezepte' && <RecipesPage profile={profile} partner={partner} solo={prefs.solo} userId={userId} intent={intent} onIntentDone={clearIntent} />}
        {tab === 'fortschritt' && <ProgressPage profile={profile} userId={userId} onAction={quickAction} onToday={() => changeTab('heute', { top: true })} intent={intent} onIntentDone={clearIntent} />}
        {tab === 'wir' && <PartnerPage profile={profile} partner={partner} userId={userId} solo={prefs.solo} onSolo={canSolo ? setSolo : undefined} />}
        {tab === 'profil' && (
          <ProfilePage profile={profile} email={session.user.email ?? ''} onSaved={setProfile} onSave={saveProfile} solo={prefs.solo} onSolo={canSolo ? setSolo : undefined} onSetup={canSetup ? openSetup : undefined} partnerName={partner && !prefs.solo ? partner.name || 'dein Partner' : null} />
        )}
        </Suspense>
        </Fragment>
      </main>
      <CompactHeader />
      {tab !== 'profil' && <QuickAdd onAction={quickAction} />}
      <TabBar active={tab} onChange={changeTab} solo={prefs.solo} />
      <ToastHost />
      {/* Zuletzt im DOM: Rückfragen liegen über offenen Sheets */}
      <ConfirmHost />
    </>
  );
}
