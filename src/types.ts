export type TabKey = 'home' | 'tasks' | 'pomodoro' | 'flashcards' | 'progress';

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Preferences {
  theme: 'light' | 'dark';
  focus_minutes: number;
  short_break_minutes: number;
  long_break_minutes: number;
  daily_goal_minutes: number;
}

export interface Subject {
  id: string;
  name: string;
  color: string;
  target_minutes: number;
  created_at: string;
}

export interface Task {
  id: string;
  subject_id: string | null;
  title: string;
  due_date: string;
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  completed_at: string | null;
  created_at: string;
}

export interface StudySession {
  id: string;
  subject_id: string | null;
  mode: 'focus' | 'short_break' | 'long_break';
  duration_minutes: number;
  date_str: string;
  created_at: string;
}

export interface FlashcardDeck {
  id: string;
  subject_id: string | null;
  title: string;
  description: string;
  created_at: string;
}

export interface Flashcard {
  id: string;
  deck_id: string;
  front: string;
  back: string;
  mastered: boolean;
  review_count: number;
  created_at: string;
}

export interface DashboardData {
  preferences: Preferences;
  subjects: Subject[];
  tasks: Task[];
  studySessions: StudySession[];
  decks: FlashcardDeck[];
  flashcards: Flashcard[];
}
