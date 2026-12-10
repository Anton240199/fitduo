import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isConfigured, supabase, errorText } from './lib/supabase';
import type { Profile, Tab } from './lib/types';
import TabBar from './components/TabBar';
import AuthPage from './pages/AuthPage';
import TodayPage from './pages/TodayPage';
import TrainingPage from './pages/TrainingPage';
import ProgressPage from './pages/ProgressPage';
import ProfilePage from './pages/ProfilePage';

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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (error) return setError(errorText(error));
      if (data) return setProfile(data as Profile);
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

  return (
    <>
      <main className="page">
        {tab === 'heute' && <TodayPage profile={profile} userId={userId} onNavigate={setTab} />}
        {tab === 'training' && <TrainingPage userId={userId} />}
        {tab === 'fortschritt' && <ProgressPage userId={userId} />}
        {tab === 'profil' && <ProfilePage profile={profile} email={session.user.email ?? ''} onSaved={setProfile} />}
      </main>
      <TabBar active={tab} onChange={setTab} />
    </>
  );
}
