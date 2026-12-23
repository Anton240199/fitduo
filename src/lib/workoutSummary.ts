// Zahlen für den Erfolgsbildschirm nach dem Training – reine Funktionen, gut testbar.

export interface DoneSet {
  weight: number | null;
  reps: number;
  warmup: boolean;
}

export interface ExerciseDone {
  name: string;
  sets: DoneSet[];
}

export interface ExerciseLine {
  name: string;
  sets: number;
  /** Bester Arbeitssatz (meiste kg, bei Gleichstand meiste Wdh.) */
  best: { weight: number | null; reps: number } | null;
}

export interface WorkoutTotals {
  sets: number;
  tonnage: number;
  /** Wiederholungen der Arbeitssätze */
  reps: number;
  lines: ExerciseLine[];
}

/** Arbeitssätze, bewegte kg und je Übung der beste Satz (Aufwärmsätze zählen nicht) */
export function totals(exercises: ExerciseDone[]): WorkoutTotals {
  let sets = 0;
  let tonnage = 0;
  let reps = 0;
  const lines: ExerciseLine[] = [];
  for (const x of exercises) {
    const work = x.sets.filter((s) => !s.warmup);
    if (!work.length) continue;
    sets += work.length;
    let best: ExerciseLine['best'] = null;
    for (const s of work) {
      tonnage += (s.weight ?? 0) * s.reps;
      reps += s.reps;
      const w = s.weight ?? -1;
      const bw = best ? best.weight ?? -1 : -Infinity;
      if (!best || w > bw || (w === bw && s.reps > best.reps)) best = { weight: s.weight, reps: s.reps };
    }
    lines.push({ name: x.name, sets: work.length, best });
  }
  return { sets, tonnage, reps, lines };
}

/** Veränderung in Prozent, gerundet; null ohne sinnvollen Vergleich */
export function change(now: number, before: number | null | undefined): number | null {
  if (before === null || before === undefined || before <= 0) return null;
  return Math.round(((now - before) / before) * 100);
}

/** Überschrift: Rekorde vor Steigerung vor dem Standard */
export function headline(prCount: number, volumeChange: number | null): string {
  if (prCount > 1) return `${prCount} neue Rekorde!`;
  if (prCount === 1) return 'Neuer Rekord!';
  if (volumeChange !== null && volumeChange >= 5) return 'Stärker als letztes Mal';
  return 'Workout geschafft';
}

/** Kurzer Satz unter dem Vergleich */
export function compareText(volumeChange: number | null): string | null {
  if (volumeChange === null) return null;
  if (volumeChange >= 5) return `${volumeChange}\u00a0% mehr bewegt als beim letzten Mal.`;
  if (volumeChange <= -5) return `${Math.abs(volumeChange)}\u00a0% weniger als beim letzten Mal – auch leichtere Tage zählen.`;
  return 'Etwa so viel wie beim letzten Mal – schön konstant.';
}
