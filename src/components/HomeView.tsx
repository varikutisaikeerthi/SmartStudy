import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Clock,
  Moon,
  Plus,
  Quote,
  RefreshCw,
  Sun,
  Trash2,
} from 'lucide-react';
import type { Preferences, StudySession, Subject, TabKey, Task, User } from '../types';

const QUOTES = [
  {
    text: 'Success is not final, failure is not fatal: It is the courage to continue that counts.',
    author: 'Winston Churchill',
  },
  {
    text: 'Small daily improvements over time lead to stunning long-term mastery.',
    author: 'Robin Sharma',
  },
  {
    text: 'Focus is a matter of deciding what things you are not going to do.',
    author: 'John Carmack',
  },
  {
    text: 'The secret of getting ahead is getting started.',
    author: 'Mark Twain',
  },
  {
    text: 'Education is not the learning of facts, but the training of the mind to think.',
    author: 'Albert Einstein',
  },
];

const SUBJECT_COLOR_OPTIONS = [
  { label: 'Coral Red', value: '#EF4444' },
  { label: 'Sky Blue', value: '#3B82F6' },
  { label: 'Emerald', value: '#22C55E' },
  { label: 'Amber', value: '#EAB308' },
  { label: 'Violet', value: '#7C3AED' },
  { label: 'Teal', value: '#0D9488' },
];

interface HomeViewProps {
  user: User;
  preferences: Preferences;
  subjects: Subject[];
  tasks: Task[];
  studySessions: StudySession[];
  todayStr: string;
  onToggleTheme: () => void;
  onToggleTask: (task: Task) => Promise<void>;
  onCreateSubject: (payload: { name: string; color: string; target_minutes: number }) => Promise<void>;
  onDeleteSubject: (id: string) => Promise<void>;
  onNavigate: (tab: TabKey) => void;
}

export function HomeView({
  user,
  preferences,
  subjects,
  tasks,
  studySessions,
  todayStr,
  onToggleTheme,
  onToggleTask,
  onCreateSubject,
  onDeleteSubject,
  onNavigate,
}: HomeViewProps) {
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [subjectColor, setSubjectColor] = useState('#3B82F6');
  const [subjectTarget, setSubjectTarget] = useState(180);
  const [savingSubject, setSavingSubject] = useState(false);
  const [subjectError, setSubjectError] = useState<string | null>(null);

  const formattedDate = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  }, []);

  const todaysTasks = useMemo(() => tasks.filter((t) => t.due_date === todayStr), [tasks, todayStr]);
  const remainingToday = useMemo(() => todaysTasks.filter((t) => !t.completed).length, [todaysTasks]);

  const todaysStudyMinutes = useMemo(() => {
    return studySessions
      .filter((s) => s.date_str === todayStr && s.mode === 'focus')
      .reduce((acc, s) => acc + s.duration_minutes, 0);
  }, [studySessions, todayStr]);

  const completedTasksCount = useMemo(() => tasks.filter((t) => t.completed).length, [tasks]);
  const overallProgress = useMemo(() => {
    if (tasks.length === 0) return 0;
    return Math.round((completedTasksCount / tasks.length) * 100);
  }, [completedTasksCount, tasks.length]);

  const subjectStats = useMemo(() => {
    return subjects.map((subject) => {
      const minutes = studySessions
        .filter((s) => s.subject_id === subject.id && s.mode === 'focus')
        .reduce((acc, s) => acc + s.duration_minutes, 0);
      const pct = Math.min(100, Math.round((minutes / Math.max(1, subject.target_minutes)) * 100));
      return { subject, minutes, pct };
    });
  }, [subjects, studySessions]);

  const activeQuote = QUOTES[quoteIdx % QUOTES.length];
  const firstName = user.name.split(' ')[0] || user.name;

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubjectError(null);
    if (!subjectName.trim()) {
      setSubjectError('Please enter a subject name.');
      return;
    }
    setSavingSubject(true);
    try {
      await onCreateSubject({
        name: subjectName.trim(),
        color: subjectColor,
        target_minutes: Number(subjectTarget) || 180,
      });
      setSubjectName('');
      setShowAddSubject(false);
    } catch (err) {
      setSubjectError(err instanceof Error ? err.message : 'Could not create subject.');
    } finally {
      setSavingSubject(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{formattedDate}</p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('pomodoro')}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
          >
            <Clock className="w-4 h-4" />
            <span>Start Focus</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={preferences.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {preferences.theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Motivational Quote Card */}
      <div className="rounded-2xl bg-[#DCEBFF] dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/50 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Quote className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                {activeQuote.text}
              </p>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 text-right font-medium">
                — {activeQuote.author}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setQuoteIdx((prev) => (prev + 1) % QUOTES.length)}
            aria-label="Next quote"
            className="min-h-[40px] min-w-[40px] rounded-xl text-blue-700 dark:text-blue-300 hover:bg-blue-200/50 dark:hover:bg-blue-900/50 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Two Top Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 hover:border-blue-300 dark:hover:border-blue-800 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
            <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Today&apos;s Tasks</span>
          </div>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-3 tabular-nums">
            {remainingToday}
          </p>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {remainingToday === 1 ? 'task remaining' : 'tasks remaining'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('progress')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
            <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Study Time</span>
          </div>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-3 tabular-nums">
            {todaysStudyMinutes}
          </p>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            minutes today · goal {preferences.daily_goal_minutes}m
          </p>
        </button>
      </div>

      {/* Overall Progress Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5">
        <div className="flex items-center justify-between gap-4 mb-3">
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Overall Progress
          </h2>
          <span className="text-sm font-semibold text-purple-700 dark:text-purple-400 tabular-nums">
            {overallProgress}%
          </span>
        </div>
        <div className="h-3 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-purple-700 dark:bg-purple-500 transition-[width] duration-300"
            style={{ width: `${Math.max(overallProgress, tasks.length > 0 ? 4 : 0)}%` }}
          />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 tabular-nums">
          {completedTasksCount} of {tasks.length} total tasks completed
        </p>
      </div>

      {/* Main Split on Desktop: Today's Tasks & Subject Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Today's Tasks */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Today&apos;s Tasks
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline min-h-[36px] px-2 cursor-pointer whitespace-nowrap"
            >
              Manage Tasks
            </button>
          </div>

          {todaysTasks.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No tasks for today!</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Enjoy your free time or plan your next study session.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="mt-4 min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
              >
                Add a Task
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {todaysTasks.map((task) => {
                const subject = subjects.find((s) => s.id === task.subject_id);
                return (
                  <div key={task.id} className="py-3 flex items-center gap-3 min-h-[52px]">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task)}
                      aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" complete`}
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        task.completed
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 hover:border-blue-500'
                      }`}
                    >
                      {task.completed && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          task.completed
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {subject ? subject.name : 'General'} · {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} priority
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Subject Progress */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Subject Progress
            </h2>
            <button
              type="button"
              onClick={() => setShowAddSubject((prev) => !prev)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Subject</span>
            </button>
          </div>

          {showAddSubject && (
            <form
              onSubmit={handleAddSubject}
              className="mb-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
            >
              {subjectError && (
                <p className="text-xs text-red-600 dark:text-red-400">{subjectError}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-subject-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Subject Name
                  </label>
                  <input
                    id="new-subject-name"
                    type="text"
                    maxLength={50}
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    placeholder="Physics"
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="new-subject-target" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Weekly Goal (minutes)
                  </label>
                  <input
                    id="new-subject-target"
                    type="number"
                    min={15}
                    max={3000}
                    value={subjectTarget}
                    onChange={(e) => setSubjectTarget(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {SUBJECT_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      aria-label={c.label}
                      onClick={() => setSubjectColor(c.value)}
                      className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                        subjectColor === c.value ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : ''
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddSubject(false)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSubject}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    {savingSubject ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {subjectStats.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              Add your first subject to start tracking study time.
            </p>
          ) : (
            <div className="space-y-4">
              {subjectStats.map(({ subject, minutes, pct }) => {
                const hrs = Math.floor(minutes / 60);
                const mins = minutes % 60;
                return (
                  <div key={subject.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: subject.color }}
                        />
                        <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                          {subject.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          {hrs}h {mins}m / {Math.round(subject.target_minutes / 60)}h
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteSubject(subject.id)}
                          aria-label={`Delete ${subject.name}`}
                          className="min-h-[32px] min-w-[32px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: subject.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
