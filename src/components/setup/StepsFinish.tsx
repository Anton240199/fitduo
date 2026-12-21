// Schritte 9–12: Dashboard, Erinnerungen, Zusammen, Zusammenfassung
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { supabase, errorText } from '../../lib/supabase';
import { moveWidget, resolveLayout, serializeLayout, toggleWidget, widgetInfo, type LayoutItem } from '../../lib/dashboard';
import { HERO_CHOICES, RING_INFO, resolveHero, type RingId } from '../../lib/rings';
import { addDaysB, berlinToday, mondayOf, WEEKDAYS } from '../../lib/habits';
import { GOAL_LABELS, LEVEL_LABELS } from '../../lib/types';
import { PLACE_LABELS, SETUP_STEPS, fmt, type SetupStepId } from '../../lib/setup';
import RingGraphic from '../rings/RingGraphic';
import { ChipPick, StepError, StepSkeleton, useRegister, type StepProps, type StepResult } from './ui';
import { Glyph } from '../Icon';
const NotificationSettings = lazy(() => import('../NotificationSettings'));

const POSITIONS = ['Außen', 'Zweiter Ring', 'Dritter Ring', 'Innen'];
const PREVIEW = [0.72, 0.48, 0.3, 0.6];

// ---------------------------------------------------------------------
// 9. Dashboard
// ---------------------------------------------------------------------

export function DashboardStep({ profile, updateProfile, register }: StepProps) {
  const [layout, setLayout] = useState<LayoutItem[]>(() => resolveLayout(profile.dashboard_layout));
  const [hero, setHero] = useState<RingId[]>(() => resolveHero(profile.dashboard_layout));

  useRegister(register, async (): Promise<StepResult> => {
    const next = serializeLayout(layout, hero, profile.dashboard_layout);
    const before = serializeLayout(resolveLayout(profile.dashboard_layout), resolveHero(profile.dashboard_layout), profile.dashboard_layout);
    if (JSON.stringify(next) !== JSON.stringify(before) || !profile.dashboard_layout) await updateProfile({ dashboard_layout: next });
    return 'erledigt';
  });

  function pick(pos: number, id: RingId) {
    setHero((h) => {
      const next = [...h];
      const other = next.indexOf(id);
      if (other >= 0) next[other] = next[pos];
      next[pos] = id;
      return next;
    });
  }

  const visible = layout.filter((l) => l.visible);
  return (
    <div className="stack">
      <div className="card setup-preview" aria-label="Vorschau von Heute">
        <div className="setup-preview-rings" aria-hidden="true">
          <RingGraphic size={112} stroke={11} gap={3} rings={hero.map((_, i) => ({ progress: PREVIEW[i], tone: (i + 1) as 1 | 2 | 3 | 4 }))} />
        </div>
        <div className="setup-preview-list">
          <div className="label">Vorschau</div>
          <ol>
            {hero.map((id, i) => (
              <li key={id}>
                <span className={`legend-dot tone-${i + 1}`} aria-hidden="true" /> {RING_INFO[id].label}
              </li>
            ))}
          </ol>
          <p className="muted small">Darunter: {visible.slice(0, 4).map((l) => widgetInfo(l.id).title).join(', ')}{visible.length > 4 ? ` und ${visible.length - 4} weitere` : ''}</p>
        </div>
      </div>

      <div className="card stack">
        <div className="card-title">Die vier großen Ringe</div>
        {POSITIONS.map((label, pos) => (
          <ChipPick
            key={label}
            label={`${label}`}
            options={HERO_CHOICES.map((id) => ({ value: id, label: `${RING_INFO[id].emoji} ${RING_INFO[id].label}` }))}
            selected={[hero[pos]]}
            onToggle={(id) => pick(pos, id)}
          />
        ))}
      </div>

      <div className="card stack">
        <div className="card-title">Darunter auf „Heute“</div>
        <ul className="dash-list">
          {layout.map((item, i) => {
            const w = widgetInfo(item.id);
            return (
              <li key={item.id} className={item.visible ? '' : 'off'}>
                <label className="check-row">
                  <input type="checkbox" checked={item.visible} onChange={() => setLayout((l) => toggleWidget(l, item.id))} />
                  <span>{w.title}</span>
                </label>
                <div className="dash-move">
                  <button type="button" className="icon-btn" disabled={i === 0} onClick={() => setLayout((l) => moveWidget(l, item.id, -1))} aria-label={`${w.title} nach oben`}>↑</button>
                  <button type="button" className="icon-btn" disabled={i === layout.length - 1} onClick={() => setLayout((l) => moveWidget(l, item.id, 1))} aria-label={`${w.title} nach unten`}>↓</button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// 10. Erinnerungen
// ---------------------------------------------------------------------

export function BenachrichtigungenStep({ userId, register }: StepProps) {
  // Die Einstellungen speichern sich beim Ändern selbst (bestehende Komponente)
  useRegister(register, async (): Promise<StepResult> => 'erledigt');
  return (
    <div className="stack">
      <div className="card stack">
        <p className="small">
          Wähle unten, woran FitDuo dich erinnern darf – mit Uhrzeiten, Wochentagen, Ruhezeiten und einem Tageslimit. Dein Gerät fragt erst nach der Erlaubnis für Push-Mitteilungen, wenn du selbst auf „Erinnerungen aktivieren“ tippst.
        </p>
        <p className="muted small">
          <Glyph e="📱" /> Auf dem iPhone gehen Push-Mitteilungen nur, wenn FitDuo über „Teilen → Zum Home-Bildschirm“ installiert ist. Ohne Push siehst du alle Erinnerungen in der Glocke oben rechts – die App bleibt voll nutzbar.
        </p>
      </div>
      <Suspense fallback={<StepSkeleton />}>
        <NotificationSettings userId={userId} pushLabel="Erinnerungen aktivieren" />
      </Suspense>
    </div>
  );
}

// ---------------------------------------------------------------------
// 11. Zusammen
// ---------------------------------------------------------------------

type Offer = 'duell' | 'ziel';

export function PartnerStep({ partner, userId, register }: StepProps) {
  const today = berlinToday();
  const [running, setRunning] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!partner) return setRunning(0);
    setError(null);
    const [c, g] = await Promise.all([
      supabase.from('challenges').select('id', { count: 'exact', head: true }).gte('end_date', today).in('status', ['eingeladen', 'aktiv']),
      supabase.from('shared_goals').select('id', { count: 'exact', head: true }).gte('end_date', today),
    ]);
    if (c.error || g.error) return setError(errorText(c.error ?? g.error));
    setRunning((c.count ?? 0) + (g.count ?? 0));
  }, [partner, today]);
  useEffect(() => {
    load();
  }, [load]);

  useRegister(register, async (): Promise<StepResult> => (partner ? 'erledigt' : 'uebersprungen'));

  async function create(o: Offer) {
    if (!partner) return;
    setBusy(true);
    setError(null);
    const monday = mondayOf(today);
    const { error } =
      o === 'duell'
        ? await supabase.from('challenges').insert({
            user_id: userId,
            opponent: partner.id,
            mode: 'duell',
            metric: 'schritte',
            title: 'Duell: Schrittziel',
            target: null,
            start_date: today,
            end_date: addDaysB(today, 6),
          })
        : await supabase.from('shared_goals').insert({
            user_id: userId,
            title: 'Diese Woche zusammen 6 Trainings',
            source: 'workouts',
            target: 6,
            start_date: monday,
            end_date: addDaysB(monday, 6),
          });
    setBusy(false);
    if (error) return setError(errorText(error));
    setMade(o);
  }

  if (!partner)
    return (
      <div className="card stack">
        <p>Noch ist niemand mit dir verbunden. Sobald sich dein Partner oder deine Partnerin registriert, seht ihr euch gegenseitig unter „Wir“.</p>
        <p className="muted small">Dieser Schritt ist dann jederzeit über Profil → Einrichtung erreichbar.</p>
      </div>
    );

  const name = partner.name ?? 'Dein Partner';
  return (
    <div className="stack">
      <div className="card stack">
        <div className="card-title">Was {name} sieht</div>
        <ul className="setup-visible">
          <li><Glyph e="✅" /> Wie viele deiner Ringe zu sind, Schritte, Wasser und Training</li>
          <li><Glyph e="✅" /> Aktivitäten, Workouts und euren gemeinsamen Kalender</li>
          <li><Glyph e="✅" /> Gewohnheiten, die du ausdrücklich teilst</li>
          <li><Glyph e="🔒" /> Nicht: Gewicht, Körpermaße, Fotos, Check-ins und private Gewohnheiten</li>
        </ul>
      </div>
      {error && <StepError text={error} onRetry={load} />}
      {running === null && !error && <StepSkeleton />}
      {running !== null && (
        <div className="card stack">
          <div className="card-title">Gemeinsam starten (optional)</div>
          {made ? (
            <p className="success">{made === 'duell' ? `✓ Einladung zum Schritte-Duell an ${name} geschickt.` : '✓ Gemeinsames Wochenziel angelegt.'} Ihr findet es unter „Wir“.</p>
          ) : (
            <>
              {running > 0 && <p className="muted small">Ihr habt schon {running === 1 ? 'eine laufende Challenge bzw. ein Ziel' : `${running} laufende Challenges und Ziele`}. Noch eins?</p>}
              <button type="button" className="choice" disabled={busy} onClick={() => create('duell')}>
                <span className="choice-emoji" aria-hidden="true"><Glyph e="👟" /></span>
                <span className="choice-label">Wochen-Duell: Schrittziel</span>
                <span className="choice-hint">7 Tage, wer erreicht öfter sein eigenes Schrittziel? {name} bekommt eine Einladung.</span>
              </button>
              <button type="button" className="choice" disabled={busy} onClick={() => create('ziel')}>
                <span className="choice-emoji" aria-hidden="true"><Glyph e="🤝" /></span>
                <span className="choice-label">Gemeinsames Wochenziel: 6 Trainings</span>
                <span className="choice-hint">Zählt eure Trainings dieser Woche zusammen.</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// 12. Zusammenfassung
// ---------------------------------------------------------------------

interface Counts {
  habits: number;
  supplements: number;
  routines: number;
}

export function SummaryStep({ profile, userId, state, register, goTo, weight }: StepProps) {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    const q = (t: string) => supabase.from(t).select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('archived', false);
    const [h, s, r] = await Promise.all([q('habits'), q('supplements'), q('routines')]);
    const e = h.error ?? s.error ?? r.error;
    if (e) return setError(errorText(e));
    setCounts({ habits: h.count ?? 0, supplements: s.count ?? 0, routines: r.count ?? 0 });
  }, [userId]);
  useEffect(() => {
    load();
  }, [load]);
  useRegister(register, async (): Promise<StepResult> => 'erledigt');

  if (error) return <StepError text={error} onRetry={load} />;
  if (!counts) return <StepSkeleton />;

  const p = profile;
  const hero = resolveHero(p.dashboard_layout);
  const dash = (v: unknown) => (v ? String(v) : '–');
  const rows: { id: SetupStepId; lines: [string, string][] }[] = [
    {
      id: 'profil',
      lines: [
        ['Name', dash(p.name)],
        ['Ziel', dash(p.goal && GOAL_LABELS[p.goal])],
        ['Level', dash(p.fitness_level && LEVEL_LABELS[p.fitness_level])],
        ['Gewicht', dash(weight !== null && fmt.kg(weight))],
        ['Zielgewicht', dash(p.target_weight ? `${fmt.kg(Number(p.target_weight))}${p.target_date ? ` bis ${new Date(p.target_date).toLocaleDateString('de-DE')}` : ''}` : null)],
      ],
    },
    {
      id: 'ernaehrung',
      lines: [
        ['Kalorien', dash(p.calorie_goal && fmt.kcal(p.calorie_goal))],
        ['Eiweiß', dash(p.protein_goal && fmt.g(p.protein_goal))],
        ...(p.carb_goal || p.fat_goal ? ([['KH / Fett', `${p.carb_goal ? fmt.g(p.carb_goal) : '–'} / ${p.fat_goal ? fmt.g(p.fat_goal) : '–'}`]] as [string, string][]) : []),
      ],
    },
    { id: 'wasser', lines: [['Trinkziel', dash(p.water_goal_ml && fmt.ml(p.water_goal_ml))], ['Schnellmengen', dash(p.water_quick?.map(fmt.ml).join(' · '))]] },
    { id: 'schritte', lines: [['Schrittziel', dash(p.steps_goal && fmt.steps(p.steps_goal))]] },
    {
      id: 'training',
      lines: [
        ['Tage', dash(p.training_weekdays?.length ? p.training_weekdays.map((d) => WEEKDAYS[d - 1]).join(', ') : p.training_days_per_week && `${p.training_days_per_week}× pro Woche`)],
        ['Ort', dash(p.training_place && PLACE_LABELS[p.training_place])],
        ['Wdh. / Pause', dash(p.rep_min_default && p.rep_max_default && `${p.rep_min_default}–${p.rep_max_default}${p.rest_seconds_default ? ` · ${fmt.rest(p.rest_seconds_default)}` : ''}`)],
      ],
    },
    { id: 'supplements', lines: [['Supplements', counts.supplements ? String(counts.supplements) : 'keine']] },
    { id: 'gewohnheiten', lines: [['Gewohnheiten', counts.habits ? String(counts.habits) : 'keine']] },
    { id: 'routinen', lines: [['Routinen', counts.routines ? String(counts.routines) : 'keine']] },
    { id: 'dashboard', lines: [['Große Ringe', hero.map((id) => RING_INFO[id].label).join(', ')]] },
  ];
  const statusText = (id: SetupStepId) => {
    const s = state.steps[id];
    return s === 'erledigt' ? '✓' : s === 'uebersprungen' ? 'übersprungen' : 'offen';
  };

  return (
    <div className="stack">
      <p className="muted small">Tippe auf einen Bereich, um ihn zu ändern. Alles lässt sich später unter Profil → Einrichtung anpassen.</p>
      {rows.map((r) => {
        const info = SETUP_STEPS.find((s) => s.id === r.id)!;
        return (
          <button type="button" key={r.id} className="card summary-card" onClick={() => goTo(r.id)}>
            <div className="summary-head">
              <span className="card-title"><span aria-hidden="true"><Glyph e={info.emoji} /></span> {info.title}<span className="sr-only"> ändern</span></span>
              <span className={`summary-status ${state.steps[r.id] ?? 'offen'}`}>{statusText(r.id)}</span>
            </div>
            {r.lines.map(([k, v]) => (
              <span key={k} className="summary-line">
                <span className="muted">{k}</span>
                <span>{v}</span>
              </span>
            ))}
          </button>
        );
      })}
      <div className="summary-mini">
        {(['benachrichtigungen', 'partner'] as SetupStepId[]).map((id) => {
          const info = SETUP_STEPS.find((s) => s.id === id)!;
          return (
            <button type="button" key={id} className="chip" onClick={() => goTo(id)}>
              <Glyph e={info.emoji} /> {info.title} · {statusText(id)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
