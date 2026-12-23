import { useEffect } from 'react';
import type { Profile } from '../lib/types';
import BodySection from '../components/BodySection';
import PhotoSection from '../components/PhotoSection';
import ActivityHistory from '../components/ActivityHistory';
import WorkoutHistory from '../components/WorkoutHistory';
import HabitWeekCard from '../components/HabitWeekCard';
import GlowupSection from '../components/glowup/GlowupSection';
import AuswertungSection from '../components/insights/AuswertungSection';
import RecordsCard from '../components/insights/RecordsCard';
import AchievementsCard from '../components/insights/AchievementsCard';
import SectionTabs, { useSection, useView } from '../components/SectionTabs';
import { VIEW_KEYS } from '../lib/deeplink';
import Hint from '../components/Hint';
import type { QuickActionId } from '../lib/quickadd';

type Section = 'koerper' | 'auswertung' | 'glowup' | 'verlauf';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'koerper', label: 'Körper' },
  { id: 'auswertung', label: 'Auswertung' },
  { id: 'glowup', label: 'Glow-up' },
  { id: 'verlauf', label: 'Verlauf' },
];
const BODY_VIEWS = ['werte', 'fotos'] as const;
const HISTORY_VIEWS = ['alle', 'kraft'] as const;

interface Props {
  profile: Profile;
  userId: string;
  /** Nächster Schritt aus einem leeren Bereich (gleicher Weg wie die Schnelleingabe) */
  onAction: (id: QuickActionId) => void;
  /** Zum Tab „Heute“ */
  onToday: () => void;
  /** Schnelleingabe: Gewicht oder Foto */
  intent?: QuickActionId | null;
  onIntentDone?: () => void;
}

export default function ProgressPage({ profile, userId, onAction, onToday, intent, onIntentDone }: Props) {
  const [section, choose] = useSection<Section>('fortschritt', 'koerper');
  const [bodyView, setBodyView] = useView(VIEW_KEYS.koerper, BODY_VIEWS, 'werte');
  const [historyView, setHistoryView] = useView(VIEW_KEYS.verlauf, HISTORY_VIEWS, 'alle');

  // Schnelleingabe „Gewicht“/„Foto“: direkt in die passende Ansicht
  useEffect(() => {
    if (intent !== 'gewicht' && intent !== 'foto') return;
    choose('koerper');
    setBodyView(intent === 'foto' ? 'fotos' : 'werte');
    if (intent === 'foto') onIntentDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  // Vor Migration 002 gibt es nur den Krafttraining-Verlauf
  const extended = 'onboarding_done' in profile;
  if (!extended) {
    return (
      <>
        <h1>Fortschritt</h1>
        <WorkoutHistory userId={userId} onTraining={() => onAction('workout')} />
      </>
    );
  }

  return (
    <>
      <h1>Fortschritt</h1>
      <SectionTabs items={SECTIONS} active={section} onChange={choose} label="Bereiche im Fortschritt" />
      <Hint id="bereiche" />

      {section === 'koerper' && (
        <>
          <SectionTabs
            variant="sub"
            label="Ansicht"
            items={[
              { id: 'werte', label: 'Gewicht & Maße' },
              { id: 'fotos', label: 'Fotos' },
            ]}
            active={bodyView}
            onChange={setBodyView}
          />
          {bodyView === 'werte' ? (
            <BodySection profile={profile} focusWeight={intent === 'gewicht'} onFocused={onIntentDone} />
          ) : (
            <PhotoSection userId={userId} />
          )}
        </>
      )}
      {section === 'auswertung' && (
        <>
          <AchievementsCard userId={userId} />
          <RecordsCard userId={userId} />
          <AuswertungSection profile={profile} onToday={onToday} />
          <HabitWeekCard userId={userId} />
        </>
      )}
      {section === 'glowup' && (
        <GlowupSection
          userId={userId}
          onPhotos={() => {
            choose('koerper');
            setBodyView('fotos');
          }}
        />
      )}
      {section === 'verlauf' && (
        <>
          <SectionTabs
            variant="sub"
            label="Ansicht"
            items={[
              { id: 'alle', label: 'Alle Aktivitäten' },
              { id: 'kraft', label: 'Krafttraining' },
            ]}
            active={historyView}
            onChange={setHistoryView}
          />
          {historyView === 'alle' ? <ActivityHistory userId={userId} onAdd={() => onAction('aktivitaet')} /> : <WorkoutHistory userId={userId} onTraining={() => onAction('workout')} />}
        </>
      )}
    </>
  );
}
