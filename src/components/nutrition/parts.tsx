import { useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { addDaysB, berlinToday, formatDateB, isoWeekday, mondayOf, WEEKDAYS } from '../../lib/habits';
import { MEAL_SHORT, MEALS, refColumns, type AnyRecipe } from '../../lib/nutrition';
import { count } from '../../lib/text';
import type { MealCategory } from '../../lib/types';
import type { GoalFit } from '../../lib/recipes';

/** Rezeptbild: Foto (eigene Rezepte) oder Emoji auf Farbfläche */
export function RecipeThumb({ recipe, photos, large }: { recipe: AnyRecipe; photos: Record<string, string>; large?: boolean }) {
  const url = recipe.photo_path ? photos[recipe.photo_path] : undefined;
  const cls = large ? 'recipe-hero' : 'recipe-emoji';
  if (url) {
    return (
      <span className={`${cls} has-photo`} aria-hidden="true">
        <img src={url} alt="" loading="lazy" />
      </span>
    );
  }
  return (
    <span className={`${cls}${recipe.color ? '' : ' no-color'}`} style={recipe.color ? { background: recipe.color } : undefined} aria-hidden="true">
      {large ? <span className="recipe-hero-emoji">{recipe.emoji}</span> : recipe.emoji}
    </span>
  );
}

/** − n + für Portionen */
export function Stepper({ value, onChange, min = 1, max = 12, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="icon-btn" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`${label} verringern`}>−</button>
      <span className="stepper-value" aria-live="polite">{value}</span>
      <button type="button" className="icon-btn" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`${label} erhöhen`}>+</button>
    </div>
  );
}

/** Tag (diese/nächste Woche) und Mahlzeit wählen */
export function DayMealPicker({ date, meal, onDate, onMeal }: { date: string; meal: MealCategory; onDate: (d: string) => void; onMeal: (m: MealCategory) => void }) {
  const today = berlinToday();
  const [week, setWeek] = useState(() => mondayOf(date));
  const thisMonday = mondayOf(today);
  const days = Array.from({ length: 7 }, (_, i) => addDaysB(week, i));
  return (
    <>
      <div className="segmented">
        <button type="button" aria-pressed={week === thisMonday} className={week === thisMonday ? 'active' : ''} onClick={() => setWeek(thisMonday)}>Diese Woche</button>
        <button type="button" aria-pressed={week === addDaysB(thisMonday, 7)} className={week === addDaysB(thisMonday, 7) ? 'active' : ''} onClick={() => setWeek(addDaysB(thisMonday, 7))}>Nächste Woche</button>
      </div>
      <div className="day-chips" role="group" aria-label="Tag">
        {days.map((d) => (
          <button
            key={d}
            type="button"
            className={`day-chip${d === date ? ' active' : ''}${d === today ? ' today' : ''}`}
            aria-pressed={d === date}
            onClick={() => onDate(d)}
          >
            <span className="small">{WEEKDAYS[isoWeekday(d) - 1]}</span>
            <strong>{formatDateB(d, { day: 'numeric' })}</strong>
          </button>
        ))}
      </div>
      <div className="segmented" role="group" aria-label="Mahlzeit">
        {MEALS.map((m) => (
          <button type="button" key={m} aria-pressed={meal === m} className={meal === m ? 'active' : ''} onClick={() => onMeal(m)}>{MEAL_SHORT[m]}</button>
        ))}
      </div>
    </>
  );
}

/** Ein Rezept in den Wochenplan legen */
export function AddToPlanSheet({ userId, recipe, onClose }: { userId: string; recipe: AnyRecipe; onClose: (saved: string | null) => void }) {
  const today = berlinToday();
  const [date, setDate] = useState(today);
  const [meal, setMeal] = useState<MealCategory>(recipe.category);
  const [servings, setServings] = useState(recipe.servings || 2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('meal_plan').insert({ user_id: userId, plan_date: date, meal, servings, ...refColumns(recipe.ref) });
    setBusy(false);
    if (error) return setError(errorText(error));
    onClose(`${WEEKDAYS[isoWeekday(date) - 1]}, ${formatDateB(date)} · ${MEAL_SHORT[meal]}`);
  }

  return (
    <Sheet title="In den Wochenplan" onClose={() => onClose(null)} busy={busy}>
      <p className="muted small">{recipe.emoji} {recipe.title}</p>
      <DayMealPicker date={date} meal={meal} onDate={setDate} onMeal={setMeal} />
      <div className="row between">
        <span>Portionen (für die Einkaufsliste)</span>
        <Stepper value={servings} onChange={setServings} label="Portionen" />
      </div>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Einplanen'}</button>
    </Sheet>
  );
}

export function recipeMeta(r: AnyRecipe): string {
  const parts: string[] = [];
  if (r.time_min) parts.push(`${r.time_min}\u00A0min`);
  if (r.kcal !== null) parts.push(`ca.\u00A0${r.kcal}\u00A0kcal`);
  if (r.protein_g !== null) parts.push(`ca.\u00A0${r.protein_g}\u00A0g\u00A0Eiweiß`);
  return parts.join(' · ') || count(r.servings, 'Portion', 'Portionen');
}

export function FitBadges({ fit }: { fit?: GoalFit }) {
  if (!fit || (!fit.protein && !fit.kcal)) return null;
  return (
    <span className="badges">
      {fit.protein && <span className="badge">Passt zu deinem Eiweißziel</span>}
      {fit.kcal && <span className="badge">Passt zu deinem Kalorienziel</span>}
    </span>
  );
}

export function HeartButton({ active, onClick, title }: { active: boolean; onClick: () => void; title: string }) {
  return (
    <button
      className={active ? 'heart active' : 'heart'}
      onClick={onClick}
      aria-pressed={active}
      aria-label={active ? `${title} aus Favoriten entfernen` : `${title} zu Favoriten hinzufügen`}
    >
      {active ? '♥' : '♡'}
    </button>
  );
}
