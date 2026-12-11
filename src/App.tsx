import { Fragment, Suspense, lazy, useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isConfigured, supabase, errorText } from './lib/supabase';
import type { Profile, Tab } from './lib/types';
import TabBar from './components/TabBar';
import Onboarding from './components/Onboarding';
import AuthPage from './pages/AuthPage';
import TodayPage from './pages/TodayPage';
import { parseDeepLink } from './lib/deeplink';
const NotificationBell = lazy(() => import('./components/NotificationBell'));
// Größere Seiten werden erst beim ersten Öffnen geladen (kleineres Start-Bundle)
const TrainingPage = lazy(() => import('./pages/TrainingPage'));
const ProgressPage = lazy(() => import('./pages/ProgressPage'));
const PartnerPage = lazy(() => import('./pages/PartnerPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const RecipesPage = lazy(() => import('./pages/RecipesPage'));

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
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (loading) return <div className="page center muted">Lädt …</div>;
  if (!session) return <AuthPage />;
  return <Shell key={session.user.id} session={session} />;
}

function Shell({ session }: { session: Session }) {
  const userId = session.user.id;
  const [tab, setTab] = useState<Tab>('heute');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Erhöht sich bei Deep Links, damit die Seite den neuen Bereich übernimmt
  const [navKey, setNavKey] = useState(0);

  const openLink = useCallback((url: string) => {
    const link = parseDeepLink(url);
    if (!link) return;
    if (link.section) {
      try {
        localStorage.setItem(link.section.key, link.section.value);
      } catch {
        /* privater Modus */
      }
    }
    setTab(link.tab);
    setNavKey((k) => k + 1);
    window.scrollTo(0, 0);
  }, []);

  const openNotifySettings = useCallback(() => {
    setTab('profil');
    const start = Date.now();
    const find = () => {
      const el = document.getElementById('benachrichtigungen');
      if (el) el.scrollIntoView({ block: 'start' });
      else if (Date.now() - start < 3000) window.setTimeout(find, 100);
    };
    window.setTimeout(find, 50);
  }, []);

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

  useEffect(() => {
    (async () => {
      // Alle Profile laden (es gibt nur zwei): meins und das des Partners
      const { data, error } = await supabase.from('profiles').select('*');
      if (error) return setError(errorText(error));
      const all = (data ?? []) as Profile[];
      setPartner(all.find((p) => p.id !== userId) ?? null);
      const mine = all.find((p) => p.id === userId);
      if (mine) return setProfile(mine);
      // Fallback, falls der Trigger kein Profil angelegt hat
      const name = (session.user.user_metadata?.name as string | undefined) ?? null;
      const ins = await supabase.from('profiles').insert({ id: userId, name }).select().single();
      if (ins.error) setError(errorText(ins.error));
      else setProfile(ins.data as Profile);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  if (error) {
    return (
      <div className="page center">
        <div className="card">
          <p>Fehler beim Laden des Profils:</p>
          <p className="error">{error}</p>
          <p className="muted">Wurde supabase/schema.sql im SQL Editor ausgeführt?</p>
          <button className="btn secondary" onClick={() => supabase.auth.signOut()}>Abmelden</button>
        </div>
      </div>
    );
  }
  if (!profile) return <div className="page center muted">Lädt …</div>;

  // Nur zeigen, wenn die Spalte existiert (Migration 002) und noch nicht erledigt
  if (profile.onboarding_done === false) {
    return (
      <main className="page">
        <Onboarding profile={profile} onDone={setProfile} />
      </main>
    );
  }

  return (
    <>
      <main className="page">
        {tab !== 'profil' && (
          <button
            className="profile-btn"
            onClick={() => {
              setTab('profil');
              window.scrollTo(0, 0);
            }}
            aria-label="Profil öffnen"
          >
            {(profile.name?.trim()[0] ?? '•').toUpperCase()}
          </button>
        )}
        <Suspense fallback={null}>
          <NotificationBell onOpen={openLink} onSettings={openNotifySettings} shifted={tab !== 'profil'} />
        </Suspense>
        <Fragment key={navKey}>
        {tab === 'heute' && <TodayPage profile={profile} partner={partner} userId={userId} onNavigate={setTab} onProfile={setProfile} />}
        <Suspense fallback={<div className="card stack" aria-busy="true"><span className="skeleton-line" /><span className="skeleton-line short" /></div>}>
        {tab === 'training' && <TrainingPage userId={userId} profile={profile} />}
        {tab === 'rezepte' && <RecipesPage profile={profile} partner={partner} userId={userId} />}
        {tab === 'fortschritt' && <ProgressPage profile={profile} userId={userId} />}
        {tab === 'wir' && <PartnerPage profile={profile} partner={partner} userId={userId} />}
        {tab === 'profil' && (
          <ProfilePage profile={profile} email={session.user.email ?? ''} onSaved={setProfile} />
        )}
        </Suspense>
        </Fragment>
      </main>
      <TabBar active={tab} onChange={setTab} />
    </>
  );
}
