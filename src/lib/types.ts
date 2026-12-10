export type Goal = 'muskelaufbau' | 'abnehmen' | 'definition';

export const GOAL_LABELS: Record<Goal, string> = {
  muskelaufbau: 'Muskelaufbau',
  abnehmen: 'Abnehmen',
  definition: 'Definition',
};

export interface Profile {
  id: string;
  name: string | null;
  goal: Goal | null;
  target_weight: number | null;
  calorie_goal: number | null;
  protein_goal: number | null;
}

export interface PlanExercise {
  id: string;
  plan_id: string;
  user_id: string;
  name: string;
  sets: number;
  reps: number;
  position: number;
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

export type Tab = 'heute' | 'training' | 'fortschritt' | 'profil';
