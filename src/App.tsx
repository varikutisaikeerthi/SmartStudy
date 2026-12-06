/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart2,
  BookOpen,
  Clock,
  Home,
  ListChecks,
  LogOut,
} from 'lucide-react';
import { ApiError, api, setAuthToken } from './api';
import { AuthView } from './components/AuthView';
import { FlashcardsView } from './components/FlashcardsView';
import { HomeView } from './components/HomeView';
import { PomodoroView } from './components/PomodoroView';
import { ProgressView } from './components/ProgressView';
import { TasksView } from './components/TasksView';
import type { DashboardData, Preferences, TabKey, Task, User } from './types';

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [localTheme, setLocalTheme] = useState<'light' | 'dark'>('light');

  const todayStr = useMemo(() => getTodayIso(), []);
  const activeTheme = dashboard?.preferences.theme ?? localTheme;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', activeTheme === 'dark');
  }, [activeTheme]);

  const fetchDashboard = useCallback(async () => {
    setLoadingDashboard(true);
    setLoadError(null);
    try {
      const data = await api.getDashboard();
      setDashboard(data);
      setLocalTheme(data.preferences.theme);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthToken(null);
        setUser(null);
        setDashboard(null);
      } else {
        setLoadError(err instanceof Error ? err.message : 'Unable to load study workspace.');
      }
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchDashboard();
    }
  }, [user, fetchDashboard]);

  const handleToggleTheme = async () => {
    const nextTheme: 'light' | 'dark' = activeTheme === 'dark' ? 'light' : 'dark';
    setLocalTheme(nextTheme);
    if (dashboard) {
      setDashboard({
        ...dashboard,
        preferences: { ...dashboard.preferences, theme: nextTheme },
      });
      try {
        await api.updatePreferences({ theme: nextTheme });
      } catch {
        // Ignore transient preference sync error
      }
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    setDashboard(null);
    setActiveTab('home');
  };

  const handleSavePreferences = async (payload: Partial<Preferences>) => {
    const { preferences } = await api.updatePreferences(payload);
    setDashboard((prev) => (prev ? { ...prev, preferences } : prev));
  };

  const handleCreateSubject = async (payload: { name: string; color: string; target_minutes: number }) => {
    const { subject } = await api.createSubject(payload);
    setDashboard((prev) => (prev ? { ...prev, subjects: [...prev.subjects, subject] } : prev));
  };

  const handleDeleteSubject = async (id: string) => {
    await api.deleteSubject(id);
    setDashboard((prev) =>
      prev
        ? {
            ...prev,
            subjects: prev.subjects.filter((s) => s.id !== id),
            tasks: prev.tasks.map((t) => (t.subject_id === id ? { ...t, subject_id: null } : t)),
            studySessions: prev.studySessions.map((s) => (s.subject_id === id ? { ...s, subject_id: null } : s)),
            decks: prev.decks.map((d) => (d.subject_id === id ? { ...d, subject_id: null } : d)),
          }
        : prev,
    );
  };

  const handleCreateTask = async (payload: {
    title: string;
    subject_id: string | null;
    due_date: string;
    priority: 'low' | 'medium' | 'high';
  }) => {
    const { task } = await api.createTask(payload);
    setDashboard((prev) => (prev ? { ...prev, tasks: [task, ...prev.tasks] } : prev));
  };

  const handleToggleTask = async (task: Task) => {
    const { task: updated } = await api.updateTask(task.id, { completed: !task.completed });
    setDashboard((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
          }
        : prev,
    );
  };

  const handleDeleteTask = async (id: string) => {
    await api.deleteTask(id);
    setDashboard((prev) =>
      prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== id) } : prev,
    );
  };

  const handleLogSession = async (payload: {
    subject_id: string | null;
    mode: 'focus' | 'short_break' | 'long_break';
    duration_minutes: number;
    date_str: string;
  }) => {
    const { session } = await api.logStudySession(payload);
    setDashboard((prev) =>
      prev ? { ...prev, studySessions: [session, ...prev.studySessions] } : prev,
    );
  };

  const handleCreateDeck = async (payload: {
    title: string;
    description: string;
    subject_id: string | null;
  }) => {
    const { deck } = await api.createDeck(payload);
    setDashboard((prev) => (prev ? { ...prev, decks: [deck, ...prev.decks] } : prev));
    return deck;
  };

  const handleDeleteDeck = async (id: string) => {
    await api.deleteDeck(id);
    setDashboard((prev) =>
      prev
        ? {
            ...prev,
            decks: prev.decks.filter((d) => d.id !== id),
            flashcards: prev.flashcards.filter((c) => c.deck_id !== id),
          }
        : prev,
    );
  };

  const handleCreateCard = async (deckId: string, payload: { front: string; back: string }) => {
    const { card } = await api.createCard(deckId, payload);
    setDashboard((prev) =>
      prev ? { ...prev, flashcards: [...prev.flashcards, card] } : prev,
    );
  };

  const handleUpdateCard = async (
    id: string,
    payload: { mastered?: boolean; increment_review?: boolean },
  ) => {
    const { card } = await api.updateCard(id, payload);
    setDashboard((prev) =>
      prev
        ? {
            ...prev,
            flashcards: prev.flashcards.map((c) => (c.id === card.id ? card : c)),
          }
        : prev,
    );
  };

  const handleDeleteCard = async (id: string) => {
    await api.deleteCard(id);
    setDashboard((prev) =>
      prev ? { ...prev, flashcards: prev.flashcards.filter((c) => c.id !== id) } : prev,
    );
  };

  if (!user) {
    return (
      <AuthView
        theme={activeTheme}
        onToggleTheme={handleToggleTheme}
        onAuthenticated={(authUser) => setUser(authUser)}
      />
    );
  }

  const navItems: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
    { key: 'tasks', label: 'Tasks', icon: <ListChecks className="w-5 h-5" /> },
    { key: 'pomodoro', label: 'Pomodoro', icon: <Clock className="w-5 h-5" /> },
    { key: 'flashcards', label: 'Flashcards', icon: <BookOpen className="w-5 h-5" /> },
    { key: 'progress', label: 'Progress', icon: <BarChart2 className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F5F6FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24 md:pb-12">
      {/* Desktop & Mobile Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            SmartStudy
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    active
                      ? 'text-blue-600 dark:text-blue-400 border-blue-600 dark:border-blue-400'
                      : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {loadingDashboard && !dashboard ? (
          <div className="space-y-4">
            <div className="h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            <div className="grid grid-cols-2 gap-4">
              <div className="h-32 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
              <div className="h-32 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            </div>
          </div>
        ) : loadError ? (
          <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-2xl p-6 text-center space-y-3">
            <p className="text-sm font-medium text-red-600 dark:text-red-400">{loadError}</p>
            <button
              type="button"
              onClick={fetchDashboard}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : dashboard ? (
          <>
            {activeTab === 'home' && (
              <HomeView
                user={user}
                preferences={dashboard.preferences}
                subjects={dashboard.subjects}
                tasks={dashboard.tasks}
                studySessions={dashboard.studySessions}
                todayStr={todayStr}
                onToggleTheme={handleToggleTheme}
                onToggleTask={handleToggleTask}
                onCreateSubject={handleCreateSubject}
                onDeleteSubject={handleDeleteSubject}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'tasks' && (
              <TasksView
                tasks={dashboard.tasks}
                subjects={dashboard.subjects}
                todayStr={todayStr}
                onCreateTask={handleCreateTask}
                onToggleTask={handleToggleTask}
                onDeleteTask={handleDeleteTask}
              />
            )}

            {activeTab === 'pomodoro' && (
              <PomodoroView
                preferences={dashboard.preferences}
                subjects={dashboard.subjects}
                studySessions={dashboard.studySessions}
                todayStr={todayStr}
                onLogSession={handleLogSession}
                onSavePreferences={handleSavePreferences}
              />
            )}

            {activeTab === 'flashcards' && (
              <FlashcardsView
                decks={dashboard.decks}
                flashcards={dashboard.flashcards}
                subjects={dashboard.subjects}
                onCreateDeck={handleCreateDeck}
                onDeleteDeck={handleDeleteDeck}
                onCreateCard={handleCreateCard}
                onUpdateCard={handleUpdateCard}
                onDeleteCard={handleDeleteCard}
              />
            )}

            {activeTab === 'progress' && (
              <ProgressView
                tasks={dashboard.tasks}
                subjects={dashboard.subjects}
                studySessions={dashboard.studySessions}
              />
            )}
          </>
        ) : null}
      </main>

      {/* Mobile Bottom Tab Bar (matches SmartStudy sample) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800"
      >
        <div className="grid grid-cols-5 h-16">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
