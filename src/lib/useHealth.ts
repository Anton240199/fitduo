// Gemeinsame Datenschicht für die Gesundheits-Widgets auf "Heute" (Phase 1).
// Lädt alles in einem Rutsch (parallele Abfragen), schreibt optimistisch und
// rollt bei Fehlern zurück. Kein Polling: neu geladen wird beim Öffnen, beim
// Zurückkehren in die App und wenn andere Teile Gewohnheiten ändern.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errorText } from './supabase';
import { fetchAll } from './fetchAll';
import { once } from './inflight';
import { addDaysB, berlinToday, isMissingTable, type Habit, type HabitLog } from './habits';
import type { Checkin } from './checkins';
import type { Drink, WaterLog } from './water';
import { logKey, logSet, type Supplement, type SupplementLog } from './supplements';
import { effectiveLink, type Routine, type RoutineStep, type StepContext } from './routines';
import type { StepsDay } from './types';

export const HABITS_CHANGED = 'fitduo:habit-logs';
/** Meldet anderen Komponenten, dass sich Gewohnheits-Logs geändert haben */
export const notifyHabits = (source: string) => window.dispatchEvent(new CustomEvent(HABITS_CHANGED, { detail: source }));

const WINDOW_DAYS = 62;

export type HealthStatus = 'loading' | 'ready' | 'missing' | 'error';

interface RoutineStepLog {
  step_id: string;
  date: string;
}

export interface HealthData {
  checkins: Checkin[];
  water: WaterLog[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  routines: Routine[];
  steps: RoutineStep[];
  stepLogs: RoutineStepLog[];
  habits: Habit[];
  habitLogs: HabitLog[];
  stepsDays: StepsDay[];
}

const EMPTY: HealthData = {
  checkins: [], water: [], supplements: [], supplementLogs: [], routines: [], steps: [], stepLogs: [], habits: [], habitLogs: [], stepsDays: [],
};

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

const habitLogsSince = (userId: string, from: string) =>
  fetchAll<HabitLog>((a, b) =>
    supabase.from('habit_logs').select('habit_id, user_id, date, done', { count: 'exact' }).eq('user_id', userId).gte('date', from).order('date').order('habit_id').range(a, b),
  );

export function useHealth(userId: string) {
  const [status, setStatus] = useState<HealthStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<HealthData>(EMPTY);
  const [today, setToday] = useState(berlinToday());
  const loaded = useRef(false);

  const load = useCallback(async () => {
    const from = addDaysB(berlinToday(), -WINDOW_DAYS);
    const [c, w, s, sl, r, st, stl, h, hl, sd] = await Promise.all([
      supabase.from('checkins').select('*').eq('user_id', userId).gte('date', from).order('date'),
      fetchAll<WaterLog>((a, b) =>
        supabase.from('water_logs').select('*', { count: 'exact' }).eq('user_id', userId).gte('date', from).order('created_at').order('id').range(a, b),
      ),
      supabase.from('supplements').select('*').eq('user_id', userId).order('position').order('created_at'),
      fetchAll<SupplementLog>((a, b) =>
        supabase
          .from('supplement_logs')
          .select('supplement_id, user_id, date, slot', { count: 'exact' })
          .eq('user_id', userId)
          .gte('date', from)
          .order('date')
          .order('supplement_id')
          .order('slot')
          .range(a, b),
      ),
      supabase.from('routines').select('*').eq('user_id', userId).order('position').order('created_at'),
      supabase.from('routine_steps').select('*').eq('user_id', userId).order('position'),
      fetchAll<RoutineStepLog>((a, b) =>
        supabase.from('routine_step_logs').select('step_id, date', { count: 'exact' }).eq('user_id', userId).gte('date', from).order('date').order('step_id').range(a, b),
      ),
      once(`habits:${userId}`, () => supabase.from('habits').select('*').eq('user_id', userId).order('created_at')),
      habitLogsSince(userId, from),
      supabase.from('steps').select('id, user_id, day, steps, updated_at, source').eq('user_id', userId).gte('day', from).order('day'),
    ]);
    const results = [c, w, s, sl, r, st, stl, h, hl, sd];
    const err = results.find((x) => x.error)?.error;
    if (err) {
      if (isMissingTable(err.code)) setStatus('missing');
      else {
        setError(errorText(err));
        setStatus('error');
      }
      return;
    }
    setData({
      checkins: (c.data ?? []) as Checkin[],
      water: w.data ?? [],
      supplements: (s.data ?? []) as Supplement[],
      supplementLogs: sl.data ?? [],
      routines: (r.data ?? []) as Routine[],
      steps: (st.data ?? []) as RoutineStep[],
      stepLogs: stl.data ?? [],
      habits: (h.data ?? []) as Habit[],
      habitLogs: hl.data ?? [],
      stepsDays: (sd.data ?? []) as StepsDay[],
    });
    loaded.current = true;
    setStatus('ready');
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  // Tageswechsel und Rückkehr in die App: Datum prüfen und Daten auffrischen
  useEffect(() => {
    const onVisible = () => {
      setToday(berlinToday());
      if (document.visibilityState === 'visible' && loaded.current) load();
    };
    const id = window.setInterval(() => setToday(berlinToday()), 60000);
    document.addEventListener('visibilitychange', onVisible);
    const onHabits = (e: Event) => {
      if ((e as CustomEvent).detail !== 'health') reloadHabitLogs();
    };
    window.addEventListener(HABITS_CHANGED, onHabits);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(HABITS_CHANGED, onHabits);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  async function reloadHabitLogs() {
    const from = addDaysB(berlinToday(), -WINDOW_DAYS);
    const [h, hl] = await Promise.all([
      once(`habits:${userId}`, () => supabase.from('habits').select('*').eq('user_id', userId).order('created_at')),
      habitLogsSince(userId, from),
    ]);
    if (h.error || hl.error) return;
    setData((d) => ({ ...d, habits: h.data as Habit[], habitLogs: hl.data ?? [] }));
  }

  const patch = (fn: (d: HealthData) => HealthData) => setData(fn);
  const fail = (e: unknown) => setError(`Speichern hat nicht geklappt: ${errorText(e)}`);

  // ---------- Wasser ----------
  async function addWater(amount_ml: number, drink: Drink = 'wasser', date = today, routine_step_id: string | null = null) {
    setError(null);
    const row: WaterLog = { id: newId(), user_id: userId, date, amount_ml, drink, routine_step_id, created_at: new Date().toISOString() };
    patch((d) => ({ ...d, water: [...d.water, row] }));
    const { error } = await supabase.from('water_logs').insert({ id: row.id, user_id: userId, date, amount_ml, drink, routine_step_id });
    if (error) {
      patch((d) => ({ ...d, water: d.water.filter((x) => x.id !== row.id) }));
      fail(error);
      return null;
    }
    return row;
  }

  async function removeWater(id: string) {
    setError(null);
    const old = data.water.find((x) => x.id === id);
    patch((d) => ({ ...d, water: d.water.filter((x) => x.id !== id) }));
    const { error } = await supabase.from('water_logs').delete().eq('id', id);
    if (error && old) {
      patch((d) => ({ ...d, water: [...d.water, old] }));
      fail(error);
    }
  }

  async function updateWater(id: string, change: { amount_ml: number; drink: Drink }) {
    setError(null);
    const old = data.water.find((x) => x.id === id);
    patch((d) => ({ ...d, water: d.water.map((x) => (x.id === id ? { ...x, ...change } : x)) }));
    const { error } = await supabase.from('water_logs').update(change).eq('id', id);
    if (error && old) {
      patch((d) => ({ ...d, water: d.water.map((x) => (x.id === id ? old : x)) }));
      fail(error);
    }
  }

  // ---------- Check-in ----------
  async function saveCheckin(row: Omit<Checkin, 'id' | 'user_id'>) {
    setError(null);
    const { data: saved, error } = await supabase
      .from('checkins')
      .upsert({ ...row, user_id: userId }, { onConflict: 'user_id,date' })
      .select()
      .single();
    if (error) return errorText(error);
    patch((d) => ({ ...d, checkins: [...d.checkins.filter((x) => x.date !== row.date), saved as Checkin].sort((a, b) => a.date.localeCompare(b.date)) }));
    return null;
  }

  // ---------- Supplements ----------
  const supplementSet = useMemo(() => logSet(data.supplementLogs), [data.supplementLogs]);

  async function toggleIntake(supplementId: string, date: string, slot: number) {
    setError(null);
    const has = supplementSet.has(logKey(supplementId, date, slot));
    const row: SupplementLog = { supplement_id: supplementId, user_id: userId, date, slot };
    const without = (d: HealthData) => d.supplementLogs.filter((l) => !(l.supplement_id === supplementId && l.date === date && l.slot === slot));
    patch((d) => ({ ...d, supplementLogs: has ? without(d) : [...d.supplementLogs, row] }));
    const { error } = has
      ? await supabase.from('supplement_logs').delete().eq('supplement_id', supplementId).eq('date', date).eq('slot', slot)
      : await supabase.from('supplement_logs').upsert(row, { onConflict: 'supplement_id,date,slot' });
    if (error) {
      patch((d) => ({ ...d, supplementLogs: has ? [...without(d), row] : without(d) }));
      fail(error);
    }
    return !has;
  }

  function upsertSupplement(s: Supplement) {
    patch((d) => ({ ...d, supplements: d.supplements.some((x) => x.id === s.id) ? d.supplements.map((x) => (x.id === s.id ? s : x)) : [...d.supplements, s] }));
  }

  // ---------- Gewohnheiten (für verknüpfte Routinen-Schritte) ----------
  async function setHabitDone(habitId: string, date: string, done: boolean) {
    setError(null);
    const prev = data.habitLogs.find((l) => l.habit_id === habitId && l.date === date);
    const rest = (d: HealthData) => d.habitLogs.filter((l) => !(l.habit_id === habitId && l.date === date));
    patch((d) => ({ ...d, habitLogs: done ? [...rest(d), { habit_id: habitId, user_id: userId, date, done: true }] : rest(d) }));
    const { error } = done
      ? await supabase.from('habit_logs').upsert({ habit_id: habitId, user_id: userId, date, done: true }, { onConflict: 'habit_id,date' })
      : await supabase.from('habit_logs').delete().eq('habit_id', habitId).eq('date', date);
    if (error) {
      patch((d) => ({ ...d, habitLogs: prev ? [...rest(d), prev] : rest(d) }));
      fail(error);
      return;
    }
    notifyHabits('health');
  }

  // ---------- Routinen ----------
  const ctx: StepContext = useMemo(() => {
    const habitLogs = new Map<string, boolean>();
    for (const l of data.habitLogs) habitLogs.set(`${l.habit_id}:${l.date}`, l.done);
    const waterSteps = new Set<string>();
    for (const w of data.water) if (w.routine_step_id) waterSteps.add(`${w.routine_step_id}:${w.date}`);
    return {
      habitLogs,
      supplementLogs: supplementSet,
      waterSteps,
      checkinDates: new Set(data.checkins.map((c) => c.date)),
      stepLogs: new Set(data.stepLogs.map((l) => `${l.step_id}:${l.date}`)),
    };
  }, [data.habitLogs, data.water, data.checkins, data.stepLogs, supplementSet]);

  /**
   * Schritt abhaken oder zurücknehmen. Verknüpfte Schritte schreiben in die
   * Quelle. Rückgabe: true = jetzt erledigt. Check-in-Schritte werden über
   * den Check-in selbst erledigt (Rückgabe "checkin").
   */
  async function toggleStep(step: RoutineStep, date: string, done: boolean): Promise<boolean | 'checkin'> {
    setError(null);
    switch (effectiveLink(step)) {
      case 'habit':
        await setHabitDone(step.habit_id!, date, !done);
        return !done;
      case 'supplement': {
        await toggleIntake(step.supplement_id!, date, step.supplement_slot ?? 0);
        return !done;
      }
      case 'water': {
        if (done) {
          const log = data.water.find((w) => w.routine_step_id === step.id && w.date === date);
          if (log) await removeWater(log.id);
          return false;
        }
        await addWater(step.water_ml!, 'wasser', date, step.id);
        return true;
      }
      case 'checkin':
        return 'checkin';
      default: {
        const rest = (d: HealthData) => d.stepLogs.filter((l) => !(l.step_id === step.id && l.date === date));
        patch((d) => ({ ...d, stepLogs: done ? rest(d) : [...rest(d), { step_id: step.id, date }] }));
        // routine_step_logs erlaubt kein UPDATE → einfaches Insert; existiert der Eintrag schon (23505), ist das Ziel erreicht
        const { error } = done
          ? await supabase.from('routine_step_logs').delete().eq('step_id', step.id).eq('date', date)
          : await supabase.from('routine_step_logs').insert({ step_id: step.id, user_id: userId, date });
        if (error && error.code !== '23505') {
          patch((d) => ({ ...d, stepLogs: done ? [...rest(d), { step_id: step.id, date }] : rest(d) }));
          fail(error);
          return done;
        }
        return !done;
      }
    }
  }

  function replaceRoutine(r: Routine, steps: RoutineStep[]) {
    patch((d) => ({
      ...d,
      routines: d.routines.some((x) => x.id === r.id) ? d.routines.map((x) => (x.id === r.id ? r : x)) : [...d.routines, r],
      steps: [...d.steps.filter((s) => s.routine_id !== r.id), ...steps],
    }));
  }

  // ---------- Schritte (Tageswert) ----------
  async function saveSteps(day: string, steps: number) {
    setError(null);
    const { data: saved, error } = await supabase
      .from('steps')
      .upsert({ user_id: userId, day, steps, source: 'manuell' }, { onConflict: 'user_id,day' })
      .select('id, user_id, day, steps, updated_at, source')
      .single();
    if (error) return errorText(error);
    patch((d) => ({ ...d, stepsDays: [...d.stepsDays.filter((x) => x.day !== day), saved as StepsDay] }));
    return null;
  }

  return {
    status,
    error,
    setError,
    data,
    today,
    reload: load,
    supplementSet,
    ctx,
    addWater,
    removeWater,
    updateWater,
    saveCheckin,
    toggleIntake,
    setHabitDone,
    upsertSupplement,
    toggleStep,
    replaceRoutine,
    saveSteps,
  };
}

export type Health = ReturnType<typeof useHealth>;
