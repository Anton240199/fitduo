// Erfolge, XP und Level – vollständig aus dem eigenen Verlauf berechnet (keine
// zusätzliche Tabelle, nichts erfunden). Ruhetage brechen keine Serie: gezählt
// werden Wochen mit genug Einheiten, nicht lückenlose Tage.
import { mondayOf, addDaysB } from './habits';
import { addToBests, bestsOf, isWorking, newPRs, type Bests, type WorkoutLike } from './strength';

export interface RunEntry {
  date: string; // YYYY-MM-DD
  km: number;
}

export interface Achievement {
  id: string;
  title: string;
  text: string;
  goal: number;
  current: number;
  done: boolean;
  /** Tag, an dem das Ziel erreicht wurde */
  date: string | null;
}

export interface XpLine {
  label: string;
  count: number;
  xp: number;
}

export interface Progress {
  xp: number;
  level: number;
  /** XP am Anfang dieses und des nächsten Levels */
  levelStart: number;
  nextLevel: number;
  lines: XpLine[];
  achievements: Achievement[];
  /** Wochen in Folge (bis zur aktuellen bzw. letzten Woche) mit mindestens 2 Einheiten */
  weekStreak: number;
}

export const XP = { workout: 50, run: 30, km: 5, pr: 20, week: 40 } as const;

/** Benötigte Gesamt-XP für ein Level: 0, 100, 300, 600, 1000 … */
export const xpForLevel = (level: number) => (100 * (level - 1) * level) / 2;

export function levelOf(xp: number): number {
  let l = 1;
  while (xpForLevel(l + 1) <= xp) l++;
  return l;
}

/** Workouts mit mindestens einem neuen Rekord (gegen alle Sätze davor), mit Datum */
export function prWorkoutDates(workouts: WorkoutLike[], dateOf: (iso: string) => string): string[] {
  const bests = new Map<string, Bests>();
  const out: string[] = [];
  const sorted = workouts.filter((w) => w.finished_at).sort((a, b) => (a.started_at < b.started_at ? -1 : 1));
  for (const w of sorted) {
    let hit = false;
    const sets = (w.sets ?? []).filter(isWorking);
    for (const s of sets) if (newPRs(bests.get(s.exercise_name) ?? bestsOf([]), s).length) hit = true;
    for (const s of sets) bests.set(s.exercise_name, addToBests(bests.get(s.exercise_name) ?? bestsOf([]), s));
    if (hit) out.push(dateOf(w.started_at));
  }
  return out;
}

/** Datum, an dem die n-te Einheit erreicht wurde (Liste sortiert) */
const nth = (dates: string[], n: number) => (dates.length >= n ? dates[n - 1] : null);

export function computeProgress(input: { workoutDates: string[]; runs: RunEntry[]; prDates: string[]; today: string }): Progress {
  const wd = [...input.workoutDates].sort();
  const runs = [...input.runs].sort((a, b) => (a.date < b.date ? -1 : 1));
  const prs = [...input.prDates].sort();
  const rd = runs.map((r) => r.date);

  // Wochen mit mindestens 2 Einheiten (Kraft oder Lauf)
  const perWeek = new Map<string, number>();
  for (const d of [...wd, ...rd]) perWeek.set(mondayOf(d), (perWeek.get(mondayOf(d)) ?? 0) + 1);
  const activeWeeks = [...perWeek.entries()].filter(([, n]) => n >= 2).map(([m]) => m).sort();
  const threeWeeks = [...perWeek.entries()].filter(([, n]) => n >= 3).map(([m]) => m).sort();

  // Serie: zurück ab dieser Woche (läuft sie noch, zählt die letzte abgeschlossene mit)
  const set = new Set(activeWeeks);
  let monday = mondayOf(input.today);
  if (!set.has(monday)) monday = addDaysB(monday, -7);
  let weekStreak = 0;
  while (set.has(monday)) {
    weekStreak++;
    monday = addDaysB(monday, -7);
  }
  // Längste Serie und wann 4 Wochen in Folge erstmals erreicht wurden
  let run = 0;
  let prev = '';
  let fourDate: string | null = null;
  let longest = 0;
  for (const m of activeWeeks) {
    run = prev && addDaysB(prev, 7) === m ? run + 1 : 1;
    prev = m;
    longest = Math.max(longest, run);
    if (run >= 4 && !fourDate) fourDate = addDaysB(m, 6);
  }

  // Kilometer gesamt und Tag, an dem 100 km erreicht wurden
  let km = 0;
  let km100: string | null = null;
  for (const r of runs) {
    km += r.km;
    if (km >= 100 && !km100) km100 = r.date;
  }
  const ten = runs.find((r) => r.km >= 10);

  const count = (id: string, title: string, text: string, goal: number, dates: string[]): Achievement => ({
    id, title, text, goal, current: Math.min(goal, dates.length), done: dates.length >= goal, date: nth(dates, goal),
  });
  const achievements: Achievement[] = [
    count('workout-1', 'Erstes Workout', 'Dein erstes abgeschlossenes Krafttraining.', 1, wd),
    count('workout-10', '10 Workouts', 'Zehn Krafttrainings abgeschlossen.', 10, wd),
    count('workout-50', '50 Workouts', 'Fünfzig Krafttrainings abgeschlossen.', 50, wd),
    count('workout-100', '100 Workouts', 'Hundert Krafttrainings abgeschlossen.', 100, wd),
    count('run-1', 'Erster Lauf', 'Deinen ersten Lauf eingetragen.', 1, rd),
    { id: 'run-10k', title: '10-km-Lauf', text: 'Ein Lauf über mindestens 10 km.', goal: 10, current: Math.min(10, Math.floor(Math.max(0, ...runs.map((r) => r.km)) * 10) / 10), done: !!ten, date: ten?.date ?? null },
    { id: 'km-100', title: '100 km gelaufen', text: 'Zusammen 100 km in allen Läufen.', goal: 100, current: Math.min(100, Math.round(km * 10) / 10), done: !!km100, date: km100 },
    count('pr-1', 'Erster Rekord', 'Eine Übung besser als je zuvor.', 1, prs),
    count('pr-10', '10 Rekord-Workouts', 'In zehn Workouts mindestens einen Rekord.', 10, prs),
    count('week-3', 'Starke Woche', 'Drei Einheiten in einer Woche.', 1, threeWeeks.map((m) => addDaysB(m, 6))),
    { id: 'streak-4', title: '4 Wochen dran', text: 'Vier Wochen in Folge mit mindestens zwei Einheiten – Ruhetage inklusive.', goal: 4, current: Math.min(4, Math.max(longest, weekStreak)), done: !!fourDate, date: fourDate },
  ];

  const kmXp = Math.round(km) * XP.km;
  const lines: XpLine[] = [
    { label: 'Workouts', count: wd.length, xp: wd.length * XP.workout },
    { label: 'Läufe', count: rd.length, xp: rd.length * XP.run + kmXp },
    { label: 'Rekord-Workouts', count: prs.length, xp: prs.length * XP.pr },
    { label: 'Aktive Wochen', count: activeWeeks.length, xp: activeWeeks.length * XP.week },
  ];
  const xp = lines.reduce((s, l) => s + l.xp, 0);
  const level = levelOf(xp);
  return { xp, level, levelStart: xpForLevel(level), nextLevel: xpForLevel(level + 1), lines, achievements, weekStreak };
}
