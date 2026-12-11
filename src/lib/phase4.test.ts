import { describe, expect, it } from 'vitest';
import {
  buildShoppingList,
  dayNutrition,
  formatQuantity,
  fromBuiltin,
  fromUser,
  isPantry,
  normalizeIngredient,
  parseAmount,
  parseIngredientLine,
  planShoppingLines,
  refColumns,
  refOf,
  swipeDecision,
  swipeQueue,
  type AnyRecipe,
  type PlanEntry,
  type UserRecipe,
} from './nutrition';
import type { Recipe } from './types';

const builtin = (id: string, over: Partial<Recipe> = {}): Recipe => ({
  id,
  title: id,
  category: 'mittag',
  tags: [],
  emoji: '🍲',
  color: '#EEEEEE',
  description: '',
  ingredients: [],
  steps: [],
  time_min: 20,
  kcal: 500,
  protein_g: 30,
  source_name: 'x',
  source_url: 'https://example.com',
  sort: 1,
  ...over,
});

const own = (id: string, user: string, over: Partial<UserRecipe> = {}): UserRecipe => ({
  id,
  user_id: user,
  title: `Eigen ${id}`,
  category: 'abend',
  tags: [],
  emoji: '🥗',
  description: '',
  ingredients: [],
  steps: [],
  servings: 4,
  time_min: null,
  kcal: null,
  protein_g: null,
  photo_path: null,
  created_at: '2026-12-01T10:00:00Z',
  ...over,
});

const entry = (over: Partial<PlanEntry>): PlanEntry => ({
  id: Math.random().toString(36).slice(2),
  user_id: 'me',
  plan_date: '2026-12-14',
  meal: 'mittag',
  recipe_id: null,
  user_recipe_id: null,
  title: null,
  servings: 2,
  note: null,
  created_at: '2026-12-10T10:00:00Z',
  ...over,
});

describe('Mengen lesen', () => {
  it('liest Gewicht und Volumen und rechnet um', () => {
    expect(parseAmount('80\u00a0g')).toEqual({ qty: 80, unit: 'g' });
    expect(parseAmount('1,5\u00a0kg')).toEqual({ qty: 1500, unit: 'g' });
    expect(parseAmount('150\u00a0ml')).toEqual({ qty: 150, unit: 'ml' });
    expect(parseAmount('0.5\u00a0l')).toEqual({ qty: 500, unit: 'ml' });
    expect(parseAmount('200g')).toEqual({ qty: 200, unit: 'g' });
  });
  it('liest Löffel, Stück und Brüche', () => {
    expect(parseAmount('2 EL')).toEqual({ qty: 2, unit: 'el' });
    expect(parseAmount('½ TL')).toEqual({ qty: 0.5, unit: 'tl' });
    expect(parseAmount('1½ TL')).toEqual({ qty: 1.5, unit: 'tl' });
    expect(parseAmount('1/2 Bund')).toEqual({ qty: 0.5, unit: 'bund' });
    expect(parseAmount('5')).toEqual({ qty: 5, unit: 'stk' });
    expect(parseAmount('1 Prise')).toEqual({ qty: 1, unit: 'prise' });
    expect(parseAmount('2 Zehen')).toEqual({ qty: 2, unit: 'zehe' });
  });
  it('gibt bei Zusatztext null zurück (nicht zusammenfassbar)', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('1 Dose (400\u00a0g)')).toBeNull();
    expect(parseAmount('1 kleine')).toBeNull();
    expect(parseAmount('je 1 TL')).toBeNull();
    expect(parseAmount('2–3')).toBeNull();
    expect(parseAmount('60\u00a0g (ca. 6 EL)')).toBeNull();
  });
  it('formatiert Mengen lesbar', () => {
    expect(formatQuantity({ qty: 1500, unit: 'g' })).toBe('1,5\u00a0kg');
    expect(formatQuantity({ qty: 112.5, unit: 'g' })).toBe('113\u00a0g');
    expect(formatQuantity({ qty: 1000, unit: 'ml' })).toBe('1\u00a0l');
    expect(formatQuantity({ qty: 0.5, unit: 'tl' })).toBe('½ TL');
    expect(formatQuantity({ qty: 1.5, unit: 'el' })).toBe('1½ EL');
    expect(formatQuantity({ qty: 3, unit: 'stk' })).toBe('3');
    expect(formatQuantity({ qty: 2, unit: 'zehe' })).toBe('2 Zehen');
    expect(formatQuantity({ qty: 1, unit: 'prise' })).toBe('1 Prise');
  });
});

describe('Einkaufsliste', () => {
  it('fasst gleiche Zutaten über Rezepte zusammen und rechnet Einheiten um', () => {
    const list = buildShoppingList([
      { name: 'Haferflocken', amount: '80\u00a0g', factor: 1 },
      { name: 'haferflocken', amount: '1\u00a0kg', factor: 1 },
      { name: 'Milch', amount: '150\u00a0ml', factor: 2 },
      { name: 'Milch', amount: '0,8\u00a0l', factor: 1 },
      { name: 'Eier', amount: '2', factor: 1 },
      { name: 'Eier', amount: '3', factor: 1 },
    ]);
    expect(list.find((e) => e.key === 'haferflocken')?.amount).toBe('1,08\u00a0kg');
    expect(list.find((e) => e.key === 'milch')?.amount).toBe('1,1\u00a0l');
    expect(list.find((e) => e.key === 'eier')?.amount).toBe('5');
  });
  it('behält nicht lesbare Mengen als Text und skaliert sie sichtbar', () => {
    const list = buildShoppingList([
      { name: 'stückige Tomaten', amount: '1 Dose (400\u00a0g)', factor: 2 },
      { name: 'stückige Tomaten', amount: '200\u00a0g', factor: 1 },
      { name: 'Zucchini', amount: '1 kleine', factor: 1.5 },
    ]);
    expect(list.find((e) => e.key === 'stückige tomaten')?.amount).toBe('200\u00a0g + 2 × 1 Dose (400\u00a0g)');
    expect(list.find((e) => e.key === 'zucchini')?.amount).toBe('1 kleine (×1,5)');
  });
  it('ignoriert Klammerzusätze beim Vergleich und sortiert Vorrat ans Ende', () => {
    const list = buildShoppingList([
      { name: 'Salz, Pfeffer', amount: '', factor: 1 },
      { name: 'Honig (nach Wunsch)', amount: '1 TL', factor: 1 },
      { name: 'Honig', amount: '1 TL', factor: 1 },
      { name: 'Apfel', amount: '1', factor: 1 },
    ]);
    expect(list.map((e) => e.key)).toEqual(['apfel', 'honig', 'salz, pfeffer']);
    expect(list.find((e) => e.key === 'honig')).toMatchObject({ amount: '2 TL', pantry: true });
    expect(list.find((e) => e.key === 'salz, pfeffer')?.amount).toBe('');
  });
  it('erkennt Vorrats-Zutaten', () => {
    expect(isPantry('Salz')).toBe(true);
    expect(isPantry('Öl zum Braten')).toBe(true);
    expect(isPantry('Olivenöl')).toBe(true);
    expect(isPantry('Ölsardinen')).toBe(false);
    expect(isPantry('Hähnchenbrust')).toBe(false);
    expect(normalizeIngredient('  Beeren (frisch oder TK) ')).toBe('beeren');
  });
  it('skaliert nach geplanten Portionen', () => {
    const recipes = new Map<string, AnyRecipe>([
      ['oats', fromBuiltin(builtin('oats', { ingredients: [{ amount: '80\u00a0g', name: 'Haferflocken' }] }))],
      ['u:1', fromUser(own('1', 'me', { servings: 4, ingredients: [{ amount: '400\u00a0g', name: 'Haferflocken' }] }))],
    ]);
    const lines = planShoppingLines(
      [entry({ recipe_id: 'oats', servings: 4 }), entry({ user_recipe_id: '1', servings: 2 }), entry({ title: 'Essen gehen' })],
      recipes,
    );
    expect(buildShoppingList(lines)[0].amount).toBe('360\u00a0g'); // 160 g + 200 g
  });
});

describe('Rezepte und Speiseplan', () => {
  it('bildet Referenzen in beide Richtungen ab', () => {
    expect(refColumns('shakshuka')).toEqual({ recipe_id: 'shakshuka', user_recipe_id: null });
    expect(refColumns('u:abc')).toEqual({ recipe_id: null, user_recipe_id: 'abc' });
    expect(refOf({ recipe_id: null, user_recipe_id: 'abc' })).toBe('u:abc');
    expect(refOf({ recipe_id: null, user_recipe_id: null })).toBeNull();
  });
  it('summiert Nährwerte pro Person und zählt Einträge ohne Angaben', () => {
    const recipes = new Map<string, AnyRecipe>([
      ['a', fromBuiltin(builtin('a', { kcal: 400, protein_g: 25 }))],
      ['b', fromBuiltin(builtin('b', { kcal: 600, protein_g: 40 }))],
      ['u:1', fromUser(own('1', 'me'))],
    ]);
    const n = dayNutrition([entry({ recipe_id: 'a' }), entry({ recipe_id: 'b', servings: 4 }), entry({ user_recipe_id: '1' }), entry({ title: 'Pizza' })], recipes);
    expect(n).toEqual({ kcal: 1000, protein: 65, unknown: 2, meals: 4 });
  });
  it('zerlegt Freitext-Zutaten', () => {
    expect(parseIngredientLine('200 g Mehl')).toEqual({ amount: '200 g', name: 'Mehl' });
    // Kopierter Text mit geschütztem Leerzeichen wird genauso erkannt
    expect(parseIngredientLine('200\u00a0g Mehl')).toEqual({ amount: '200 g', name: 'Mehl' });
    expect(parseIngredientLine('2 EL Olivenöl')).toEqual({ amount: '2 EL', name: 'Olivenöl' });
    expect(parseIngredientLine('3 Eier')).toEqual({ amount: '3', name: 'Eier' });
    expect(parseIngredientLine('½ TL Salz')).toEqual({ amount: '½ TL', name: 'Salz' });
    expect(parseIngredientLine('Salz und Pfeffer')).toEqual({ amount: '', name: 'Salz und Pfeffer' });
    expect(parseIngredientLine('   ')).toBeNull();
  });
});

describe('Matching', () => {
  const all = [
    fromBuiltin(builtin('b2', { sort: 2 })),
    fromBuiltin(builtin('b1', { sort: 1 })),
    fromUser(own('mine', 'me')),
    fromUser(own('theirs', 'partner')),
  ];
  it('zeigt nur noch nicht bewertete Rezepte, Partner-Rezepte zuerst', () => {
    expect(swipeQueue(all, new Set(['b1']), 'me').map((r) => r.ref)).toEqual(['u:theirs', 'u:mine', 'b2']);
  });
  it('entscheidet erst ab der Schwelle', () => {
    expect(swipeDecision(120)).toBe('like');
    expect(swipeDecision(-95)).toBe('nope');
    expect(swipeDecision(40)).toBeNull();
  });
});
