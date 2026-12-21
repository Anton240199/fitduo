// Karte „Einrichtung abschließen“ (Startseite) bzw. Übersicht aller Schritte (Profil)
import type { Profile } from '../../lib/types';
import { SETUP_STEPS, parseSetupState, setupProgress, type SetupStepId, type StepStatus } from '../../lib/setup';
import { Glyph } from '../Icon';

const STATUS_TEXT: Record<StepStatus | 'offen', string> = {
  erledigt: 'erledigt',
  uebersprungen: 'übersprungen',
  unvollstaendig: 'unvollständig',
  offen: 'offen',
};

export default function SetupCard({ profile, onOpen, detailed }: { profile: Profile; onOpen: (step?: SetupStepId) => void; detailed?: boolean }) {
  const state = parseSetupState(profile.setup_state);
  const p = setupProgress(state);
  if (!detailed && p.complete) return null;
  const next = p.next ? SETUP_STEPS.find((s) => s.id === p.next) : null;
  const pct = Math.round((p.handled / p.total) * 100);

  const bar = (
    <div className="setup-bar" role="progressbar" aria-label="Einrichtung" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.handled} aria-valuetext={`${p.handled} von ${p.total} erledigt`}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );

  if (!detailed)
    return (
      <section className="card setup-card setup-mini" aria-labelledby="setup-card-title">
        <div className="setup-mini-text">
          <div className="setup-mini-title" id="setup-card-title">Einrichtung abschließen ({p.handled} von {p.total} erledigt)</div>
          {next && <div className="muted small">Als Nächstes: <Glyph e={next.emoji} /> {next.title}{state.steps[next.id] === 'unvollstaendig' ? ' – da fehlt noch etwas' : ''}</div>}
        </div>
        <button className="btn small secondary" onClick={() => onOpen()}>Weiter einrichten</button>
      </section>
    );

  return (
    <section className="card stack setup-card" id="einrichtung" aria-labelledby="setup-card-title">
      <div className="card-title" id="setup-card-title"><Glyph e="⚙︎" /> Einrichtung</div>
      <p className="muted small">
        {p.complete
          ? p.done === p.total
            ? 'Alles eingerichtet. Du kannst jeden Schritt jederzeit erneut öffnen.'
            : `${p.done} von ${p.total} Schritten eingerichtet, der Rest bewusst übersprungen. Jeder Schritt lässt sich jederzeit öffnen.`
          :`${p.handled} von ${p.total} Schritten erledigt. In 3–5 Minuten sind Ziele, Tracker und Erinnerungen passend eingestellt.`}
      </p>
      {bar}
      <button className="btn" onClick={() => onOpen(p.complete ? 'profil' : undefined)}>
        {p.handled === 0 ? 'Einrichtung starten' : p.complete ? 'Einrichtung erneut durchgehen' : 'Einrichtung fortsetzen'}
      </button>
      <ul className="setup-steps-list">
        {SETUP_STEPS.filter((s) => s.id !== 'zusammenfassung').map((s) => {
          const st = state.steps[s.id] ?? 'offen';
          return (
            <li key={s.id}>
              <button type="button" onClick={() => onOpen(s.id)}>
                <span aria-hidden="true"><Glyph e={s.emoji} /></span>
                <span className="setup-steps-name">{s.title}</span>
                <span className={`summary-status ${st}`}>{STATUS_TEXT[st]}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
