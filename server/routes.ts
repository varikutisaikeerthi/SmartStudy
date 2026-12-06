import crypto from 'node:crypto';
import express from 'express';
import type { Response } from 'express';
import {
  authRateLimit,
  createSession,
  hashPassword,
  requireAuth,
  revokeSession,
  verifyPassword,
} from './auth.ts';
import type { AuthenticatedRequest } from './auth.ts';
import { db, seedStarterWorkspace, todayIsoDate } from './db.ts';

export const apiRouter = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_PRIORITIES = new Set(['low', 'medium', 'high']);
const VALID_MODES = new Set(['focus', 'short_break', 'long_break']);
const VALID_THEMES = new Set(['light', 'dark']);

function cleanStr(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  return trimmed;
}

function loadDashboardForUser(userId: string) {
  const preferences = db
    .prepare(
      'SELECT theme, focus_minutes, short_break_minutes, long_break_minutes, daily_goal_minutes FROM user_preferences WHERE user_id = ?',
    )
    .get(userId);

  const subjects = db
    .prepare('SELECT id, name, color, target_minutes, created_at FROM subjects WHERE user_id = ? ORDER BY created_at ASC')
    .all(userId);

  const tasks = db
    .prepare(
      'SELECT id, subject_id, title, due_date, priority, completed, completed_at, created_at FROM tasks WHERE user_id = ? ORDER BY completed ASC, due_date ASC, created_at DESC',
    )
    .all(userId);

  const studySessions = db
    .prepare(
      'SELECT id, subject_id, mode, duration_minutes, date_str, created_at FROM study_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 500',
    )
    .all(userId);

  const decks = db
    .prepare('SELECT id, subject_id, title, description, created_at FROM flashcard_decks WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId);

  const flashcards = db
    .prepare(
      'SELECT id, deck_id, front, back, mastered, review_count, created_at FROM flashcards WHERE user_id = ? ORDER BY created_at ASC',
    )
    .all(userId);

  return {
    preferences: preferences || {
      theme: 'light',
      focus_minutes: 25,
      short_break_minutes: 5,
      long_break_minutes: 15,
      daily_goal_minutes: 120,
    },
    subjects,
    tasks: tasks.map((t: Record<string, unknown>) => ({ ...t, completed: Boolean(t.completed) })),
    studySessions,
    decks,
    flashcards: flashcards.map((c: Record<string, unknown>) => ({ ...c, mastered: Boolean(c.mastered) })),
  };
}

// --- Auth Routes ---

apiRouter.post('/auth/register', authRateLimit, (req, res: Response) => {
  const name = cleanStr(req.body?.name, 80);
  const rawEmail = cleanStr(req.body?.email, 254);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name) {
    res.status(400).json({ error: 'Please enter your name (1-80 characters).' });
    return;
  }
  if (!rawEmail || !EMAIL_RE.test(rawEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  const email = rawEmail.toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = crypto.randomUUID();
  const passwordHash = hashPassword(password);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, name, email, passwordHash, now);

  seedStarterWorkspace(userId, true);

  const token = createSession(userId);
  res.status(201).json({
    token,
    user: { id: userId, name, email },
  });
});

apiRouter.post('/auth/login', authRateLimit, (req, res: Response) => {
  const rawEmail = cleanStr(req.body?.email, 254);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!rawEmail || !EMAIL_RE.test(rawEmail) || !password || password.length > 128) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }

  const email = rawEmail.toLowerCase();
  const user = db
    .prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?')
    .get(email) as { id: string; name: string; email: string; password_hash: string } | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = createSession(user.id);
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email },
  });
});

apiRouter.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.sessionToken) {
    revokeSession(req.sessionToken);
  }
  res.json({ ok: true });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

// --- Dashboard & Preferences ---

apiRouter.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  res.json(loadDashboardForUser(userId));
});

apiRouter.patch('/preferences', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const current = db
    .prepare('SELECT theme, focus_minutes, short_break_minutes, long_break_minutes, daily_goal_minutes FROM user_preferences WHERE user_id = ?')
    .get(userId) as {
    theme: string;
    focus_minutes: number;
    short_break_minutes: number;
    long_break_minutes: number;
    daily_goal_minutes: number;
  } | undefined;

  const nextTheme = VALID_THEMES.has(req.body?.theme) ? req.body.theme : current?.theme || 'light';
  const focusMinutes =
    Number.isInteger(req.body?.focus_minutes) && req.body.focus_minutes >= 1 && req.body.focus_minutes <= 120
      ? req.body.focus_minutes
      : current?.focus_minutes || 25;
  const shortBreakMinutes =
    Number.isInteger(req.body?.short_break_minutes) && req.body.short_break_minutes >= 1 && req.body.short_break_minutes <= 60
      ? req.body.short_break_minutes
      : current?.short_break_minutes || 5;
  const longBreakMinutes =
    Number.isInteger(req.body?.long_break_minutes) && req.body.long_break_minutes >= 1 && req.body.long_break_minutes <= 90
      ? req.body.long_break_minutes
      : current?.long_break_minutes || 15;
  const dailyGoalMinutes =
    Number.isInteger(req.body?.daily_goal_minutes) && req.body.daily_goal_minutes >= 15 && req.body.daily_goal_minutes <= 720
      ? req.body.daily_goal_minutes
      : current?.daily_goal_minutes || 120;

  db.prepare(`
    INSERT INTO user_preferences (user_id, theme, focus_minutes, short_break_minutes, long_break_minutes, daily_goal_minutes)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      theme = excluded.theme,
      focus_minutes = excluded.focus_minutes,
      short_break_minutes = excluded.short_break_minutes,
      long_break_minutes = excluded.long_break_minutes,
      daily_goal_minutes = excluded.daily_goal_minutes
  `).run(userId, nextTheme, focusMinutes, shortBreakMinutes, longBreakMinutes, dailyGoalMinutes);

  res.json({
    preferences: {
      theme: nextTheme,
      focus_minutes: focusMinutes,
      short_break_minutes: shortBreakMinutes,
      long_break_minutes: longBreakMinutes,
      daily_goal_minutes: dailyGoalMinutes,
    },
  });
});

// --- Subjects ---

apiRouter.post('/subjects', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const name = cleanStr(req.body?.name, 50);
  const color = typeof req.body?.color === 'string' && HEX_COLOR_RE.test(req.body.color) ? req.body.color : '#3B82F6';
  const targetMinutes =
    Number.isInteger(req.body?.target_minutes) && req.body.target_minutes >= 15 && req.body.target_minutes <= 3000
      ? req.body.target_minutes
      : 180;

  if (!name) {
    res.status(400).json({ error: 'Subject name must be 1-50 characters.' });
    return;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO subjects (id, user_id, name, color, target_minutes, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, userId, name, color, targetMinutes, createdAt);

  res.status(201).json({
    subject: { id, name, color, target_minutes: targetMinutes, created_at: createdAt },
  });
});

apiRouter.delete('/subjects/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const result = db.prepare('DELETE FROM subjects WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Subject not found.' });
    return;
  }
  res.json({ ok: true });
});

// --- Tasks ---

apiRouter.post('/tasks', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const title = cleanStr(req.body?.title, 160);
  const dueDate =
    typeof req.body?.due_date === 'string' && ISO_DATE_RE.test(req.body.due_date) ? req.body.due_date : todayIsoDate(0);
  const priority = VALID_PRIORITIES.has(req.body?.priority) ? req.body.priority : 'medium';
  let subjectId: string | null = null;

  if (typeof req.body?.subject_id === 'string' && req.body.subject_id.trim()) {
    const ownedSubject = db
      .prepare('SELECT id FROM subjects WHERE id = ? AND user_id = ?')
      .get(req.body.subject_id.trim(), userId) as { id: string } | undefined;
    if (!ownedSubject) {
      res.status(400).json({ error: 'Invalid subject selected.' });
      return;
    }
    subjectId = ownedSubject.id;
  }

  if (!title) {
    res.status(400).json({ error: 'Task title must be 1-160 characters.' });
    return;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO tasks (id, user_id, subject_id, title, due_date, priority, completed, completed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?)
  `).run(id, userId, subjectId, title, dueDate, priority, createdAt);

  res.status(201).json({
    task: {
      id,
      subject_id: subjectId,
      title,
      due_date: dueDate,
      priority,
      completed: false,
      completed_at: null,
      created_at: createdAt,
    },
  });
});

apiRouter.patch('/tasks/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const taskId = String(req.params.id);
  const existing = db
    .prepare('SELECT id, subject_id, title, due_date, priority, completed, completed_at, created_at FROM tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }

  const title = req.body?.title !== undefined ? cleanStr(req.body.title, 160) : (existing.title as string);
  if (!title) {
    res.status(400).json({ error: 'Task title must be 1-160 characters.' });
    return;
  }

  const dueDate =
    req.body?.due_date !== undefined
      ? typeof req.body.due_date === 'string' && ISO_DATE_RE.test(req.body.due_date)
        ? req.body.due_date
        : null
      : (existing.due_date as string);

  if (!dueDate) {
    res.status(400).json({ error: 'Invalid due date format (YYYY-MM-DD).' });
    return;
  }

  const priority =
    req.body?.priority !== undefined && VALID_PRIORITIES.has(req.body.priority)
      ? req.body.priority
      : (existing.priority as string);

  let subjectId = existing.subject_id as string | null;
  if (req.body?.subject_id !== undefined) {
    if (req.body.subject_id === null || req.body.subject_id === '') {
      subjectId = null;
    } else if (typeof req.body.subject_id === 'string') {
      const owned = db
        .prepare('SELECT id FROM subjects WHERE id = ? AND user_id = ?')
        .get(req.body.subject_id, userId) as { id: string } | undefined;
      if (!owned) {
        res.status(400).json({ error: 'Invalid subject selected.' });
        return;
      }
      subjectId = owned.id;
    }
  }

  const completedBool =
    typeof req.body?.completed === 'boolean' ? req.body.completed : Boolean(existing.completed);
  const completedAt = completedBool
    ? (existing.completed_at as string | null) || new Date().toISOString()
    : null;

  db.prepare(`
    UPDATE tasks
    SET title = ?, subject_id = ?, due_date = ?, priority = ?, completed = ?, completed_at = ?
    WHERE id = ? AND user_id = ?
  `).run(title, subjectId, dueDate, priority, completedBool ? 1 : 0, completedAt, taskId, userId);

  res.json({
    task: {
      id: taskId,
      subject_id: subjectId,
      title,
      due_date: dueDate,
      priority,
      completed: completedBool,
      completed_at: completedAt,
      created_at: existing.created_at,
    },
  });
});

apiRouter.delete('/tasks/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const result = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  res.json({ ok: true });
});

// --- Study Sessions (Pomodoro / Logged Time) ---

apiRouter.post('/sessions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const durationMinutes = Number(req.body?.duration_minutes);
  const mode = VALID_MODES.has(req.body?.mode) ? req.body.mode : 'focus';
  const dateStr =
    typeof req.body?.date_str === 'string' && ISO_DATE_RE.test(req.body.date_str)
      ? req.body.date_str
      : todayIsoDate(0);

  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 240) {
    res.status(400).json({ error: 'Duration must be between 1 and 240 minutes.' });
    return;
  }

  let subjectId: string | null = null;
  if (typeof req.body?.subject_id === 'string' && req.body.subject_id.trim()) {
    const owned = db
      .prepare('SELECT id FROM subjects WHERE id = ? AND user_id = ?')
      .get(req.body.subject_id.trim(), userId) as { id: string } | undefined;
    if (!owned) {
      res.status(400).json({ error: 'Invalid subject selected.' });
      return;
    }
    subjectId = owned.id;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO study_sessions (id, user_id, subject_id, mode, duration_minutes, date_str, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, userId, subjectId, mode, durationMinutes, dateStr, createdAt);

  res.status(201).json({
    session: {
      id,
      subject_id: subjectId,
      mode,
      duration_minutes: durationMinutes,
      date_str: dateStr,
      created_at: createdAt,
    },
  });
});

// --- Flashcard Decks & Cards ---

apiRouter.post('/decks', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const title = cleanStr(req.body?.title, 80);
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 200) : '';

  if (!title) {
    res.status(400).json({ error: 'Deck title must be 1-80 characters.' });
    return;
  }

  let subjectId: string | null = null;
  if (typeof req.body?.subject_id === 'string' && req.body.subject_id.trim()) {
    const owned = db
      .prepare('SELECT id FROM subjects WHERE id = ? AND user_id = ?')
      .get(req.body.subject_id.trim(), userId) as { id: string } | undefined;
    if (!owned) {
      res.status(400).json({ error: 'Invalid subject selected.' });
      return;
    }
    subjectId = owned.id;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO flashcard_decks (id, user_id, subject_id, title, description, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, userId, subjectId, title, description, createdAt);

  res.status(201).json({
    deck: { id, subject_id: subjectId, title, description, created_at: createdAt },
  });
});

apiRouter.delete('/decks/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const result = db.prepare('DELETE FROM flashcard_decks WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Deck not found.' });
    return;
  }
  res.json({ ok: true });
});

apiRouter.post('/decks/:deckId/cards', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const deckId = String(req.params.deckId);

  const deck = db
    .prepare('SELECT id FROM flashcard_decks WHERE id = ? AND user_id = ?')
    .get(deckId, userId) as { id: string } | undefined;

  if (!deck) {
    res.status(404).json({ error: 'Deck not found.' });
    return;
  }

  const front = cleanStr(req.body?.front, 400);
  const back = cleanStr(req.body?.back, 800);

  if (!front || !back) {
    res.status(400).json({ error: 'Both front and back text are required.' });
    return;
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO flashcards (id, user_id, deck_id, front, back, mastered, review_count, created_at)
    VALUES (?, ?, ?, ?, ?, 0, 0, ?)
  `).run(id, userId, deckId, front, back, createdAt);

  res.status(201).json({
    card: {
      id,
      deck_id: deckId,
      front,
      back,
      mastered: false,
      review_count: 0,
      created_at: createdAt,
    },
  });
});

apiRouter.patch('/cards/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const cardId = String(req.params.id);

  const existing = db
    .prepare('SELECT id, deck_id, front, back, mastered, review_count, created_at FROM flashcards WHERE id = ? AND user_id = ?')
    .get(cardId, userId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Flashcard not found.' });
    return;
  }

  const front = req.body?.front !== undefined ? cleanStr(req.body.front, 400) : (existing.front as string);
  const back = req.body?.back !== undefined ? cleanStr(req.body.back, 800) : (existing.back as string);
  if (!front || !back) {
    res.status(400).json({ error: 'Front and back text cannot be empty.' });
    return;
  }

  const mastered =
    typeof req.body?.mastered === 'boolean' ? req.body.mastered : Boolean(existing.mastered);
  const incrementReview = req.body?.increment_review === true ? 1 : 0;
  const reviewCount = (existing.review_count as number) + incrementReview;

  db.prepare(`
    UPDATE flashcards
    SET front = ?, back = ?, mastered = ?, review_count = ?
    WHERE id = ? AND user_id = ?
  `).run(front, back, mastered ? 1 : 0, reviewCount, cardId, userId);

  res.json({
    card: {
      id: cardId,
      deck_id: existing.deck_id,
      front,
      back,
      mastered,
      review_count: reviewCount,
      created_at: existing.created_at,
    },
  });
});

apiRouter.delete('/cards/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const result = db.prepare('DELETE FROM flashcards WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Flashcard not found.' });
    return;
  }
  res.json({ ok: true });
});
