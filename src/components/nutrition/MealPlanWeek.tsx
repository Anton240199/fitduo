import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sheet from '../Sheet';
import { errorText, supabase } from '../../lib/supabase';
import { addDaysB, berlinToday, formatDateB, isoWeekday, mondayOf, WEEKDAYS } from '../../lib/habits';
import {
  MEAL_SHORT,
  MEALS,
  buildShoppingList,
  dayNutrition,
  planShoppingLines,
  refColumns,
  refOf,
  type AnyRecipe,
  type PlanEntry,
} from '../../lib/nutrition';
import type { MealCategory, Profile } from '../../lib/types';
import type { RecipesData } from '../../lib/useRecipes';
import { DayMealPicker, RecipeThumb, Stepper } from './parts';
import { count } from '../../lib/text';
import { Glyph } from '../Icon';

interface Props {
  userId: string;
  partner: Profile | null;
  data: RecipesData;
  onOpen: (ref: string) => void;
  onShopping: () => void;
}

const fmt = (n: number) => n.toLocaleString('de-DE');

/** Wochen-Speiseplan Mo–So mit Nährwerten pro Tag und Einkaufsliste per Knopfdruck. */
export default function MealPlanWeek({ userId, partner, data, onOpen, onShopping, addToday }: Props & { /** Schnelleingabe: Auswahl für heute sofort öffnen */ addToday?: boolean }) {
  const today = berlinToday();
  const [week, setWeek] = useState(() => mondayOf(today));
  const [entries, setEntries] = useState<PlanEntry[] | null>(null);
  const [showPartner, setShowPartner] = useState(false);
  const [adding, setAdding] = useState<string | null>(() => (addToday ? today : null));
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<PlanEntry | null>(null);
  const [shopMsg, setShopMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const undoTimer = useRef<number | undefined>(undefined);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysB(week, i)), [week]);

  const load = useCallback(async () => {
    setEntries(null);
    const { data: rows, error } = await supabase
      .from('meal_plan')
      .select('*')
      .gte('plan_date', week)
      .lte('plan_date', addDaysB(week, 6))
      .order('created_at');
    if (error) return setError(errorText(error));
    setEntries(rows as PlanEntry[]);
  }, [week]);

  useEffect(() => {
    load();
    setShopMsg(null);
  }, [load]);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  const mine = useMemo(() => (entries ?? []).filter((e) => e.user_id === userId), [entries, userId]);
  const theirs = useMemo(() => (entries ?? []).filter((e) => e.user_id !== userId), [entries, userId]);

  async function remove(e: PlanEntry) {
    setEntries((xs) => (xs ?? []).filter((x) => x.id !== e.id));
    const { error } = await supabase.from('meal_plan').delete().eq('id', e.id);
    if (error) {
      setError(errorText(error));
      return load();
    }
    setUndo(e);
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), 8000);
  }

  async function restore() {
    if (!undo) return;
    const e = undo;
    setUndo(null);
    const { error } = await supabase.from('meal_plan').insert(e);
    if (error) setError(errorText(error));
    load();
  }

  async function makeShoppingList() {
    setBusy(true);
    setShopMsg(null);
    setError(null);
    const list = buildShoppingList(planShoppingLines(mine, data.byRef));
    // Alte, noch nicht abgehakte Plan-Einträge dieser Woche ersetzen; manuelle und erledigte bleiben
    const del = await supabase.from('shopping_items').delete().eq('user_id', userId).eq('source', 'plan').eq('week_start', week).eq('checked', false);
    if (del.error) {
      setBusy(false);
      return setError(errorText(del.error));
    }
    if (list.length) {
      const ins = await supabase
        .from('shopping_items')
        .insert(list.map((e) => ({ user_id: userId, name: e.name.slice(0, 80), amount: e.amount.slice(0, 80), source: 'plan', week_start: week })));
      if (ins.error) {
        setBusy(false);
        return setError(errorText(ins.error));
      }
    }
    setBusy(false);
    setShopMsg(list.length ? `${count(list.length, 'Zutat', 'Zutaten')} auf der Einkaufsliste.` : 'Im Plan sind keine Rezepte mit Zutaten.');
  }

  const recipeCount = mine.filter((e) => refOf(e)).length;
  const isThisWeek = week === mondayOf(today);

  return (
    <>
      <div className="week-nav">
        <button className="icon-btn" onClick={() => setWeek(addDaysB(week, -7))} aria-label="Vorherige Woche">‹</button>
        <div className="week-title">
          <strong>{isThisWeek ? 'Diese Woche' : week === addDaysB(mondayOf(today), 7) ? 'Nächste Woche' : `Woche ab ${formatDateB(week)}`}</strong>
          <span className="muted small">{formatDateB(week)} – {formatDateB(addDaysB(week, 6))}</span>
        </div>
        <button className="icon-btn" onClick={() => setWeek(addDaysB(week, 7))} aria-label="Nächste Woche">›</button>
      </div>

      {partner && (
        <label className="switch-row plan-partner">
          <span className="switch-title">Plan von {partner.name || 'deinem Partner'} mit anzeigen</span>
          <input type="checkbox" className="switch" checked={showPartner} onChange={(e) => setShowPartner(e.target.checked)} />
        </label>
      )}

      {error && <p className="error">{error}</p>}
      {!entries && !error && (
        <div className="stack">
          <div className="skel-block" />
          <div className="skel-block" />
        </div>
      )}

      {entries && mine.length === 0 && (
        <div className="card stack empty-state">
          <div className="empty-emoji"><Glyph e="📅" /></div>
          <div className="card-title">Noch nichts geplant</div>
          <p className="muted">Tippe bei einem Tag auf „+ Gericht“ oder wähle bei einem Rezept „In den Wochenplan“. Daraus entsteht mit einem Tipp deine Einkaufsliste.</p>
        </div>
      )}

      {entries && (
        <div className="card plan-week">
        {days.map((d) => {
          const dayMine = mine.filter((e) => e.plan_date === d).sort((a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal));
          const dayTheirs = showPartner ? theirs.filter((e) => e.plan_date === d).sort((a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal)) : [];
          const n = dayNutrition(dayMine, data.byRef);
          return (
            <section key={d} className={`stack plan-day${d === today ? ' today' : ''}${d < today ? ' past' : ''}`} aria-label={`${WEEKDAYS[isoWeekday(d) - 1]}, ${formatDateB(d)}`}>
              <div className="card-head">
                <div>
                  <div className="card-title">{WEEKDAYS[isoWeekday(d) - 1]}, {formatDateB(d)}{d === today && <span className="plan-today">heute</span>}</div>
                  {dayMine.length > 0 && (
                    <div className="muted small">
                      {n.kcal > 0 ? `ca. ${fmt(n.kcal)}\u00a0kcal · ${fmt(n.protein)}\u00a0g Eiweiß` : 'ohne Nährwerte'}
                      {n.kcal > 0 && n.unknown > 0 ? ` · ${n.unknown} ohne Angabe` : ''}
                    </div>
                  )}
                </div>
                <button className="btn-link" onClick={() => setAdding(d)}>+ Gericht</button>
              </div>
              {dayMine.length > 0 && (
                <ul className="plain plan-list">
                  {dayMine.map((e) => (
                    <PlanRow key={e.id} entry={e} recipe={refOf(e) ? data.byRef.get(refOf(e)!) : undefined} photos={data.photos} onOpen={onOpen} onRemove={() => remove(e)} />
                  ))}
                </ul>
              )}
              {dayTheirs.length > 0 && (
                <ul className="plain plan-list partner">
                  {dayTheirs.map((e) => (
                    <PlanRow key={e.id} entry={e} recipe={refOf(e) ? data.byRef.get(refOf(e)!) : undefined} photos={data.photos} onOpen={onOpen} partnerName={partner?.name || 'Partner'} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
        </div>
      )}

      {entries && (
        <div className="card stack">
          <div className="card-title"><Glyph e="🛒" /> Einkaufsliste</div>
          <p className="muted small">
            {recipeCount === 0
              ? 'Plane erst ein Gericht, dann stellt FitDuo die Zutaten zusammen.'
              : `Alle Zutaten deiner ${recipeCount} geplanten ${recipeCount === 1 ? 'Mahlzeit' : 'Mahlzeiten'}, passend zu den Portionen. Neu erstellt ersetzt nur offene Plan-Zutaten – selbst eingetragene und abgehakte bleiben.`}
          </p>
          <button className="btn" disabled={busy || recipeCount === 0} onClick={makeShoppingList}>{busy ? 'Erstellt …' : 'Einkaufsliste erstellen'}</button>
          {shopMsg && (
            <div className="row between" role="status">
              <span className="success small">{shopMsg}</span>
              <button className="btn-link" onClick={onShopping}>Ansehen ›</button>
            </div>
          )}
        </div>
      )}

      {adding && (
        <PlanEntrySheet
          userId={userId}
          date={adding}
          data={data}
          onClose={(saved) => {
            setAdding(null);
            if (saved) load();
          }}
        />
      )}

      {undo && (
        <div className="undo-toast" role="status">
          <span>Aus dem Plan entfernt</span>
          <button className="btn-link" onClick={restore}>Rückgängig</button>
        </div>
      )}
    </>
  );
}

function PlanRow({
  entry: e,
  recipe,
  photos,
  onOpen,
  onRemove,
  partnerName,
}: {
  entry: PlanEntry;
  recipe?: AnyRecipe;
  photos: Record<string, string>;
  onOpen: (ref: string) => void;
  onRemove?: () => void;
  partnerName?: string;
}) {
  const title = recipe?.title ?? e.title ?? 'Gelöschtes Rezept';
  return (
    <li className="plan-row">
      <button className="plan-open" disabled={!recipe} onClick={() => recipe && onOpen(recipe.ref)}>
        {recipe ? <RecipeThumb recipe={recipe} photos={photos} /> : <span className="recipe-emoji no-color" aria-hidden="true"><Glyph e="🍴" /></span>}
        <span className="plan-text">
          <span className="muted small">{MEAL_SHORT[e.meal]}{partnerName ? ` · ${partnerName}` : ''}</span>
          <span className="plan-title">{title}</span>
          {recipe && <span className="muted small">{e.servings} {e.servings === 1 ? 'Portion' : 'Portionen'}</span>}
        </span>
      </button>
      {onRemove && (
        <button className="icon-btn ghost" onClick={onRemove} aria-label={`${title} aus dem Plan entfernen`}>✕</button>
      )}
    </li>
  );
}

function PlanEntrySheet({ userId, date: initialDate, data, onClose }: { userId: string; date: string; data: RecipesData; onClose: (saved: boolean) => void }) {
  const [date, setDate] = useState(initialDate);
  const [meal, setMeal] = useState<MealCategory>('abend');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<AnyRecipe | null>(null);
  const [freeText, setFreeText] = useState(false);
  const [servings, setServings] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data.linkable.filter((r) => !q || r.title.toLowerCase().includes(q) || r.ingredients.some((i) => i.name.toLowerCase().includes(q)));
    // passende Mahlzeit, Favoriten und eigene zuerst
    const score = (r: AnyRecipe) => (r.category === meal ? 4 : 0) + (data.favs.has(r.ref) ? 2 : 0) + (r.own ? 1 : 0);
    return list.sort((a, b) => score(b) - score(a) || a.sort - b.sort).slice(0, 12);
  }, [query, data.linkable, data.favs, meal]);

  async function save() {
    setError(null);
    if (!picked && !(freeText && query.trim())) return setError('Bitte ein Rezept wählen oder einen eigenen Eintrag schreiben.');
    setBusy(true);
    const cols = picked ? refColumns(picked.ref) : { recipe_id: null, user_recipe_id: null };
    const row: { user_id: string; plan_date: string; meal: MealCategory; servings: number; recipe_id: string | null; user_recipe_id: string | null; title: string | null } = {
      user_id: userId,
      plan_date: date,
      meal,
      servings,
      ...cols,
      title: picked ? null : query.trim().slice(0, 80),
    };
    const { error } = await supabase.from('meal_plan').insert(row);
    setBusy(false);
    if (error) return setError(errorText(error));
    onClose(true);
  }

  return (
    <Sheet title="Gericht einplanen" onClose={() => onClose(false)} busy={busy}>
      <DayMealPicker date={date} meal={meal} onDate={setDate} onMeal={setMeal} />
      {picked ? (
        <div className="picked-row">
          <span>{picked.emoji} {picked.title}</span>
          <button className="btn-link" onClick={() => setPicked(null)}>Ändern</button>
        </div>
      ) : (
        <>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rezept suchen oder eigenen Eintrag schreiben" aria-label="Rezept suchen" autoFocus />
          <ul className="plain pick-list">
            {results.map((r) => (
              <li key={r.ref}>
                <button
                  className="pick-row"
                  onClick={() => {
                    setPicked(r);
                    setServings(r.servings || 2);
                    setFreeText(false);
                  }}
                >
                  <span aria-hidden="true">{r.emoji}</span>
                  <span className="pick-title">{r.title}</span>
                  <span className="muted small">{data.favs.has(r.ref) ? <Glyph e="♥" /> : r.own ? 'Eigenes' : ''}</span>
                </button>
              </li>
            ))}
          </ul>
          {query.trim() && (
            <label className="check-row">
              <input type="checkbox" checked={freeText} onChange={(e) => setFreeText(e.target.checked)} />
              Als eigenen Eintrag planen: „{query.trim().slice(0, 80)}“ (ohne Zutaten)
            </label>
          )}
        </>
      )}
      {picked && (
        <div className="row between">
          <span>Portionen</span>
          <Stepper value={servings} onChange={setServings} label="Portionen" />
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? 'Speichert …' : 'Einplanen'}</button>
    </Sheet>
  );
}
