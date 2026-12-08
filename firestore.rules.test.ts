import assert from 'node:assert/strict';
import {
  isValidDateStr,
  isValidId,
  sanitizeCustomRoutineInput,
  sanitizeSubscriptionInput,
  sanitizeWorkoutLogInput,
  VALIDATION_LIMITS,
} from './src/lib/validation.ts';

// Dirty Dozen Verification Suite (Local Schema & Boundary Assertions)
export function runSecurityBoundaryChecks(): void {
  // 1. ID Poisoning & Path Traversal Rejection
  assert.equal(isValidId('../admin'), false);
  assert.equal(isValidId('a'.repeat(200)), false);
  assert.equal(isValidId('valid_user_123'), true);

  // 2. Date Validation
  assert.equal(isValidDateStr('2026-12-08'), true);
  assert.equal(isValidDateStr('2026-12-08; DROP TABLE'), false);

  // 3. Value & Type Poisoning Clamping on WorkoutLog
  const poisonedWorkout = sanitizeWorkoutLogInput('user_1', {
    title: 'X'.repeat(300),
    durationMinutes: 99999,
    rpe: 50,
    completedDate: 'invalid-date',
  });
  assert.ok(poisonedWorkout.title.length <= VALIDATION_LIMITS.MAX_TITLE_LEN);
  assert.ok(poisonedWorkout.durationMinutes <= 300);
  assert.ok(poisonedWorkout.rpe <= 10);
  assert.equal(isValidDateStr(poisonedWorkout.completedDate), true);

  // 4. Unbounded Array Exhaustion Prevention on CustomRoutine
  const hugeLines = Array.from({ length: 50 }, (_, i) => `Exercise ${i + 1}`);
  const safeRoutine = sanitizeCustomRoutineInput('user_1', { exerciseLines: hugeLines });
  assert.ok(safeRoutine.exerciseLines.length <= VALIDATION_LIMITS.MAX_ROUTINE_LINES);

  // 5. Pricing Cap Enforcement ($10 USD Max)
  const tamperedSub = sanitizeSubscriptionInput('user_1', {
    planId: 'pro',
    amountUsd: 499,
  });
  assert.ok(tamperedSub.amountUsd <= VALIDATION_LIMITS.MAX_PLAN_USD);
}
