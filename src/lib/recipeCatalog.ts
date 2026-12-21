// Rezepte der FitDuo-Küche: werden mit der App ausgeliefert und erscheinen
// auch ohne Migration 014. Fehlen sie in der Datenbank, sind sie „vorläufig“:
// lesen ja, aber nicht als Favorit, im Wochenplan oder im Matching, weil
// diese Tabellen auf public.recipes verweisen.
import more from '../../data/recipes-more.json';
import type { Recipe } from './types';
import { fromBuiltin, type AnyRecipe } from './nutrition';

export const HOUSE_SOURCE = 'FitDuo-Küche';

/** Startwert für die Sortierung (hinter den 31 Rezepten aus Migration 003) */
const SORT_BASE = 100;

export const HOUSE_RECIPES: Recipe[] = (more as Omit<Recipe, 'source_name' | 'source_url' | 'sort'>[]).map((r, i) => ({
  ...r,
  source_name: HOUSE_SOURCE,
  source_url: '',
  sort: SORT_BASE + i,
}));

/** Eingebaute Rezepte aus der Datenbank plus die, die dort (noch) fehlen */
export function withHouseRecipes(builtin: Recipe[]): AnyRecipe[] {
  const inDb = new Set(builtin.map((r) => r.id));
  return [
    ...builtin.map(fromBuiltin),
    ...HOUSE_RECIPES.filter((r) => !inDb.has(r.id)).map((r) => ({ ...fromBuiltin(r), pending: true })),
  ];
}
