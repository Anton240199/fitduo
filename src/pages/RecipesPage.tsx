import { useEffect, useMemo, useState } from 'react';
import SectionTabs, { useSection } from '../components/SectionTabs';
import type { QuickActionId } from '../lib/quickadd';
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
import { Glyph } from '../components/Icon';

interface Props {
  profile: Profile;
  partner?: Profile | null;
  /** Gemeinsame Funktionen ausgeblendet: kein Matching, kein Partner-Wochenplan */
  solo?: boolean;
  userId: string;
  /** Schnelleingabe: „Mahlzeit planen“ öffnet den Wochenplan */
  intent?: QuickActionId | null;
  onIntentDone?: () => void;
}

type Section = 'rezepte' | 'woche' | 'einkauf' | 'matching';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'rezepte', label: 'Rezepte' },
  { id: 'woche', label: 'Wochenplan' },
  { id: 'einkauf', label: 'Einkauf' },
  { id: 'matching', label: 'Matching' },
];

/** Zustand für diese Sitzung merken (Filter bleiben beim Tab-Wechsel erhalten) */
function useSessionState<T>(key: string, init: T): [T, (v: T) => void] {
  const [v, set] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(key);
      return raw === null ? init : (JSON.parse(raw) as T);
    } catch {
      return init;
    }
  });
  return [
    v,
    (next: T) => {
      set(next);
      try {
        sessionStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* egal */
      }
    },
  ];
}

const CATEGORIES = Object.keys(MEAL_LABELS) as MealCategory[];
const TAGS = Object.keys(TAG_LABELS) as RecipeTag[];
const pct = (c: MealCategory) => `${Math.round(MEAL_SHARE[c] * 100)}\u00a0%`; // geschütztes Leerzeichen: kein Umbruch vor "%"

export default function RecipesPage({ profile, partner, solo, userId, intent, onIntentDone }: Props) {
  const data = useRecipes(userId);
  const [stored, setSection] = useSection<Section>('rezepte', 'rezepte');
  const section: Section = solo && stored === 'matching' ? 'rezepte' : stored;
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<AnyRecipe | 'new' | null>(null);

  function choose(s: Section) {
    setSection(s);
    setSelected(null);
    setMealIntent(0); // Auswahl aus der Schnelleingabe nur einmal öffnen
  }

  const [mealIntent, setMealIntent] = useState(0);
  useEffect(() => {
    if (intent !== 'mahlzeit') return;
    setEditing(null);
    choose('woche');
    setMealIntent((n) => n + 1);
    onIntentDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  function open(ref: string) {
    setSelected(ref);
    setMealIntent(0);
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
        onFav={current.own || current.pending ? undefined : () => data.toggleFav(current.ref)}
        onEdit={current.own && current.owner === userId ? () => setEditing(current) : undefined}
        onCopy={data.ownReady && !(current.own && current.owner === userId) ? () => setEditing(current) : undefined}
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
      <h1>Rezepte</h1>
      <SectionTabs label="Bereiche bei Rezepte" items={solo ? SECTIONS.filter((s) => s.id !== 'matching') : SECTIONS} active={section} onChange={choose} />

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
        <MealPlanWeek key={mealIntent} addToday={mealIntent > 0} userId={userId} partner={solo ? null : partner ?? null} data={data} onOpen={open} onShopping={() => choose('einkauf')} />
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
  const [category, setCategory] = useSessionState<MealCategory | 'alle'>('rezepte-kategorie', 'alle');
  const [tagList, setTagList] = useSessionState<RecipeTag[]>('rezepte-tags', []);
  const tags = useMemo(() => new Set(tagList), [tagList]);
  const setTags = (s: Set<RecipeTag>) => setTagList([...s]);
  const [onlyFavs, setOnlyFavs] = useSessionState('rezepte-favoriten', false);
  const [onlyOwn, setOnlyOwn] = useSessionState('rezepte-eigene', false);
  const [query, setQuery] = useSessionState('rezepte-suche', '');
  const [sort, setSort] = useSessionState<RecipeSort>('rezepte-sortierung', goals ? 'passend' : 'eiweiss');
  const [showFilters, setShowFilters] = useState(false);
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
  const extraFilters = tags.size + (onlyFavs ? 1 : 0) + (onlyOwn ? 1 : 0);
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
      <input type="search" enterKeyHint="search" placeholder="Gericht oder Zutat suchen" aria-label="Rezepte durchsuchen" value={query} onChange={(e) => setQuery(e.target.value)} />

      <div className="chips scroll-x" role="group" aria-label="Kategorie">
        <button aria-pressed={category === 'alle'} className={category === 'alle' ? 'chip active' : 'chip'} onClick={() => setCategory('alle')}>Alle</button>
        {CATEGORIES.map((c) => (
          <button key={c} aria-pressed={category === c} className={category === c ? 'chip active' : 'chip'} onClick={() => setCategory(c)}>{MEAL_LABELS[c]}</button>
        ))}
      </div>

      <div className="action-row">
        <button className={extraFilters > 0 ? 'btn secondary small active' : 'btn secondary small'} aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
          Filter{extraFilters > 0 ? ` (${extraFilters})` : ''}
        </button>
        {onNew && <button className="btn secondary small" onClick={onNew}>+ Eigenes Rezept</button>}
      </div>

      {showFilters && (
        <div className="chips" role="group" aria-label="Eigenschaften">
          <button className={onlyFavs ? 'chip active' : 'chip'} onClick={() => setOnlyFavs(!onlyFavs)} aria-pressed={onlyFavs}><Glyph e="♥" /> Nur Favoriten</button>
          {data.own.length > 0 && (
            <button className={onlyOwn ? 'chip active' : 'chip'} onClick={() => setOnlyOwn(!onlyOwn)} aria-pressed={onlyOwn}>Eigene</button>
          )}
          {TAGS.map((t) => (
            <button key={t} className={tags.has(t) ? 'chip active' : 'chip'} onClick={() => toggleTag(t)} aria-pressed={tags.has(t)}>{TAG_LABELS[t]}</button>
          ))}
        </div>
      )}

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
        <details className="more-fields">
          <summary>Was heißt „passt zu deinem Ziel“?</summary>
          <p className="muted small">
          Markiert sind Gerichte, die anteilig zu deinem Tagesziel
          {profile.protein_goal ? ` von ${profile.protein_goal}\u00a0g Eiweiß` : ''}
          {profile.protein_goal && profile.calorie_goal ? ' und' : ''}
          {profile.calorie_goal ? ` ${profile.calorie_goal}\u00a0kcal` : ''} passen (Frühstück {pct('fruehstueck')}, Mittag {pct('mittag')}, Abend {pct('abend')}, Snack {pct('snack')} des Tages).
          </p>
        </details>
      ) : null}

      {list.length === 0 ? (
        <div className="card stack empty">
          <div className="empty-emoji" aria-hidden="true"><Glyph e={onlyFavs && favs.size === 0 ? '♡' : '🔍'} /></div>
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
        <ul className="recipe-list recipe-grid">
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
              {!r.own && !r.pending && <HeartButton active={favs.has(r.ref)} onClick={() => data.toggleFav(r.ref)} title={r.title} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
