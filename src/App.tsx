import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  ChevronDown,
  CreditCard,
  Dumbbell,
  LogOut,
  Play,
  Settings,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DailyHabitTracker } from './components/DailyHabitTracker';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GoalSettingsModal } from './components/GoalSettingsModal';
import { GuidedWorkoutPlayer } from './components/GuidedWorkoutPlayer';
import { MembershipPlans } from './components/MembershipPlans';
import { ProgramsAndRoutines } from './components/ProgramsAndRoutines';
import { ProgressAndMetrics } from './components/ProgressAndMetrics';
import { QuickWorkoutLogModal } from './components/QuickWorkoutLogModal';
import { HERO_IMAGE_PATH, TRAINING_PROGRAMS } from './data/programs';
import { auth, getCurrentIdToken, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  addBodyMetric,
  deleteBodyMetric,
  deleteCustomRoutine,
  deleteWorkoutLog,
  fetchBodyMetrics,
  fetchCustomRoutines,
  fetchDailyLogsRecent,
  fetchOrCreateUserProfile,
  fetchRecentWorkouts,
  fetchSubscription,
  recordWorkoutAndUpdateStreak,
  saveCustomRoutine,
  saveSubscriptionRecord,
  updateUserGoals,
  upsertDailyHabitLog,
} from './lib/firestoreService';
import { formatDateISO, getLastNDays } from './lib/validation';
import type {
  BodyMetric,
  CustomRoutine,
  DailyHabitLog,
  PlanId,
  SubscriptionRecord,
  UserProfile,
  WorkoutLog,
  WorkoutSessionTemplate,
} from './types/fitness';

type NavTab = 'today' | 'programs' | 'progress' | 'plans';

const DEFAULT_GUEST_PROFILE: UserProfile = {
  userId: 'guest',
  displayName: 'Guest Athlete',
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
};

function AppContent() {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState('');

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_GUEST_PROFILE);
  const [workouts, setWorkouts] = useState<WorkoutLog[]>([]);
  const [dailyLogsByDate, setDailyLogsByDate] = useState<Record<string, DailyHabitLog>>({});
  const [metrics, setMetrics] = useState<BodyMetric[]>([]);
  const [customRoutines, setCustomRoutines] = useState<CustomRoutine[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);

  const [activeSession, setActiveSession] = useState<WorkoutSessionTemplate | null>(null);
  const [showQuickLog, setShowQuickLog] = useState(false);
  const [showGoalSettings, setShowGoalSettings] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [stripeBanner, setStripeBanner] = useState('');

  const loadUserData = useCallback(async (firebaseUser: User) => {
    setLoadingData(true);
    try {
      const userProfile = await fetchOrCreateUserProfile(
        firebaseUser.uid,
        firebaseUser.displayName,
      );
      const [recentWorkouts, recentDaily, bodyMetrics, routines, sub] = await Promise.all([
        fetchRecentWorkouts(firebaseUser.uid),
        fetchDailyLogsRecent(firebaseUser.uid),
        fetchBodyMetrics(firebaseUser.uid),
        fetchCustomRoutines(firebaseUser.uid),
        fetchSubscription(firebaseUser.uid),
      ]);

      setProfile(userProfile);
      setWorkouts(recentWorkouts);
      const mappedLogs: Record<string, DailyHabitLog> = {};
      for (const entry of recentDaily) {
        mappedLogs[entry.date] = entry;
      }
      setDailyLogsByDate(mappedLogs);
      setMetrics(bodyMetrics);
      setCustomRoutines(routines);
      setSubscription(sub);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void loadUserData(firebaseUser);
      } else {
        setProfile(DEFAULT_GUEST_PROFILE);
        setWorkouts([]);
        setDailyLogsByDate({});
        setMetrics([]);
        setCustomRoutines([]);
        setSubscription(null);
      }
    });
    return unsubscribe;
  }, [loadUserData]);

  // Verify Stripe Checkout session if redirected back from Stripe
  useEffect(() => {
    if (!authReady || !user) return;
    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    const sessionId = params.get('session_id');
    if (checkoutState === 'success' && sessionId) {
      void (async () => {
        try {
          const token = await getCurrentIdToken();
          if (!token) return;
          const resp = await fetch('/api/checkout/verify-stripe', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ sessionId }),
          });
          if (!resp.ok) return;
          const verified = (await resp.json()) as Partial<SubscriptionRecord>;
          const saved = await saveSubscriptionRecord(user.uid, {
            ...verified,
            status: 'active',
          });
          setSubscription(saved);
          setActiveTab('plans');
          setStripeBanner(`Membership updated to ${saved.planId.toUpperCase()} ($${saved.amountUsd.toFixed(2)} USD).`);
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch {
          // Ignore verification errors on stale query param
        }
      })();
    }
  }, [authReady, user]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    }
  };

  const handleSignOut = async () => {
    setShowAccountMenu(false);
    await signOutUser();
  };

  const currentPlan: PlanId = subscription?.status === 'active' ? subscription.planId : 'free';

  const activeProgram = useMemo(
    () =>
      TRAINING_PROGRAMS.find((p) => p.id === profile.activeProgramId) ??
      TRAINING_PROGRAMS[0],
    [profile.activeProgramId],
  );

  const recommendedSession = activeProgram.sessions[0];

  const todaySummary = useMemo(() => {
    const days = getLastNDays(7);
    const daySet = new Set(days.map((d) => d.date));
    const weekWorkouts = workouts.filter((w) => daySet.has(w.completedDate));
    const weekMinutes = weekWorkouts.reduce((acc, w) => acc + w.durationMinutes, 0);
    const todayLog = dailyLogsByDate[formatDateISO()];
    return {
      weekSessions: weekWorkouts.length,
      weekMinutes,
      todayWaterMl: todayLog?.waterMl ?? 0,
      todaySteps: todayLog?.steps ?? 0,
    };
  }, [workouts, dailyLogsByDate]);

  const handleSaveWorkout = async (
    payload: Omit<WorkoutLog, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  ) => {
    if (!user) return;
    const result = await recordWorkoutAndUpdateStreak(user.uid, payload, profile);
    setWorkouts((prev) => [result.workout, ...prev]);
    setProfile(result.updatedProfile);
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    if (!user) return;
    await deleteWorkoutLog(user.uid, workoutId);
    setWorkouts((prev) => prev.filter((w) => w.id !== workoutId));
  };

  const handleSaveDailyLog = async (dateId: string, data: Partial<DailyHabitLog>) => {
    if (!user) return;
    const saved = await upsertDailyHabitLog(user.uid, dateId, data);
    setDailyLogsByDate((prev) => ({ ...prev, [saved.date]: saved }));
  };

  const handleSelectActiveProgram = async (programId: string) => {
    if (!user) {
      setProfile((prev) => ({ ...prev, activeProgramId: programId }));
      return;
    }
    const updated = await updateUserGoals(user.uid, { activeProgramId: programId }, profile);
    setProfile(updated);
  };

  const handleSaveGoals = async (updates: Partial<UserProfile>) => {
    if (!user) return;
    const updated = await updateUserGoals(user.uid, updates, profile);
    setProfile(updated);
  };

  const handleCreateRoutine = async (input: {
    title: string;
    category: 'strength' | 'conditioning' | 'mobility';
    estimatedMinutes: number;
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    exerciseLines: string[];
  }) => {
    if (!user) return;
    const created = await saveCustomRoutine(user.uid, input);
    setCustomRoutines((prev) => [created, ...prev]);
  };

  const handleDeleteRoutine = async (routineId: string) => {
    if (!user) return;
    await deleteCustomRoutine(user.uid, routineId);
    setCustomRoutines((prev) => prev.filter((r) => r.id !== routineId));
  };

  const handleAddMetric = async (input: {
    date: string;
    weightKg: number;
    restingHr: number;
    note: string;
  }) => {
    if (!user) return;
    const created = await addBodyMetric(user.uid, input);
    setMetrics((prev) => [created, ...prev]);
  };

  const handleDeleteMetric = async (metricId: string) => {
    if (!user) return;
    await deleteBodyMetric(user.uid, metricId);
    setMetrics((prev) => prev.filter((m) => m.id !== metricId));
  };

  const handleSaveSubscription = async (input: Partial<SubscriptionRecord>) => {
    if (!user) throw new Error('Authentication required');
    return saveSubscriptionRecord(user.uid, input);
  };

  const navItems: { id: NavTab; label: string; icon: typeof Activity }[] = [
    { id: 'today', label: 'Today', icon: Activity },
    { id: 'programs', label: 'Programs', icon: Dumbbell },
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'plans', label: 'Plans', icon: CreditCard },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] pb-20 md:pb-12">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cadence
          </button>

          {/* Zone 2: 4 single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-slate-900 border-slate-900'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="relative shrink-0">
            {!authReady ? (
              <div className="h-9 w-28 bg-slate-100 rounded-lg" />
            ) : user ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowAccountMenu((v) => !v)}
                  className="min-h-[40px] px-3.5 py-2 border border-slate-200 bg-white rounded-lg text-xs font-medium text-slate-900 hover:bg-slate-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="max-w-[130px] truncate">{profile.displayName}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>

                {showAccountMenu && (
                  <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-xs font-medium text-slate-900 truncate">
                        {profile.displayName}
                      </p>
                      <p className="text-[11px] text-slate-500 capitalize">
                        {currentPlan} plan
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        setShowGoalSettings(true);
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Goal Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="min-h-[40px] px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-10">
        {authError && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-900">
            {authError}
          </div>
        )}

        {stripeBanner && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900 flex items-center justify-between gap-4">
            <span>{stripeBanner}</span>
            <button
              type="button"
              onClick={() => setStripeBanner('')}
              className="text-xs font-medium underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'today' && (
          <div className="space-y-10">
            {/* Hero 2-Column Split + Full-Width 4-Col KPI Strip Below */}
            <section className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {activeProgram.title} <span aria-hidden="true">·</span> {recommendedSession.dayLabel} <span aria-hidden="true">·</span> {recommendedSession.estimatedMinutes} min
                    </p>
                    <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight mt-3 leading-tight">
                      Build lasting strength one measured session at a time
                    </h1>
                    <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                      {recommendedSession.focus}. Follow your guided set-by-set session with built-in rest timing, then log hydration, sleep, and daily steps in one place.
                    </p>
                  </div>

                  <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveSession(recommendedSession)}
                      className="min-h-[44px] px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-xl hover:bg-slate-800 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-4 h-4" />
                      Start {recommendedSession.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQuickLog(true)}
                      className="min-h-[44px] px-5 py-2.5 bg-white border border-slate-200 text-slate-800 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Log Workout
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6 min-h-[260px] lg:min-h-[380px] bg-slate-900">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_IMAGE_PATH}
                      alt="Athlete performing a kettlebell deadlift in a sunlit concrete gym"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover lg:h-full"
                    />
                  ) : (
                    <div className="w-full h-full p-8 flex flex-col justify-end text-white">
                      <p className="font-display text-2xl font-semibold">
                        {recommendedSession.title}
                      </p>
                      <p className="text-sm text-slate-300 mt-1">
                        {recommendedSession.exercises.length} guided movements
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* 4-Column Full-Width KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs text-slate-500">Weekly Workouts</p>
                  <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
                    {loadingData ? '—' : todaySummary.weekSessions}{' '}
                    <span className="text-sm font-normal text-slate-400">
                      / {profile.weeklyWorkoutsTarget}
                    </span>
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs text-slate-500">Active Minutes (7d)</p>
                  <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
                    {loadingData ? '—' : todaySummary.weekMinutes}{' '}
                    <span className="text-sm font-normal text-slate-400">
                      / {profile.weeklyGoalMinutes}m
                    </span>
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs text-slate-500">Training Streak</p>
                  <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-1.5">
                    {loadingData ? '—' : profile.currentStreak}{' '}
                    <span className="text-sm font-normal text-slate-400">days</span>
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <p className="text-xs text-slate-500">Today’s Hydration</p>
                  <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
                    {loadingData ? '—' : todaySummary.todayWaterMl}{' '}
                    <span className="text-sm font-normal text-slate-400">
                      / {profile.dailyHydrationGoalMl} ml
                    </span>
                  </p>
                </div>
              </div>
            </section>

            {/* Daily Habits Tracker */}
            <DailyHabitTracker
              profile={profile}
              logsByDate={dailyLogsByDate}
              isAuthenticated={Boolean(user)}
              onSaveDailyLog={handleSaveDailyLog}
              onRequireSignIn={() => void handleSignIn()}
            />

            {/* Quick Up-Next Sessions Preview */}
            <section className="bg-white border border-slate-200 rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-100">
                <div>
                  <h2 className="font-display text-xl font-semibold text-slate-900">
                    Up Next in {activeProgram.title}
                  </h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Pick any session below to launch the live workout timer
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('programs')}
                  className="text-sm font-medium text-slate-900 hover:text-emerald-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  All Programs
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {activeProgram.sessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        {sess.dayLabel} <span aria-hidden="true">·</span> {sess.estimatedMinutes} min <span aria-hidden="true">·</span> ~{sess.estimatedCalories} kcal
                      </p>
                      <p className="text-base font-semibold text-slate-900 mt-0.5 truncate">
                        {sess.title}
                      </p>
                      <p className="text-sm text-slate-600 mt-0.5 truncate">
                        {sess.focus}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSession(sess)}
                      className="min-h-[40px] px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Start Session
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'programs' && (
          <ProgramsAndRoutines
            currentPlan={currentPlan}
            activeProgramId={profile.activeProgramId}
            customRoutines={customRoutines}
            isAuthenticated={Boolean(user)}
            onStartSession={(sess) => setActiveSession(sess)}
            onSelectActiveProgram={handleSelectActiveProgram}
            onCreateCustomRoutine={handleCreateRoutine}
            onDeleteCustomRoutine={handleDeleteRoutine}
            onOpenPlans={() => setActiveTab('plans')}
            onRequireSignIn={() => void handleSignIn()}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressAndMetrics
            profile={profile}
            currentPlan={currentPlan}
            workouts={workouts}
            metrics={metrics}
            isAuthenticated={Boolean(user)}
            onDeleteWorkout={handleDeleteWorkout}
            onAddMetric={handleAddMetric}
            onDeleteMetric={handleDeleteMetric}
            onOpenQuickLog={() => setShowQuickLog(true)}
            onOpenPlans={() => setActiveTab('plans')}
            onRequireSignIn={() => void handleSignIn()}
          />
        )}

        {activeTab === 'plans' && (
          <MembershipPlans
            currentSubscription={subscription}
            isAuthenticated={Boolean(user)}
            onSubscriptionUpdated={(sub) => setSubscription(sub)}
            onSaveSubscriptionToFirestore={handleSaveSubscription}
            onRequireSignIn={() => void handleSignIn()}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16 pt-8 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
        <p>Cadence · Structured Fitness & Habit Tracker</p>
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => setActiveTab('programs')}
            className="hover:text-slate-900 transition-colors cursor-pointer"
          >
            Programs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('plans')}
            className="hover:text-slate-900 transition-colors cursor-pointer"
          >
            Plans ($0–$9.99)
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setShowGoalSettings(true)}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Training Targets
            </button>
          )}
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (Compact <= 15% aggregate sticky cap) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-16"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
                active ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {activeSession && (
        <GuidedWorkoutPlayer
          session={activeSession}
          isAuthenticated={Boolean(user)}
          onClose={() => setActiveSession(null)}
          onSaveWorkout={handleSaveWorkout}
          onRequireSignIn={() => void handleSignIn()}
        />
      )}

      {showQuickLog && (
        <QuickWorkoutLogModal
          isAuthenticated={Boolean(user)}
          onClose={() => setShowQuickLog(false)}
          onSave={handleSaveWorkout}
          onRequireSignIn={() => void handleSignIn()}
        />
      )}

      {showGoalSettings && user && (
        <GoalSettingsModal
          profile={profile}
          onClose={() => setShowGoalSettings(false)}
          onSave={handleSaveGoals}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
