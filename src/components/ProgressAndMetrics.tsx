import { Download, Lock, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { canAccessPlan } from '../data/programs';
import { formatDateISO, getLastNDays } from '../lib/validation';
import type { BodyMetric, PlanId, UserProfile, WorkoutLog } from '../types/fitness';

interface ProgressAndMetricsProps {
  profile: UserProfile;
  currentPlan: PlanId;
  workouts: WorkoutLog[];
  metrics: BodyMetric[];
  isAuthenticated: boolean;
  onDeleteWorkout: (id: string) => Promise<void>;
  onAddMetric: (input: { date: string; weightKg: number; restingHr: number; note: string }) => Promise<void>;
  onDeleteMetric: (id: string) => Promise<void>;
  onOpenQuickLog: () => void;
  onOpenPlans: () => void;
  onRequireSignIn: () => void;
}

export function ProgressAndMetrics({
  profile,
  currentPlan,
  workouts,
  metrics,
  isAuthenticated,
  onDeleteWorkout,
  onAddMetric,
  onDeleteMetric,
  onOpenQuickLog,
  onOpenPlans,
  onRequireSignIn,
}: ProgressAndMetricsProps) {
  const days = getLastNDays(7);
  const hasPlus = canAccessPlan(currentPlan, 'plus');
  const hasPro = canAccessPlan(currentPlan, 'pro');

  const [weightKg, setWeightKg] = useState(72.0);
  const [restingHr, setRestingHr] = useState(60);
  const [metricNote, setMetricNote] = useState('');
  const [savingMetric, setSavingMetric] = useState(false);

  const weeklyStats = useMemo(() => {
    const daySet = new Set(days.map((d) => d.date));
    const weekWorkouts = workouts.filter((w) => daySet.has(w.completedDate));
    const totalMinutes = weekWorkouts.reduce((sum, w) => sum + w.durationMinutes, 0);
    const avgRpe =
      weekWorkouts.length > 0
        ? (weekWorkouts.reduce((sum, w) => sum + w.rpe, 0) / weekWorkouts.length).toFixed(1)
        : '—';

    const minutesByDay = days.map((d) => {
      const mins = weekWorkouts
        .filter((w) => w.completedDate === d.date)
        .reduce((acc, w) => acc + w.durationMinutes, 0);
      return { ...d, minutes: mins };
    });

    const maxDayMins = Math.max(45, ...minutesByDay.map((m) => m.minutes));
    return {
      sessionsCount: weekWorkouts.length,
      totalMinutes,
      avgRpe,
      minutesByDay,
      maxDayMins,
    };
  }, [days, workouts]);

  const handleExportCsv = () => {
    if (!hasPro) {
      onOpenPlans();
      return;
    }
    const header = ['Date', 'Title', 'Category', 'Duration_Min', 'Calories', 'RPE', 'Sets', 'Notes'];
    const rows = workouts.map((w) => [
      w.completedDate,
      `"${w.title.replace(/"/g, '""')}"`,
      w.category,
      String(w.durationMinutes),
      String(w.estimatedCalories),
      String(w.rpe),
      String(w.totalSets),
      `"${(w.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence_training_log_${formatDateISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMetricSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireSignIn();
      return;
    }
    if (!hasPlus) {
      onOpenPlans();
      return;
    }
    setSavingMetric(true);
    try {
      await onAddMetric({
        date: formatDateISO(),
        weightKg,
        restingHr,
        note: metricNote.trim(),
      });
      setMetricNote('');
    } finally {
      setSavingMetric(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Weekly Training Volume & KPIs */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900">
              7-Day Training Load
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Weekly active minutes and consistency against your{' '}
              <span className="font-mono tabular-nums">{profile.weeklyGoalMinutes} min</span> target
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[40px] px-4 py-2 border border-slate-200 bg-white text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {hasPro ? <Download className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {hasPro ? 'Download CSV' : 'CSV Export (Pro)'}
            </button>
            <button
              type="button"
              onClick={onOpenQuickLog}
              className="min-h-[40px] px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Workout
            </button>
          </div>
        </div>

        {/* 4-column Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-6 border-b border-slate-100">
          <div>
            <p className="text-xs text-slate-500">Sessions this week</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
              {weeklyStats.sessionsCount} <span className="text-sm font-normal text-slate-400">/ {profile.weeklyWorkoutsTarget}</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Active minutes</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
              {weeklyStats.totalMinutes} <span className="text-sm font-normal text-slate-400">min</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Current streak</p>
            <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-1">
              {profile.currentStreak} <span className="text-sm font-normal text-slate-400">days</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Average RPE effort</p>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
              {weeklyStats.avgRpe} <span className="text-sm font-normal text-slate-400">/ 10</span>
            </p>
          </div>
        </div>

        {/* Clean 7-Day Bar Chart */}
        <div className="pt-6">
          <div className="grid grid-cols-7 gap-3 items-end h-40">
            {weeklyStats.minutesByDay.map((day) => {
              const heightPct = day.minutes > 0 ? Math.max(12, Math.round((day.minutes / weeklyStats.maxDayMins) * 100)) : 4;
              return (
                <div key={day.date} className="h-full flex flex-col items-center justify-end gap-2">
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {day.minutes > 0 ? `${day.minutes}m` : '0m'}
                  </span>
                  <div className="w-full max-w-[44px] flex-1 flex items-end">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-md transition-all ${
                        day.minutes > 0 ? 'bg-emerald-600' : 'bg-slate-200'
                      }`}
                    />
                  </div>
                  <span className="text-xs text-slate-600">
                    {day.dayShort}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Two-Column Lower Split: Workout History + Body Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Completed Sessions Table/List */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Recent Workout History
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {workouts.length} logged
            </span>
          </div>

          {workouts.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-600">
                No completed workouts recorded yet. Finish a guided session or log a workout to start your streak.
              </p>
              <button
                type="button"
                onClick={onOpenQuickLog}
                className="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Log First Workout
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {workouts.slice(0, 12).map((w) => (
                <div key={w.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      <span className="font-mono tabular-nums">{w.completedDate}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="capitalize">{w.category}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{w.durationMinutes} min</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">RPE {w.rpe}/10</span>
                    </p>
                    <p className="text-sm font-semibold text-slate-900 mt-1 truncate">
                      {w.title}
                    </p>
                    {w.summary && (
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                        {w.summary}
                      </p>
                    )}
                    {w.notes && (
                      <p className="text-xs text-slate-500 mt-1 italic">
                        “{w.notes}”
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void onDeleteWorkout(w.id)}
                    aria-label={`Delete ${w.title}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Body Composition & Resting Heart Rate */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Body & Recovery Metrics
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Track morning body weight and resting heart rate
              </p>
            </div>
            {!hasPlus && (
              <button
                type="button"
                onClick={onOpenPlans}
                className="text-xs font-medium text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-3 h-3" /> Plus ($5/mo)
              </button>
            )}
          </div>

          <form onSubmit={(e) => void handleMetricSubmit(e)} className="py-5 border-b border-slate-100 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="metric-weight" className="block text-xs font-medium text-slate-700 mb-1">
                  Weight (kg)
                </label>
                <input
                  id="metric-weight"
                  type="number"
                  min={25}
                  max={300}
                  step={0.1}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 70)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label htmlFor="metric-hr" className="block text-xs font-medium text-slate-700 mb-1">
                  Resting HR (bpm)
                </label>
                <input
                  id="metric-hr"
                  type="number"
                  min={30}
                  max={180}
                  value={restingHr}
                  onChange={(e) => setRestingHr(Number(e.target.value) || 60)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={140}
                value={metricNote}
                onChange={(e) => setMetricNote(e.target.value)}
                placeholder="Morning check-in note (optional)"
                aria-label="Recovery check-in note"
                className="flex-1 min-h-[40px] px-3 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
              <button
                type="submit"
                disabled={savingMetric}
                className="min-h-[40px] px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-xl hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {savingMetric ? 'Saving...' : hasPlus ? 'Add' : 'Unlock'}
              </button>
            </div>
          </form>

          {metrics.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500">
                No check-ins recorded yet. Log morning weight and resting heart rate to observe adaptation trends.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {metrics.slice(0, 8).map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {m.weightKg.toFixed(1)} kg <span aria-hidden="true" className="text-slate-300">·</span> {m.restingHr} bpm
                    </p>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono tabular-nums">{m.date}</span>
                      {m.note ? ` · ${m.note}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteMetric(m.id)}
                    aria-label={`Delete metric from ${m.date}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
