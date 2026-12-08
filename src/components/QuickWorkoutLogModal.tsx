import { X } from 'lucide-react';
import { useState } from 'react';
import { formatDateISO } from '../lib/validation';
import type { WorkoutCategory, WorkoutLog } from '../types/fitness';

interface QuickWorkoutLogModalProps {
  isAuthenticated: boolean;
  onClose: () => void;
  onSave: (payload: Omit<WorkoutLog, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onRequireSignIn: () => void;
}

export function QuickWorkoutLogModal({
  isAuthenticated,
  onClose,
  onSave,
  onRequireSignIn,
}: QuickWorkoutLogModalProps) {
  const [title, setTitle] = useState('Morning Strength Session');
  const [category, setCategory] = useState<WorkoutCategory>('strength');
  const [durationMinutes, setDurationMinutes] = useState(35);
  const [estimatedCalories, setEstimatedCalories] = useState(260);
  const [rpe, setRpe] = useState(7);
  const [completedDate, setCompletedDate] = useState(formatDateISO());
  const [exerciseCount, setExerciseCount] = useState(5);
  const [totalSets, setTotalSets] = useState(15);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireSignIn();
      return;
    }
    setSaving(true);
    try {
      await onSave({
        title: title.trim() || 'Training Session',
        category,
        programId: 'custom',
        durationMinutes,
        estimatedCalories,
        rpe,
        completedDate,
        summary: `${exerciseCount} exercises · ${totalSets} sets`,
        notes: notes.trim(),
        exerciseCount,
        totalSets,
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
      aria-label="Log completed workout"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Log Completed Workout
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick workout log"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div>
            <label htmlFor="quick-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Workout title
            </label>
            <input
              id="quick-title"
              type="text"
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="quick-category" className="block text-xs font-medium text-slate-700 mb-1.5">
                Category
              </label>
              <select
                id="quick-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as WorkoutCategory)}
                className="w-full min-h-[42px] px-3 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="strength">Strength</option>
                <option value="conditioning">Conditioning</option>
                <option value="mobility">Mobility</option>
                <option value="custom">Custom / Sport</option>
              </select>
            </div>

            <div>
              <label htmlFor="quick-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                Date
              </label>
              <input
                id="quick-date"
                type="date"
                required
                value={completedDate}
                onChange={(e) => setCompletedDate(e.target.value)}
                className="w-full min-h-[42px] px-3 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="quick-mins" className="block text-xs font-medium text-slate-700 mb-1.5">
                Minutes
              </label>
              <input
                id="quick-mins"
                type="number"
                min={1}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)}
                className="w-full min-h-[40px] px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label htmlFor="quick-cal" className="block text-xs font-medium text-slate-700 mb-1.5">
                Est. kcal
              </label>
              <input
                id="quick-cal"
                type="number"
                min={0}
                max={3000}
                value={estimatedCalories}
                onChange={(e) => setEstimatedCalories(Number(e.target.value) || 200)}
                className="w-full min-h-[40px] px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label htmlFor="quick-ex" className="block text-xs font-medium text-slate-700 mb-1.5">
                Exercises
              </label>
              <input
                id="quick-ex"
                type="number"
                min={1}
                max={30}
                value={exerciseCount}
                onChange={(e) => setExerciseCount(Number(e.target.value) || 1)}
                className="w-full min-h-[40px] px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div>
              <label htmlFor="quick-sets" className="block text-xs font-medium text-slate-700 mb-1.5">
                Total sets
              </label>
              <input
                id="quick-sets"
                type="number"
                min={1}
                max={150}
                value={totalSets}
                onChange={(e) => setTotalSets(Number(e.target.value) || 1)}
                className="w-full min-h-[40px] px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="quick-rpe" className="block text-xs font-medium text-slate-700 mb-1.5">
              Effort rating (RPE {rpe}/10)
            </label>
            <input
              id="quick-rpe"
              type="range"
              min={1}
              max={10}
              value={rpe}
              onChange={(e) => setRpe(Number(e.target.value))}
              className="w-full accent-slate-900"
            />
          </div>

          <div>
            <label htmlFor="quick-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
              Notes (optional)
            </label>
            <textarea
              id="quick-notes"
              rows={2}
              maxLength={280}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="How did the session feel?"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : isAuthenticated ? 'Save Workout' : 'Sign In to Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
