export type Goal = 'muskelaufbau' | 'abnehmen' | 'definition' | 'fitness';

export const GOAL_LABELS: Record<Goal, string> = {
  muskelaufbau: 'Muskelaufbau',
  abnehmen: 'Abnehmen',
  definition: 'Definition',
  fitness: 'Fitness halten',
};

export type FitnessLevel = 'anfaenger' | 'fortgeschritten' | 'profi';

export const LEVEL_LABELS: Record<FitnessLevel, string> = {
  anfaenger: 'Anfänger',
  fortgeschritten: 'Fortgeschritten',
  profi: 'Profi',
};

export interface Profile {
  id: string;
  name: string | null;
  goal: Goal | null;
  target_weight: number | null;
  calorie_goal: number | null;
  protein_goal: number | null;
  // ab Migration 002
  height_cm?: number | null;
  fitness_level?: FitnessLevel | null;
  training_days_per_week?: number | null;
  target_date?: string | null;
  onboarding_done?: boolean;
  // ab Migration 005
  water_goal_ml?: number | null;
  steps_goal?: number | null;
  dashboard_layout?: unknown;
  // ab Migration 013 (Einrichtung)
  birth_year?: number | null;
  sex?: Sex | null;
  carb_goal?: number | null;
  fat_goal?: number | null;
  water_quick?: number[] | null;
  water_glass_ml?: number | null;
  training_weekdays?: number[] | null;
  training_place?: TrainingPlace | null;
  equipment?: string[] | null;
  rest_seconds_default?: number | null;
  weight_step?: number | string | null;
  rep_min_default?: number | null;
  rep_max_default?: number | null;
  setup_state?: unknown;
}

export type Sex = 'm' | 'w' | 'd';
export type TrainingPlace = 'studio' | 'zuhause' | 'draussen';

// ab Migration 002 (Tabelle), genutzt ab Phase 1
export interface StepsDay {
  id: string;
  user_id: string;
  day: string;
  steps: number;
  updated_at: string;
  /** ab Migration 007: 'manuell' | 'kurzbefehl' */
  source?: string;
}

export interface ImportToken {
  id: string;
  label: string;
  token_hint: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface PlanExercise {
  id: string;
  plan_id: string;
  user_id: string;
  name: string;
  sets: number;
  reps: number;
  position: number;
  // ab Migration 006
  rest_seconds?: number;
  rep_min?: number | null;
  rep_max?: number | null;
}

export interface Plan {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  plan_exercises: PlanExercise[];
}

export interface WorkoutSet {
  id: string;
  workout_id: string;
  user_id: string;
  plan_exercise_id: string | null;
  exercise_name: string;
  exercise_position: number;
  set_number: number;
  weight: number | null;
  reps: number;
  created_at: string;
  // ab Migration 006
  is_warmup?: boolean;
  rpe?: number | null;
}

export interface Workout {
  id: string;
  user_id: string;
  plan_id: string | null;
  plan_name: string | null;
  started_at: string;
  finished_at: string | null;
  sets?: WorkoutSet[];
}

export type Intensity = 'leicht' | 'mittel' | 'hart';

export const INTENSITY_LABELS: Record<Intensity, string> = {
  leicht: 'Leicht',
  mittel: 'Mittel',
  hart: 'Hart',
};

export interface Activity {
  id: string;
  user_id: string;
  type: string;
  activity_date: string; // YYYY-MM-DD
  duration_min: number;
  distance_km: number | null;
  intensity: Intensity | null;
  note: string | null;
  workout_id: string | null;
  created_at: string;
  // ab Migration 007 (Laufdetails, alle optional)
  duration_sec?: number | null;
  run_type?: string | null;
  elevation_m?: number | null;
  avg_hr?: number | null;
  // ab Migration 009: aus einem gemeinsamen Termin entstanden
  shared_event_id?: string | null;
}

export interface ActivityType {
  id: string;
  user_id: string;
  name: string;
}

export type ExerciseCategory = 'kraft' | 'cardio' | 'mobility' | 'pilates';

export const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  kraft: 'Kraft',
  cardio: 'Cardio',
  mobility: 'Mobility',
  pilates: 'Pilates',
};

export interface Exercise {
  id: string;
  user_id: string;
  name: string;
  category: ExerciseCategory;
  // ab Migration 006
  primary_muscles?: string[];
  secondary_muscles?: string[];
  equipment?: string | null;
  pattern?: string | null;
  location?: 'studio' | 'zuhause' | 'beide';
}

// ab Migration 006
export type CalendarKind = 'training' | 'ruhetag' | 'termin' | 'gemeinsam';
export interface CalendarEvent {
  id: string;
  user_id: string;
  event_date: string;
  kind: CalendarKind;
  title: string | null;
  plan_id: string | null;
  note: string | null;
  created_at: string;
  // ab Migration 009 (gemeinsamer Aktivitätskalender)
  activity_type?: string | null;
  start_time?: string | null;
  duration_min?: number | null;
  location?: string | null;
  invitee?: string | null;
  invite_status?: 'offen' | 'angenommen' | 'abgelehnt' | null;
  done_at?: string | null;
  series_id?: string | null;
  remind_min?: number | null;
}

export const MEASURE_FIELDS = [
  { key: 'chest', label: 'Brust' },
  { key: 'waist', label: 'Taille' },
  { key: 'hips', label: 'Hüfte' },
  { key: 'upper_arm', label: 'Oberarm' },
  { key: 'thigh', label: 'Oberschenkel' },
] as const;

export type MeasureKey = (typeof MEASURE_FIELDS)[number]['key'];

export interface BodyMeasurement {
  id: string;
  user_id: string;
  measured_on: string; // YYYY-MM-DD
  weight: number | null;
  chest: number | null;
  waist: number | null;
  hips: number | null;
  upper_arm: number | null;
  thigh: number | null;
  note: string | null;
}

export type Perspective = 'vorne' | 'seitlich' | 'hinten';
export type PhotoVisibility = 'privat' | 'partner';

export const PERSPECTIVE_LABELS: Record<Perspective, string> = {
  vorne: 'Vorne',
  seitlich: 'Seitlich',
  hinten: 'Hinten',
};

export interface ProgressPhoto {
  id: string;
  user_id: string;
  taken_on: string;
  storage_path: string;
  perspective: Perspective;
  visibility: PhotoVisibility;
  created_at: string;
}

export interface Nudge {
  id: string;
  user_id: string;
  to_user_id: string;
  message: string;
  created_at: string;
  read_at: string | null;
}

// ab Migration 003
export type MealCategory = 'fruehstueck' | 'mittag' | 'abend' | 'snack';
export type RecipeTag = 'high-protein' | 'low-carb' | 'vegetarisch' | 'vegan' | 'meal-prep' | 'schnell';

export interface Recipe {
  id: string;
  title: string;
  category: MealCategory;
  tags: RecipeTag[];
  emoji: string;
  color: string;
  description: string;
  ingredients: { amount: string; name: string }[]; // für 2 Portionen
  steps: string[];
  time_min: number;
  kcal: number; // ca. pro Portion
  protein_g: number; // ca. pro Portion
  source_name: string;
  source_url: string;
  sort: number;
}

export type Tab = 'heute' | 'training' | 'rezepte' | 'fortschritt' | 'wir' | 'profil';
