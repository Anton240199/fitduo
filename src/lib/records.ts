// Persönliche Rekorde auf einen Blick: Kraft (je Übung), Laufen, Schritte und
// längste Einheit. Reine Logik, getestet in records.test.ts. Rechnet aus den
// vorhandenen Daten, gespeichert wird nur auf dem Gerät, was schon gefeiert wurde.
import { addDaysB, daysBetween } from './habits';
import { berlinDateOf, e1rm, isWorking, type WorkoutLike } from './strength';
import { FASTEST_PACE_MIN_KM, RECORD_DISTANCES, formatDuration, formatKm, formatPace, isRun, runRecords, type RunLike } from './running';
import { WALK_TYPE } from './together';

export type RecordGroup = 'kraft' | 'ausdauer';

export interface RecordItem {
  key: string;
  group: RecordGroup;
  /** Übung oder Art des Rekords */
  title: string;
  value: string;
  detail: string | null;
  /** Tag, an dem der Rekord zuletzt verbessert wurde */
  date: string;
  /** Symbol (wird als Linien-Icon gezeigt) */
  icon: string;
  /** Startwert ohne Vergleich (erstes Mal) – wird nicht gefeiert */
  first: boolean;
}

const fmt = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

/**
 * Je Übung der schwerste Satz (bei gleichem Gewicht: mehr Wiederholungen;
 * ohne Gewicht: meiste Wiederholungen). Das Datum gehört zu genau diesem Satz.
 * Wurde er beim ersten Training der Übung aufgestellt, ist er ein Startwert.
 */
export function strengthRecords(workouts: WorkoutLike[]): RecordItem[] {
  const done = workouts.filter((w) => w.finished_at).sort((a, b) => a.started_at.localeCompare(b.started_at));
  type Best = { weight: number; reps: number; e1rm: number | null; date: string; firstDate: string };
  const best = new Map<string, Best>();
  for (const w of done) {
    const date = berlinDateOf(w.started_at);
    for (const s of w.sets ?? []) {
      if (!isWorking(s)) continue;
      const weight = s.weight === null ? 0 : Number(s.weight);
      const cur = best.get(s.exercise_name) ?? { weight: -1, reps: 0, e1rm: null, date, firstDate: date };
      if (weight > cur.weight || (weight === cur.weight && s.reps > cur.reps)) {
        cur.weight = weight;
        cur.reps = s.reps;
        cur.date = date;
      }
      const est = e1rm(weight || null, s.reps);
      if (est !== null && (cur.e1rm === null || est > cur.e1rm)) cur.e1rm = est;
      best.set(s.exercise_name, cur);
    }
  }

  return [...best.entries()].map(([exercise, b]) => {
    const first = b.date === b.firstDate;
    return {
      key: `kraft:${exercise}`,
      group: 'kraft' as const,
      title: exercise,
      value: b.weight > 0 ? `${fmt(b.weight)}\u00a0kg × ${b.reps}` : `${b.reps}\u00a0Wdh.`,
      detail: b.weight > 0 && b.e1rm !== null && b.reps > 1 ? `geschätztes Maximum ca. ${fmt(b.e1rm)}\u00a0kg` : null,
      date: b.date,
      icon: '🏋️',
      first,
    };
  });
}

export interface EnduranceInput {
  activities: (RunLike & { shared_event_id?: string | null })[];
  /** bester Tag mit Schritten */
  bestSteps: { day: string; steps: number } | null;
  /** Tage mit Schritten (1 = noch nichts zu schlagen) */
  stepDays: number;
}

export function enduranceRecords({ activities, bestSteps, stepDays }: EnduranceInput): RecordItem[] {
  const out: RecordItem[] = [];
  const runs = activities.filter(isRun);
  const rr = runRecords(runs);
  const firstRun = runs.length < 2;
  if (rr.longest)
    out.push({ key: 'lauf:laengster', group: 'ausdauer', title: 'Längster Lauf', value: `${formatKm(rr.longest.km)}\u00a0km`, detail: null, date: rr.longest.date, icon: '🏃', first: firstRun });
  if (rr.fastestPace)
    out.push({
      key: 'lauf:pace',
      group: 'ausdauer',
      title: 'Schnellste Pace',
      value: `${rr.fastestPace.approx ? 'ca. ' : ''}${formatPace(rr.fastestPace.pace)}`,
      detail: `bei Läufen ab ${FASTEST_PACE_MIN_KM}\u00a0km`,
      date: rr.fastestPace.date,
      icon: '⚡',
      first: firstRun,
    });
  for (const d of RECORD_DISTANCES) {
    const r = rr.distances[d.key];
    if (r) out.push({ key: `lauf:${d.key}`, group: 'ausdauer', title: `Schnellste ${d.label}`, value: `${r.approx ? 'ca. ' : ''}${formatDuration(r.sec)}`, detail: null, date: r.date, icon: '⏱️', first: firstRun });
  }
  if (bestSteps && bestSteps.steps > 0)
    out.push({ key: 'schritte', group: 'ausdauer', title: 'Meiste Schritte an einem Tag', value: bestSteps.steps.toLocaleString('de-DE'), detail: null, date: bestSteps.day, icon: '👟', first: stepDays < 2 });
  const longest = activities.reduce<RunLike | null>((b, a) => (Number(a.duration_min) > Number(b?.duration_min ?? 0) ? a : b), null);
  if (longest && longest.duration_min > 0)
    out.push({
      key: 'dauer',
      group: 'ausdauer',
      title: 'Längste Einheit',
      value: formatMinutesShort(longest.duration_min),
      detail: longest.type === WALK_TYPE ? 'Spazieren/Wandern' : longest.type,
      date: longest.activity_date,
      icon: '⏳',
      first: activities.length < 2,
    });
  return out;
}

function formatMinutesShort(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}\u00a0min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}\u00a0h ${r}\u00a0min` : `${h}\u00a0h`;
}

/** „Neu“-Markierung: Rekord in den letzten 7 Tagen verbessert */
export const isFresh = (r: RecordItem, today: string) => r.date >= addDaysB(today, -6) && r.date <= today;

/** Neueste zuerst, bei gleichem Datum Kraft vor Ausdauer */
export const sortRecords = (list: RecordItem[]) =>
  [...list].sort((a, b) => b.date.localeCompare(a.date) || a.group.localeCompare(b.group) || a.title.localeCompare(b.title, 'de'));

/**
 * Welche Rekorde sind neu seit dem letzten Besuch und sollen gefeiert werden?
 * `seen`: Schlüssel+Datum, die schon gezeigt wurden. Beim allerersten Öffnen
 * (seen = null) nur Rekorde der letzten 3 Tage, damit nicht alles auf einmal kommt.
 */
export function toCelebrate(list: RecordItem[], seen: Set<string> | null, today: string): RecordItem[] {
  return list.filter((r) => {
    if (daysBetween(r.date, today) > (seen ? 13 : 2) || r.date > today) return false;
    if (r.first) return false;
    return !seen?.has(seenKey(r));
  });
}

export const seenKey = (r: RecordItem) => `${r.key}@${r.date}:${r.value}`;
