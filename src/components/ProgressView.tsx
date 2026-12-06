import React, { useMemo, useState } from 'react';
import { Calendar, Check, Clock, TrendingUp } from 'lucide-react';
import type { StudySession, Subject, Task } from '../types';

interface ProgressViewProps {
  tasks: Task[];
  subjects: Subject[];
  studySessions: StudySession[];
}

function formatDuration(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hrs}h ${mins}m`;
}

function formatIsoOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ProgressView({ tasks, subjects, studySessions }: ProgressViewProps) {
  const [range, setRange] = useState<'week' | 'month'>('week');

  const completedTasks = useMemo(() => tasks.filter((t) => t.completed).length, [tasks]);
  const completionPct = useMemo(() => {
    if (tasks.length === 0) return 0;
    return Math.round((completedTasks / tasks.length) * 100);
  }, [completedTasks, tasks.length]);

  const focusSessions = useMemo(
    () => studySessions.filter((s) => s.mode === 'focus'),
    [studySessions],
  );

  const totalStudyMinutes = useMemo(
    () => focusSessions.reduce((acc, s) => acc + s.duration_minutes, 0),
    [focusSessions],
  );

  const chartData = useMemo(() => {
    if (range === 'week') {
      const days: { label: string; minutes: number; dateStr: string }[] = [];
      for (let i = -6; i <= 0; i++) {
        const d = new Date();
        d.setDate(d.getDate() + i);
        const dateStr = formatIsoOffset(i);
        const label = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d);
        const minutes = focusSessions
          .filter((s) => s.date_str === dateStr)
          .reduce((acc, s) => acc + s.duration_minutes, 0);
        days.push({ label, minutes, dateStr });
      }
      return days;
    }

    // Month view: 4 weekly buckets ending today
    const weeks: { label: string; minutes: number; dateStr: string }[] = [];
    for (let w = 3; w >= 0; w--) {
      const startOffset = -(w * 7 + 6);
      const endOffset = -w * 7;
      const validDates = new Set<string>();
      for (let d = startOffset; d <= endOffset; d++) {
        validDates.add(formatIsoOffset(d));
      }
      const minutes = focusSessions
        .filter((s) => validDates.has(s.date_str))
        .reduce((acc, s) => acc + s.duration_minutes, 0);
      weeks.push({
        label: w === 0 ? 'This Wk' : `${w}w ago`,
        minutes,
        dateStr: `week-${w}`,
      });
    }
    return weeks;
  }, [range, focusSessions]);

  const maxChartMinutes = useMemo(() => {
    const highest = Math.max(...chartData.map((d) => d.minutes), 0);
    if (highest <= 80) return 80;
    return Math.ceil(highest / 20) * 20;
  }, [chartData]);

  const yTicks = useMemo(() => {
    return [
      maxChartMinutes,
      Math.round(maxChartMinutes * 0.75),
      Math.round(maxChartMinutes * 0.5),
      Math.round(maxChartMinutes * 0.25),
      0,
    ];
  }, [maxChartMinutes]);

  const subjectBreakdown = useMemo(() => {
    const items = subjects.map((subject) => {
      const minutes = focusSessions
        .filter((s) => s.subject_id === subject.id)
        .reduce((acc, s) => acc + s.duration_minutes, 0);
      return { subject, minutes };
    });
    const maxMins = Math.max(...items.map((i) => i.minutes), 60);
    return items.map((i) => ({
      ...i,
      pct: Math.min(100, Math.round((i.minutes / maxMins) * 100)),
    }));
  }, [subjects, focusSessions]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Progress &amp; Insights
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Track task completion and study time distribution across subjects.
        </p>
      </div>

      {/* Top 2 KPI Cards */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Task Completion</span>
          </div>
          <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-3 tabular-nums">
            {completionPct}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {completedTasks} of {tasks.length} tasks
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
            <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Total Study Time</span>
          </div>
          <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-3 tabular-nums">
            {formatDuration(totalStudyMinutes)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            across all subjects
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Study Activity Bar Chart */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Study Activity
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setRange('week')}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  range === 'week'
                    ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Week
              </button>
              <button
                type="button"
                onClick={() => setRange('month')}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  range === 'month'
                    ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Month
              </button>
            </div>
          </div>

          <div className="flex gap-4 items-end h-56 pt-4">
            {/* Y-Axis */}
            <div className="flex flex-col justify-between h-full text-[11px] text-slate-400 dark:text-slate-500 font-mono-tabular pb-6 shrink-0">
              {yTicks.map((val) => (
                <span key={val}>{val}m</span>
              ))}
            </div>

            {/* Bars */}
            <div className="flex-1 h-full grid gap-3 items-end pb-6 relative" style={{ gridTemplateColumns: `repeat(${chartData.length}, minmax(0, 1fr))` }}>
              {chartData.map((bar) => {
                const heightPct = maxChartMinutes > 0 ? (bar.minutes / maxChartMinutes) * 100 : 0;
                return (
                  <div key={bar.dateStr} className="h-full flex flex-col justify-end items-center group relative">
                    <div className="w-full h-full flex items-end justify-center">
                      <div
                        title={`${bar.label}: ${bar.minutes} minutes`}
                        className="w-full max-w-[38px] rounded-t-lg bg-[#7C6EE6] dark:bg-indigo-500 transition-[height] duration-300"
                        style={{
                          height: bar.minutes > 0 ? `${Math.max(4, heightPct)}%` : '2px',
                          opacity: bar.minutes > 0 ? 1 : 0.25,
                        }}
                      />
                    </div>
                    <span className="absolute -bottom-6 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {bar.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Subject Breakdown */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-5">
            <Calendar className="w-4 h-4 text-amber-500" />
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Subject Breakdown
            </h2>
          </div>

          {subjectBreakdown.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              No subjects configured yet.
            </p>
          ) : (
            <div className="space-y-4">
              {subjectBreakdown.map(({ subject, minutes, pct }) => (
                <div key={subject.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: subject.color }}
                      />
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                        {subject.name}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                      {formatDuration(minutes)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${minutes > 0 ? Math.max(6, pct) : 0}%`,
                        backgroundColor: subject.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
