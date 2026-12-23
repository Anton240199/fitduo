import { useEffect, useState } from 'react';
import RingGraphic, { type Tone } from './RingGraphic';
import { supabase } from '../../lib/supabase';
import { exerciseMeta, MUSCLE_LABELS, type Muscle } from '../../lib/exerciseCatalog';
import type { PlanExercise } from '../../lib/types';
import { closedCount, isClosed, plannedCount, type NextStep, type Ring, type WeekDay } from '../../lib/rings';
import { WEEKDAYS, formatDateB } from '../../lib/habits';
import { formatDay } from '../../lib/format';
import type { Activity } from '../../lib/types';
import { count, plural } from '../../lib/text';
import { Glyph } from '../Icon';

const TONES: Tone[] = [1, 2, 3, 4];
const DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export function MiniRings({ rings, size = 34 }: { rings: Ring[] | null; size?: number }) {
  // Vier Ringe brauchen schmalere Linien, damit der innerste noch Platz hat
  const four = (rings?.length ?? TONES.length) > 3;
  return (
    <RingGraphic
      rings={rings ? rings.map((r, i) => ({ progress: r.progress, tone: TONES[i] ?? 'chip', muted: r.status === 'nicht_geplant' })) : TONES.map((t) => ({ progress: 0, tone: t, muted: true }))}
      size={size}
      stroke={four ? Math.max(3, Math.round(size / 11)) : Math.max(3, Math.round(size / 9))}
      gap={four ? 1 : 1.5}
    />
  );
}

/** Tagesstreak und Woche als sieben Mini-Ringe (Mo–So) */
export function StreakWeek({ week, streak, longest, capped, today }: { week: WeekDay[]; streak: number; longest: number; capped: boolean; today: string }) {
  const text = streak === 0 ? 'Noch kein Streak' : `${capped ? 'über ' : ''}${streak} ${streak === 1 ? 'Tag' : 'Tage'} in Folge`;
  return (
    <section className="card streak-week" aria-label="Tagesstreak und Woche">
      <div className="card-head">
        <div className="card-title"><span aria-hidden="true"><Glyph e="🔥" /></span> <span className="tnum">{text}</span></div>
        {longest > streak && <span className="muted small tnum">Rekord {longest}</span>}
      </div>
      {streak === 0 && <p className="muted small">Ein Tag zählt, wenn alle geplanten großen Ringe zu sind.</p>}
      <ol className="week-rings plain">
        {week.map((d) => {
          const name = DAY_NAMES[d.weekday - 1];
          const label =
            d.result === 'zukunft'
              ? `${name}: noch nicht`
              : d.result === 'leer'
                ? `${name}: nichts geplant`
                : `${name}: ${closedCount(d.rings)} von ${plannedCount(d.rings)} Ringen geschlossen${d.missed ? ', verpasst' : ''}`;
          return (
            <li key={d.date} className={`week-day${d.date === today ? ' today' : ''}${d.missed ? ' missed' : ''}${d.result === 'geschlossen' ? ' done' : ''}`} aria-label={label}>
              <MiniRings rings={d.result === 'zukunft' ? null : d.rings} />
              <span className="week-name" aria-hidden="true">{WEEKDAYS[d.weekday - 1]}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** "Als Nächstes": das sinnvollste offene Ziel mit Ein-Tap-Aktion */
export function NextUp({ next, allClosed, onAction }: { next: NextStep | null; allClosed: boolean; onAction: (n: NextStep) => void }) {
  if (!next) {
    if (!allClosed) return null;
    return (
      <section className="card next-up done">
        <div className="card-title">Alles geschafft für heute <Glyph e="🎉" /></div>
        <p className="muted small">Alle Ringe sind zu. Morgen geht’s weiter.</p>
      </section>
    );
  }
  return (
    <section className="card next-up" aria-label="Als Nächstes">
      <div className="next-text">
        <span className="eyebrow">Als Nächstes</span>
        <span className="next-title tnum">{next.title}</span>
      </div>
      <button className="btn" onClick={() => onAction(next)}>{next.button}</button>
    </section>
  );
}

export interface PlannedWorkout {
  date: string;
  title: string | null;
  planId?: string | null;
}

interface PlanInfo {
  muscles: string[];
  minutes: number;
  exercises: number;
}

/** Muskeln und geschätzte Dauer eines Plans (nur lesen, nichts speichern) */
function usePlanInfo(planId: string | null | undefined): PlanInfo | null {
  const [info, setInfo] = useState<PlanInfo | null>(null);
  useEffect(() => {
    if (!planId) return setInfo(null);
    let alive = true;
    supabase
      .from('plan_exercises')
      .select('*')
      .eq('plan_id', planId)
      .then(({ data, error }) => {
        if (!alive || error || !data?.length) return;
        const rows = data as PlanExercise[];
        const count = new Map<string, number>();
        let sec = 0;
        for (const r of rows) {
          for (const m of exerciseMeta(r.name)?.primary ?? []) count.set(m, (count.get(m) ?? 0) + r.sets);
          sec += r.sets * (40 + (r.rest_seconds ?? 90));
        }
        const muscles = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => MUSCLE_LABELS[m as Muscle]);
        setInfo({ muscles, minutes: Math.max(10, Math.round(sec / 300) * 5), exercises: rows.length });
      });
    return () => {
      alive = false;
    };
  }, [planId]);
  return info;
}

/** Nächstes geplantes Workout (oder laufendes) mit Start-Button */
export function NextWorkout({ running, planned, doneToday, today, onStart, onPlan }: { running: string | null | false; planned: PlannedWorkout | null; doneToday: boolean; today: string; onStart: () => void; onPlan: () => void }) {
  const info = usePlanInfo(running === false ? planned?.planId : null);
  if (running !== false)
    return (
      <section className="card wo-hero running" aria-label="Workout läuft">
        <span className="eyebrow"><span className="live-dot" aria-hidden="true" /> Läuft gerade</span>
        <div className="wo-hero-title">{running ?? 'Freies Training'}</div>
        <button className="btn" onClick={onStart}>Fortsetzen</button>
      </section>
    );
  if (!planned)
    return (
      <section className="card wo-hero quiet" aria-label="Nächstes Workout">
        <span className="eyebrow">{doneToday ? 'Training erledigt' : 'Nächstes Workout'}</span>
        <div className="wo-hero-sub">Noch kein Training im Kalender geplant.</div>
        <button className="btn secondary" onClick={onPlan}>Planen</button>
      </section>
    );
  const isToday = planned.date === today;
  const when = isToday ? 'Heute geplant' : `Geplant für ${formatDateB(planned.date, { weekday: 'long', day: 'numeric', month: 'short' })}`;
  return (
    <section className={`card wo-hero${isToday ? ' today' : ''}`} aria-label="Nächstes Workout">
      <span className="eyebrow">{when}</span>
      <div className="wo-hero-title">{planned.title ?? 'Training'}</div>
      {info && (
        <>
          {info.muscles.length > 0 && (
            <ul className="wo-hero-tags" aria-label="Muskelgruppen">
              {info.muscles.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
          <div className="wo-hero-meta num">
            <span><Glyph e="⏱️" /> ca. {info.minutes}&nbsp;min</span>
            <span><Glyph e="🏋️" /> {count(info.exercises, 'Übung', 'Übungen')}</span>
          </div>
        </>
      )}
      <button className={isToday ? 'btn' : 'btn secondary'} onClick={onStart}>Workout starten</button>
    </section>
  );
}

/** Partner-Zeile: geschlossene Ringe heute und letzte Aktivität */
export function PartnerRings({ name, rings, last, onOpen }: { name: string; rings: Ring[] | null; last: Activity | null; onOpen: () => void }) {
  const planned = rings ? plannedCount(rings) : 0;
  const closed = rings ? closedCount(rings) : 0;
  return (
    <button className="card partner-rings" onClick={onOpen}>
      {rings && <MiniRings rings={rings} size={44} />}
      <span className="partner-text">
        <span className="card-title"><span aria-hidden="true"><Glyph e="👫" /> </span>{name}</span>
        <span className="muted small tnum">
          {rings ? (planned ? `${closed} von ${planned} ${plural(planned, 'Ring', 'Ringen')} geschlossen` : 'heute nichts geplant') : 'Ringe gerade nicht verfügbar'}
          {rings && planned > 0 && closed === planned && rings.every((r) => isClosed(r.status) || r.status === 'nicht_geplant') ? ' 🎉' : ''}
        </span>
        {last && <span className="muted small">Zuletzt: {last.type} · {formatDay(last.activity_date)}{last.duration_min ? ` · ${last.duration_min}\u00a0min` : ''}</span>}
      </span>
    </button>
  );
}
