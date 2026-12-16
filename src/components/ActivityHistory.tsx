import { useEffect, useState } from 'react';
import { supabase, errorText } from '../lib/supabase';
import { INTENSITY_LABELS, type Activity } from '../lib/types';
import { formatDay, formatMinutes, formatNumber } from '../lib/format';
import { inLastDays, thisWeek, totalMinutes } from '../lib/activities';
import { formatPace, isApprox, isRun, paceSec, runKm, runSeconds } from '../lib/running';
import { confirmDialog } from './ConfirmDialog';
import EmptyState from './EmptyState';

/** Alle Aktivitäten (inkl. automatisch erzeugter Krafttrainings) mit Statistik. */
export default function ActivityHistory({ userId, onAdd }: { userId: string; onAdd: () => void }) {
  const [items, setItems] = useState<Activity[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('activities')
      .select('*')
      .eq('user_id', userId)
      .order('activity_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(300)
      .then(({ data, error }) => (error ? setError(errorText(error)) : setItems(data as Activity[])));
  }, [userId]);

  async function remove(a: Activity) {
    const what = a.workout_id ? 'Dieses Workout inkl. aller Sätze' : 'Diese Aktivität';
    if (!(await confirmDialog(`${what} wirklich löschen?`))) return;
    const { error } = a.workout_id
      ? await supabase.from('workouts').delete().eq('id', a.workout_id) // löscht die Aktivität mit
      : await supabase.from('activities').delete().eq('id', a.id);
    if (error) return setError(errorText(error));
    setItems((xs) => xs!.filter((x) => x.id !== a.id));
  }

  const week = items ? thisWeek(items) : [];
  const month = items ? inLastDays(items, 30) : [];

  return (
    <>
      {items?.length !== 0 && <div className="stats">
        <div className="stat">
          <div className="stat-value">{items ? week.length : '–'}</div>
          <div className="stat-label">diese Woche · {formatMinutes(totalMinutes(week))}</div>
        </div>
        <div className="stat">
          <div className="stat-value">{items ? month.length : '–'}</div>
          <div className="stat-label">letzte 30 Tage · {formatMinutes(totalMinutes(month))}</div>
        </div>
      </div>}

      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="muted">Lädt …</p>}
      {items?.length === 0 && (
        <EmptyState emoji="🏃" title="Hier entsteht dein Verlauf" action={{ label: 'Aktivität eintragen', onClick: onAdd }}>
          Spaziergang, Lauf, Yoga oder Krafttraining: Alles, was du einträgst, steht hier mit Dauer und Datum. Fertige Workouts kommen von allein dazu.
        </EmptyState>
      )}

      {items?.map((a) => {
        const isOpen = open === a.id;
        return (
          <div className="card" key={a.id}>
            <button className="history-head" onClick={() => setOpen(isOpen ? null : a.id)} aria-expanded={isOpen}>
              <div>
                <div className="card-title">{a.type}</div>
                <div className="muted small">
                  {formatDay(a.activity_date)} · {a.duration_min}&nbsp;min
                  {a.distance_km ? ` · ${formatNumber(Number(a.distance_km))}\u00a0km` : ''}
                  {isRun(a) && runKm(a) ? ` · ${isApprox(a) ? 'ca. ' : ''}${formatPace(paceSec(runSeconds(a), runKm(a)))}` : ''}
                  {a.intensity ? ` · ${INTENSITY_LABELS[a.intensity]}` : ''}
                </div>
              </div>
              <span className="chevron">{isOpen ? '▴' : '▾'}</span>
            </button>
            {isOpen && (
              <div className="stack history-body">
                {a.note && <div>{a.note}</div>}
                {a.workout_id && <div className="muted small">Sätze und Gewichte siehst du unter „Krafttraining“.</div>}
                <button className="btn small danger" onClick={() => remove(a)}>Löschen</button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
