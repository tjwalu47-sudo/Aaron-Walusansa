import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  BodyMetric,
  CustomRoutine,
  DailyHabitLog,
  SubscriptionRecord,
  UserProfile,
  WorkoutLog,
} from '../types/fitness';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  computeNextStreak,
  formatDateISO,
  isValidId,
  sanitizeBodyMetricInput,
  sanitizeCustomRoutineInput,
  sanitizeDailyHabitInput,
  sanitizeSubscriptionInput,
  sanitizeUserProfileInput,
  sanitizeWorkoutLogInput,
} from './validation';

function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function fetchOrCreateUserProfile(
  uid: string,
  displayName?: string | null,
): Promise<UserProfile> {
  if (!isValidId(uid)) throw new Error('Invalid user ID');
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    return snap.data() as UserProfile;
  }

  const initial = sanitizeUserProfileInput(uid, {
    displayName: displayName || 'Athlete',
    primaryGoal: 'balanced',
    experienceLevel: 'beginner',
    weeklyWorkoutsTarget: 4,
    weeklyGoalMinutes: 150,
    dailyHydrationGoalMl: 2500,
    dailyStepsGoal: 8000,
    activeProgramId: 'foundational_strength',
    currentStreak: 0,
    longestStreak: 0,
    lastWorkoutDate: '',
  });

  try {
    await setDoc(ref, {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  return initial;
}

export async function updateUserGoals(
  uid: string,
  updates: Partial<UserProfile>,
  currentProfile: UserProfile,
): Promise<UserProfile> {
  if (!isValidId(uid)) throw new Error('Invalid user ID');
  const userPath = `users/${uid}`;
  const merged = sanitizeUserProfileInput(uid, {
    ...currentProfile,
    ...updates,
    currentStreak: currentProfile.currentStreak,
    longestStreak: currentProfile.longestStreak,
    lastWorkoutDate: currentProfile.lastWorkoutDate,
  });

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: merged.displayName,
      primaryGoal: merged.primaryGoal,
      experienceLevel: merged.experienceLevel,
      weeklyWorkoutsTarget: merged.weeklyWorkoutsTarget,
      weeklyGoalMinutes: merged.weeklyGoalMinutes,
      dailyHydrationGoalMl: merged.dailyHydrationGoalMl,
      dailyStepsGoal: merged.dailyStepsGoal,
      activeProgramId: merged.activeProgramId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  return merged;
}

export async function fetchRecentWorkouts(uid: string): Promise<WorkoutLog[]> {
  if (!isValidId(uid)) return [];
  const colPath = `users/${uid}/workouts`;
  try {
    const q = query(
      collection(db, colPath),
      where('userId', '==', uid),
      orderBy('completedDate', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WorkoutLog, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function recordWorkoutAndUpdateStreak(
  uid: string,
  input: Partial<WorkoutLog>,
  currentProfile: UserProfile,
): Promise<{ workout: WorkoutLog; updatedProfile: UserProfile }> {
  if (!isValidId(uid)) throw new Error('Invalid user ID');
  const workoutId = generateDocId('wrk');
  const cleanWorkout = sanitizeWorkoutLogInput(uid, {
    ...input,
    completedDate: input.completedDate || formatDateISO(),
  });
  const docPath = `users/${uid}/workouts/${workoutId}`;

  try {
    await setDoc(doc(db, docPath), {
      ...cleanWorkout,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  const nextStreak = computeNextStreak(
    currentProfile.lastWorkoutDate,
    cleanWorkout.completedDate,
    currentProfile.currentStreak,
    currentProfile.longestStreak,
  );

  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, userPath), {
      currentStreak: nextStreak.currentStreak,
      longestStreak: nextStreak.longestStreak,
      lastWorkoutDate: nextStreak.lastWorkoutDate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  return {
    workout: { id: workoutId, ...cleanWorkout },
    updatedProfile: {
      ...currentProfile,
      ...nextStreak,
    },
  };
}

export async function deleteWorkoutLog(uid: string, workoutId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(workoutId)) return;
  const docPath = `users/${uid}/workouts/${workoutId}`;
  try {
    await deleteDoc(doc(db, docPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchDailyLogsRecent(uid: string): Promise<DailyHabitLog[]> {
  if (!isValidId(uid)) return [];
  const colPath = `users/${uid}/dailyLogs`;
  try {
    const q = query(
      collection(db, colPath),
      where('userId', '==', uid),
      orderBy('date', 'desc'),
      limit(14),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DailyHabitLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function upsertDailyHabitLog(
  uid: string,
  dateId: string,
  input: Partial<DailyHabitLog>,
): Promise<DailyHabitLog> {
  if (!isValidId(uid)) throw new Error('Invalid user ID');
  const clean = sanitizeDailyHabitInput(uid, dateId, input);
  const docPath = `users/${uid}/dailyLogs/${clean.date}`;
  const ref = doc(db, docPath);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(ref, {
        waterMl: clean.waterMl,
        steps: clean.steps,
        sleepHours: clean.sleepHours,
        proteinGrams: clean.proteinGrams,
        mobilityDone: clean.mobilityDone,
        energyRating: clean.energyRating,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  return clean;
}

export async function fetchBodyMetrics(uid: string): Promise<BodyMetric[]> {
  if (!isValidId(uid)) return [];
  const colPath = `users/${uid}/metrics`;
  try {
    const q = query(
      collection(db, colPath),
      where('userId', '==', uid),
      orderBy('date', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BodyMetric, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function addBodyMetric(
  uid: string,
  input: Partial<BodyMetric>,
): Promise<BodyMetric> {
  if (!isValidId(uid)) throw new Error('Invalid user ID');
  const metricId = generateDocId('met');
  const clean = sanitizeBodyMetricInput(uid, input);
  const docPath = `users/${uid}/metrics/${metricId}`;

  try {
    await setDoc(doc(db, docPath), {
      ...clean,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  return { id: metricId, ...clean };
}

export async function deleteBodyMetric(uid: string, metricId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(metricId)) return;
  const docPath = `users/${uid}/metrics/${metricId}`;
  try {
    await deleteDoc(doc(db, docPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchCustomRoutines(uid: string): Promise<CustomRoutine[]> {
  if (!isValidId(uid)) return [];
  const colPath = `users/${uid}/routines`;
  try {
    const q = query(
      collection(db, colPath),
      where('userId', '==', uid),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CustomRoutine, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCustomRoutine(
  uid: string,
  input: Partial<CustomRoutine>,
): Promise<CustomRoutine> {
  if (!isValidId(uid)) throw new Error('Invalid user ID');
  const routineId = generateDocId('rtn');
  const clean = sanitizeCustomRoutineInput(uid, input);
  const docPath = `users/${uid}/routines/${routineId}`;

  try {
    await setDoc(doc(db, docPath), {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  return { id: routineId, ...clean };
}

export async function deleteCustomRoutine(uid: string, routineId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(routineId)) return;
  const docPath = `users/${uid}/routines/${routineId}`;
  try {
    await deleteDoc(doc(db, docPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchSubscription(uid: string): Promise<SubscriptionRecord | null> {
  if (!isValidId(uid)) return null;
  const docPath = `users/${uid}/subscription/current`;
  try {
    const snap = await getDoc(doc(db, docPath));
    if (!snap.exists()) return null;
    return snap.data() as SubscriptionRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveSubscriptionRecord(
  uid: string,
  input: Partial<SubscriptionRecord>,
): Promise<SubscriptionRecord> {
  if (!isValidId(uid)) throw new Error('Invalid user ID');
  const clean = sanitizeSubscriptionInput(uid, input);
  const docPath = `users/${uid}/subscription/current`;
  const ref = doc(db, docPath);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(ref, {
        planId: clean.planId,
        billingCycle: clean.billingCycle,
        amountUsd: clean.amountUsd,
        status: clean.status,
        checkoutMode: clean.checkoutMode,
        receiptId: clean.receiptId,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  return clean;
}
