import type { MealCategory, Profile, Recipe, RecipeTag } from './types';

export const MEAL_LABELS: Record<MealCategory, string> = {
  fruehstueck: 'Frühstück',
  mittag: 'Mittagessen',
  abend: 'Abendessen',
  snack: 'Snacks',
};

export const TAG_LABELS: Record<RecipeTag, string> = {
  'high-protein': 'High-Protein',
  'low-carb': 'Low-Carb',
  vegetarisch: 'Vegetarisch',
  vegan: 'Vegan',
  'meal-prep': 'Meal-Prep',
  schnell: 'Schnell',
};

/**
 * Anteil einer Mahlzeit am Tagesziel. Daraus ergibt sich, was ein Gericht
 * liefern sollte, um zum Ziel aus dem Profil zu passen.
 */
export const MEAL_SHARE: Record<MealCategory, number> = {
  fruehstueck: 0.25,
  mittag: 0.35,
  abend: 0.3,
  snack: 0.1,
};

export interface GoalFit {
  protein: boolean;
  kcal: boolean;
}

/** Eiweiß: mind. 90 % des Mahlzeit-Anteils. Kalorien: höchstens 110 % des Anteils. */
export function goalFit(r: Pick<Recipe, 'category'> & { kcal: number | null; protein_g: number | null }, p: Profile): GoalFit {
  const share = MEAL_SHARE[r.category];
  return {
    protein: !!p.protein_goal && r.protein_g !== null && r.protein_g >= p.protein_goal * share * 0.9,
    kcal: !!p.calorie_goal && r.kcal !== null && r.kcal <= p.calorie_goal * share * 1.1,
  };
}

export const hasGoals = (p: Profile) => !!p.protein_goal || !!p.calorie_goal;

export type RecipeSort = 'passend' | 'eiweiss' | 'kalorien' | 'zeit';

export const SORT_LABELS: Record<RecipeSort, string> = {
  passend: 'Passt am besten',
  eiweiss: 'Meiste Eiweiß',
  kalorien: 'Wenigste Kalorien',
  zeit: 'Schnellste zuerst',
};
