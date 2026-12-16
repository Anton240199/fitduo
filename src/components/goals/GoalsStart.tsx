// Erster Start: ein einziger Bildschirm mit den vier Tageszielen. Überspringen
// speichert kein Ziel; die ausführliche Einrichtung bleibt freiwillig.
import { useState } from 'react';
import type { Profile } from '../../lib/types';
import GoalsForm from './GoalsForm';

interface Props {
  profile: Profile;
  onSave: (patch: Partial<Profile>) => Promise<string | null>;
  onDetails: () => void;
}

export default function GoalsStart({ profile, onSave, onDetails }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function skip() {
    setBusy(true);
    const err = await onSave({ onboarding_done: true });
    if (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <div className="stack goals-start">
      <div className="card-head">
        <p className="muted small">Willkommen{profile.name ? `, ${profile.name}` : ''}!</p>
        <button type="button" className="btn-link" disabled={busy} onClick={skip}>Überspringen</button>
      </div>
      <h1>Was nimmst du dir pro Tag vor?</h1>
      <p className="muted">Übernimm die Vorschläge, passe sie an oder lass weg, was dir nicht wichtig ist. Es zählt nur, was du bestätigst.</p>
      <div className="card">
        <GoalsForm profile={profile} onSave={(patch) => onSave({ ...patch, onboarding_done: true })} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="btn-link center-link" disabled={busy} onClick={onDetails}>Lieber ausführlich einrichten (3–5 Minuten)</button>
    </div>
  );
}
