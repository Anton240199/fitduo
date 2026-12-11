import { useMemo, useState } from 'react';
import type { MealCategory, Profile, RecipeTag } from '../lib/types';
import { MEAL_LABELS, MEAL_SHARE, SORT_LABELS, TAG_LABELS, goalFit, hasGoals, type GoalFit, type RecipeSort } from '../lib/recipes';
import { useRecipes } from '../lib/useRecipes';
import type { AnyRecipe } from '../lib/nutrition';
import { FitBadges, HeartButton, RecipeThumb, recipeMeta } from '../components/nutrition/parts';
import RecipeDetail from '../components/nutrition/RecipeDetail';
import RecipeEditor from '../components/nutrition/RecipeEditor';
import MealPlanWeek from '../components/nutrition/MealPlanWeek';
import ShoppingList from '../components/nutrition/ShoppingList';
import RecipeMatch from '../components/nutrition/RecipeMatch';

interface Props {
  profile: Profile;
  partner?: Profile | null;
  userId: string;
}

type Section = 'rezepte' | 'woche' | 'einkauf' | 'matching';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'rezepte', label: 'Rezepte' },
  { id: 'woche', label: 'Woche' },
  { id: 'einkauf', label: 'Einkauf' },
  { id: 'matching', label: 'Matching' },
];

const CATEGORIES = Object.keys(MEAL_LABELS) as MealCategory[];
const TAGS = Object.keys(TAG_LABELS) as RecipeTag[];
const pct = (c: MealCategory) => `${Math.round(MEAL_SHARE[c] * 100)}\u00a0%`; // geschütztes Leerzeichen: kein Umbruch vor "%"

export default function RecipesPage({ profile, partner, userId }: Props) {
  const data = useRecipes(userId);
  const [section, setSection] = useState<Section>(() => {
    try {
      return (localStorage.getItem('rezepte-bereich') as Section) || 'rezepte';
    } catch {
      return 'rezepte';
    }
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<AnyRecipe | 'new' | null>(null);

  function choose(s: Section) {
    setSection(s);
    setSelected(null);
    try {
      localStorage.setItem('rezepte-bereich', s);
    } catch {
      /* egal */
    }
  }

  function open(ref: string) {
    setSelected(ref);
    window.scrollTo(0, 0);
  }

  if (editing) {
    return (
      <RecipeEditor
        userId={userId}
        recipe={editing === 'new' ? null : editing}
        photos={data.photos}
        onClose={async (savedRef) => {
          setEditing(null);
          if (savedRef) {
            await data.reload();
            setSelected(savedRef);
          }
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  const current = selected ? data.byRef.get(selected) : undefined;
  if (current) {
    return (
      <RecipeDetail
        recipe={current}
        userId={userId}
        partner={partner ?? null}
        fit={goalFit(current, profile)}
        isFav={data.favs.has(current.ref)}
        photos={data.photos}
        onFav={current.own ? undefined : () => data.toggleFav(current.ref)}
        onEdit={current.own && current.owner === userId ? () => setEditing(current) : undefined}
        onDeleted={() => {
          setSelected(null);
          data.reload();
        }}
        onBack={() => {
          setSelected(null);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  return (
    <>
      <h1>Ernährung</h1>
      <div className="segmented">
        {SECTIONS.map((s) => (
          <button key={s.id} aria-pressed={section === s.id} className={section === s.id ? 'active' : ''} onClick={() => choose(s.id)}>
            {s.label}
          </button>
        ))}
      </div>

      {data.status === 'loading' && (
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

      {data.status === 'missing' && (
        <div className="card stack">
          <div className="card-title">Rezepte sind noch nicht eingerichtet</div>
          <p className="muted">
            In Supabase fehlt noch die Migration <code>003_recipes.sql</code>. Sobald sie im SQL Editor ausgeführt wurde, erscheinen hier über 30 gesunde Gerichte.
          </p>
          <button className="btn secondary" onClick={data.reload}>Erneut laden</button>
        </div>
      )}

      {data.status === 'error' && (
        <div className="card stack">
          <p className="error">Rezepte konnten nicht geladen werden: {data.error}</p>
          <button className="btn secondary" onClick={data.reload}>Erneut versuchen</button>
        </div>
      )}

      {data.status === 'ready' && !data.ownReady && section !== 'rezepte' && (
        <div className="card muted">Wochenplan, Einkaufsliste und Matching brauchen Migration 008 (siehe README).</div>
      )}

      {data.status === 'ready' && section === 'rezepte' && (
        <RecipeBrowser profile={profile} userId={userId} data={data} onOpen={open} onNew={data.ownReady ? () => setEditing('new') : undefined} />
      )}
      {data.status === 'ready' && data.ownReady && section === 'woche' && (
        <MealPlanWeek userId={userId} partner={partner ?? null} data={data} onOpen={open} onShopping={() => choose('einkauf')} />
      )}
      {data.status === 'ready' && data.ownReady && section === 'einkauf' && <ShoppingList userId={userId} partner={partner ?? null} />}
      {data.status === 'ready' && data.ownReady && section === 'matching' && (
        <RecipeMatch userId={userId} partner={partner ?? null} data={data} onOpen={open} />
      )}
    </>
  );
}

function RecipeBrowser({
  profile,
  userId,
  data,
  onOpen,
  onNew,
}: {
  profile: Profile;
  userId: string;
  data: ReturnType<typeof useRecipes>;
  onOpen: (ref: string) => void;
  onNew?: () => void;
}) {
  const goals = hasGoals(profile);
  const [category, setCategory] = useState<MealCategory | 'alle'>('alle');
  const [tags, setTags] = useState<Set<RecipeTag>>(new Set());
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [onlyOwn, setOnlyOwn] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<RecipeSort>(goals ? 'passend' : 'eiweiss');
  const { all, favs } = data;

  const fits = useMemo(() => {
    const m = new Map<string, GoalFit>();
    for (const r of all) m.set(r.ref, goalFit(r, profile));
    return m;
  }, [all, profile]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = all.filter((r) => {
      if (category !== 'alle' && r.category !== category) return false;
      if (onlyFavs && !favs.has(r.ref)) return false;
      if (onlyOwn && !r.own) return false;
      for (const t of tags) if (!r.tags.includes(t)) return false;
      if (q) {
        const hay = [r.title, r.description, ...r.ingredients.map((i) => i.name)].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const score = (r: AnyRecipe) => {
      const f = fits.get(r.ref);
      return (f?.protein ? 1 : 0) + (f?.kcal ? 1 : 0);
    };
    const n = (v: number | null, empty: number) => (v === null ? empty : v);
    const sorted = [...filtered];
    if (sort === 'eiweiss') sorted.sort((a, b) => n(b.protein_g, -1) - n(a.protein_g, -1));
    if (sort === 'kalorien') sorted.sort((a, b) => n(a.kcal, 1e9) - n(b.kcal, 1e9));
    if (sort === 'zeit') sorted.sort((a, b) => n(a.time_min, 1e9) - n(b.time_min, 1e9));
    if (sort === 'passend') sorted.sort((a, b) => score(b) - score(a) || Number(b.own) - Number(a.own) || a.sort - b.sort);
    return sorted;
  }, [all, category, onlyFavs, onlyOwn, favs, tags, query, sort, fits]);

  const filterActive = category !== 'alle' || tags.size > 0 || onlyFavs || onlyOwn || query.trim() !== '';
  function resetFilters() {
    setCategory('alle');
    setTags(new Set());
    setOnlyFavs(false);
    setOnlyOwn(false);
    setQuery('');
  }
  function toggleTag(t: RecipeTag) {
    const next = new Set(tags);
    if (next.has(t)) next.delete(t);
    else next.add(t);
    setTags(next);
  }

  return (
    <>
      {data.error && <p className="error small">{data.error}</p>}
      {onNew && <button className="btn secondary" onClick={onNew}>+ Eigenes Rezept</button>}

      <input type="search" placeholder="Gericht oder Zutat suchen" aria-label="Rezepte durchsuchen" value={query} onChange={(e) => setQuery(e.target.value)} />

      <div className="chips scroll-x" role="group" aria-label="Kategorie">
        <button aria-pressed={category === 'alle'} className={category === 'alle' ? 'chip active' : 'chip'} onClick={() => setCategory('alle')}>Alle</button>
        {CATEGORIES.map((c) => (
          <button key={c} aria-pressed={category === c} className={category === c ? 'chip active' : 'chip'} onClick={() => setCategory(c)}>{MEAL_LABELS[c]}</button>
        ))}
      </div>

      <div className="chips" role="group" aria-label="Eigenschaften">
        <button className={onlyFavs ? 'chip active' : 'chip'} onClick={() => setOnlyFavs(!onlyFavs)} aria-pressed={onlyFavs}>♥ Nur Favoriten</button>
        {data.own.length > 0 && (
          <button className={onlyOwn ? 'chip active' : 'chip'} onClick={() => setOnlyOwn(!onlyOwn)} aria-pressed={onlyOwn}>Eigene</button>
        )}
        {TAGS.map((t) => (
          <button key={t} className={tags.has(t) ? 'chip active' : 'chip'} onClick={() => toggleTag(t)} aria-pressed={tags.has(t)}>{TAG_LABELS[t]}</button>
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
          {profile.protein_goal ? ` von ${profile.protein_goal}\u00a0g Eiweiß` : ''}
          {profile.protein_goal && profile.calorie_goal ? ' und' : ''}
          {profile.calorie_goal ? ` ${profile.calorie_goal}\u00a0kcal` : ''} passen (Frühstück {pct('fruehstueck')}, Mittag {pct('mittag')}, Abend {pct('abend')}, Snack {pct('snack')} des Tages).
        </p>
      ) : (
        <p className="muted small">Tipp: Trag im Profil ein Kalorien- oder Eiweißziel ein, dann markieren wir passende Gerichte.</p>
      )}

      {list.length === 0 ? (
        <div className="card stack empty">
          <div className="empty-emoji" aria-hidden="true">{onlyFavs && favs.size === 0 ? '♡' : '🔍'}</div>
          <p className="muted">
            {onlyFavs && favs.size === 0
              ? 'Noch keine Favoriten. Tippe bei einem Gericht auf das Herz, um es hier zu sammeln.'
              : all.length === 0
                ? 'Es sind noch keine Rezepte gespeichert.'
                : 'Kein Gericht passt zu diesen Filtern.'}
          </p>
          {filterActive && <button className="btn secondary" onClick={resetFilters}>Filter zurücksetzen</button>}
        </div>
      ) : (
        <ul className="recipe-list">
          {list.map((r) => (
            <li key={r.ref} className="card recipe-card">
              <button className="recipe-open" onClick={() => onOpen(r.ref)}>
                <RecipeThumb recipe={r} photos={data.photos} />
                <span className="recipe-main">
                  <span className="recipe-cat">
                    {MEAL_LABELS[r.category]}
                    {r.own ? (r.owner === userId ? ' · Eigenes' : ' · Vom Partner') : ''}
                  </span>
                  <span className="recipe-title">{r.title}</span>
                  <span className="recipe-meta">{recipeMeta(r)}</span>
                  <FitBadges fit={fits.get(r.ref)} />
                </span>
              </button>
              {!r.own && <HeartButton active={favs.has(r.ref)} onClick={() => data.toggleFav(r.ref)} title={r.title} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
