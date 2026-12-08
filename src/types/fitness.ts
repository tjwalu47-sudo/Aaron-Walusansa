export type PrimaryGoal = 'strength' | 'endurance' | 'mobility' | 'balanced';
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
export type WorkoutCategory = 'strength' | 'conditioning' | 'mobility' | 'custom';
export type PlanId = 'free' | 'plus' | 'pro';
export type BillingCycle = 'monthly' | 'annual';

export interface UserProfile {
  userId: string;
  displayName: string;
  primaryGoal: PrimaryGoal;
  experienceLevel: ExperienceLevel;
  weeklyWorkoutsTarget: number;
  weeklyGoalMinutes: number;
  dailyHydrationGoalMl: number;
  dailyStepsGoal: number;
  activeProgramId: string;
  currentStreak: number;
  longestStreak: number;
  lastWorkoutDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkoutLog {
  id: string;
  userId: string;
  title: string;
  category: WorkoutCategory;
  programId: string;
  durationMinutes: number;
  estimatedCalories: number;
  rpe: number;
  completedDate: string;
  summary: string;
  notes: string;
  exerciseCount: number;
  totalSets: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyHabitLog {
  userId: string;
  date: string;
  waterMl: number;
  steps: number;
  sleepHours: number;
  proteinGrams: number;
  mobilityDone: boolean;
  energyRating: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BodyMetric {
  id: string;
  userId: string;
  date: string;
  weightKg: number;
  restingHr: number;
  note: string;
  createdAt?: unknown;
}

export interface CustomRoutine {
  id: string;
  userId: string;
  title: string;
  category: 'strength' | 'conditioning' | 'mobility';
  estimatedMinutes: number;
  difficulty: ExperienceLevel;
  exerciseLines: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionRecord {
  userId: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  amountUsd: number;
  status: 'active' | 'canceled';
  checkoutMode: 'stripe' | 'sandbox';
  receiptId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExercisePrescription {
  id: string;
  name: string;
  targetMuscles: string;
  sets: number;
  repsOrDuration: string;
  restSeconds: number;
  tempoOrCue: string;
  equipment: string;
}

export interface WorkoutSessionTemplate {
  id: string;
  programId: string;
  dayLabel: string;
  title: string;
  category: 'strength' | 'conditioning' | 'mobility';
  estimatedMinutes: number;
  estimatedCalories: number;
  focus: string;
  exercises: ExercisePrescription[];
}

export interface ProgramDefinition {
  id: string;
  title: string;
  subtitle: string;
  category: 'strength' | 'conditioning' | 'mobility';
  level: string;
  sessionsPerWeek: number;
  durationRange: string;
  requiredPlan: PlanId;
  imagePath: string | null;
  imageAlt: string;
  overview: string;
  sessions: WorkoutSessionTemplate[];
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  audience: string;
  monthlyUsd: number;
  trialPassUsd: number;
  summary: string;
  limits: {
    programsLabel: string;
    customRoutinesLabel: string;
    historyWindowLabel: string;
    analyticsLabel: string;
  };
  features: string[];
}
