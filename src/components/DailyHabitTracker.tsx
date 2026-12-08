import { Check, Droplets, Footprints, Moon, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DailyHabitLog, UserProfile } from '../types/fitness';
import { formatDateISO, getLastNDays } from '../lib/validation';

interface DailyHabitTrackerProps {
  profile: UserProfile;
  logsByDate: Record<string, DailyHabitLog>;
  isAuthenticated: boolean;
  onSaveDailyLog: (dateId: string, data: Partial<DailyHabitLog>) => Promise<void>;
  onRequireSignIn: () => void;
}

function ProgressRing({ percent, label }: { percent: number; label: string }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const r = 20;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative w-12 h-12 shrink-0 flex items-center justify-center" aria-label={label}>
      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r={r} fill="none" stroke="#E2E8F0" strokeWidth="4" />
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke="#059669"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-semibold text-slate-900 tabular-nums">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}

export function DailyHabitTracker({
  profile,
  logsByDate,
  isAuthenticated,
  onSaveDailyLog,
  onRequireSignIn,
}: DailyHabitTrackerProps) {
  const days = getLastNDays(7);
  const todayStr = formatDateISO();
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const existing = logsByDate[selectedDate];
  const [waterMl, setWaterMl] = useState(existing?.waterMl ?? 0);
  const [steps, setSteps] = useState(existing?.steps ?? 0);
  const [sleepHours, setSleepHours] = useState(existing?.sleepHours ?? 7.5);
  const [proteinGrams, setProteinGrams] = useState(existing?.proteinGrams ?? 90);
  const [mobilityDone, setMobilityDone] = useState(existing?.mobilityDone ?? false);
  const [energyRating, setEnergyRating] = useState(existing?.energyRating ?? 4);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    const entry = logsByDate[selectedDate];
    setWaterMl(entry?.waterMl ?? 0);
    setSteps(entry?.steps ?? 0);
    setSleepHours(entry?.sleepHours ?? 7.5);
    setProteinGrams(entry?.proteinGrams ?? 90);
    setMobilityDone(entry?.mobilityDone ?? false);
    setEnergyRating(entry?.energyRating ?? 4);
    setSavedFeedback(false);
  }, [selectedDate, logsByDate]);

  const waterPct = (waterMl / Math.max(1, profile.dailyHydrationGoalMl)) * 100;
  const stepsPct = (steps / Math.max(1, profile.dailyStepsGoal)) * 100;

  const handleSave = async () => {
    if (!isAuthenticated) {
      onRequireSignIn();
      return;
    }
    setSaving(true);
    try {
      await onSaveDailyLog(selectedDate, {
        waterMl,
        steps,
        sleepHours,
        proteinGrams,
        mobilityDone,
        energyRating,
      });
      setSavedFeedback(true);
      window.setTimeout(() => setSavedFeedback(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Daily Fundamentals
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Hydration, daily movement, sleep, and recovery check-ins
          </p>
        </div>

        {/* Horizontal 7-Day Date Selector */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {days.map((d) => {
            const active = d.date === selectedDate;
            const hasLog = Boolean(logsByDate[d.date]);
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => setSelectedDate(d.date)}
                className={`min-h-[44px] min-w-[46px] px-2.5 py-1.5 rounded-xl flex flex-col items-center justify-center border text-xs transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : hasLog
                    ? 'bg-emerald-50/60 text-slate-900 border-emerald-200 hover:bg-emerald-50'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="text-[10px] opacity-80">{d.dayShort}</span>
                <span className="font-mono font-semibold tabular-nums mt-0.5">{d.dayNum}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 pt-6">
        {/* Hydration */}
        <div className="p-4 bg-slate-50 rounded-xl flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Droplets className="w-3.5 h-3.5 text-slate-500" />
                <span>Hydration</span>
              </div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {waterMl} <span className="text-xs font-normal text-slate-500">/ {profile.dailyHydrationGoalMl} ml</span>
              </p>
            </div>
            <ProgressRing percent={waterPct} label={`Hydration ${Math.round(waterPct)}%`} />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWaterMl((v) => Math.min(8000, v + 250))}
              className="flex-1 min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> 250 ml
            </button>
            <button
              type="button"
              onClick={() => setWaterMl((v) => Math.min(8000, v + 500))}
              className="flex-1 min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> 500 ml
            </button>
          </div>
        </div>

        {/* Daily Steps */}
        <div className="p-4 bg-slate-50 rounded-xl flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Footprints className="w-3.5 h-3.5 text-slate-500" />
                <span>Daily Steps</span>
              </div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {steps.toLocaleString()} <span className="text-xs font-normal text-slate-500">/ {profile.dailyStepsGoal.toLocaleString()}</span>
              </p>
            </div>
            <ProgressRing percent={stepsPct} label={`Steps ${Math.round(stepsPct)}%`} />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSteps((v) => Math.min(100000, v + 1000))}
              className="flex-1 min-h-[40px] px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              +1,000 steps
            </button>
            <input
              type="number"
              min={0}
              max={100000}
              step={500}
              aria-label="Daily step count"
              value={steps}
              onChange={(e) => setSteps(Math.max(0, Math.min(100000, Number(e.target.value) || 0)))}
              className="w-24 min-h-[40px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono text-xs text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        {/* Sleep & Protein */}
        <div className="p-4 bg-slate-50 rounded-xl flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Moon className="w-3.5 h-3.5 text-slate-500" />
              <span>Sleep & Protein</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sleep-input" className="text-[11px] text-slate-500 block">
                  Sleep (hrs)
                </label>
                <input
                  id="sleep-input"
                  type="number"
                  min={0}
                  max={24}
                  step={0.5}
                  value={sleepHours}
                  onChange={(e) => setSleepHours(Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
                  className="mt-1 w-full min-h-[40px] px-2.5 bg-white border border-slate-200 rounded-lg font-mono text-sm font-medium text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label htmlFor="protein-input" className="text-[11px] text-slate-500 block">
                  Protein (g)
                </label>
                <input
                  id="protein-input"
                  type="number"
                  min={0}
                  max={500}
                  step={5}
                  value={proteinGrams}
                  onChange={(e) => setProteinGrams(Math.max(0, Math.min(500, Number(e.target.value) || 0)))}
                  className="mt-1 w-full min-h-[40px] px-2.5 bg-white border border-slate-200 rounded-lg font-mono text-sm font-medium text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Aim for 7–9h sleep and steady protein across meals
          </p>
        </div>

        {/* Mobility & Energy */}
        <div className="p-4 bg-slate-50 rounded-xl flex flex-col justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-slate-600 block">
              Recovery & Readiness
            </span>
            <button
              type="button"
              onClick={() => setMobilityDone((v) => !v)}
              className={`mt-2 w-full min-h-[40px] px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                mobilityDone
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>10-min Mobility Warm-Up</span>
              {mobilityDone ? <Check className="w-4 h-4" /> : <span className="text-slate-400">Pending</span>}
            </button>
          </div>

          <div>
            <span className="text-[11px] text-slate-500 block mb-1.5">
              Energy level (1 low – 5 sharp)
            </span>
            <div className="grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((rating) => (
                <button
                  key={rating}
                  type="button"
                  onClick={() => setEnergyRating(rating)}
                  className={`min-h-[36px] rounded-md font-mono text-xs font-medium border transition-colors cursor-pointer ${
                    energyRating === rating
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {rating}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Explicit Save Bar */}
      <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          Viewing log for <span className="font-mono text-slate-800">{selectedDate}</span>
          {savedFeedback && (
            <span className="ml-3 text-emerald-700 font-medium">
              Saved to your training log
            </span>
          )}
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="min-h-[40px] px-5 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
        >
          {saving ? 'Saving...' : isAuthenticated ? 'Save Daily Check-In' : 'Sign In to Save Check-In'}
        </button>
      </div>
    </section>
  );
}
