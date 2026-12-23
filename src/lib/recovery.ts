// Erholung je Muskelgruppe – eine grobe Schätzung aus dem eigenen Trainingsverlauf,
// keine medizinische Aussage. Grundlage: Abstand zum letzten Training und dessen Umfang.
import { MUSCLES, exerciseMeta, type CustomExerciseMeta, type Muscle } from './exerciseCatalog';
import { isWorking, type WorkoutLike } from './strength';

export type RecoveryStatus = 'frisch' | 'laeuft' | 'bereit';

export const RECOVERY_TEXT: Record<RecoveryStatus, string> = {
  frisch: 'Kürzlich trainiert',
  laeuft: 'Regeneration läuft',
  bereit: 'Wieder trainierbar',
};

export interface MuscleDetail {
  muscle: Muscle;
  status: RecoveryStatus;
  /** Zeitpunkt des letzten Trainings (ISO) oder null */
  last: string | null;
  /** Stunden bis „wieder trainierbar“ (0, wenn bereit) */
  hoursLeft: number;
  /** Sätze beim letzten Training (Haupt 1, Neben ½) */
  lastSets: number;
  /** Einheiten und Sätze in den letzten 28 Tagen */
  sessions28: number;
  sets28: number;
  /** kg × Wdh. der Sätze, in denen der Muskel Hauptmuskel war (28 Tage) */
  tonnage28: number;
  /** Übungen der letzten 28 Tage, häufigste zuerst */
  exercises: string[];
  /** Sätze der letzten 14 Tage gegenüber den 14 Tagen davor */
  trend: { now: number; before: number };
}

const DAY = 86400000;

/** Erholungszeit nach Umfang: wenig 24 h, mittel 48 h, viel 72 h */
export function recoveryHours(sets: number): number {
  if (sets >= 6) return 72;
  if (sets >= 3) return 48;
  return 24;
}

export function statusFor(hoursSince: number | null, sets: number): { status: RecoveryStatus; hoursLeft: number } {
  if (hoursSince === null) return { status: 'bereit', hoursLeft: 0 };
  const need = recoveryHours(sets);
  if (hoursSince >= need) return { status: 'bereit', hoursLeft: 0 };
  return { status: hoursSince < 24 ? 'frisch' : 'laeuft', hoursLeft: Math.ceil(need - hoursSince) };
}

/** Details für alle Muskelgruppen aus abgeschlossenen Workouts */
export function muscleDetails(workouts: WorkoutLike[], custom: CustomExerciseMeta[] = [], now = Date.now()): Record<Muscle, MuscleDetail> {
  const meta = new Map<string, ReturnType<typeof exerciseMeta>>();
  const metaOf = (n: string) => {
    if (!meta.has(n)) meta.set(n, exerciseMeta(n, custom));
    return meta.get(n) ?? null;
  };
  const out = {} as Record<Muscle, MuscleDetail>;
  for (const m of MUSCLES) {
    out[m] = { muscle: m, status: 'bereit', last: null, hoursLeft: 0, lastSets: 0, sessions28: 0, sets28: 0, tonnage28: 0, exercises: [], trend: { now: 0, before: 0 } };
  }
  const exCount = new Map<Muscle, Map<string, number>>();
  const done = workouts.filter((w) => w.finished_at).sort((a, b) => (a.finished_at! < b.finished_at! ? 1 : -1));
  for (const w of done) {
    const t = new Date(w.finished_at!).getTime();
    const age = now - t;
    const perMuscle = new Map<Muscle, number>();
    for (const s of w.sets ?? []) {
      if (!isWorking(s)) continue;
      const mm = metaOf(s.exercise_name);
      if (!mm) continue;
      const add = (m: Muscle, v: number, primary: boolean) => {
        perMuscle.set(m, (perMuscle.get(m) ?? 0) + v);
        if (age <= 28 * DAY) {
          out[m].sets28 += v;
          if (primary) out[m].tonnage28 += (s.weight ?? 0) * s.reps;
          const c = exCount.get(m) ?? new Map<string, number>();
          c.set(s.exercise_name, (c.get(s.exercise_name) ?? 0) + 1);
          exCount.set(m, c);
        }
        if (age <= 14 * DAY) out[m].trend.now += v;
        else if (age <= 28 * DAY) out[m].trend.before += v;
      };
      for (const m of mm.primary) add(m, 1, true);
      for (const m of mm.secondary) add(m, 0.5, false);
    }
    for (const [m, sets] of perMuscle) {
      if (age <= 28 * DAY) out[m].sessions28 += 1;
      if (out[m].last === null) {
        out[m].last = w.finished_at;
        out[m].lastSets = sets;
      }
    }
  }
  for (const m of MUSCLES) {
    const d = out[m];
    const since = d.last ? (now - new Date(d.last).getTime()) / 3600000 : null;
    Object.assign(d, statusFor(since, d.lastSets));
    d.exercises = [...(exCount.get(m) ?? new Map()).entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  }
  return out;
}

/** „vor 2 Tagen“, „heute“, „gestern“ – nach Kalendertagen in Berlin */
export function daysAgoText(iso: string, now = new Date()): string {
  const fmt = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const a = new Date(fmt(new Date(iso))).getTime();
  const b = new Date(fmt(now)).getTime();
  const days = Math.round((b - a) / DAY);
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  return `vor ${days} Tagen`;
}
