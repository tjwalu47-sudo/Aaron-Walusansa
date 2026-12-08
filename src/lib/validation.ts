import type {
  BillingCycle,
  BodyMetric,
  CustomRoutine,
  DailyHabitLog,
  ExperienceLevel,
  PlanId,
  PrimaryGoal,
  SubscriptionRecord,
  UserProfile,
  WorkoutCategory,
  WorkoutLog,
} from '../types/fitness';

export const VALIDATION_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
  OPT_DATE_REGEX: /^(\d{4}-\d{2}-\d{2})?$/,
  MAX_ID_LEN: 128,
  MAX_PROGRAM_ID_LEN: 64,
  MAX_DISPLAY_NAME_LEN: 60,
  MAX_TITLE_LEN: 80,
  MAX_SUMMARY_LEN: 400,
  MAX_NOTES_LEN: 280,
  MAX_METRIC_NOTE_LEN: 140,
  MAX_ROUTINE_LINES: 12,
  MAX_ROUTINE_LINE_LEN: 100,
  MAX_PLAN_USD: 10,
} as const;

export function isValidId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= VALIDATION_LIMITS.MAX_ID_LEN &&
    VALIDATION_LIMITS.ID_REGEX.test(id)
  );
}

export function isValidDateStr(value: string): boolean {
  return (
    typeof value === 'string' &&
    value.length === 10 &&
    VALIDATION_LIMITS.DATE_REGEX.test(value)
  );
}

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function clampFloat(value: number, min: number, max: number, decimals = 1): number {
  if (!Number.isFinite(value)) return min;
  const clamped = Math.min(max, Math.max(min, value));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

export function sanitizeStr(value: string, maxLen: number, fallback = ''): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

export function formatDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLastNDays(days: number, fromDate: Date = new Date()): { date: string; dayShort: string; dayNum: string }[] {
  const result: { date: string; dayShort: string; dayNum: string }[] = [];
  const shortNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(fromDate);
    d.setDate(d.getDate() - i);
    result.push({
      date: formatDateISO(d),
      dayShort: shortNames[d.getDay()],
      dayNum: String(d.getDate()),
    });
  }
  return result;
}

export function computeNextStreak(lastWorkoutDate: string, todayDate: string, currentStreak: number, longestStreak: number): {
  currentStreak: number;
  longestStreak: number;
  lastWorkoutDate: string;
} {
  if (lastWorkoutDate === todayDate) {
    const safeCurrent = Math.max(1, currentStreak);
    return {
      currentStreak: safeCurrent,
      longestStreak: Math.max(longestStreak, safeCurrent),
      lastWorkoutDate: todayDate,
    };
  }
  if (!lastWorkoutDate) {
    return {
      currentStreak: 1,
      longestStreak: Math.max(longestStreak, 1),
      lastWorkoutDate: todayDate,
    };
  }
  const prev = new Date(`${lastWorkoutDate}T00:00:00`);
  const curr = new Date(`${todayDate}T00:00:00`);
  const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
  const nextCurrent = diffDays === 1 ? currentStreak + 1 : 1;
  return {
    currentStreak: nextCurrent,
    longestStreak: Math.max(longestStreak, nextCurrent),
    lastWorkoutDate: todayDate,
  };
}

export function sanitizeUserProfileInput(
  uid: string,
  input: Partial<UserProfile>,
): Omit<UserProfile, 'createdAt' | 'updatedAt'> {
  const validGoals: PrimaryGoal[] = ['strength', 'endurance', 'mobility', 'balanced'];
  const validLevels: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];
  const activeProg = sanitizeStr(input.activeProgramId ?? 'foundational_strength', VALIDATION_LIMITS.MAX_PROGRAM_ID_LEN, 'foundational_strength');

  return {
    userId: uid,
    displayName: sanitizeStr(input.displayName ?? 'Athlete', VALIDATION_LIMITS.MAX_DISPLAY_NAME_LEN, 'Athlete'),
    primaryGoal: validGoals.includes(input.primaryGoal as PrimaryGoal) ? (input.primaryGoal as PrimaryGoal) : 'balanced',
    experienceLevel: validLevels.includes(input.experienceLevel as ExperienceLevel) ? (input.experienceLevel as ExperienceLevel) : 'beginner',
    weeklyWorkoutsTarget: clampInt(input.weeklyWorkoutsTarget ?? 4, 1, 14),
    weeklyGoalMinutes: clampInt(input.weeklyGoalMinutes ?? 150, 30, 1500),
    dailyHydrationGoalMl: clampInt(input.dailyHydrationGoalMl ?? 2500, 500, 6000),
    dailyStepsGoal: clampInt(input.dailyStepsGoal ?? 8000, 1000, 50000),
    activeProgramId: VALIDATION_LIMITS.ID_REGEX.test(activeProg) ? activeProg : 'foundational_strength',
    currentStreak: clampInt(input.currentStreak ?? 0, 0, 3650),
    longestStreak: clampInt(input.longestStreak ?? 0, 0, 3650),
    lastWorkoutDate: isValidDateStr(input.lastWorkoutDate ?? '') ? (input.lastWorkoutDate as string) : '',
  };
}

export function sanitizeWorkoutLogInput(
  uid: string,
  input: Partial<WorkoutLog>,
): Omit<WorkoutLog, 'id' | 'createdAt' | 'updatedAt'> {
  const validCategories: WorkoutCategory[] = ['strength', 'conditioning', 'mobility', 'custom'];
  const rawProg = sanitizeStr(input.programId ?? 'custom', VALIDATION_LIMITS.MAX_PROGRAM_ID_LEN, 'custom');

  return {
    userId: uid,
    title: sanitizeStr(input.title ?? 'Training Session', VALIDATION_LIMITS.MAX_TITLE_LEN, 'Training Session'),
    category: validCategories.includes(input.category as WorkoutCategory) ? (input.category as WorkoutCategory) : 'custom',
    programId: VALIDATION_LIMITS.ID_REGEX.test(rawProg) ? rawProg : 'custom',
    durationMinutes: clampInt(input.durationMinutes ?? 30, 1, 300),
    estimatedCalories: clampInt(input.estimatedCalories ?? 200, 0, 3000),
    rpe: clampInt(input.rpe ?? 7, 1, 10),
    completedDate: isValidDateStr(input.completedDate ?? '') ? (input.completedDate as string) : formatDateISO(),
    summary: sanitizeStr(input.summary ?? '', VALIDATION_LIMITS.MAX_SUMMARY_LEN, ''),
    notes: sanitizeStr(input.notes ?? '', VALIDATION_LIMITS.MAX_NOTES_LEN, ''),
    exerciseCount: clampInt(input.exerciseCount ?? 1, 1, 30),
    totalSets: clampInt(input.totalSets ?? 1, 1, 150),
  };
}

export function sanitizeDailyHabitInput(
  uid: string,
  dateId: string,
  input: Partial<DailyHabitLog>,
): Omit<DailyHabitLog, 'createdAt' | 'updatedAt'> {
  const safeDate = isValidDateStr(dateId) ? dateId : formatDateISO();
  return {
    userId: uid,
    date: safeDate,
    waterMl: clampInt(input.waterMl ?? 0, 0, 8000),
    steps: clampInt(input.steps ?? 0, 0, 100000),
    sleepHours: clampFloat(input.sleepHours ?? 7.5, 0, 24, 1),
    proteinGrams: clampInt(input.proteinGrams ?? 0, 0, 500),
    mobilityDone: Boolean(input.mobilityDone),
    energyRating: clampInt(input.energyRating ?? 3, 1, 5),
  };
}

export function sanitizeBodyMetricInput(
  uid: string,
  input: Partial<BodyMetric>,
): Omit<BodyMetric, 'id' | 'createdAt'> {
  return {
    userId: uid,
    date: isValidDateStr(input.date ?? '') ? (input.date as string) : formatDateISO(),
    weightKg: clampFloat(input.weightKg ?? 70, 25, 300, 1),
    restingHr: clampInt(input.restingHr ?? 62, 30, 180),
    note: sanitizeStr(input.note ?? '', VALIDATION_LIMITS.MAX_METRIC_NOTE_LEN, ''),
  };
}

export function sanitizeCustomRoutineInput(
  uid: string,
  input: Partial<CustomRoutine>,
): Omit<CustomRoutine, 'id' | 'createdAt' | 'updatedAt'> {
  const validCategories: ('strength' | 'conditioning' | 'mobility')[] = ['strength', 'conditioning', 'mobility'];
  const validLevels: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];
  const cleanLines = (input.exerciseLines ?? ['Bodyweight Squat · 3×12 · 60s rest'])
    .map((line) => sanitizeStr(String(line), VALIDATION_LIMITS.MAX_ROUTINE_LINE_LEN, ''))
    .filter((line) => line.length > 0)
    .slice(0, VALIDATION_LIMITS.MAX_ROUTINE_LINES);

  if (cleanLines.length === 0) {
    cleanLines.push('Bodyweight Squat · 3×12 · 60s rest');
  }

  return {
    userId: uid,
    title: sanitizeStr(input.title ?? 'Custom Routine', VALIDATION_LIMITS.MAX_TITLE_LEN, 'Custom Routine'),
    category: validCategories.includes(input.category as 'strength' | 'conditioning' | 'mobility')
      ? (input.category as 'strength' | 'conditioning' | 'mobility')
      : 'strength',
    estimatedMinutes: clampInt(input.estimatedMinutes ?? 30, 5, 180),
    difficulty: validLevels.includes(input.difficulty as ExperienceLevel)
      ? (input.difficulty as ExperienceLevel)
      : 'intermediate',
    exerciseLines: cleanLines,
  };
}

export function sanitizeSubscriptionInput(
  uid: string,
  input: Partial<SubscriptionRecord>,
): Omit<SubscriptionRecord, 'createdAt' | 'updatedAt'> {
  const validPlans: PlanId[] = ['free', 'plus', 'pro'];
  const validCycles: BillingCycle[] = ['monthly', 'annual'];
  const planId = validPlans.includes(input.planId as PlanId) ? (input.planId as PlanId) : 'free';
  const billingCycle = validCycles.includes(input.billingCycle as BillingCycle) ? (input.billingCycle as BillingCycle) : 'monthly';
  const receiptRaw = sanitizeStr(input.receiptId ?? 'rcpt_free_starter', VALIDATION_LIMITS.MAX_ID_LEN, 'rcpt_free_starter');

  return {
    userId: uid,
    planId,
    billingCycle,
    amountUsd: clampFloat(input.amountUsd ?? 0, 0, VALIDATION_LIMITS.MAX_PLAN_USD, 2),
    status: input.status === 'canceled' ? 'canceled' : 'active',
    checkoutMode: input.checkoutMode === 'stripe' ? 'stripe' : 'sandbox',
    receiptId: VALIDATION_LIMITS.ID_REGEX.test(receiptRaw) ? receiptRaw : 'rcpt_sandbox',
  };
}
