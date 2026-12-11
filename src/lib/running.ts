// Laufen: Zeit/Pace, Rekorde (nur aus echten Distanzen) und Wochenkilometer.
// Läufe sind normale Einträge in `activities` (Typ „Joggen“), es gibt keine
// eigene Lauftabelle.
import { addDaysB, mondayOf } from './habits';

export const RUN_ACTIVITY_TYPES = ['Joggen', 'Laufen'];
export const RUN_DEFAULT_TYPE = 'Joggen';

export type RunType = 'locker' | 'tempo' | 'intervall' | 'lang' | 'wettkampf' | 'sonstiges';
export const RUN_TYPE_LABELS: Record<RunType, string> = {
  locker: 'Locker',
  tempo: 'Tempo',
  intervall: 'Intervalle',
  lang: 'Langer Lauf',
  wettkampf: 'Wettkampf',
  sonstiges: 'Sonstiges',
};

export interface RunLike {
  id: string;
  type: string;
  activity_date: string;
  duration_min: number;
  duration_sec?: number | null;
  distance_km: number | string | null;
}

export const isRun = (a: { type: string }) => RUN_ACTIVITY_TYPES.includes(a.type);

/** Laufzeit in Sekunden (genau, sonst aus den Minuten) */
export const runSeconds = (a: RunLike) => (a.duration_sec && a.duration_sec > 0 ? a.duration_sec : a.duration_min * 60);
export const runKm = (a: RunLike) => {
  const n = Number(a.distance_km);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
/** true, wenn nur die Minuten bekannt sind (Pace dann „ca.“) */
export const isApprox = (a: RunLike) => !(a.duration_sec && a.duration_sec > 0);

/**
 * Zeit-Eingabe lesen: „25“ = 25 min, „25:30“ = 25 min 30 s, „1:02:03“ = 1 h 2 min 3 s.
 * Gibt Sekunden zurück oder null bei ungültiger Eingabe.
 */
export function parseDuration(input: string): number | null {
  const s = input.trim().replace(/\s/g, '').replace(/[.,]/g, ':');
  if (!s) return null;
  if (!/^\d+(:\d{1,2}){0,2}$/.test(s)) return null;
  const parts = s.split(':').map(Number);
  let sec: number;
  if (parts.length === 1) sec = parts[0] * 60;
  else if (parts.length === 2) {
    if (parts[1] > 59) return null;
    sec = parts[0] * 60 + parts[1];
  } else {
    if (parts[1] > 59 || parts[2] > 59) return null;
    sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return sec >= 1 && sec <= 86400 ? sec : null;
}

/** 1530 → „25:30“, 3723 → „1:02:03“ */
export function formatDuration(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

/** Sekunden pro Kilometer (null ohne Distanz) */
export const paceSec = (sec: number, km: number) => (km > 0 && sec > 0 ? sec / km : null);

/** 306 → „5:06 /km“ */
export function formatPace(secPerKm: number | null): string {
  if (secPerKm === null || !Number.isFinite(secPerKm)) return '–';
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} /km`;
}

export const formatKm = (km: number) =>
  km.toLocaleString('de-DE', { minimumFractionDigits: km < 100 && km % 1 ? 1 : 0, maximumFractionDigits: 2 });

// ---------------------------------------------------------------------
// Rekorde
// ---------------------------------------------------------------------

export interface RecordDistance {
  key: string;
  km: number;
  label: string;
}

export const RECORD_DISTANCES: RecordDistance[] = [
  { key: '1k', km: 1, label: '1\u00a0km' },
  { key: '5k', km: 5, label: '5\u00a0km' },
  { key: '10k', km: 10, label: '10\u00a0km' },
  { key: 'hm', km: 21.0975, label: 'Halbmarathon' },
  { key: 'm', km: 42.195, label: 'Marathon' },
];

/** Spielraum nach oben für GPS-Abweichungen (3 %) */
export const DISTANCE_TOLERANCE = 0.03;

/**
 * Zählt ein Lauf für eine Rekorddistanz? Nur wenn er tatsächlich so lang war
 * (mindestens die Distanz, höchstens 3 % mehr). Längere Läufe werden nicht
 * hochgerechnet oder anteilig gewertet.
 */
export function countsFor(km: number, d: RecordDistance): boolean {
  const min = Math.floor(d.km * 100) / 100; // 21,09 zählt für den Halbmarathon
  return km >= min - 1e-9 && km <= d.km * (1 + DISTANCE_TOLERANCE) + 1e-9;
}

export interface RunRecord {
  sec: number;
  id: string;
  date: string;
  approx: boolean;
}

export interface RunRecords {
  distances: Partial<Record<string, RunRecord>>;
  longest: { km: number; id: string; date: string } | null;
  /** schnellste Durchschnittspace bei Läufen ab 3 km */
  fastestPace: { pace: number; id: string; date: string; approx: boolean } | null;
}

export const FASTEST_PACE_MIN_KM = 3;

export function runRecords(runs: RunLike[]): RunRecords {
  const out: RunRecords = { distances: {}, longest: null, fastestPace: null };
  for (const r of runs) {
    const km = runKm(r);
    if (!km) continue;
    const sec = runSeconds(r);
    for (const d of RECORD_DISTANCES) {
      if (!countsFor(km, d)) continue;
      const cur = out.distances[d.key];
      if (!cur || sec < cur.sec) out.distances[d.key] = { sec, id: r.id, date: r.activity_date, approx: isApprox(r) };
    }
    if (!out.longest || km > out.longest.km) out.longest = { km, id: r.id, date: r.activity_date };
    const p = paceSec(sec, km);
    if (p !== null && km >= FASTEST_PACE_MIN_KM && (!out.fastestPace || p < out.fastestPace.pace)) {
      out.fastestPace = { pace: p, id: r.id, date: r.activity_date, approx: isApprox(r) };
    }
  }
  return out;
}

/**
 * Welche Rekorde stellt `run` gegenüber den bisherigen Läufen auf?
 * Wie beim Krafttraining zählt das erste Mal nicht (es gibt nichts zu schlagen).
 */
export function newRunRecords(previous: RunLike[], run: RunLike): string[] {
  const before = runRecords(previous.filter((r) => r.id !== run.id));
  const km = runKm(run);
  if (!km) return [];
  const sec = runSeconds(run);
  const out: string[] = [];
  for (const d of RECORD_DISTANCES) {
    const cur = before.distances[d.key];
    if (countsFor(km, d) && cur && sec < cur.sec) out.push(`Schnellste ${d.label}`);
  }
  if (before.longest && km > before.longest.km) out.push('Längster Lauf');
  const p = paceSec(sec, km);
  if (p !== null && km >= FASTEST_PACE_MIN_KM && before.fastestPace && p < before.fastestPace.pace) out.push('Schnellste Pace');
  return out;
}

// ---------------------------------------------------------------------
// Wochen und Statistik
// ---------------------------------------------------------------------

export interface RunWeek {
  monday: string;
  km: number;
  runs: number;
  sec: number;
}

/** Kilometer pro Woche (Mo–So), älteste zuerst, inkl. laufender Woche */
export function weeklyRunKm(runs: RunLike[], weeks: number, today: string): RunWeek[] {
  const thisMonday = mondayOf(today);
  const list: RunWeek[] = [];
  for (let i = weeks - 1; i >= 0; i--) list.push({ monday: addDaysB(thisMonday, -7 * i), km: 0, runs: 0, sec: 0 });
  const first = list[0].monday;
  for (const r of runs) {
    if (r.activity_date < first || r.activity_date > today) continue;
    const w = list.find((x) => x.monday === mondayOf(r.activity_date));
    if (!w) continue;
    w.km += runKm(r);
    w.runs += 1;
    w.sec += runSeconds(r);
  }
  for (const w of list) w.km = Math.round(w.km * 100) / 100;
  return list;
}

export interface RunSummary {
  runs: number;
  km: number;
  sec: number;
  /** Durchschnittspace über alle Läufe mit Distanz */
  pace: number | null;
}

export function runSummary(runs: RunLike[]): RunSummary {
  let km = 0;
  let sec = 0;
  let secWithKm = 0;
  for (const r of runs) {
    const k = runKm(r);
    km += k;
    sec += runSeconds(r);
    if (k) secWithKm += runSeconds(r);
  }
  return { runs: runs.length, km: Math.round(km * 100) / 100, sec, pace: paceSec(secWithKm, km) };
}

/** Minuten für die bestehende Pflichtspalte duration_min (aufgerundet, mind. 1) */
export const minutesFromSeconds = (sec: number) => Math.max(1, Math.min(1440, Math.ceil(sec / 60)));
