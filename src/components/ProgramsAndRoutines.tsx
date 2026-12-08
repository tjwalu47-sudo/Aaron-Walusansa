import { Dumbbell, Lock, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { canAccessPlan, TRAINING_PROGRAMS } from '../data/programs';
import type {
  CustomRoutine,
  ExperienceLevel,
  PlanId,
  ProgramDefinition,
  WorkoutSessionTemplate,
} from '../types/fitness';

interface ProgramsAndRoutinesProps {
  currentPlan: PlanId;
  activeProgramId: string;
  customRoutines: CustomRoutine[];
  isAuthenticated: boolean;
  onStartSession: (session: WorkoutSessionTemplate) => void;
  onSelectActiveProgram: (programId: string) => Promise<void>;
  onCreateCustomRoutine: (input: {
    title: string;
    category: 'strength' | 'conditioning' | 'mobility';
    estimatedMinutes: number;
    difficulty: ExperienceLevel;
    exerciseLines: string[];
  }) => Promise<void>;
  onDeleteCustomRoutine: (id: string) => Promise<void>;
  onOpenPlans: () => void;
  onRequireSignIn: () => void;
}

function ProgramCardMedia({ program }: { program: ProgramDefinition }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!program.imagePath || imgFailed) {
    return (
      <div className="aspect-[4/3] w-full bg-slate-900 text-white p-6 flex flex-col justify-between">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="capitalize">{program.category}</span>
          <span>{program.durationRange}</span>
        </div>
        <div>
          <Dumbbell className="w-7 h-7 text-emerald-400 mb-3" />
          <p className="font-display text-xl font-semibold leading-snug">
            {program.title}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
      <img
        src={program.imagePath}
        alt={program.imageAlt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function ProgramsAndRoutines({
  currentPlan,
  activeProgramId,
  customRoutines,
  isAuthenticated,
  onStartSession,
  onSelectActiveProgram,
  onCreateCustomRoutine,
  onDeleteCustomRoutine,
  onOpenPlans,
  onRequireSignIn,
}: ProgramsAndRoutinesProps) {
  const [filter, setFilter] = useState<'all' | 'strength' | 'conditioning' | 'mobility'>('all');
  const [expandedProgramId, setExpandedProgramId] = useState<string>(activeProgramId);
  const [showBuilder, setShowBuilder] = useState(false);

  const [routineTitle, setRoutineTitle] = useState('');
  const [routineCategory, setRoutineCategory] = useState<'strength' | 'conditioning' | 'mobility'>('strength');
  const [routineMinutes, setRoutineMinutes] = useState(30);
  const [routineDifficulty, setRoutineDifficulty] = useState<ExperienceLevel>('intermediate');
  const [routineLinesRaw, setRoutineLinesRaw] = useState(
    'Goblet Squat · 3×12 · 60s rest\nPush-Up · 3×10 · 60s rest\nDumbbell Row · 3×10 · 60s rest',
  );
  const [savingRoutine, setSavingRoutine] = useState(false);

  const filteredPrograms =
    filter === 'all'
      ? TRAINING_PROGRAMS
      : TRAINING_PROGRAMS.filter((p) => p.category === filter);

  const routineLimit = currentPlan === 'free' ? 3 : 25;
  const reachedFreeRoutineLimit = currentPlan === 'free' && customRoutines.length >= 3;

  const handleRoutineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireSignIn();
      return;
    }
    if (reachedFreeRoutineLimit) {
      onOpenPlans();
      return;
    }
    const lines = routineLinesRaw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 12);
    if (!routineTitle.trim() || lines.length === 0) return;

    setSavingRoutine(true);
    try {
      await onCreateCustomRoutine({
        title: routineTitle.trim(),
        category: routineCategory,
        estimatedMinutes: routineMinutes,
        difficulty: routineDifficulty,
        exerciseLines: lines,
      });
      setRoutineTitle('');
      setShowBuilder(false);
    } finally {
      setSavingRoutine(false);
    }
  };

  const launchCustomRoutine = (routine: CustomRoutine) => {
    const exercises = routine.exerciseLines.map((line, idx) => {
      const parts = line.split('·').map((s) => s.trim());
      return {
        id: `${routine.id}_${idx}`,
        name: parts[0] || `Exercise ${idx + 1}`,
        targetMuscles: routine.category,
        sets: 3,
        repsOrDuration: parts[1] || '10–12 reps',
        restSeconds: 60,
        tempoOrCue: parts[2] ? `Rest ${parts[2]} between sets; keep clean controlled form.` : 'Maintain controlled tempo and steady breathing.',
        equipment: 'Custom setup',
      };
    });

    onStartSession({
      id: routine.id,
      programId: 'custom',
      dayLabel: 'Custom Routine',
      title: routine.title,
      category: routine.category,
      estimatedMinutes: routine.estimatedMinutes,
      estimatedCalories: Math.round(routine.estimatedMinutes * 7.5),
      focus: `${routine.difficulty} custom training template`,
      exercises,
    });
  };

  return (
    <div className="space-y-10">
      {/* Guided Programs Header + Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Structured Training Tracks
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Progressive weekly workouts with live rest timers and coaching cues
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
          {(['all', 'strength', 'conditioning', 'mobility'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Program Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredPrograms.map((program) => {
          const unlocked = canAccessPlan(currentPlan, program.requiredPlan);
          const isCurrent = activeProgramId === program.id;
          const isExpanded = expandedProgramId === program.id;

          return (
            <article
              key={program.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
            >
              <ProgramCardMedia program={program} />

              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                    <span>
                      <span className="capitalize">{program.category}</span>
                      <span aria-hidden="true"> · </span>
                      {program.sessionsPerWeek} sessions/wk
                      <span aria-hidden="true"> · </span>
                      {program.durationRange}
                    </span>
                    <span className={unlocked ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                      {program.requiredPlan === 'free'
                        ? 'Included in Starter'
                        : program.requiredPlan === 'plus'
                        ? 'Plus ($5/mo)'
                        : 'Pro ($9.99/mo)'}
                    </span>
                  </div>

                  <h3 className="font-display text-xl font-semibold text-slate-900 mt-2">
                    {program.title}
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    {program.overview}
                  </p>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-100 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedProgramId(isExpanded ? '' : program.id)
                      }
                      className="text-sm font-medium text-slate-900 hover:text-emerald-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isExpanded
                        ? 'Hide sessions'
                        : `View ${program.sessions.length} guided sessions`}
                    </button>

                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => void onSelectActiveProgram(program.id)}
                        disabled={isCurrent}
                        className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          isCurrent
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        {isCurrent ? 'Active Track' : 'Set Active Track'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenPlans}
                        className="px-4 py-2 text-xs font-medium bg-slate-100 text-slate-800 rounded-lg hover:bg-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Unlock with {program.requiredPlan === 'plus' ? 'Plus' : 'Pro'}
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="space-y-2.5 pt-2">
                      {program.sessions.map((session) => (
                        <div
                          key={session.id}
                          className="p-3.5 bg-slate-50 rounded-xl flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <p className="text-xs text-slate-500">
                              {session.dayLabel} <span aria-hidden="true">·</span> {session.estimatedMinutes} min <span aria-hidden="true">·</span> {session.exercises.length} exercises
                            </p>
                            <p className="text-sm font-medium text-slate-900 truncate mt-0.5">
                              {session.title}
                            </p>
                          </div>
                          {unlocked ? (
                            <button
                              type="button"
                              onClick={() => onStartSession(session)}
                              className="min-h-[38px] px-3.5 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Start
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={onOpenPlans}
                              className="min-h-[38px] px-3 py-1.5 border border-slate-200 bg-white text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-100 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                            >
                              View Plan
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Custom Routine Builder */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h3 className="font-display text-xl font-semibold text-slate-900">
              Custom Routines
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Save your own reusable workouts ({customRoutines.length}
              {currentPlan === 'free' ? ` of ${routineLimit}` : ''} saved)
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (reachedFreeRoutineLimit && !showBuilder) {
                onOpenPlans();
                return;
              }
              setShowBuilder((v) => !v);
            }}
            className="min-h-[40px] px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {reachedFreeRoutineLimit
              ? 'Upgrade for Unlimited Routines'
              : showBuilder
              ? 'Close Builder'
              : 'New Custom Routine'}
          </button>
        </div>

        {showBuilder && (
          <form onSubmit={(e) => void handleRoutineSubmit(e)} className="py-6 border-b border-slate-100 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="routine-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Routine title
                </label>
                <input
                  id="routine-title"
                  type="text"
                  required
                  maxLength={80}
                  value={routineTitle}
                  onChange={(e) => setRoutineTitle(e.target.value)}
                  placeholder="Upper Body Pull & Core"
                  className="w-full min-h-[40px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label htmlFor="routine-cat" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Category
                </label>
                <select
                  id="routine-cat"
                  value={routineCategory}
                  onChange={(e) =>
                    setRoutineCategory(e.target.value as 'strength' | 'conditioning' | 'mobility')
                  }
                  className="w-full min-h-[40px] px-3 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                >
                  <option value="strength">Strength</option>
                  <option value="conditioning">Conditioning</option>
                  <option value="mobility">Mobility</option>
                </select>
              </div>

              <div>
                <label htmlFor="routine-mins" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Est. minutes
                </label>
                <input
                  id="routine-mins"
                  type="number"
                  min={5}
                  max={180}
                  value={routineMinutes}
                  onChange={(e) => setRoutineMinutes(Number(e.target.value) || 30)}
                  className="w-full min-h-[40px] px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="routine-lines" className="text-xs font-medium text-slate-700">
                  Exercises (one per line, up to 12)
                </label>
                <select
                  aria-label="Routine difficulty"
                  value={routineDifficulty}
                  onChange={(e) => setRoutineDifficulty(e.target.value as ExperienceLevel)}
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1 bg-white text-slate-700"
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <textarea
                id="routine-lines"
                rows={4}
                value={routineLinesRaw}
                onChange={(e) => setRoutineLinesRaw(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRoutine}
                className="px-5 py-2 text-sm font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {savingRoutine ? 'Saving...' : isAuthenticated ? 'Save Routine' : 'Sign In to Save'}
              </button>
            </div>
          </form>
        )}

        {customRoutines.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-slate-600">
              No custom routines saved yet. Build your own template to run with the guided timer.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 mt-2">
            {customRoutines.map((routine) => (
              <div
                key={routine.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 capitalize">
                    {routine.category} <span aria-hidden="true">·</span> {routine.estimatedMinutes} min <span aria-hidden="true">·</span> {routine.difficulty} <span aria-hidden="true">·</span> {routine.exerciseLines.length} exercises
                  </p>
                  <p className="text-base font-medium text-slate-900 truncate mt-0.5">
                    {routine.title}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => launchCustomRoutine(routine)}
                    className="min-h-[38px] px-4 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start Routine
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteCustomRoutine(routine.id)}
                    aria-label={`Delete ${routine.title}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center border border-slate-200 rounded-lg text-slate-500 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
