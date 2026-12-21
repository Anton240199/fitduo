import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { WEEKDAYS, type Habit } from '../../lib/habits';
import type { Routine } from '../../lib/routines';
import { ALL_DAYS, KIND_HINT, MAX_TASKS, areaInfo, suggestionsFor, type Area, type TaskKind } from '../../lib/glowup';
import { Glyph } from '../Icon';

/** Aufgabe vor dem Speichern */
export interface TaskDraft {
  title: string;
  emoji: string;
  area: Area;
  kind: TaskKind;
  ref_id: string | null;
  days: number[];
}

export const draftKey = (d: Pick<TaskDraft, 'kind' | 'ref_id' | 'title'>) =>
  d.ref_id ? `${d.kind}:${d.ref_id}` : `${d.kind}:${d.title.trim().toLowerCase()}`;

/** Eigene Gewohnheiten (nur mit festen Wochentagen) und Routinen zum Verknüpfen */
export function useLinkables(userId: string) {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  useEffect(() => {
    (async () => {
      const [h, r] = await Promise.all([
        supabase.from('habits').select('*').eq('user_id', userId).eq('archived', false).order('created_at'),
        supabase.from('routines').select('*').eq('user_id', userId).eq('archived', false).order('position'),
      ]);
      if (!h.error) setHabits((h.data as Habit[]).filter((x) => x.schedule.kind === 'days'));
      if (!r.error) setRoutines(r.data as Routine[]);
    })();
  }, [userId]);
  return { habits, routines };
}

const dayText = (days: number[]) =>
  days.length === 7 ? 'täglich' : [...days].sort((a, b) => a - b).map((d) => WEEKDAYS[d - 1]).join(', ');

interface Props {
  userId: string;
  areas: Area[];
  /** bereits gewählte bzw. vorhandene Aufgaben (Schlüssel aus draftKey) */
  chosen: Set<string>;
  count: number;
  onAdd: (d: TaskDraft) => void;
  onRemove?: (key: string) => void;
}

/**
 * Aufgaben auswählen: Vorschläge der gewählten Bereiche, eigene Gewohnheiten
 * und Routinen verknüpfen, eigene Aufgabe anlegen.
 */
export default function TaskPicker({ userId, areas, chosen, count, onAdd, onRemove }: Props) {
  const { habits, routines } = useLinkables(userId);
  const [linkArea, setLinkArea] = useState<Area>(areas[0]);
  const [title, setTitle] = useState('');
  const [area, setArea] = useState<Area>(areas[0]);
  const [days, setDays] = useState<number[]>(ALL_DAYS);
  const full = count >= MAX_TASKS;

  useEffect(() => {
    if (!areas.includes(linkArea)) setLinkArea(areas[0]);
    if (!areas.includes(area)) setArea(areas[0]);
  }, [areas, linkArea, area]);

  function toggle(d: TaskDraft) {
    const k = draftKey(d);
    if (chosen.has(k)) onRemove?.(k);
    else if (!full) onAdd(d);
  }

  function addCustom() {
    const t = title.trim();
    if (!t || full || !days.length) return;
    onAdd({ title: t.slice(0, 60), emoji: areaInfo(area).emoji, area, kind: 'eigen', ref_id: null, days });
    setTitle('');
    setDays(ALL_DAYS);
  }

  const suggestions = suggestionsFor(areas);

  return (
    <div className="stack">
      <p className="muted small">
        {count} von {MAX_TASKS} Aufgaben. Lieber wenige, die du wirklich schaffst – ein Tag gilt ab 80&nbsp;% als geschafft.
      </p>

      <div className="stack">
        <div className="card-title small-title">Vorschläge</div>
        <ul className="plain pick-list">
          {suggestions.map((s) => {
            const on = chosen.has(draftKey(s as TaskDraft));
            return (
              <li key={s.title}>
                <button className={`pick-row${on ? ' on' : ''}`} aria-pressed={on} disabled={on ? !onRemove : full} onClick={() => toggle({ ...s, ref_id: null })}>
                  <span className="pick-check" aria-hidden="true">{on ? '✓' : '+'}</span>
                  <span className="pick-text">
                    <span><Glyph e={s.emoji} /> {s.title}</span>
                    <span className="muted small">{areaInfo(s.area).label} · {dayText(s.days)} · {KIND_HINT[s.kind]}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {(habits.length > 0 || routines.length > 0) && (
        <div className="stack">
          <div className="card-title small-title">Bestehendes verknüpfen</div>
          <p className="muted small">Wird automatisch erledigt, sobald du die Gewohnheit abhakst bzw. die Routine komplett ist – kein doppelter Eintrag.</p>
          {areas.length > 1 && (
            <label>
              <span>Bereich für Verknüpfungen</span>
              <select value={linkArea} onChange={(e) => setLinkArea(e.target.value as Area)}>
                {areas.map((a) => (
                  <option key={a} value={a}>{areaInfo(a).emoji} {areaInfo(a).label}</option>
                ))}
              </select>
            </label>
          )}
          <ul className="plain pick-list">
            {habits.map((h) => {
              const d: TaskDraft = { title: h.name.slice(0, 60), emoji: h.emoji, area: linkArea, kind: 'gewohnheit', ref_id: h.id, days: h.schedule.kind === 'days' ? h.schedule.days : ALL_DAYS };
              const on = chosen.has(draftKey(d));
              return (
                <li key={h.id}>
                  <button className={`pick-row${on ? ' on' : ''}`} aria-pressed={on} disabled={!on && full} onClick={() => toggle(d)}>
                    <span className="pick-check" aria-hidden="true">{on ? '✓' : '+'}</span>
                    <span className="pick-text">
                      <span><Glyph e={h.emoji} /> {h.name}</span>
                      <span className="muted small">Gewohnheit · {dayText(d.days)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {routines.map((r) => {
              const d: TaskDraft = { title: r.name.slice(0, 60), emoji: r.emoji, area: linkArea, kind: 'routine', ref_id: r.id, days: r.days };
              const on = chosen.has(draftKey(d));
              return (
                <li key={r.id}>
                  <button className={`pick-row${on ? ' on' : ''}`} aria-pressed={on} disabled={!on && full} onClick={() => toggle(d)}>
                    <span className="pick-check" aria-hidden="true">{on ? '✓' : '+'}</span>
                    <span className="pick-text">
                      <span><Glyph e={r.emoji} /> {r.name}</span>
                      <span className="muted small">Routine · {dayText(r.days)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="stack">
        <div className="card-title small-title">Eigene Aufgabe</div>
        <label>
          <span>Was möchtest du tun?</span>
          <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Zahnseide benutzen" />
        </label>
        {areas.length > 1 && (
          <label>
            <span>Bereich</span>
            <select value={area} onChange={(e) => setArea(e.target.value as Area)}>
              {areas.map((a) => (
                <option key={a} value={a}>{areaInfo(a).emoji} {areaInfo(a).label}</option>
              ))}
            </select>
          </label>
        )}
        <div className="day-pick" role="group" aria-label="Wochentage">
          {WEEKDAYS.map((w, i) => {
            const on = days.includes(i + 1);
            return (
              <button key={w} className={`chip${on ? ' active' : ''}`} aria-pressed={on} onClick={() => setDays(on ? days.filter((x) => x !== i + 1) : [...days, i + 1])}>
                {w}
              </button>
            );
          })}
        </div>
        <button className="btn secondary" disabled={!title.trim() || full || !days.length} onClick={addCustom}>
          + Hinzufügen
        </button>
        {full && <p className="muted small">Das Maximum von {MAX_TASKS} Aufgaben ist erreicht.</p>}
      </div>
    </div>
  );
}

