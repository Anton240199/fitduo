import { useState } from 'react';
import type { Profile } from '../lib/types';
import BodySection from '../components/BodySection';
import PhotoSection from '../components/PhotoSection';
import ActivityHistory from '../components/ActivityHistory';
import WorkoutHistory from '../components/WorkoutHistory';
import HabitWeekCard from '../components/HabitWeekCard';
import GlowupSection from '../components/glowup/GlowupSection';
import AuswertungSection from '../components/insights/AuswertungSection';

type Section = 'auswertung' | 'glowup' | 'koerper' | 'fotos' | 'aktivitaeten' | 'kraft';

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'koerper', label: 'Körper' },
  { id: 'fotos', label: 'Fotos' },
  { id: 'glowup', label: '✨ Glow-up' },
  { id: 'auswertung', label: '📊 Auswertung' },
  { id: 'aktivitaeten', label: 'Verlauf' },
  { id: 'kraft', label: 'Kraft' },
];

export default function ProgressPage({ profile, userId }: { profile: Profile; userId: string }) {
  const [section, setSection] = useState<Section>(() => {
    try {
      const s = localStorage.getItem('fortschritt-bereich') as Section | null;
      return s && SECTIONS.some((x) => x.id === s) ? s : 'koerper';
    } catch {
      return 'koerper';
    }
  });

  function choose(s: Section) {
    setSection(s);
    try {
      localStorage.setItem('fortschritt-bereich', s);
    } catch {
      /* egal */
    }
  }

  // Vor Migration 002 gibt es nur den Krafttraining-Verlauf
  const extended = 'onboarding_done' in profile;
  const active: Section = extended ? section : 'kraft';

  return (
    <>
      <h1>Fortschritt</h1>
      {extended && active !== 'glowup' && active !== 'auswertung' && <HabitWeekCard userId={userId} />}
      {extended && (
        <div className="chips scroll-x section-nav" role="tablist" aria-label="Bereiche">
          {SECTIONS.map((s) => (
            <button key={s.id} role="tab" aria-selected={active === s.id} className={`chip${active === s.id ? ' active' : ''}`} onClick={() => choose(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
      )}
      {active === 'koerper' && <BodySection profile={profile} />}
      {active === 'fotos' && <PhotoSection userId={userId} />}
      {active === 'glowup' && <GlowupSection userId={userId} onPhotos={() => choose('fotos')} />}
      {active === 'auswertung' && <AuswertungSection profile={profile} />}
      {active === 'aktivitaeten' && <ActivityHistory userId={userId} />}
      {active === 'kraft' && <WorkoutHistory userId={userId} />}
    </>
  );
}
