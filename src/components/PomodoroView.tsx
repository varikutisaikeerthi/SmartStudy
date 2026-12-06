import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Pause, Play, Settings, Square, X } from 'lucide-react';
import type { Preferences, StudySession, Subject } from '../types';

interface PomodoroViewProps {
  preferences: Preferences;
  subjects: Subject[];
  studySessions: StudySession[];
  todayStr: string;
  onLogSession: (payload: {
    subject_id: string | null;
    mode: 'focus' | 'short_break' | 'long_break';
    duration_minutes: number;
    date_str: string;
  }) => Promise<void>;
  onSavePreferences: (payload: Partial<Preferences>) => Promise<void>;
}

type TimerMode = 'focus' | 'short_break' | 'long_break';

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.85);
  } catch {
    // Audio playback optional if blocked by browser autoplay rules
  }
}

export function PomodoroView({
  preferences,
  subjects,
  studySessions,
  todayStr,
  onLogSession,
  onSavePreferences,
}: PomodoroViewProps) {
  const [mode, setMode] = useState<TimerMode>('focus');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || '');
  const [isRunning, setIsRunning] = useState(false);

  const getModeDurationSeconds = (m: TimerMode, prefs: Preferences) => {
    if (m === 'focus') return prefs.focus_minutes * 60;
    if (m === 'short_break') return prefs.short_break_minutes * 60;
    return prefs.long_break_minutes * 60;
  };

  const [secondsLeft, setSecondsLeft] = useState(() => getModeDurationSeconds('focus', preferences));
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const [focusMinsInput, setFocusMinsInput] = useState(preferences.focus_minutes);
  const [shortBreakInput, setShortBreakInput] = useState(preferences.short_break_minutes);
  const [longBreakInput, setLongBreakInput] = useState(preferences.long_break_minutes);
  const [dailyGoalInput, setDailyGoalInput] = useState(preferences.daily_goal_minutes);
  const [savingSettings, setSavingSettings] = useState(false);

  const totalSeconds = getModeDurationSeconds(mode, preferences);
  const completedLockRef = useRef(false);

  useEffect(() => {
    if (!selectedSubjectId && subjects.length > 0) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [subjects, selectedSubjectId]);

  useEffect(() => {
    if (!isRunning) {
      setSecondsLeft(getModeDurationSeconds(mode, preferences));
    }
  }, [preferences.focus_minutes, preferences.short_break_minutes, preferences.long_break_minutes, mode]);

  useEffect(() => {
    if (!isRunning) return;
    completedLockRef.current = false;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setIsRunning(false);
          if (!completedLockRef.current) {
            completedLockRef.current = true;
            playGentleChime();
            const loggedMinutes = Math.max(1, Math.round(totalSeconds / 60));
            onLogSession({
              subject_id: mode === 'focus' ? selectedSubjectId || null : null,
              mode,
              duration_minutes: loggedMinutes,
              date_str: todayStr,
            })
              .then(() => {
                setSessionNotice(
                  mode === 'focus'
                    ? `Logged ${loggedMinutes} focus minutes!`
                    : `Completed ${loggedMinutes} minute break.`,
                );
              })
              .catch(() => {
                setSessionNotice('Session finished.');
              });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning, mode, selectedSubjectId, totalSeconds, todayStr, onLogSession]);

  const handleModeSwitch = (nextMode: TimerMode) => {
    setIsRunning(false);
    setMode(nextMode);
    setSecondsLeft(getModeDurationSeconds(nextMode, preferences));
    setSessionNotice(null);
  };

  const handleStopReset = () => {
    setIsRunning(false);
    setSecondsLeft(totalSeconds);
    setSessionNotice(null);
  };

  const elapsedMinutes = Math.floor((totalSeconds - secondsLeft) / 60);

  const handleLogPartial = async () => {
    if (elapsedMinutes < 1) return;
    setIsRunning(false);
    await onLogSession({
      subject_id: mode === 'focus' ? selectedSubjectId || null : null,
      mode,
      duration_minutes: elapsedMinutes,
      date_str: todayStr,
    });
    setSecondsLeft(totalSeconds);
    setSessionNotice(`Logged ${elapsedMinutes} minutes to your study activity.`);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSavePreferences({
        focus_minutes: Math.max(1, Math.min(120, Number(focusMinsInput) || 25)),
        short_break_minutes: Math.max(1, Math.min(60, Number(shortBreakInput) || 5)),
        long_break_minutes: Math.max(1, Math.min(90, Number(longBreakInput) || 15)),
        daily_goal_minutes: Math.max(15, Math.min(720, Number(dailyGoalInput) || 120)),
      });
      setShowSettings(false);
    } finally {
      setSavingSettings(false);
    }
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const progressRatio = totalSeconds > 0 ? (totalSeconds - secondsLeft) / totalSeconds : 0;
  const ringRadius = 112;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progressRatio);

  const accentStroke =
    mode === 'focus' ? '#EF4444' : mode === 'short_break' ? '#3B82F6' : '#22C55E';

  const todaysSessions = useMemo(
    () => studySessions.filter((s) => s.date_str === todayStr),
    [studySessions, todayStr],
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Pomodoro Timer
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Stay locked in on one subject at a time.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFocusMinsInput(preferences.focus_minutes);
            setShortBreakInput(preferences.short_break_minutes);
            setLongBreakInput(preferences.long_break_minutes);
            setDailyGoalInput(preferences.daily_goal_minutes);
            setShowSettings(true);
          }}
          aria-label="Timer settings"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Settings className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Timer Dial Card */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 flex flex-col items-center">
          {/* Mode Tabs */}
          <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl mb-8">
            <button
              type="button"
              onClick={() => handleModeSwitch('focus')}
              className={`min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'focus'
                  ? 'bg-[#EF4444] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Focus
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('short_break')}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'short_break'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Short Break
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('long_break')}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'long_break'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Long Break
            </button>
          </div>

          {/* Circular Dial */}
          <div className="relative w-64 h-64 flex items-center justify-center rounded-full bg-white dark:bg-slate-950 shadow-sm border border-slate-100 dark:border-slate-800">
            <svg className="w-64 h-64 -rotate-90" viewBox="0 0 256 256" aria-hidden="true">
              <circle
                cx="128"
                cy="128"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                className="text-slate-100 dark:text-slate-800"
              />
              <circle
                cx="128"
                cy="128"
                r={ringRadius}
                fill="none"
                stroke={accentStroke}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono-tabular text-5xl font-bold tracking-tight text-slate-900 dark:text-white">
                {mins}:{secs}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-2">
                {mode === 'focus'
                  ? subjects.find((s) => s.id === selectedSubjectId)?.name || 'General Focus'
                  : mode === 'short_break'
                    ? 'Short Break'
                    : 'Long Break'}
              </span>
            </div>
          </div>

          {/* Playback Controls */}
          <div className="flex items-center gap-4 mt-8">
            <button
              type="button"
              onClick={handleStopReset}
              aria-label="Reset timer"
              className="min-h-[48px] min-w-[48px] rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Square className="w-5 h-5 fill-current" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSessionNotice(null);
                setIsRunning((prev) => !prev);
              }}
              aria-label={isRunning ? 'Pause timer' : 'Start timer'}
              className="min-h-[56px] min-w-[56px] rounded-full bg-emerald-100 dark:bg-emerald-950/60 hover:bg-emerald-200 dark:hover:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center transition-colors cursor-pointer"
            >
              {isRunning ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
            </button>

            {elapsedMinutes >= 1 && (
              <button
                type="button"
                onClick={handleLogPartial}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Log {elapsedMinutes}m Now
              </button>
            )}
          </div>

          {sessionNotice && (
            <div className="mt-5 flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 rounded-xl">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{sessionNotice}</span>
            </div>
          )}
        </section>

        {/* Subject Selector & Today's Logged Sessions */}
        <section className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white mb-3">
              Current Study Subject
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {subjects.map((subj) => {
                const active = selectedSubjectId === subj.id;
                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => setSelectedSubjectId(subj.id)}
                    className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left text-sm font-semibold transition-colors flex items-center gap-2.5 cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: subj.color }}
                    />
                    <span className="truncate">{subj.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white mb-3">
              Today&apos;s Sessions
            </h2>
            {todaysSessions.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Complete a focus timer block to log your study minutes here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {todaysSessions.slice(0, 6).map((session) => {
                  const subj = subjects.find((s) => s.id === session.subject_id);
                  return (
                    <div key={session.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: subj?.color || '#64748B' }}
                        />
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {session.mode === 'focus'
                            ? subj?.name || 'General Focus'
                            : session.mode === 'short_break'
                              ? 'Short Break'
                              : 'Long Break'}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                        {session.duration_minutes}m
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pomodoro timer settings"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Timer Preferences
              </h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                aria-label="Close settings"
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pref-focus" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Focus (minutes)
                  </label>
                  <input
                    id="pref-focus"
                    type="number"
                    min={1}
                    max={120}
                    value={focusMinsInput}
                    onChange={(e) => setFocusMinsInput(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pref-short" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Short Break (minutes)
                  </label>
                  <input
                    id="pref-short"
                    type="number"
                    min={1}
                    max={60}
                    value={shortBreakInput}
                    onChange={(e) => setShortBreakInput(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pref-long" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Long Break (minutes)
                  </label>
                  <input
                    id="pref-long"
                    type="number"
                    min={1}
                    max={90}
                    value={longBreakInput}
                    onChange={(e) => setLongBreakInput(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pref-goal" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Daily Goal (minutes)
                  </label>
                  <input
                    id="pref-goal"
                    type="number"
                    min={15}
                    max={720}
                    value={dailyGoalInput}
                    onChange={(e) => setDailyGoalInput(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingSettings ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
