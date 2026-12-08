import { X } from 'lucide-react';
import { useState } from 'react';
import type { ExperienceLevel, PrimaryGoal, UserProfile } from '../types/fitness';

interface GoalSettingsModalProps {
  profile: UserProfile;
  onClose: () => void;
  onSave: (updates: Partial<UserProfile>) => Promise<void>;
}

export function GoalSettingsModal({ profile, onClose, onSave }: GoalSettingsModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [primaryGoal, setPrimaryGoal] = useState<PrimaryGoal>(profile.primaryGoal);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(profile.experienceLevel);
  const [weeklyWorkoutsTarget, setWeeklyWorkoutsTarget] = useState(profile.weeklyWorkoutsTarget);
  const [weeklyGoalMinutes, setWeeklyGoalMinutes] = useState(profile.weeklyGoalMinutes);
  const [dailyHydrationGoalMl, setDailyHydrationGoalMl] = useState(profile.dailyHydrationGoalMl);
  const [dailyStepsGoal, setDailyStepsGoal] = useState(profile.dailyStepsGoal);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        displayName,
        primaryGoal,
        experienceLevel,
        weeklyWorkoutsTarget,
        weeklyGoalMinutes,
        dailyHydrationGoalMl,
        dailyStepsGoal,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Training goal settings"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Training Targets & Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close goal settings"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div>
            <label htmlFor="goal-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Display name
            </label>
            <input
              id="goal-name"
              type="text"
              maxLength={60}
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="goal-focus" className="block text-xs font-medium text-slate-700 mb-1.5">
                Primary goal
              </label>
              <select
                id="goal-focus"
                value={primaryGoal}
                onChange={(e) => setPrimaryGoal(e.target.value as PrimaryGoal)}
                className="w-full min-h-[42px] px-3 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="balanced">Balanced Fitness</option>
                <option value="strength">Build Strength</option>
                <option value="endurance">Cardio Endurance</option>
                <option value="mobility">Mobility & Joint Health</option>
              </select>
            </div>

            <div>
              <label htmlFor="goal-level" className="block text-xs font-medium text-slate-700 mb-1.5">
                Experience level
              </label>
              <select
                id="goal-level"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                className="w-full min-h-[42px] px-3 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="goal-workouts" className="block text-xs font-medium text-slate-700 mb-1.5">
                Weekly workouts target
              </label>
              <input
                id="goal-workouts"
                type="number"
                min={1}
                max={14}
                value={weeklyWorkoutsTarget}
                onChange={(e) => setWeeklyWorkoutsTarget(Number(e.target.value) || 4)}
                className="w-full min-h-[42px] px-3.5 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label htmlFor="goal-minutes" className="block text-xs font-medium text-slate-700 mb-1.5">
                Weekly active minutes
              </label>
              <input
                id="goal-minutes"
                type="number"
                min={30}
                max={1500}
                step={15}
                value={weeklyGoalMinutes}
                onChange={(e) => setWeeklyGoalMinutes(Number(e.target.value) || 150)}
                className="w-full min-h-[42px] px-3.5 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="goal-water" className="block text-xs font-medium text-slate-700 mb-1.5">
                Daily hydration goal (ml)
              </label>
              <input
                id="goal-water"
                type="number"
                min={500}
                max={6000}
                step={250}
                value={dailyHydrationGoalMl}
                onChange={(e) => setDailyHydrationGoalMl(Number(e.target.value) || 2500)}
                className="w-full min-h-[42px] px-3.5 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label htmlFor="goal-steps" className="block text-xs font-medium text-slate-700 mb-1.5">
                Daily steps target
              </label>
              <input
                id="goal-steps"
                type="number"
                min={1000}
                max={50000}
                step={500}
                value={dailyStepsGoal}
                onChange={(e) => setDailyStepsGoal(Number(e.target.value) || 8000)}
                className="w-full min-h-[42px] px-3.5 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Targets'}
          </button>
        </div>
      </form>
    </div>
  );
}
