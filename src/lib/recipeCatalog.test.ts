import { describe, expect, it } from 'vitest';
import base from '../../data/recipes.json';
import { HOUSE_RECIPES, HOUSE_SOURCE, withHouseRecipes } from './recipeCatalog';
import { MEALS, swipeQueue } from './nutrition';
import { TAG_LABELS } from './recipes';
import type { Recipe } from './types';

describe('Rezepte der FitDuo-Küche', () => {
  it('sind vollständig und plausibel', () => {
    expect(HOUSE_RECIPES.length).toBeGreaterThanOrEqual(30);
    for (const r of HOUSE_RECIPES) {
      expect(r.id, r.id).toMatch(/^[a-z0-9-]+$/);
      expect(MEALS).toContain(r.category);
      for (const t of r.tags) expect(Object.keys(TAG_LABELS)).toContain(t);
      expect(r.title && r.description && r.emoji, r.id).toBeTruthy();
      expect(r.color, r.id).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(r.steps.length, r.id).toBeGreaterThanOrEqual(3);
      expect(r.ingredients.length, r.id).toBeGreaterThan(2);
      expect(r.time_min > 0 && r.kcal > 0 && r.protein_g >= 0, r.id).toBe(true);
      expect(r.source_name).toBe(HOUSE_SOURCE);
    }
  });

  it('haben eindeutige IDs und Titel, auch gegenüber den bisherigen Rezepten', () => {
    const ids = [...(base as { id: string }[]).map((r) => r.id), ...HOUSE_RECIPES.map((r) => r.id)];
    expect(new Set(ids).size).toBe(ids.length);
    const titles = [...(base as { title: string }[]).map((r) => r.title), ...HOUSE_RECIPES.map((r) => r.title)].map((t) => t.toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('decken jede Mahlzeit ab', () => {
    for (const m of MEALS) expect(HOUSE_RECIPES.filter((r) => r.category === m).length, m).toBeGreaterThanOrEqual(6);
  });

  it('erscheinen als vorläufig, solange sie in der Datenbank fehlen', () => {
    const inDb: Recipe = { ...HOUSE_RECIPES[0] };
    const all = withHouseRecipes([inDb]);
    expect(all).toHaveLength(HOUSE_RECIPES.length);
    expect(all.find((r) => r.ref === inDb.id)?.pending).toBeUndefined();
    expect(all.filter((r) => r.pending)).toHaveLength(HOUSE_RECIPES.length - 1);
  });

  it('ohne Quelle zeigen sie keinen Link', () => {
    const [r] = withHouseRecipes([]);
    expect(r.source_url).toBe('');
    expect(r.own).toBe(false);
  });

  it('gelangen nicht ins Matching, solange sie vorläufig sind (Auswahl über linkable)', () => {
    const linkable = withHouseRecipes([HOUSE_RECIPES[1]]).filter((r) => !r.pending);
    expect(swipeQueue(linkable, new Set(), 'me').map((r) => r.ref)).toEqual([HOUSE_RECIPES[1].id]);
  });

  it('sind nach Migration 014 alle swipebar und favorisierbar, ohne doppelte Einträge', () => {
    const dbRows = [...(base as Recipe[]), ...HOUSE_RECIPES];
    const all = withHouseRecipes(dbRows);
    expect(all).toHaveLength(dbRows.length);
    expect(all.some((r) => r.pending)).toBe(false);
    const queue = swipeQueue(all, new Set(), 'me').map((r) => r.ref);
    for (const r of HOUSE_RECIPES) expect(queue).toContain(r.id);
  });
});
