// Ernährung: einheitliche Rezeptform (eingebaut + eigene), Speiseplan,
// Einkaufsliste (Mengen lesen, umrechnen, zusammenfassen) und Matching.
import type { MealCategory, Recipe, RecipeTag } from './types';

export const MEALS: MealCategory[] = ['fruehstueck', 'mittag', 'abend', 'snack'];
export const MEAL_SHORT: Record<MealCategory, string> = {
  fruehstueck: 'Frühstück',
  mittag: 'Mittag',
  abend: 'Abend',
  snack: 'Snack',
};

export interface Ingredient {
  amount: string;
  name: string;
}

export interface UserRecipe {
  id: string;
  user_id: string;
  title: string;
  category: MealCategory;
  tags: RecipeTag[];
  emoji: string;
  description: string;
  ingredients: Ingredient[];
  steps: string[];
  servings: number;
  time_min: number | null;
  kcal: number | null;
  protein_g: number | null;
  photo_path: string | null;
  created_at: string;
}

/** Gemeinsame Form für eingebaute und eigene Rezepte */
export interface AnyRecipe {
  /** eingebaut: Rezept-ID, eigenes: „u:<uuid>“ */
  ref: string;
  own: boolean;
  owner: string | null;
  title: string;
  category: MealCategory;
  tags: RecipeTag[];
  emoji: string;
  /** Hintergrund (eingebaute Rezepte haben eine Farbe, eigene nicht) */
  color: string | null;
  description: string;
  ingredients: Ingredient[];
  steps: string[];
  servings: number;
  time_min: number | null;
  kcal: number | null;
  protein_g: number | null;
  photo_path: string | null;
  source_name: string | null;
  source_url: string | null;
  sort: number;
  /** Rezept der FitDuo-Küche, das in der Datenbank noch fehlt (Migration 014):
   *  lesbar, aber nicht als Favorit, im Wochenplan oder im Matching nutzbar */
  pending?: boolean;
}

export const fromBuiltin = (r: Recipe): AnyRecipe => ({
  ref: r.id,
  own: false,
  owner: null,
  title: r.title,
  category: r.category,
  tags: r.tags,
  emoji: r.emoji,
  color: r.color,
  description: r.description,
  ingredients: r.ingredients,
  steps: r.steps,
  servings: 2,
  time_min: r.time_min,
  kcal: r.kcal,
  protein_g: r.protein_g,
  photo_path: null,
  source_name: r.source_name,
  source_url: r.source_url,
  sort: r.sort,
});

export const fromUser = (u: UserRecipe): AnyRecipe => ({
  ref: `u:${u.id}`,
  own: true,
  owner: u.user_id,
  title: u.title,
  category: u.category,
  tags: u.tags ?? [],
  emoji: u.emoji || '🍽️',
  color: null,
  description: u.description ?? '',
  ingredients: Array.isArray(u.ingredients) ? u.ingredients : [],
  steps: u.steps ?? [],
  servings: u.servings || 2,
  time_min: u.time_min,
  kcal: u.kcal,
  protein_g: u.protein_g,
  photo_path: u.photo_path,
  source_name: null,
  source_url: null,
  sort: 0,
});

/** Spalten für meal_plan / recipe_swipes aus einer Referenz */
export function refColumns(ref: string): { recipe_id: string | null; user_recipe_id: string | null } {
  return ref.startsWith('u:') ? { recipe_id: null, user_recipe_id: ref.slice(2) } : { recipe_id: ref, user_recipe_id: null };
}

export const refOf = (row: { recipe_id: string | null; user_recipe_id: string | null }): string | null =>
  row.recipe_id ?? (row.user_recipe_id ? `u:${row.user_recipe_id}` : null);

// ---------------------------------------------------------------------
// Mengen lesen und zusammenfassen
// ---------------------------------------------------------------------

/** Einheiten-Familie: Gewicht und Volumen werden umgerechnet, der Rest nur gleich mit gleich */
export interface Quantity {
  qty: number;
  /** 'g' | 'ml' | 'el' | 'tl' | 'stk' | 'prise' | 'dose' | 'bund' | 'zehe' | 'scheibe' | 'packung' | 'becher' | 'handvoll' */
  unit: string;
}

const UNITS: [RegExp, string, number][] = [
  [/^kg$/i, 'g', 1000],
  [/^g(r|ramm)?$/i, 'g', 1],
  [/^l(iter)?$/i, 'ml', 1000],
  [/^ml$/i, 'ml', 1],
  [/^el$/i, 'el', 1],
  [/^tl$/i, 'tl', 1],
  [/^(stk\.?|stück)$/i, 'stk', 1],
  [/^prisen?$/i, 'prise', 1],
  [/^dosen?$/i, 'dose', 1],
  [/^bund$/i, 'bund', 1],
  [/^zehen?$/i, 'zehe', 1],
  [/^scheiben?$/i, 'scheibe', 1],
  [/^(packung(en)?|pck\.?|päckchen)$/i, 'packung', 1],
  [/^becher$/i, 'becher', 1],
  [/^handvoll$/i, 'handvoll', 1],
];

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

function parseNumber(s: string): number | null {
  const t = s.trim();
  if (t in FRACTIONS) return FRACTIONS[t];
  let m = t.match(/^(\d+)\s*([½¼¾⅓⅔])$/);
  if (m) return Number(m[1]) + FRACTIONS[m[2]];
  m = t.match(/^(\d+)\/(\d+)$/);
  if (m && Number(m[2]) > 0) return Number(m[1]) / Number(m[2]);
  if (/^\d+([.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  return null;
}

/**
 * Liest Mengen wie „80 g“, „1,5 kg“, „½ TL“, „2 EL“, „3“ (Stück), „1 Dose“.
 * Alles mit Zusatztext („1 Dose (400 g)“, „1 kleine“, „je 1 TL“, „2–3“)
 * gilt als nicht zusammenfassbar und liefert null.
 */
export function parseAmount(amount: string): Quantity | null {
  const s = amount.trim().replace(/\s+/g, ' ');
  if (!s) return null;
  const m = s.match(/^([\d.,/½¼¾⅓⅔]+(?: ?[½¼¾⅓⅔])?)(?: ?([A-Za-zÄÖÜäöüß.]+))?$/);
  if (!m) return null;
  const qty = parseNumber(m[1].replace(' ', ''));
  if (qty === null || qty <= 0) return null;
  if (!m[2]) return { qty, unit: 'stk' };
  for (const [re, unit, factor] of UNITS) if (re.test(m[2])) return { qty: qty * factor, unit };
  return null;
}

const UNIT_LABEL: Record<string, [string, string]> = {
  el: ['EL', 'EL'],
  tl: ['TL', 'TL'],
  stk: ['', ''],
  prise: ['Prise', 'Prisen'],
  dose: ['Dose', 'Dosen'],
  bund: ['Bund', 'Bund'],
  zehe: ['Zehe', 'Zehen'],
  scheibe: ['Scheibe', 'Scheiben'],
  packung: ['Packung', 'Packungen'],
  becher: ['Becher', 'Becher'],
  handvoll: ['Handvoll', 'Handvoll'],
};

const num = (n: number, digits = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: digits });

/** Menge lesbar: 1500 g → „1,5 kg“, 0,5 EL → „½ EL“, 3 Stück → „3“ */
export function formatQuantity({ qty, unit }: Quantity): string {
  if (unit === 'g') return qty >= 1000 ? `${num(qty / 1000, 2)}\u00a0kg` : `${Math.round(qty)}\u00a0g`;
  if (unit === 'ml') return qty >= 1000 ? `${num(qty / 1000, 2)}\u00a0l` : `${Math.round(qty)}\u00a0ml`;
  const rounded = Math.round(qty * 2) / 2; // halbe Stücke/Löffel
  const shown = rounded === 0.5 ? '½' : rounded % 1 === 0.5 ? `${Math.floor(rounded)}½` : num(rounded || qty);
  const [one, many] = UNIT_LABEL[unit] ?? [unit, unit];
  const label = rounded > 1 ? many : one;
  return label ? `${shown} ${label}` : shown;
}

/** Name vergleichbar machen: Kleinschreibung, ohne Klammerzusätze und Mehrfach-Leerzeichen */
export function normalizeIngredient(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Zutaten, die man meist im Vorrat hat (eigene Gruppe auf der Einkaufsliste) */
const PANTRY = ['salz', 'pfeffer', 'salz, pfeffer', 'öl', 'olivenöl', 'rapsöl', 'wasser', 'zucker', 'essig', 'backpulver', 'zimt', 'honig'];
export const isPantry = (name: string) => {
  const n = normalizeIngredient(name);
  return PANTRY.includes(n) || /^salz\b|^pfeffer\b/.test(n) || /^(etwas )?öl\b/.test(n);
};

export interface ShoppingLine {
  name: string;
  amount: string;
  /** Faktor gegenüber dem Rezept (geplante Portionen / Rezept-Portionen) */
  factor: number;
}

export interface ShoppingEntry {
  key: string;
  name: string;
  amount: string;
  pantry: boolean;
}

/**
 * Fasst Zutaten zusammen: gleicher Name + umrechenbare Einheit → eine Summe
 * (g/kg, ml/l, EL, TL, Stück …). Nicht lesbare Mengen bleiben als Text
 * erhalten und werden mit „+“ angehängt. Sortiert nach Name, Vorrat zuletzt.
 */
export function buildShoppingList(lines: ShoppingLine[]): ShoppingEntry[] {
  const map = new Map<string, { name: string; sums: Map<string, number>; raw: string[] }>();
  for (const l of lines) {
    const key = normalizeIngredient(l.name);
    if (!key) continue;
    let e = map.get(key);
    if (!e) {
      e = { name: l.name.trim(), sums: new Map(), raw: [] };
      map.set(key, e);
    }
    const q = parseAmount(l.amount);
    if (q) e.sums.set(q.unit, (e.sums.get(q.unit) ?? 0) + q.qty * l.factor);
    else if (l.amount.trim()) {
      const f = Math.round(l.factor * 100) / 100;
      e.raw.push(f === 1 ? l.amount.trim() : Number.isInteger(f) ? `${f} × ${l.amount.trim()}` : `${l.amount.trim()} (×${num(f, 2)})`);
    }
  }
  const out: ShoppingEntry[] = [];
  for (const [key, e] of map) {
    const parts = [...e.sums].map(([unit, qty]) => formatQuantity({ qty, unit }));
    out.push({ key, name: e.name, amount: [...parts, ...e.raw].join(' + '), pantry: isPantry(e.name) });
  }
  return out.sort((a, b) => Number(a.pantry) - Number(b.pantry) || a.name.localeCompare(b.name, 'de'));
}

// ---------------------------------------------------------------------
// Speiseplan
// ---------------------------------------------------------------------

export interface PlanEntry {
  id: string;
  user_id: string;
  plan_date: string;
  meal: MealCategory;
  recipe_id: string | null;
  user_recipe_id: string | null;
  title: string | null;
  servings: number;
  note: string | null;
  created_at: string;
}

export interface DayNutrition {
  kcal: number;
  protein: number;
  /** Einträge ohne Nährwerte (freier Text oder eigenes Rezept ohne Angabe) */
  unknown: number;
  meals: number;
}

/** Nährwerte pro Person (je Eintrag eine Portion) */
export function dayNutrition(entries: PlanEntry[], recipes: Map<string, AnyRecipe>): DayNutrition {
  const out: DayNutrition = { kcal: 0, protein: 0, unknown: 0, meals: entries.length };
  for (const e of entries) {
    const ref = refOf(e);
    const r = ref ? recipes.get(ref) : undefined;
    if (!r || r.kcal === null) {
      out.unknown++;
      continue;
    }
    out.kcal += r.kcal;
    out.protein += r.protein_g ?? 0;
  }
  return out;
}

/** Zutatenzeilen eines Plans (für die Einkaufsliste) */
export function planShoppingLines(entries: PlanEntry[], recipes: Map<string, AnyRecipe>): ShoppingLine[] {
  const lines: ShoppingLine[] = [];
  for (const e of entries) {
    const ref = refOf(e);
    const r = ref ? recipes.get(ref) : undefined;
    if (!r) continue;
    const factor = e.servings / (r.servings || 2);
    for (const i of r.ingredients) lines.push({ name: i.name, amount: i.amount, factor });
  }
  return lines;
}

// ---------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------

/**
 * Reihenfolge der Karten: noch nicht bewertete Rezepte, eigene Rezepte des
 * Partners zuerst (die kennt man am wenigsten), dann nach Sortierung.
 */
export function swipeQueue(recipes: AnyRecipe[], swiped: Set<string>, me: string): AnyRecipe[] {
  const rank = (r: AnyRecipe) => (r.own && r.owner !== me ? 0 : r.own ? 1 : 2);
  return recipes.filter((r) => !swiped.has(r.ref)).sort((a, b) => rank(a) - rank(b) || a.sort - b.sort || a.title.localeCompare(b.title, 'de'));
}

/** Wischweite in px, ab der ein Swipe zählt */
export const SWIPE_THRESHOLD = 90;
export function swipeDecision(dx: number): 'like' | 'nope' | null {
  if (dx >= SWIPE_THRESHOLD) return 'like';
  if (dx <= -SWIPE_THRESHOLD) return 'nope';
  return null;
}

/** Freitext-Zutaten („200 g Mehl“ pro Zeile) in Menge + Name zerlegen */
export function parseIngredientLine(line: string): Ingredient | null {
  const s = line.replace(/\u00a0/g, ' ').trim();
  if (!s) return null;
  const m = s.match(/^([\d.,/½¼¾⅓⅔]+(?: ?[½¼¾⅓⅔])?(?: ?(?:kg|g|gr|ml|l|EL|TL|Stk\.?|Stück|Prisen?|Dosen?|Bund|Zehen?|Scheiben?|Packung(?:en)?|Pck\.?|Becher|Handvoll)\b\.?)?)\s+(.+)$/i);
  if (m) return { amount: m[1].trim(), name: m[2].trim() };
  return { amount: '', name: s };
}
