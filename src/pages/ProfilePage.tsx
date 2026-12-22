import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import StepsImport from '../components/health/StepsImport';
import { HELP, resetHints, type HelpTopic } from '../lib/help';
import { supabase, errorText } from '../lib/supabase';
import { GOAL_LABELS, LEVEL_LABELS, type ActivityType, type FitnessLevel, type Goal, type Profile } from '../lib/types';
import { numToInput, parseDecimal, softHyphen } from '../lib/format';
import NotificationSettings from '../components/NotificationSettings';
import { confirmDialog } from '../components/ConfirmDialog';
import SetupCard from '../components/setup/SetupCard';
import type { SetupStepId } from '../lib/setup';
import GoalsForm from '../components/goals/GoalsForm';
import { GOAL_ORDER, openGoals } from '../lib/goals';
import SharingSummary from '../components/together/SharingSummary';

interface Props {
  profile: Profile;
  email: string;
  onSaved: (p: Profile) => void;
  onSave: (change: Partial<Profile>) => Promise<string | null>;
  /** Gemeinsame Funktionen ausgeblendet? onSolo fehlt ohne Migration 005 */
  solo?: boolean;
  onSolo?: (solo: boolean) => void;
  /** Einrichtung öffnen (nur mit Migration 013) */
  onSetup?: (step?: SetupStepId) => void;
  /** Name der verbundenen Person (null ohne Partner) */
  partnerName?: string | null;
}

export default function ProfilePage({ profile, email, onSaved, onSave, solo, onSolo, onSetup, partnerName }: Props) {
  // Spalten aus Migration 002 vorhanden?
  const extended = 'onboarding_done' in profile;

  const [name, setName] = useState(profile.name ?? '');
  const [goal, setGoal] = useState<Goal | ''>(profile.goal ?? '');
  const [targetWeight, setTargetWeight] = useState(numToInput(profile.target_weight));
  const [targetDate, setTargetDate] = useState(profile.target_date ?? '');
  const [calories, setCalories] = useState(numToInput(profile.calorie_goal));
  const [protein, setProtein] = useState(numToInput(profile.protein_goal));
  // Ab Migration 005 stehen alle Tagesziele (auch Eiweiß) zusammen in einer Karte
  const dayGoals = 'water_goal_ml' in profile;
  const [height, setHeight] = useState(numToInput(profile.height_cm));
  const [level, setLevel] = useState<FitnessLevel | ''>(profile.fitness_level ?? '');
  const [days, setDays] = useState<number | null>(profile.training_days_per_week ?? null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const intOrNull = (s: string) => {
      const n = parseDecimal(s);
      return n === null ? null : Math.round(n);
    };
    const patch: Record<string, unknown> = {
      name: name.trim() || null,
      goal: goal || null,
      target_weight: parseDecimal(targetWeight),
      calorie_goal: intOrNull(calories),
    };
    if (!dayGoals) patch.protein_goal = intOrNull(protein);
    if (extended) {
      Object.assign(patch, {
        target_date: targetDate || null,
        height_cm: parseDecimal(height),
        fitness_level: level || null,
        training_days_per_week: days,
      });
    }
    const { data, error } = await supabase.from('profiles').update(patch).eq('id', profile.id).select().single();
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorText(error) });
    onSaved(data as Profile);
    setMsg({ ok: true, text: 'Gespeichert.' });
  }

  async function restartOnboarding() {
    const { data, error } = await supabase.from('profiles').update({ onboarding_done: false }).eq('id', profile.id).select().single();
    if (error) return setMsg({ ok: false, text: errorText(error) });
    onSaved(data as Profile);
  }

  // Offene Gruppe bleibt für die Sitzung gemerkt (auch nach der Einrichtung);
  // die Glocke öffnet gezielt „Erinnerungen“ über denselben Schlüssel.
  const [group, setGroup] = useState<GroupId | null>(() => {
    try {
      const g = sessionStorage.getItem('profil-gruppe') as GroupId | null;
      return g && GROUPS.includes(g) ? g : null;
    } catch {
      return null;
    }
  });
  const toggle = (g: GroupId) => {
    const next = group === g ? null : g;
    setGroup(next);
    try {
      if (next) sessionStorage.setItem('profil-gruppe', next);
      else sessionStorage.removeItem('profil-gruppe');
    } catch {
      /* egal */
    }
  };
  const [hintsReset, setHintsReset] = useState(false);
  const goalSummary = [goal ? GOAL_LABELS[goal] : null, profile.calorie_goal ? `${profile.calorie_goal}\u00a0kcal` : null, days ? `${days}× Training pro Woche` : null, dayGoals ? `${GOAL_ORDER.length - openGoals(profile).length} von ${GOAL_ORDER.length} Tageszielen` : null]
    .filter(Boolean)
    .join(' · ');
  const feedback = msg && <p className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</p>;

  return (
    <>
      <h1>Profil</h1>

      <Group id="konto" title="Konto" summary={profile.name || email} open={group === 'konto'} onToggle={toggle}>
        <form className="card stack" onSubmit={save}>
          <label>
            Name
            <input value={name} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
          </label>
          {feedback}
          <button className="btn" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
        </form>
        <div className="card stack">
          <div className="muted">Angemeldet als {email}</div>
          <button className="btn secondary" onClick={() => supabase.auth.signOut()}>Abmelden</button>
        </div>
      </Group>

      <Group id="ziele" title="Ziele" summary={goalSummary || 'Noch keine Ziele'} open={group === 'ziele'} onToggle={toggle}>
        {dayGoals && (
          <section className="card stack" aria-label="Tagesziele">
            <div className="card-title">Tagesziele</div>
            <GoalsForm profile={profile} onSave={onSave} />
          </section>
        )}
        <form className="card stack" onSubmit={save}>
          <div>
            <div className="label">Worauf du hinarbeitest</div>
            <div className="segmented">
              {(Object.keys(GOAL_LABELS) as Goal[]).filter((g) => onSetup || g !== 'fitness').map((g) => (
                <button type="button" key={g} aria-pressed={goal === g} className={goal === g ? 'active' : ''} onClick={() => setGoal(g)}>
                  {softHyphen(GOAL_LABELS[g])}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            <label>
              Kalorien (kcal/Tag)
              <input inputMode="numeric" value={calories} onChange={(e) => setCalories(e.target.value)} placeholder="z. B. 2500" />
            </label>
            {!dayGoals && (
              <label>
                Eiweiß (g/Tag)
                <input inputMode="numeric" value={protein} onChange={(e) => setProtein(e.target.value)} placeholder="z. B. 150" />
              </label>
            )}
          </div>
          {extended && (
            <div>
              <div className="label">Trainingstage pro Woche</div>
              <div className="chips">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <button type="button" key={d} aria-pressed={days === d} className={days === d ? 'chip active' : 'chip'} onClick={() => setDays(d)} aria-label={`${d} Trainingstage pro Woche`}>
                    {d}
                  </button>
                ))}
              </div>
            </div>
          )}
          <details className="more-fields">
            <summary>Weitere Angaben: Zielgewicht, Größe, Fitnesslevel</summary>
            <div className="stack">
              <div className="row">
                <label>
                  Zielgewicht (kg)
                  <input inputMode="decimal" value={targetWeight} onChange={(e) => setTargetWeight(e.target.value)} placeholder="z. B. 75" />
                </label>
                {extended && (
                  <label>
                    Zieldatum
                    <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                  </label>
                )}
              </div>
              {extended && (
                <>
                  <label>
                    Größe (cm)
                    <input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
                  </label>
                  <div>
                    <div className="label">Fitnesslevel</div>
                    <div className="segmented">
                      {(Object.keys(LEVEL_LABELS) as FitnessLevel[]).map((l) => (
                        <button type="button" key={l} aria-pressed={level === l} className={level === l ? 'active' : ''} onClick={() => setLevel(l)}>
                          {softHyphen(LEVEL_LABELS[l])}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </details>
          {feedback}
          <button className="btn" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
        </form>
      </Group>

      {onSolo && (
        <Group id="gemeinsam" title="Gemeinsames" summary={solo ? 'Ausgeblendet' : 'Wird angezeigt'} open={group === 'gemeinsam'} onToggle={toggle}>
          <div className="card stack">
            <label className="switch-row">
              <span>
                <span className="switch-title">Gemeinsame Funktionen anzeigen</span>
                <span className="muted small">Tab „Wir“, Rezepte-Matching, Partner-Karte und Anstupser</span>
              </span>
              <input type="checkbox" className="switch" checked={!solo} onChange={(e) => onSolo(!e.target.checked)} />
            </label>
            <p className="muted small">Das blendet nur bei dir etwas aus. Nichts wird gelöscht, und was du schon teilst, bleibt geteilt. Auch die Einkaufsliste bleibt eine gemeinsame Liste.</p>
          </div>
          {partnerName && (
            <div className="card stack">
              <div className="card-title">Was {partnerName} sieht</div>
              <SharingSummary name={partnerName} />
              <p className="muted small">Gewohnheiten gibst du beim Bearbeiten einer Gewohnheit frei, Fotos direkt beim Foto („Nur ich“ oder „Für Partner“).</p>
            </div>
          )}
        </Group>
      )}

      <Group id="erinnerungen" title="Erinnerungen" summary="Mitteilungen und Uhrzeiten" open={group === 'erinnerungen'} onToggle={toggle}>
        <NotificationSettings userId={profile.id} />
      </Group>

      <Group id="verbindungen" title="Verbindungen" summary="Schritte vom iPhone übernehmen" open={group === 'verbindungen'} onToggle={toggle}>
        <div className="card stack">
          <StepsImport userId={profile.id} />
        </div>
      </Group>

      <Group id="einrichtung" title="Einrichtung" summary="Assistent, eigene Aktivitätstypen" open={group === 'einrichtung'} onToggle={toggle}>
        {onSetup && <SetupCard profile={profile} onOpen={onSetup} detailed />}
        {extended && !onSetup && (
          <div className="card stack">
            <button className="btn secondary" onClick={restartOnboarding}>Einrichtung erneut durchlaufen</button>
          </div>
        )}
        {extended && <CustomTypes userId={profile.id} />}
        <p className="muted small">Was auf „Heute“ erscheint, stellst du dort neben „Dein Tag“ über „Anpassen“ ein.</p>
      </Group>

      <Group id="hilfe" title="Hilfe" summary="Begriffe erklärt, Hinweise" open={group === 'hilfe'} onToggle={toggle}>
        <div className="card stack">
          <div className="card-title">Begriffe erklärt</div>
          {(Object.keys(HELP) as HelpTopic[]).map((t) => (
            <details key={t} className="more-fields">
              <summary>{HELP[t].title}</summary>
              <p className="small">{HELP[t].text}</p>
            </details>
          ))}
        </div>
        <div className="card stack">
          <p className="muted small">Die kurzen Hinweise beim ersten Öffnen kannst du jederzeit wieder einblenden.</p>
          <button
            className="btn secondary"
            onClick={() => {
              resetHints();
              setHintsReset(true);
            }}
          >
            Hinweise wieder anzeigen
          </button>
          {hintsReset && <p className="success small" role="status">Erledigt – die Hinweise erscheinen beim nächsten Öffnen der Seiten.</p>}
        </div>
      </Group>
    </>
  );
}

type GroupId = 'konto' | 'ziele' | 'gemeinsam' | 'erinnerungen' | 'verbindungen' | 'einrichtung' | 'hilfe';
const GROUPS: GroupId[] = ['konto', 'ziele', 'gemeinsam', 'erinnerungen', 'verbindungen', 'einrichtung', 'hilfe'];

/** Aufklappbare Gruppe im Profil (immer nur eine offen) */
function Group({ id, title, summary, open, onToggle, children }: { id: GroupId; title: string; summary: string; open: boolean; onToggle: (g: GroupId) => void; children: ReactNode }) {
  return (
    <section className={open ? 'profile-group open' : 'profile-group'}>
      <button id={`gruppe-${id}`} className="group-head" aria-expanded={open} aria-controls={`gruppe-${id}-inhalt`} onClick={() => onToggle(id)}>
        <span className="group-text">
          <span className="group-title">{title}</span>
          <span className="muted small">{summary}</span>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      {open && (
        <div id={`gruppe-${id}-inhalt`} className="group-body stack">
          {children}
        </div>
      )}
    </section>
  );
}

/** Eigene Aktivitätstypen verwalten (anlegen geht auch direkt beim Eintragen) */
function CustomTypes({ userId }: { userId: string }) {
  const [types, setTypes] = useState<ActivityType[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('activity_types')
      .select('*')
      .eq('user_id', userId)
      .order('name')
      .then(({ data, error }) => (error ? setError(errorText(error)) : setTypes(data as ActivityType[])));
  }, [userId]);

  async function remove(t: ActivityType) {
    if (!(await confirmDialog(`Typ „${t.name}“ entfernen? Bereits eingetragene Aktivitäten bleiben erhalten.`, { confirmLabel: 'Entfernen' }))) return;
    const { error } = await supabase.from('activity_types').delete().eq('id', t.id);
    if (error) return setError(errorText(error));
    setTypes((ts) => ts!.filter((x) => x.id !== t.id));
  }

  return (
    <div className="card stack">
      <div className="card-title">Eigene Aktivitätstypen</div>
      {error && <p className="error">{error}</p>}
      {!types && !error && <p className="muted">Lädt …</p>}
      {types?.length === 0 && <p className="muted small">Noch keine. Eigene Typen legst du beim Eintragen einer Aktivität an.</p>}
      {types && types.length > 0 && (
        <ul className="plain">
          {types.map((t) => (
            <li key={t.id}>
              <span>{t.name}</span>
              <button className="btn-link danger-text" onClick={() => remove(t)}>Entfernen</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
