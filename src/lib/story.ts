// Monatsrückblick als Story: nur Seiten mit echten Daten. Reine Logik, getestet in phase7.test.ts.
import { addDaysB, formatDateB } from './habits';
import { monthEnd } from './together';
import {
  activitiesOf,
  fmt1,
  fmtInt,
  formatMinutes,
  habitLongestIn,
  habitQuota,
  habitRate,
  metricsOf,
  prText,
  prsInRange,
  routineDays,
  runKmOf,
  stepsSummary,
  strongestExercise,
  uniqueCount,
  waterSummary,
  type ActLite,
  type Dataset,
} from './insights';
import { isRun } from './running';
import { WALK_TYPE } from './together';
import { plural } from './text';

export type StoryMode = 'persoenlich' | 'gemeinsam';

export interface StoryPage {
  id: string;
  emoji: string;
  title: string;
  /** große Zahl oder Kernaussage */
  big: string;
  sub?: string;
  lines?: string[];
}

export const monthName = (month: string) => formatDateB(`${month}-01`, { month: 'long' });
export const monthLabel = (month: string) => formatDateB(`${month}-01`, { month: 'long', year: 'numeric' });
export const prevMonth = (month: string) => addDaysB(`${month}-01`, -1).slice(0, 7);
export const nextMonth = (month: string) => addDaysB(monthEnd(`${month}-01`), 1).slice(0, 7);

const isTraining = (a: ActLite) => a.type !== WALK_TYPE;
const num = (v: number | string | null | undefined) => Number(v) || 0;

/** Monate (YYYY-MM), für die ein Rückblick angeboten wird: der Vormonat und ältere mit Daten */
export function storyMonths(firstData: string | null, today: string, max = 12): string[] {
  const out: string[] = [];
  if (!firstData) return out;
  let m = prevMonth(today.slice(0, 7));
  const first = firstData.slice(0, 7);
  while (m >= first && out.length < max) {
    out.push(m);
    m = prevMonth(m);
  }
  return out;
}

export interface StoryNames {
  me: string;
  partner: string | null;
}

/**
 * Seiten des Rückblicks. Im gemeinsamen Modus nur Werte, die beide sehen
 * dürfen (Aktivitäten, Schritte, Wasser, Anzahl erledigter Gewohnheiten).
 */
export function monthStory(ds: Dataset, month: string, mode: StoryMode, names: StoryNames): StoryPage[] {
  const from = `${month}-01`;
  const end = monthEnd(from);
  const to = end < ds.today ? end : ds.today;
  const together = mode === 'gemeinsam' && !!ds.partner;
  const users = together ? [ds.me, ds.partner!] : [ds.me];
  const name = monthName(month);
  const pages: StoryPage[] = [];

  const acts = activitiesOf(ds, users, from, to);
  const prevFrom = `${prevMonth(month)}-01`;
  const prevActs = activitiesOf(ds, users, prevFrom, addDaysB(from, -1));
  const trainings = uniqueCount(acts.filter(isTraining));
  const prevTrainings = uniqueCount(prevActs.filter(isTraining));
  const minutes = acts.reduce((s, a) => s + num(a.duration_min), 0);
  const runs = acts.filter(isRun);
  const km = runKmOf(acts);
  const rowsBy = (u: string) => metricsOf(ds, u, from, to);
  const steps = users.map((u) => stepsSummary(rowsBy(u)));
  const stepsTotal = steps.reduce((s, x) => s + x.total, 0);

  // Persönliche Werte
  const prs = together ? [] : prsInRange(ds.workouts, from, to);
  const strongest = together ? null : strongestExercise(ds.workouts, from, to);
  const habitBest = together
    ? null
    : ds.habits
        .map((h) => ({ h, ...habitRate(h, ds.habitLogs, from, to) }))
        .filter((x) => x.planned >= 10)
        .sort((a, b) => b.done / b.planned - a.done / a.planned)[0] ?? null;
  const longest = together
    ? null
    : ds.habits
        .map((h) => ({ h, n: habitLongestIn(h, ds.habitLogs, from, to) }))
        .filter((x) => x.n >= 3)
        .sort((a, b) => b.n - a.n)[0] ?? null;
  const routines = together ? null : routineDays(ds, from, to);

  // Willkommen
  const summary: string[] = [];
  if (trainings) summary.push(`${trainings} ${trainings === 1 ? 'Training' : 'Trainings'}`);
  if (km) summary.push(`${fmt1(km)}\u00a0km gelaufen`);
  if (stepsTotal) summary.push(`${fmtInt(stepsTotal)} Schritte`);
  if (!summary.length && !acts.length) return [];
  pages.push({
    id: 'willkommen',
    emoji: '✨',
    title: together ? `Euer ${name}` : `Dein ${name}`,
    big: together ? `${names.me} & ${names.partner ?? 'Partner'}` : names.me,
    sub: summary.length ? summary.join(' · ') : 'Ein Monat in Bewegung',
  });

  if (trainings) {
    const lines: string[] = [];
    if (together) for (const u of users) lines.push(`${u === ds.me ? names.me : names.partner ?? 'Partner'}: ${uniqueCount(acts.filter((a) => a.user_id === u && isTraining(a)))}`);
    if (prevTrainings) lines.push(trainings >= prevTrainings ? `${trainings - prevTrainings === 0 ? 'Genauso viele' : `${trainings - prevTrainings} mehr`} als im ${monthName(prevMonth(month))}` : `Im ${monthName(prevMonth(month))}: ${prevTrainings}`);
    const types = new Map<string, number>();
    for (const a of acts.filter(isTraining)) types.set(a.type, (types.get(a.type) ?? 0) + 1);
    const fav = [...types.entries()].sort((a, b) => b[1] - a[1])[0];
    if (fav && fav[1] >= 2) lines.push(`Am häufigsten: ${fav[0]} (${fav[1]}×)`);
    pages.push({ id: 'workouts', emoji: '💪', title: 'Trainings', big: String(trainings), sub: together ? 'gemeinsam gezählt – gemeinsame Termine einmal' : 'Einheiten in diesem Monat', lines });
  }

  if (minutes >= 30) {
    const days = new Set(acts.map((a) => a.activity_date)).size;
    pages.push({ id: 'zeit', emoji: '⏱️', title: 'Trainingszeit', big: formatMinutes(minutes), sub: `an ${days} aktiven ${days === 1 ? 'Tag' : 'Tagen'}` });
  }

  if (runs.length) {
    const longestRun = [...runs].sort((a, b) => num(b.distance_km) - num(a.distance_km))[0];
    const lines = [`${runs.length} ${runs.length === 1 ? 'Lauf' : 'Läufe'}`];
    if (num(longestRun.distance_km) > 0) lines.push(`Längster Lauf: ${fmt1(num(longestRun.distance_km))}\u00a0km am ${formatDateB(longestRun.activity_date)}`);
    if (km > 0) pages.push({ id: 'laufen', emoji: '🏃', title: 'Laufkilometer', big: `${fmt1(km)}\u00a0km`, lines });
  }

  const stepDays = steps.reduce((s, x) => s + x.days, 0);
  if (stepDays >= 5) {
    const lines: string[] = [];
    if (!together) {
      const s = steps[0];
      if (s.avg !== null) lines.push(`Ø ${fmtInt(s.avg)} pro Tag`);
      if (s.goalDays) lines.push(`Schrittziel an ${s.goalDays} ${s.goalDays === 1 ? 'Tag' : 'Tagen'} erreicht`);
      if (s.best) lines.push(`Bester Tag: ${fmtInt(s.best.steps)} am ${formatDateB(s.best.day)}`);
    } else {
      users.forEach((u, i) => lines.push(`${u === ds.me ? names.me : names.partner ?? 'Partner'}: ${fmtInt(steps[i].total)}`));
    }
    pages.push({ id: 'schritte', emoji: '👟', title: 'Schritte', big: fmtInt(stepsTotal), lines });
  }

  if (strongest) {
    pages.push({
      id: 'staerkste-uebung',
      emoji: '🏋️',
      title: 'Stärkste Übung',
      big: strongest.exercise,
      sub: `geschätztes 1RM: ${fmt1(strongest.e1rm)}\u00a0kg`,
      lines: strongest.gain && strongest.gain > 0 ? [`+${fmt1(strongest.gain)}\u00a0kg gegenüber vorher`] : undefined,
    });
  }

  if (prs.length) {
    pages.push({
      id: 'rekorde',
      emoji: '🏆',
      title: 'Neue Rekorde',
      big: String(prs.length),
      lines: [...prs].sort((a, b) => (b.weight ?? 0) * b.reps - (a.weight ?? 0) * a.reps).slice(0, 3).map(prText),
    });
  }

  if (habitBest && habitBest.done / habitBest.planned >= 0.5) {
    pages.push({
      id: 'gewohnheit',
      emoji: habitBest.h.emoji || '✅',
      title: 'Beste Gewohnheit',
      big: habitBest.h.name,
      sub: `an ${habitBest.done} von ${habitBest.planned} geplanten Tagen`,
    });
  }
  if (together) {
    const q = users.map((u) => habitQuota(rowsBy(u)));
    const done = q.reduce((s, x) => s + x.done, 0);
    if (done >= 5) pages.push({ id: 'gewohnheiten', emoji: '✅', title: 'Gewohnheiten', big: `${fmtInt(done)}×`, sub: 'gemeinsam abgehakt' });
  }

  if (longest) {
    pages.push({ id: 'streak', emoji: '🔥', title: 'Längste Serie', big: `${longest.n} Tage`, sub: `${longest.h.emoji} ${longest.h.name}` });
  }

  if (routines && routines.done > 0) {
    const top = [...routines.per].sort((a, b) => b.done - a.done)[0];
    pages.push({
      id: 'routinen',
      emoji: '🌙',
      title: 'Routinen',
      big: `${routines.done}×`,
      sub: `komplett, an ${routines.pct}\u00a0% der geplanten Tage`,
      lines: top ? [`Am häufigsten: ${top.routine.emoji} ${top.routine.name} (${top.done}×)`] : undefined,
    });
  }

  // Highlights
  const hl: { big: string; sub: string }[] = [];
  const byDay = new Map<string, number>();
  for (const a of acts) byDay.set(a.activity_date, (byDay.get(a.activity_date) ?? 0) + num(a.duration_min));
  // Bei Gleichstand der frühere Tag
  const topDay = [...byDay.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (topDay && topDay[1] >= 30) hl.push({ big: formatDateB(topDay[0], { weekday: 'long', day: 'numeric', month: 'long' }), sub: `aktivster Tag mit ${formatMinutes(topDay[1])}` });
  if (!together) {
    const water = waterSummary(rowsBy(ds.me));
    if (water.goalDays >= 3) hl.push({ big: `${water.goalDays}× Trinkziel`, sub: 'erreicht' });
    const ci = ds.checkins.filter((c) => c.date >= from && c.date <= to).length;
    if (ci >= 5) hl.push({ big: `${ci} Check-ins`, sub: 'ausgefüllt' });
  }
  if (hl.length)
    pages.push({ id: 'highlights', emoji: '⭐', title: 'Highlights', big: hl[0].big, sub: hl[0].sub, lines: hl.slice(1).map((h) => `${h.big} ${h.sub}`) });

  // Gemeinsame Erfolge (auch im persönlichen Modus, wenn es welche gibt)
  if (ds.partner) {
    const sharedEvents = new Set(activitiesOf(ds, [ds.me, ds.partner], from, to).filter((a) => a.shared_event_id).map((a) => a.shared_event_id));
    const goalsReached = ds.goals.filter((g) => g.status === 'erreicht' && g.completed_at && g.completed_at.slice(0, 7) === month);
    const lines: string[] = [];
    if (sharedEvents.size) lines.push(`${sharedEvents.size} gemeinsame ${sharedEvents.size === 1 ? 'Aktivität' : 'Aktivitäten'}`);
    for (const g of goalsReached.slice(0, 3)) lines.push(`🎯 Ziel erreicht: ${g.title}`);
    const ch = ds.challenges.filter((c) => c.status === 'beendet' && c.ended_at?.slice(0, 7) === month && (c.user_id === ds.me || c.opponent === ds.me));
    if (ch.length) lines.push(`${ch.length} ${ch.length === 1 ? 'Challenge' : 'Challenges'} abgeschlossen`);
    if (lines.length) pages.push({ id: 'gemeinsam', emoji: '👫', title: 'Gemeinsame Erfolge', big: lines[0], lines: lines.slice(1) });
  }

  // Ausblick: geplante Trainings im Folgemonat, sonst Ziel „wieder so viele“
  const next = nextMonth(month);
  const plannedNext = ds.plannedTrainings.filter((d) => d.startsWith(next)).length;
  pages.push({
    id: 'ausblick',
    emoji: '🌅',
    title: `Ausblick auf ${monthName(next)}`,
    big: plannedNext ? `${plannedNext} ${plural(plannedNext, 'Training', 'Trainings')} geplant` : trainings ? `${trainings}+ Trainings?` : 'Neuer Monat',
    sub: plannedNext
      ? 'Sie stehen schon im Kalender.'
      : trainings
        ? together
          ? 'Schafft ihr wieder so viele – oder eins mehr?'
          : 'Schaffst du wieder so viele – oder eins mehr?'
        : 'Ein kleiner Schritt reicht für den Anfang.',
  });

  return pages;
}
