// Datenzugriff für den Glow-up-Modus (ab Migration 010). Ein Rutsch paralleler
// Abfragen, eigene Aufgaben werden optimistisch abgehakt. Kein Polling: neu
// geladen wird beim Öffnen und beim Zurückkehren in die App.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorText, supabase } from './supabase';
import { berlinToday, isMissingTable } from './habits';
import { doneKey, timeline, type Pause, type Program, type Reflection, type Task } from './glowup';

export const MISSING_010 = 'Der Glow-up-Modus braucht Migration 010 (siehe README).';

export interface GlowupData {
  programs: Program[];
  current: Program | null;
  tasks: Task[];
  pauses: Pause[];
  reflections: Reflection[];
  /** erledigt: eigene Abhak-Einträge + automatisch erfüllte Aufgaben */
  done: Set<string>;
}

type Status = 'loading' | 'ready' | 'missing' | 'error';

/** Alles zu einem Programm laden (auch für die Ansicht früherer Programme) */
export async function loadProgramDetails(p: Program) {
  const [t, pa, r] = await Promise.all([
    supabase.from('glowup_tasks').select('*').eq('program_id', p.id).order('position').order('created_at'),
    supabase.from('glowup_pauses').select('id, program_id, start_date, end_date').eq('program_id', p.id).order('start_date'),
    supabase.from('glowup_reflections').select('*').eq('program_id', p.id).order('week_no'),
  ]);
  const err = t.error ?? pa.error ?? r.error;
  if (err) return { error: errorText(err) };
  const tasks = t.data as Task[];
  const pauses = pa.data as Pause[];
  const today = berlinToday();
  const tl = timeline(p, pauses, today);
  const to = tl.endDate < today ? tl.endDate : today;
  const done = new Set<string>();
  if (tasks.length && p.start_date <= today) {
    const own = tasks.filter((x) => x.kind === 'eigen').map((x) => x.id);
    const [logs, auto] = await Promise.all([
      own.length
        ? supabase.from('glowup_task_logs').select('task_id, date').in('task_id', own).gte('date', p.start_date).lte('date', to)
        : Promise.resolve({ data: [] as { task_id: string; date: string }[], error: null }),
      supabase.rpc('glowup_status', { p_program: p.id, p_from: p.start_date, p_to: to }),
    ]);
    const e2 = logs.error ?? auto.error;
    if (e2) return { error: errorText(e2) };
    for (const l of (logs.data ?? []) as { task_id: string; date: string }[]) done.add(doneKey(l.task_id, l.date));
    for (const a of (auto.data ?? []) as { task_id: string; day: string }[]) done.add(doneKey(a.task_id, a.day));
  }
  return { tasks, pauses, reflections: r.data as Reflection[], done, error: null as string | null };
}

export function useGlowup(userId: string) {
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<GlowupData>({ programs: [], current: null, tasks: [], pauses: [], reflections: [], done: new Set() });
  const loaded = useRef(false);
  const pending = useRef(new Set<string>());

  const load = useCallback(async () => {
    const { data: rows, error: e } = await supabase
      .from('glowup_programs')
      .select('*')
      .eq('user_id', userId)
      .order('start_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (e) {
      if (isMissingTable(e.code)) return setStatus('missing');
      setError(errorText(e));
      return setStatus('error');
    }
    const programs = rows as Program[];
    const current = programs.find((p) => p.status === 'aktiv') ?? null;
    if (!current) {
      setData({ programs, current: null, tasks: [], pauses: [], reflections: [], done: new Set() });
    } else {
      const d = await loadProgramDetails(current);
      if (d.error !== null) {
        setError(d.error);
        return setStatus('error');
      }
      setData({ programs, current, tasks: d.tasks!, pauses: d.pauses!, reflections: d.reflections!, done: d.done! });
    }
    setError(null);
    loaded.current = true;
    setStatus('ready');
  }, [userId]);

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === 'visible' && loaded.current && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  /** Eigene Aufgabe abhaken / zurücknehmen (optimistisch, bei Fehler zurück) */
  const toggle = useCallback(
    async (task: Task, day: string) => {
      const key = doneKey(task.id, day);
      if (task.kind !== 'eigen' || pending.current.has(key)) return;
      pending.current.add(key);
      const wasDone = data.done.has(key);
      const flip = (on: boolean) =>
        setData((d) => {
          const next = new Set(d.done);
          if (on) next.add(key);
          else next.delete(key);
          return { ...d, done: next };
        });
      flip(!wasDone);
      const res = wasDone
        ? await supabase.from('glowup_task_logs').delete().eq('task_id', task.id).eq('date', day)
        : await supabase.from('glowup_task_logs').insert({ task_id: task.id, user_id: userId, date: day });
      pending.current.delete(key);
      if (res.error) {
        flip(wasDone);
        setError(`Speichern hat nicht geklappt: ${errorText(res.error)}`);
      } else setError(null);
      return !wasDone;
    },
    [data.done, userId],
  );

  const today = berlinToday();
  const { current, pauses } = data;
  const tl = useMemo(() => (current ? timeline(current, pauses, today) : null), [current, pauses, today]);

  return { status, error, setError, data, tl, today, reload: load, toggle };
}
