// Glow-up-Modus (ab Migration 010): Programme über 14/30/90 Tage oder
// individuell. Alles wird aus den Einträgen berechnet – gespeichert werden
// nur Programm, Aufgaben, Pausen, Abhak-Einträge eigener Aufgaben und die
// Wochenreflexionen. Automatische Aufgaben (Gewohnheit, Routine, Aktivität,
// Schritte, Wasser, Check-in) liefert die Datenbank-Funktion glowup_status.
import { addDaysB, daysBetween, isoWeekday, mondayOf } from './habits';
import { dayStreak } from './streaks';

export type Area =
  | 'fitness'
  | 'ernaehrung'
  | 'hautpflege'
  | 'schlaf'
  | 'lesen'
  | 'bewegung'
  | 'regeneration'
  | 'entwicklung'
  | 'wohlbefinden';

export const AREAS: { id: Area; label: string; emoji: string }[] = [
  { id: 'fitness', label: 'Fitness', emoji: '💪' },
  { id: 'bewegung', label: 'Bewegung', emoji: '👟' },
  { id: 'ernaehrung', label: 'Ernährung', emoji: '🥗' },
  { id: 'schlaf', label: 'Schlaf', emoji: '😴' },
  { id: 'hautpflege', label: 'Hautpflege', emoji: '🧴' },
  { id: 'lesen', label: 'Lesen', emoji: '📖' },
  { id: 'regeneration', label: 'Regeneration', emoji: '🧘' },
  { id: 'entwicklung', label: 'Entwicklung', emoji: '🌱' },
  { id: 'wohlbefinden', label: 'Wohlbefinden', emoji: '💛' },
];
export const areaInfo = (a: Area) => AREAS.find((x) => x.id === a)!;

export type TaskKind = 'eigen' | 'gewohnheit' | 'routine' | 'aktivitaet' | 'schritte' | 'wasser' | 'checkin';

/** Woher kommt „erledigt“? (für die Anzeige unter der Aufgabe) */
export const KIND_HINT: Record<TaskKind, string> = {
  eigen: 'zum Abhaken',
  gewohnheit: 'aus deiner Gewohnheit',
  routine: 'wenn die Routine komplett ist',
  aktivitaet: 'sobald eine Aktivität eingetragen ist',
  schritte: 'wenn dein Schrittziel erreicht ist',
  wasser: 'wenn dein Trinkziel erreicht ist',
  checkin: 'wenn der Check-in ausgefüllt ist',
};

export const LENGTHS = [14, 30, 90] as const;
export const MIN_DAYS = 7;
export const MAX_DAYS = 180;
export const MAX_TASKS = 12;
export const MAX_GOALS = 3;
/** Ab diesem Anteil erledigter Tagesaufgaben gilt ein Tag als geschafft */
export const DAY_SUCCESS = 0.8;
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

export interface Program {
  id: string;
  user_id: string;
  title: string;
  emoji: string;
  length_days: number;
  start_date: string;
  areas: Area[];
  goals: string[];
  status: 'aktiv' | 'beendet' | 'abgeschlossen';
  ended_on: string | null;
  before_photo_id: string | null;
  after_photo_id: string | null;
  created_at: string;
}

export interface Pause {
  id: string;
  program_id: string;
  start_date: string;
  end_date: string | null;
}

export interface Task {
  id: string;
  program_id: string;
  title: string;
  emoji: string;
  area: Area;
  kind: TaskKind;
  ref_id: string | null;
  days: number[];
  position: number;
  created_on: string;
  archived_on: string | null;
}

export interface Reflection {
  id: string;
  program_id: string;
  week_no: number;
  mood: number | null;
  good: string | null;
  hard: string | null;
  next_focus: string | null;
  created_at: string;
}

/** Vorschlag zum schnellen Anlegen – bewusst moderat */
export interface Suggestion {
  title: string;
  emoji: string;
  area: Area;
  kind: Exclude<TaskKind, 'gewohnheit' | 'routine'>;
  days: number[];
}

export const SUGGESTIONS: Suggestion[] = [
  { area: 'fitness', title: 'Training oder Aktivität', emoji: '💪', kind: 'aktivitaet', days: [1, 3, 5] },
  { area: 'fitness', title: '10\u00a0Minuten Mobility', emoji: '🤸', kind: 'eigen', days: [2, 4, 6] },
  { area: 'bewegung', title: 'Schrittziel erreichen', emoji: '👟', kind: 'schritte', days: ALL_DAYS },
  { area: 'bewegung', title: '10\u00a0Minuten an die frische Luft', emoji: '🌳', kind: 'eigen', days: ALL_DAYS },
  { area: 'ernaehrung', title: 'Trinkziel erreichen', emoji: '💧', kind: 'wasser', days: ALL_DAYS },
  { area: 'ernaehrung', title: 'Gemüse zu jeder Hauptmahlzeit', emoji: '🥦', kind: 'eigen', days: ALL_DAYS },
  { area: 'ernaehrung', title: 'Selbst gekocht', emoji: '🍳', kind: 'eigen', days: [1, 3, 5, 7] },
  { area: 'schlaf', title: 'Vor 23\u00a0Uhr im Bett', emoji: '😴', kind: 'eigen', days: [7, 1, 2, 3, 4] },
  { area: 'schlaf', title: '30\u00a0Minuten vor dem Schlafen kein Handy', emoji: '📵', kind: 'eigen', days: ALL_DAYS },
  { area: 'hautpflege', title: 'Morgens pflegen und Sonnenschutz', emoji: '🧴', kind: 'eigen', days: ALL_DAYS },
  { area: 'hautpflege', title: 'Abends abschminken und pflegen', emoji: '🌙', kind: 'eigen', days: ALL_DAYS },
  { area: 'lesen', title: '10 Seiten lesen', emoji: '📖', kind: 'eigen', days: ALL_DAYS },
  { area: 'regeneration', title: '10\u00a0Minuten dehnen', emoji: '🧘', kind: 'eigen', days: ALL_DAYS },
  { area: 'regeneration', title: 'Ruhetag bewusst genießen', emoji: '🛋️', kind: 'eigen', days: [7] },
  { area: 'entwicklung', title: '15\u00a0Minuten Neues lernen', emoji: '🌱', kind: 'eigen', days: [1, 2, 3, 4, 5] },
  { area: 'entwicklung', title: '3 Dinge notieren, die gut waren', emoji: '✍️', kind: 'eigen', days: ALL_DAYS },
  { area: 'wohlbefinden', title: 'Check-in ausfüllen', emoji: '📝', kind: 'checkin', days: ALL_DAYS },
  { area: 'wohlbefinden', title: '5\u00a0Minuten Achtsamkeit', emoji: '💛', kind: 'eigen', days: ALL_DAYS },
];

export const suggestionsFor = (areas: Area[]) => SUGGESTIONS.filter((s) => areas.includes(s.area));

export const defaultTitle = (days: number) => `Glow-up ${days} Tage`;

// ---------- Programmtage und Pausen ----------

/** Liegt der Tag in einer Pause? Eine laufende Pause reicht bis heute. */
export function isPaused(day: string, pauses: Pause[], today: string): boolean {
  return pauses.some((p) => day >= p.start_date && day <= (p.end_date ?? today));
}

export const openPause = (pauses: Pause[]) => pauses.find((p) => p.end_date === null) ?? null;

export interface ProgramTimeline {
  /** Die gezählten Programmtage (ohne Pausen), Länge = length_days */
  days: string[];
  /** Letzter Programmtag (bei laufender Pause: falls heute fortgesetzt wird) */
  endDate: string;
  /** 1-basierter Programmtag von heute, null wenn heute kein Programmtag ist */
  dayNo: number | null;
  /** Bereits vergangene oder heutige Programmtage */
  elapsed: number;
  pausedDays: number;
  state: 'geplant' | 'laeuft' | 'pausiert' | 'vorbei';
}

/**
 * Programmtage berechnen: die ersten length_days Tage ab Start, die nicht in
 * einer Pause liegen. Eine laufende Pause zählt bis heute; ab morgen wird
 * angenommen, dass es weitergeht (die Hochrechnung verschiebt sich täglich).
 */
export function timeline(p: Pick<Program, 'start_date' | 'length_days'>, pauses: Pause[], today: string): ProgramTimeline {
  const days: string[] = [];
  let pausedDays = 0;
  // Sicherheitsgrenze: nie mehr als Länge + 2 Jahre durchlaufen
  for (let d = p.start_date, i = 0; days.length < p.length_days && i < p.length_days + 730; d = addDaysB(d, 1), i++) {
    if (isPaused(d, pauses, today)) pausedDays++;
    else days.push(d);
  }
  const endDate = days[days.length - 1] ?? p.start_date;
  const idx = days.indexOf(today);
  const elapsed = days.filter((d) => d <= today).length;
  const paused = openPause(pauses) !== null && isPaused(today, pauses, today);
  const state = today < p.start_date ? 'geplant' : paused ? 'pausiert' : today > endDate ? 'vorbei' : 'laeuft';
  return { days, endDate, dayNo: idx >= 0 ? idx + 1 : null, elapsed, pausedDays, state };
}

// ---------- Aufgaben pro Tag ----------

export const taskActiveOn = (t: Pick<Task, 'created_on' | 'archived_on'>, day: string) =>
  t.created_on <= day && (t.archived_on === null || day < t.archived_on);

export const taskOnDay = (t: Task, day: string) => taskActiveOn(t, day) && t.days.includes(isoWeekday(day));

export function tasksOn(tasks: Task[], day: string): Task[] {
  return tasks.filter((t) => taskOnDay(t, day)).sort((a, b) => a.position - b.position);
}

/** Schlüssel für erledigte Aufgaben: "taskId:YYYY-MM-DD" */
export const doneKey = (taskId: string, day: string) => `${taskId}:${day}`;

export interface DayResult {
  done: number;
  total: number;
  /** 0–100 */
  pct: number;
  ok: boolean;
}

export function dayResult(tasks: Task[], day: string, done: Set<string>): DayResult {
  const list = tasksOn(tasks, day);
  const n = list.filter((t) => done.has(doneKey(t.id, day))).length;
  const total = list.length;
  return { done: n, total, pct: total ? Math.round((n / total) * 100) : 0, ok: total > 0 && n / total >= DAY_SUCCESS };
}

/**
 * Programm-Streak: aufeinanderfolgende geschaffte Programmtage (≥ 80 %).
 * Pausentage und Tage ohne Aufgaben werden übersprungen, der heutige Tag
 * bricht den Streak nicht, solange er läuft.
 */
export function programStreak(tl: ProgramTimeline, tasks: Task[], done: Set<string>, today: string) {
  if (!tl.days.length || today < tl.days[0]) return { current: 0, longest: 0 };
  const set = new Set(tl.days);
  const last = today < tl.endDate ? today : tl.endDate;
  return dayStreak({
    start: tl.days[0],
    today: last,
    planned: (d) => set.has(d) && tasksOn(tasks, d).length > 0,
    done: (d) => dayResult(tasks, d, done).ok,
  });
}

// ---------- Kalender ----------

export type CellState = 'aussen' | 'pause' | 'zukunft' | 'frei' | 'voll' | 'gut' | 'teil' | 'offen' | 'leer';

export interface CalendarCell {
  date: string;
  state: CellState;
  pct: number;
  dayNo: number | null;
  today: boolean;
}

/**
 * Wochenraster (Mo–So) vom Programmstart bis zum Ende.
 * voll = alles, gut = geschafft (≥ 80 %), teil = etwas, leer = nichts,
 * offen = heute noch nicht geschafft, frei = keine Aufgaben geplant.
 */
export function calendar(tl: ProgramTimeline, pauses: Pause[], tasks: Task[], done: Set<string>, today: string): CalendarCell[][] {
  if (!tl.days.length) return [];
  // Eine Pause kann schon am Starttag beginnen – dann beginnt das Raster dort
  const first = pauses.reduce((m, p) => (p.start_date < m ? p.start_date : m), tl.days[0]);
  const start = mondayOf(first);
  const end = addDaysB(mondayOf(tl.endDate), 6);
  const index = new Map(tl.days.map((d, i) => [d, i + 1]));
  const weeks: CalendarCell[][] = [];
  for (let w = start; w <= end; w = addDaysB(w, 7)) {
    const row: CalendarCell[] = [];
    for (let i = 0; i < 7; i++) {
      const d = addDaysB(w, i);
      const dayNo = index.get(d) ?? null;
      let state: CellState;
      let pct = 0;
      if (dayNo === null) state = d >= first && d <= tl.endDate && isPaused(d, pauses, today) ? 'pause' : 'aussen';
      else if (d > today) state = 'zukunft';
      else {
        const r = dayResult(tasks, d, done);
        pct = r.pct;
        if (r.total === 0) state = 'frei';
        else if (r.done === r.total) state = 'voll';
        else if (r.ok) state = 'gut';
        else if (d === today) state = 'offen';
        else state = r.done > 0 ? 'teil' : 'leer';
      }
      row.push({ date: d, state, pct, dayNo, today: d === today });
    }
    weeks.push(row);
  }
  return weeks;
}

// ---------- Wochenreflexion ----------

export const weekCount = (lengthDays: number) => Math.ceil(lengthDays / 7);

/** Programmwochen (1-basiert), deren letzter Tag erreicht ist – dann ist Reflexion möglich */
export function reflectableWeeks(tl: ProgramTimeline, today: string): number[] {
  const out: number[] = [];
  for (let w = 1; w <= weekCount(tl.days.length); w++) {
    const last = tl.days[Math.min(w * 7, tl.days.length) - 1];
    if (last && last <= today) out.push(w);
  }
  return out;
}

/** Wochen, für die noch keine Reflexion vorliegt (neueste zuerst) */
export function dueReflections(tl: ProgramTimeline, reflections: Pick<Reflection, 'week_no'>[], today: string): number[] {
  const have = new Set(reflections.map((r) => r.week_no));
  return reflectableWeeks(tl, today)
    .filter((w) => !have.has(w))
    .reverse();
}

/** Zeitraum einer Programmwoche */
export function weekRange(tl: ProgramTimeline, week: number): { from: string; to: string } | null {
  const from = tl.days[(week - 1) * 7];
  const to = tl.days[Math.min(week * 7, tl.days.length) - 1];
  return from && to ? { from, to } : null;
}

// ---------- Auswertung ----------

export interface TaskStat {
  task: Task;
  done: number;
  planned: number;
  /** 0–100, null ohne geplante Tage */
  rate: number | null;
}

export interface Summary {
  /** Programmtage bis heute (bzw. bis zum Ende) mit Aufgaben */
  plannedDays: number;
  successDays: number;
  /** erledigte / geplante Aufgaben in Prozent, null ohne geplante Aufgaben */
  rate: number | null;
  doneTasks: number;
  plannedTasks: number;
  longestStreak: number;
  perTask: TaskStat[];
  perArea: { area: Area; rate: number }[];
  best: TaskStat | null;
}

export function summary(tl: ProgramTimeline, tasks: Task[], done: Set<string>, today: string): Summary {
  const last = today < tl.endDate ? today : tl.endDate;
  const days = tl.days.filter((d) => d <= last);
  let plannedDays = 0;
  let successDays = 0;
  const per = new Map<string, { done: number; planned: number }>();
  for (const t of tasks) per.set(t.id, { done: 0, planned: 0 });
  for (const d of days) {
    // Heute nur zählen, wenn schon geschafft – sonst läuft der Tag noch
    const r = dayResult(tasks, d, done);
    if (d === today && !r.ok) continue;
    if (r.total > 0) plannedDays++;
    if (r.ok) successDays++;
    for (const t of tasksOn(tasks, d)) {
      const s = per.get(t.id)!;
      s.planned++;
      if (done.has(doneKey(t.id, d))) s.done++;
    }
  }
  const perTask: TaskStat[] = tasks
    .map((t) => {
      const s = per.get(t.id)!;
      return { task: t, done: s.done, planned: s.planned, rate: s.planned ? Math.round((s.done / s.planned) * 100) : null };
    })
    .filter((s) => s.planned > 0);
  const doneTasks = perTask.reduce((n, s) => n + s.done, 0);
  const plannedTasks = perTask.reduce((n, s) => n + s.planned, 0);
  const areaMap = new Map<Area, { done: number; planned: number }>();
  for (const s of perTask) {
    const a = areaMap.get(s.task.area) ?? { done: 0, planned: 0 };
    a.done += s.done;
    a.planned += s.planned;
    areaMap.set(s.task.area, a);
  }
  const perArea = [...areaMap.entries()]
    .map(([area, v]) => ({ area, rate: Math.round((v.done / v.planned) * 100) }))
    .sort((a, b) => b.rate - a.rate);
  // Beste Aufgabe: höchste Quote, bei Gleichstand die mit mehr Tagen
  const best = [...perTask].sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0) || b.planned - a.planned)[0] ?? null;
  return {
    plannedDays,
    successDays,
    rate: plannedTasks ? Math.round((doneTasks / plannedTasks) * 100) : null,
    doneTasks,
    plannedTasks,
    longestStreak: programStreak(tl, tasks, done, last).longest,
    perTask,
    perArea,
    best: best && best.done > 0 ? best : null,
  };
}

/** Programmlänge prüfen (für das Formular) */
export const validLength = (n: number) => Number.isInteger(n) && n >= MIN_DAYS && n <= MAX_DAYS;

/** Startoptionen: heute, morgen, nächster Montag */
export function startOptions(today: string): { label: string; date: string }[] {
  const nextMonday = addDaysB(mondayOf(today), 7);
  const out = [
    { label: 'Heute', date: today },
    { label: 'Morgen', date: addDaysB(today, 1) },
  ];
  if (daysBetween(today, nextMonday) > 1) out.push({ label: 'Nächster Montag', date: nextMonday });
  return out;
}

/** Motivierender, schuldfreier Text zum heutigen Stand */
export function todayText(r: DayResult, state: ProgramTimeline['state']): string {
  if (state === 'pausiert') return 'Pause – gönn dir die Zeit. Pausentage zählen nicht und verlängern das Programm.';
  if (state === 'geplant') return 'Bald geht es los. Du kannst die Aufgaben vorher noch anpassen.';
  if (state === 'vorbei') return 'Geschafft – schau dir deine Abschlussübersicht an.';
  if (r.total === 0) return 'Heute stehen keine Aufgaben an – genieß den freien Tag.';
  if (r.done === r.total) return 'Alles erledigt – stark! ✨';
  if (r.ok) return 'Tag geschafft! Der Rest ist Bonus.';
  if (r.done === 0) return 'Ein kleiner Schritt reicht für den Anfang.';
  return `Noch ${Math.max(1, Math.ceil(r.total * DAY_SUCCESS) - r.done)} bis der Tag geschafft ist.`;
}
