import { Check, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { WorkoutLog, WorkoutSessionTemplate } from '../types/fitness';
import { formatDateISO } from '../lib/validation';

interface GuidedWorkoutPlayerProps {
  session: WorkoutSessionTemplate;
  isAuthenticated: boolean;
  onClose: () => void;
  onSaveWorkout: (payload: Omit<WorkoutLog, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onRequireSignIn: () => void;
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playRestChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Ignore audio context restriction errors
  }
}

export function GuidedWorkoutPlayer({
  session,
  isAuthenticated,
  onClose,
  onSaveWorkout,
  onRequireSignIn,
}: GuidedWorkoutPlayerProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [isRunning, setIsRunning] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [completedSets, setCompletedSets] = useState<Record<string, boolean[]>>(() => {
    const init: Record<string, boolean[]> = {};
    for (const ex of session.exercises) {
      init[ex.id] = Array.from({ length: ex.sets }, () => false);
    }
    return init;
  });

  const [restSecondsLeft, setRestSecondsLeft] = useState<number>(0);
  const [isFinishing, setIsFinishing] = useState(false);
  const [rpe, setRpe] = useState(7);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const restIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning]);

  useEffect(() => {
    if (restSecondsLeft <= 0) {
      if (restIntervalRef.current) {
        window.clearInterval(restIntervalRef.current);
        restIntervalRef.current = null;
      }
      return;
    }
    const id = window.setInterval(() => {
      setRestSecondsLeft((prev) => {
        if (prev <= 1) {
          playRestChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    restIntervalRef.current = id;
    return () => window.clearInterval(id);
  }, [restSecondsLeft > 0]);

  const stats = useMemo(() => {
    let totalSets = 0;
    let doneSets = 0;
    for (const ex of session.exercises) {
      const arr = completedSets[ex.id] ?? [];
      totalSets += ex.sets;
      doneSets += arr.filter(Boolean).length;
    }
    return { totalSets, doneSets };
  }, [completedSets, session.exercises]);

  const currentExercise = session.exercises[activeIndex] ?? session.exercises[0];

  const toggleSet = (exerciseId: string, setIdx: number, restDefault: number) => {
    setCompletedSets((prev) => {
      const current = [...(prev[exerciseId] ?? [])];
      const nextValue = !current[setIdx];
      current[setIdx] = nextValue;
      if (nextValue && restDefault > 0) {
        setRestSecondsLeft(restDefault);
      }
      return { ...prev, [exerciseId]: current };
    });
  };

  const handleFinishSubmit = async () => {
    if (!isAuthenticated) {
      onRequireSignIn();
      return;
    }
    setSaving(true);
    setErrorMsg('');
    const computedMinutes = Math.max(1, Math.round(elapsedSec / 60) || session.estimatedMinutes);
    const completionRatio = stats.totalSets > 0 ? Math.max(0.25, stats.doneSets / stats.totalSets) : 1;
    const estimatedCalories = Math.round(session.estimatedCalories * completionRatio);
    const summaryText = session.exercises
      .map((ex) => `${ex.name} (${(completedSets[ex.id] ?? []).filter(Boolean).length}/${ex.sets} sets)`)
      .join(', ')
      .slice(0, 400);

    try {
      await onSaveWorkout({
        title: session.title,
        category: session.category,
        programId: session.programId,
        durationMinutes: computedMinutes,
        estimatedCalories,
        rpe,
        completedDate: formatDateISO(),
        summary: summaryText,
        notes: notes.trim().slice(0, 280),
        exerciseCount: session.exercises.length,
        totalSets: Math.max(1, stats.doneSets || stats.totalSets),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save workout.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Guided workout: ${session.title}`}
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Player Top Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              {session.dayLabel} <span aria-hidden="true">·</span> {session.category} <span aria-hidden="true">·</span> {stats.doneSets}/{stats.totalSets} sets
            </p>
            <h2 className="font-display text-xl font-semibold text-slate-900 truncate">
              {session.title}
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-lg">
              <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatClock(elapsedSec)}
              </span>
              <button
                type="button"
                onClick={() => setIsRunning((v) => !v)}
                aria-label={isRunning ? 'Pause workout timer' : 'Resume workout timer'}
                className="p-1 text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
              >
                {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close workout player"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Player Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {!isFinishing ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Exercise Sequence List */}
              <div className="lg:col-span-5 space-y-2">
                <p className="text-xs font-medium text-slate-500 mb-3">
                  Workout Sequence
                </p>
                {session.exercises.map((ex, idx) => {
                  const arr = completedSets[ex.id] ?? [];
                  const allDone = arr.length > 0 && arr.every(Boolean);
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`w-full text-left px-4 py-3 rounded-xl border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium truncate">
                          {idx + 1}. {ex.name}
                        </span>
                        <span
                          className={`font-mono text-xs tabular-nums shrink-0 ${
                            isActive
                              ? 'text-emerald-300'
                              : allDone
                              ? 'text-emerald-600 font-semibold'
                              : 'text-slate-500'
                          }`}
                        >
                          {arr.filter(Boolean).length}/{ex.sets}
                        </span>
                      </div>
                      <p
                        className={`text-xs mt-1 truncate ${
                          isActive ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {ex.sets} sets · {ex.repsOrDuration} · {ex.restSeconds}s rest
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Active Exercise Focus Panel */}
              <div className="lg:col-span-7 flex flex-col justify-between bg-slate-50 border border-slate-200 rounded-xl p-6">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Exercise {activeIndex + 1} of {session.exercises.length} <span aria-hidden="true">·</span> {currentExercise.equipment}
                    </span>
                    <span>{currentExercise.targetMuscles}</span>
                  </div>

                  <h3 className="font-display text-2xl font-semibold text-slate-900 mt-2">
                    {currentExercise.name}
                  </h3>

                  <p className="mt-3 text-sm text-slate-700 leading-relaxed">
                    {currentExercise.tempoOrCue}
                  </p>

                  {/* Set Completion Buttons */}
                  <div className="mt-6">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-slate-600">
                        Target: {currentExercise.repsOrDuration}
                      </span>
                      <span className="text-xs text-slate-500">
                        Tap each set as you finish
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {(completedSets[currentExercise.id] ?? []).map((isDone, setIdx) => (
                        <button
                          key={setIdx}
                          type="button"
                          onClick={() =>
                            toggleSet(currentExercise.id, setIdx, currentExercise.restSeconds)
                          }
                          className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                            isDone
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-900 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <span className="tabular-nums">Set {setIdx + 1}</span>
                          {isDone ? (
                            <Check className="w-4 h-4 shrink-0" />
                          ) : (
                            <span className="text-xs text-slate-400">Log</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live Rest Countdown Bar */}
                <div className="mt-8 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Timer className="w-5 h-5 text-slate-600" />
                    <div>
                      <p className="text-xs text-slate-500">Rest timer</p>
                      <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                        {restSecondsLeft > 0 ? formatClock(restSecondsLeft) : `${currentExercise.restSeconds}s ready`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {restSecondsLeft > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setRestSecondsLeft((s) => s + 15)}
                          className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          +15s
                        </button>
                        <button
                          type="button"
                          onClick={() => setRestSecondsLeft(0)}
                          className="px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Skip rest
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRestSecondsLeft(Math.max(30, currentExercise.restSeconds))}
                        className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 hover:bg-slate-100 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Start {Math.max(30, currentExercise.restSeconds)}s rest
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-lg mx-auto py-4 space-y-6">
              <div>
                <h3 className="font-display text-2xl font-semibold text-slate-900">
                  Save training session
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Completed {stats.doneSets} of {stats.totalSets} planned sets in{' '}
                  <span className="font-mono tabular-nums">
                    {Math.max(1, Math.round(elapsedSec / 60) || session.estimatedMinutes)} min
                  </span>
                  .
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-2">
                  Session effort (RPE 1–10)
                </label>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setRpe(val)}
                      className={`min-h-[40px] rounded-lg text-sm font-mono font-medium border transition-colors cursor-pointer ${
                        rpe === val
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  1–4 Easy recovery · 5–7 Challenging & controlled · 8–10 Near maximum
                </p>
              </div>

              <div>
                <label htmlFor="session-notes" className="block text-sm font-medium text-slate-800 mb-2">
                  Training notes (optional)
                </label>
                <textarea
                  id="session-notes"
                  rows={3}
                  maxLength={280}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Weights used, joint feel, or adjustments for next week..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              {errorMsg && (
                <p className="text-sm text-red-600">{errorMsg}</p>
              )}

              {!isAuthenticated && (
                <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  Sign in with Google to save this workout to your training log and update your streak.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Player Bottom Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-white flex items-center justify-between gap-4">
          {!isFinishing ? (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  className="px-4 py-2 text-sm font-medium border border-slate-200 rounded-lg text-slate-700 disabled:opacity-40 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= session.exercises.length - 1}
                  onClick={() =>
                    setActiveIndex((i) => Math.min(session.exercises.length - 1, i + 1))
                  }
                  className="px-4 py-2 text-sm font-medium border border-slate-200 rounded-lg text-slate-700 disabled:opacity-40 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Next Exercise
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsRunning(false);
                  setIsFinishing(true);
                }}
                className="px-5 py-2.5 text-sm font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                Finish Workout
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setIsFinishing(false)}
                className="px-4 py-2 text-sm font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to exercises
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinishSubmit()}
                className="px-5 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {saving
                  ? 'Saving...'
                  : isAuthenticated
                  ? 'Save to Training Log'
                  : 'Sign In to Save'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
