import { useEffect, useMemo, useState } from 'react';
import { errorText, supabase } from '../lib/supabase';
import type { MealCategory, Profile, Recipe, RecipeTag } from '../lib/types';
import {
  MEAL_LABELS,
  MEAL_SHARE,
  SORT_LABELS,
  TAG_LABELS,
  goalFit,
  hasGoals,
  type GoalFit,
  type RecipeSort,
} from '../lib/recipes';

interface Props {
  profile: Profile;
  userId: string;
}

type Status = 'loading' | 'ready' | 'missing' | 'error';

const CATEGORIES = Object.keys(MEAL_LABELS) as MealCategory[];
const TAGS = Object.keys(TAG_LABELS) as RecipeTag[];
const pct = (c: MealCategory) => `${Math.round(MEAL_SHARE[c] * 100)} %`; // geschütztes Leerzeichen: kein Umbruch vor "%"

export default function RecipesPage({ profile, userId }: Props) {
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);

  const goals = hasGoals(profile);
  const [category, setCategory] = useState<MealCategory | 'alle'>('alle');
  const [tags, setTags] = useState<Set<RecipeTag>>(new Set());
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<RecipeSort>(goals ? 'passend' : 'eiweiss');

  async function load() {
    setStatus('loading');
    const [r, f] = await Promise.all([
      supabase.from('recipes').select('*').order('sort'),
      supabase.from('recipe_favorites').select('recipe_id'),
    ]);
    if (r.error) {
      // Tabelle fehlt → Migration 003 noch nicht ausgeführt
      if (r.error.code === '42P01' || r.error.code === 'PGRST205') return setStatus('missing');
      setError(errorText(r.error));
      return setStatus('error');
    }
    setRecipes((r.data ?? []) as Recipe[]);
    setFavs(new Set((f.data ?? []).map((x: { recipe_id: string }) => x.recipe_id)));
    setStatus('ready');
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleFav(id: string) {
    const isFav = favs.has(id);
    const next = new Set(favs);
    if (isFav) next.delete(id);
    else next.add(id);
    setFavs(next); // sofort anzeigen, bei Fehler zurücksetzen
    const res = isFav
      ? await supabase.from('recipe_favorites').delete().eq('user_id', userId).eq('recipe_id', id)
      : await supabase.from('recipe_favorites').insert({ user_id: userId, recipe_id: id });
    if (res.error) {
      setFavs(favs);
      setError(errorText(res.error));
    }
  }

  const fits = useMemo(() => {
    const m = new Map<string, GoalFit>();
    for (const r of recipes) m.set(r.id, goalFit(r, profile));
    return m;
  }, [recipes, profile]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = recipes.filter((r) => {
      if (category !== 'alle' && r.category !== category) return false;
      if (onlyFavs && !favs.has(r.id)) return false;
      for (const t of tags) if (!r.tags.includes(t)) return false;
      if (q) {
        const hay = [r.title, r.description, ...r.ingredients.map((i) => i.name)].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const score = (r: Recipe) => {
      const f = fits.get(r.id);
      return (f?.protein ? 1 : 0) + (f?.kcal ? 1 : 0);
    };
    const sorted = [...filtered];
    if (sort === 'eiweiss') sorted.sort((a, b) => b.protein_g - a.protein_g);
    if (sort === 'kalorien') sorted.sort((a, b) => a.kcal - b.kcal);
    if (sort === 'zeit') sorted.sort((a, b) => a.time_min - b.time_min);
    if (sort === 'passend') sorted.sort((a, b) => score(b) - score(a) || a.sort - b.sort);
    return sorted;
  }, [recipes, category, onlyFavs, favs, tags, query, sort, fits]);

  const filterActive = category !== 'alle' || tags.size > 0 || onlyFavs || query.trim() !== '';
  function resetFilters() {
    setCategory('alle');
    setTags(new Set());
    setOnlyFavs(false);
    setQuery('');
  }
  function toggleTag(t: RecipeTag) {
    const next = new Set(tags);
    if (next.has(t)) next.delete(t);
    else next.add(t);
    setTags(next);
  }

  const current = selected ? recipes.find((r) => r.id === selected) : undefined;
  if (current) {
    return (
      <RecipeDetail
        recipe={current}
        fit={fits.get(current.id)}
        isFav={favs.has(current.id)}
        onFav={() => toggleFav(current.id)}
        onBack={() => {
          setSelected(null);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  return (
    <>
      <h1>Empfehlungen</h1>

      {status === 'loading' && (
        <div className="stack" aria-busy="true" aria-label="Rezepte werden geladen">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card recipe-card skeleton">
              <div className="recipe-emoji" />
              <div className="recipe-main">
                <span className="skeleton-line" />
                <span className="skeleton-line short" />
              </div>
            </div>
          ))}
        </div>
      )}

      {status === 'missing' && (
        <div className="card stack">
          <div className="card-title">Rezepte sind noch nicht eingerichtet</div>
          <p className="muted">
            In Supabase fehlt noch die Migration <code>003_recipes.sql</code>. Sobald sie im SQL Editor
            ausgeführt wurde, erscheinen hier über 30 gesunde Gerichte.
          </p>
          <button className="btn secondary" onClick={load}>Erneut laden</button>
        </div>
      )}

      {status === 'error' && (
        <div className="card stack">
          <p className="error">Rezepte konnten nicht geladen werden: {error}</p>
          <button className="btn secondary" onClick={load}>Erneut versuchen</button>
        </div>
      )}

      {status === 'ready' && (
        <>
          {error && <p className="error small">{error}</p>}

          <input
            type="search"
            placeholder="Gericht oder Zutat suchen"
            aria-label="Rezepte durchsuchen"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <div className="chips scroll-x" role="group" aria-label="Kategorie">
            <button className={category === 'alle' ? 'chip active' : 'chip'} onClick={() => setCategory('alle')}>
              Alle
            </button>
            {CATEGORIES.map((c) => (
              <button key={c} className={category === c ? 'chip active' : 'chip'} onClick={() => setCategory(c)}>
                {MEAL_LABELS[c]}
              </button>
            ))}
          </div>

          <div className="chips" role="group" aria-label="Eigenschaften">
            <button
              className={onlyFavs ? 'chip active' : 'chip'}
              onClick={() => setOnlyFavs(!onlyFavs)}
              aria-pressed={onlyFavs}
            >
              ♥ Nur Favoriten
            </button>
            {TAGS.map((t) => (
              <button
                key={t}
                className={tags.has(t) ? 'chip active' : 'chip'}
                onClick={() => toggleTag(t)}
                aria-pressed={tags.has(t)}
              >
                {TAG_LABELS[t]}
              </button>
            ))}
          </div>

          <div className="list-head">
            <span className="muted small">
              {list.length} {list.length === 1 ? 'Gericht' : 'Gerichte'}
              {filterActive && (
                <>
                  {' · '}
                  <button className="link-inline" onClick={resetFilters}>Filter zurücksetzen</button>
                </>
              )}
            </span>
            <select value={sort} onChange={(e) => setSort(e.target.value as RecipeSort)} aria-label="Sortierung">
              {(Object.keys(SORT_LABELS) as RecipeSort[])
                .filter((s) => s !== 'passend' || goals)
                .map((s) => (
                  <option key={s} value={s}>{SORT_LABELS[s]}</option>
                ))}
            </select>
          </div>

          {goals ? (
            <p className="muted small">
              Markiert sind Gerichte, die anteilig zu deinem Tagesziel
              {profile.protein_goal ? ` von ${profile.protein_goal} g Eiweiß` : ''}
              {profile.protein_goal && profile.calorie_goal ? ' und' : ''}
              {profile.calorie_goal ? ` ${profile.calorie_goal} kcal` : ''} passen (Frühstück{' '}
              {pct('fruehstueck')}, Mittag {pct('mittag')}, Abend {pct('abend')}, Snack {pct('snack')} des Tages).
            </p>
          ) : (
            <p className="muted small">
              Tipp: Trag im Profil ein Kalorien- oder Eiweißziel ein, dann markieren wir passende Gerichte.
            </p>
          )}

          {list.length === 0 ? (
            <div className="card stack empty">
              <div className="empty-emoji" aria-hidden="true">{onlyFavs && favs.size === 0 ? '♡' : '🔍'}</div>
              <p className="muted">
                {onlyFavs && favs.size === 0
                  ? 'Noch keine Favoriten. Tippe bei einem Gericht auf das Herz, um es hier zu sammeln.'
                  : recipes.length === 0
                    ? 'Es sind noch keine Rezepte gespeichert.'
                    : 'Kein Gericht passt zu diesen Filtern.'}
              </p>
              {filterActive && (
                <button className="btn secondary" onClick={resetFilters}>Filter zurücksetzen</button>
              )}
            </div>
          ) : (
            <ul className="recipe-list">
              {list.map((r) => (
                <li key={r.id} className="card recipe-card">
                  <button className="recipe-open" onClick={() => {
                    setSelected(r.id);
                    window.scrollTo(0, 0);
                  }}>
                    <span className="recipe-emoji" style={{ background: r.color }} aria-hidden="true">{r.emoji}</span>
                    <span className="recipe-main">
                      <span className="recipe-cat">{MEAL_LABELS[r.category]}</span>
                      <span className="recipe-title">{r.title}</span>
                      <span className="recipe-meta">
                        {r.time_min} Min · ca. {r.kcal} kcal · ca. {r.protein_g} g Eiweiß
                      </span>
                      <FitBadges fit={fits.get(r.id)} />
                    </span>
                  </button>
                  <HeartButton active={favs.has(r.id)} onClick={() => toggleFav(r.id)} title={r.title} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function FitBadges({ fit }: { fit?: GoalFit }) {
  if (!fit || (!fit.protein && !fit.kcal)) return null;
  return (
    <span className="badges">
      {fit.protein && <span className="badge">Passt zu deinem Eiweißziel</span>}
      {fit.kcal && <span className="badge">Passt zu deinem Kalorienziel</span>}
    </span>
  );
}

function HeartButton({ active, onClick, title }: { active: boolean; onClick: () => void; title: string }) {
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

interface DetailProps {
  recipe: Recipe;
  fit?: GoalFit;
  isFav: boolean;
  onFav: () => void;
  onBack: () => void;
}

function RecipeDetail({ recipe: r, fit, isFav, onFav, onBack }: DetailProps) {
  return (
    <>
      <div className="topbar">
        <button className="btn-link" onClick={onBack}>‹ Alle Empfehlungen</button>
      </div>

      <div className="recipe-hero" style={{ background: r.color }}>
        <span className="recipe-hero-emoji" aria-hidden="true">{r.emoji}</span>
        <HeartButton active={isFav} onClick={onFav} title={r.title} />
      </div>

      <div>
        <div className="recipe-cat">{MEAL_LABELS[r.category]}</div>
        <h1 className="recipe-h1">{r.title}</h1>
        <p className="muted">{r.description}</p>
      </div>

      {r.tags.length > 0 && (
        <div className="tag-row">
          {r.tags.map((t) => (
            <span key={t} className="tag">{TAG_LABELS[t]}</span>
          ))}
        </div>
      )}

      <div className="stats three">
        <div className="stat">
          <div className="stat-value">{r.time_min}</div>
          <div className="stat-label">Minuten</div>
        </div>
        <div className="stat">
          <div className="stat-value">ca. {r.kcal}</div>
          <div className="stat-label">kcal pro Portion</div>
        </div>
        <div className="stat">
          <div className="stat-value">ca. {r.protein_g} g</div>
          <div className="stat-label">Eiweiß pro Portion</div>
        </div>
      </div>
      <FitBadges fit={fit} />

      <div className="card">
        <div className="card-head">
          <div className="card-title">Zutaten</div>
          <span className="muted small">für 2 Portionen</span>
        </div>
        <ul className="ingredients">
          {r.ingredients.map((i, idx) => (
            <li key={idx}>
              <span className="amount">{i.amount}</span>
              <span>{i.name}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <div className="card-title">Zubereitung</div>
        <ol className="steps">
          {r.steps.map((s, idx) => (
            <li key={idx}>{s}</li>
          ))}
        </ol>
      </div>

      <p className="muted small">
        Nährwerte sind ungefähre Angaben pro Portion. Rezept in eigenen Worten, Idee nach{' '}
        <a href={r.source_url} target="_blank" rel="noopener noreferrer">{r.source_name}</a>.
      </p>
    </>
  );
}
