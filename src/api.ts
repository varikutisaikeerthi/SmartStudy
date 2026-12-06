import type {
  DashboardData,
  Flashcard,
  FlashcardDeck,
  Preferences,
  StudySession,
  Subject,
  Task,
  User,
} from './types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}

export const api = {
  register(payload: { name: string; email: string; password: string }) {
    return request<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout() {
    return request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
  },

  getDashboard() {
    return request<DashboardData>('/api/dashboard');
  },

  updatePreferences(payload: Partial<Preferences>) {
    return request<{ preferences: Preferences }>('/api/preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  createSubject(payload: { name: string; color: string; target_minutes?: number }) {
    return request<{ subject: Subject }>('/api/subjects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteSubject(id: string) {
    return request<{ ok: boolean }>(`/api/subjects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  createTask(payload: { title: string; subject_id: string | null; due_date: string; priority: 'low' | 'medium' | 'high' }) {
    return request<{ task: Task }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateTask(
    id: string,
    payload: Partial<{ title: string; subject_id: string | null; due_date: string; priority: 'low' | 'medium' | 'high'; completed: boolean }>,
  ) {
    return request<{ task: Task }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteTask(id: string) {
    return request<{ ok: boolean }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  logStudySession(payload: {
    subject_id: string | null;
    mode: 'focus' | 'short_break' | 'long_break';
    duration_minutes: number;
    date_str: string;
  }) {
    return request<{ session: StudySession }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createDeck(payload: { title: string; description: string; subject_id: string | null }) {
    return request<{ deck: FlashcardDeck }>('/api/decks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteDeck(id: string) {
    return request<{ ok: boolean }>(`/api/decks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  createCard(deckId: string, payload: { front: string; back: string }) {
    return request<{ card: Flashcard }>(`/api/decks/${encodeURIComponent(deckId)}/cards`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateCard(id: string, payload: { front?: string; back?: string; mastered?: boolean; increment_review?: boolean }) {
    return request<{ card: Flashcard }>(`/api/cards/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteCard(id: string) {
    return request<{ ok: boolean }>(`/api/cards/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
