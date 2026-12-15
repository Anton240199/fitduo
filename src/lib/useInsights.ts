// Datenzugriff für Phase 7 (Auswertungen). Liest nur vorhandene Tabellen –
// berechnet wird alles im Browser beim Öffnen, gespeichert wird nichts.
import { useCallback, useEffect, useState } from 'react';
import { errorText, supabase } from './supabase';
import { fetchAll } from './fetchAll';
import { addDaysB, berlinToday, isMissingTable, type Habit, type HabitLog } from './habits';
import { emptyContext, type Routine, type RoutineStep } from './routines';
import type { Checkin } from './checkins';
import type { DailyMetric } from './together';
import type { WorkoutLike } from './strength';
import type { Profile } from './types';
import type { ActLite, ChallengeLite, Dataset, GoalLite } from './insights';

export interface Loaded {
  ds: Dataset;
  names: { me: string; partner: string | null };
  /** frühester Tag mit Aktivität oder Schritten (für die Monatsliste) */
  firstData: string | null;
}

type Result<T> = { data: T[] | null; error: { code?: string; message: string } | null };

/** Fehlende Tabellen (ältere Migrationen) zählen als leer, andere Fehler brechen ab */
function rows<T>(r: Result<T>): T[] {
  if (r.error) {
    if (isMissingTable(r.error.code) || r.error.code === 'PGRST202' || r.error.code === '42703') return [];
    throw new Error(errorText(r.error as never));
  }
  return r.data ?? [];
}

const cache = new Map<string, { at: number; promise: Promise<Loaded> }>();
const TTL = 2 * 60 * 1000;

/**
 * Lädt alles für den Zeitraum [from, to]. Workouts zusätzlich ein Jahr davor
 * (Rekorde brauchen die Bestwerte), Kalender bis calTo (Ausblick).
 */
export function loadDataset(profile: Profile, from: string, to: string, calTo = to): Promise<Loaded> {
  const key = `${profile.id}:${from}:${to}:${calTo}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.promise;
  const promise = fetchDataset(profile, from, to, calTo);
  cache.set(key, { at: Date.now(), promise });
  promise.catch(() => cache.delete(key));
  return promise;
}

export function clearInsightCache() {
  cache.clear();
}

async function fetchDataset(profile: Profile, from: string, to: string, calTo: string): Promise<Loaded> {
  const me = profile.id;
  const today = berlinToday();
  const end = to > today ? today : to;
  const prFrom = addDaysB(from, -365);
  const [pa, met, acts, wo, ci, cal, hab, hl, rt, rs, rsl, sl, wl, goals, ch, first, firstSteps] = await Promise.all([
    // wie in App.tsx: es gibt nur zwei Profile, das andere ist der Partner
    supabase.from('profiles').select('id, name'),
    supabase.rpc('daily_metrics', { p_from: from, p_to: end }),
    fetchAll<ActLite>((a, b) =>
      supabase
        .from('activities')
        .select('id, user_id, type, activity_date, duration_min, distance_km, shared_event_id', { count: 'exact' })
        .gte('activity_date', addDaysB(from, -31))
        .lte('activity_date', end)
        .order('activity_date')
        .order('id')
        .range(a, b),
    ),
    supabase
      .from('workouts')
      .select('id, started_at, finished_at, sets(exercise_name, weight, reps, is_warmup)')
      .eq('user_id', me)
      .not('finished_at', 'is', null)
      .gte('started_at', `${prFrom}T00:00:00Z`)
      .lte('started_at', `${addDaysB(end, 1)}T00:00:00Z`)
      .order('started_at')
      .limit(500),
    supabase.from('checkins').select('*').eq('user_id', me).gte('date', from).lte('date', end),
    supabase.from('calendar_events').select('event_date').eq('user_id', me).eq('kind', 'training').gte('event_date', from).lte('event_date', calTo),
    supabase.from('habits').select('*').eq('user_id', me),
    fetchAll<HabitLog>((a, b) =>
      supabase.from('habit_logs').select('habit_id, user_id, date, done', { count: 'exact' }).eq('user_id', me).gte('date', from).lte('date', end).order('date').order('habit_id').range(a, b),
    ),
    supabase.from('routines').select('*').eq('user_id', me),
    supabase.from('routine_steps').select('*').eq('user_id', me),
    fetchAll<{ step_id: string; date: string }>((a, b) =>
      supabase.from('routine_step_logs').select('step_id, date', { count: 'exact' }).eq('user_id', me).gte('date', from).lte('date', end).order('date').order('step_id').range(a, b),
    ),
    supabase.from('supplement_logs').select('supplement_id, date, slot').eq('user_id', me).gte('date', from).lte('date', end),
    supabase.from('water_logs').select('routine_step_id, date').eq('user_id', me).not('routine_step_id', 'is', null).gte('date', from).lte('date', end),
    supabase.from('shared_goals').select('id, title, source, target, start_date, end_date, status, completed_at'),
    supabase.from('challenges').select('id, user_id, opponent, mode, title, status, ended_at, result'),
    supabase.from('activities').select('activity_date').eq('user_id', me).order('activity_date').limit(1),
    supabase.from('steps').select('day').eq('user_id', me).gt('steps', 0).order('day').limit(1),
  ]);

  const partner = rows(pa as Result<{ id: string; name: string | null }>).find((p) => p.id !== me) ?? null;
  const ids = [me, partner?.id].filter(Boolean) as string[];
  const habitLogs = rows(hl as Result<HabitLog>);
  const checkins = rows(ci as Result<Checkin>);

  const ctx = emptyContext();
  for (const l of habitLogs) ctx.habitLogs.set(`${l.habit_id}:${l.date}`, l.done);
  for (const l of rows(sl as Result<{ supplement_id: string; date: string; slot: number }>)) ctx.supplementLogs.add(`${l.supplement_id}:${l.date}:${l.slot}`);
  for (const l of rows(wl as Result<{ routine_step_id: string; date: string }>)) ctx.waterSteps.add(`${l.routine_step_id}:${l.date}`);
  for (const c of checkins) ctx.checkinDates.add(c.date);
  for (const l of rows(rsl as Result<{ step_id: string; date: string }>)) ctx.stepLogs.add(`${l.step_id}:${l.date}`);

  const f1 = rows(first as Result<{ activity_date: string }>)[0]?.activity_date ?? null;
  const f2 = rows(firstSteps as Result<{ day: string }>)[0]?.day ?? null;
  const firstData = f1 && f2 ? (f1 < f2 ? f1 : f2) : f1 ?? f2;

  return {
    ds: {
      me,
      partner: partner?.id ?? null,
      today,
      metrics: rows(met as Result<DailyMetric>).filter((m) => ids.includes(m.user_id)),
      activities: rows(acts as Result<ActLite>).filter((a) => ids.includes(a.user_id)),
      workouts: rows(wo as Result<WorkoutLike>),
      checkins,
      plannedTrainings: rows(cal as Result<{ event_date: string }>).map((e) => e.event_date),
      trainingGoal: profile.training_days_per_week ?? null,
      habits: rows(hab as Result<Habit>),
      habitLogs,
      routines: rows(rt as Result<Routine>),
      routineSteps: rows(rs as Result<RoutineStep>),
      ctx,
      goals: rows(goals as Result<GoalLite>),
      challenges: rows(ch as Result<ChallengeLite>),
    },
    names: { me: profile.name?.trim() || 'Du', partner: partner?.name?.trim() || (partner ? 'Partner' : null) },
    firstData,
  };
}

/** Ausgeblendete Insights (pro Gerät) */
const DISMISS_KEY = 'insights-aus';
export function readDismissed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}
export function writeDismissed(s: Set<string>) {
  try {
    // nur die letzten 200 merken
    localStorage.setItem(DISMISS_KEY, JSON.stringify([...s].slice(-200)));
  } catch {
    /* egal */
  }
}

export function useDismissed() {
  const [dismissed, setDismissed] = useState<Set<string>>(readDismissed);
  const dismiss = useCallback((key: string) => {
    setDismissed((d) => {
      const n = new Set(d);
      n.add(key);
      writeDismissed(n);
      return n;
    });
  }, []);
  const restore = useCallback((key?: string) => {
    setDismissed((d) => {
      const n = new Set(d);
      if (key) n.delete(key);
      else n.clear();
      writeDismissed(n);
      return n;
    });
  }, []);
  return { dismissed, dismiss, restore };
}

/** Datensatz der letzten 9 Wochen (Insights + Wochenreports); lädt neu beim Zurückkehren */
export function useRecentDataset(profile: Profile) {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; data: Loaded | null; error: string | null }>({ status: 'loading', data: null, error: null });
  const load = useCallback(
    (fresh = false) => {
      const today = berlinToday();
      if (fresh) clearInsightCache();
      const from = addDaysB(today, -69);
      loadDataset(profile, from, today, addDaysB(today, 40))
        .then((data) => setState({ status: 'ready', data, error: null }))
        .catch((e: Error) => setState((s) => ({ status: s.data ? 'ready' : 'error', data: s.data, error: e.message })));
    },
    [profile],
  );
  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === 'visible' && load(true);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);
  return { ...state, reload: () => load(true) };
}
