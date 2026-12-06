import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'smartstudy.db');

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS user_preferences (
    user_id TEXT PRIMARY KEY,
    theme TEXT NOT NULL DEFAULT 'light',
    focus_minutes INTEGER NOT NULL DEFAULT 25,
    short_break_minutes INTEGER NOT NULL DEFAULT 5,
    long_break_minutes INTEGER NOT NULL DEFAULT 15,
    daily_goal_minutes INTEGER NOT NULL DEFAULT 120,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    target_minutes INTEGER NOT NULL DEFAULT 180,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_subjects_user_id ON subjects(user_id);

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    subject_id TEXT,
    title TEXT NOT NULL,
    due_date TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'medium',
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);

  CREATE TABLE IF NOT EXISTS study_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    subject_id TEXT,
    mode TEXT NOT NULL DEFAULT 'focus',
    duration_minutes INTEGER NOT NULL,
    date_str TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_study_sessions_user_id ON study_sessions(user_id);

  CREATE TABLE IF NOT EXISTS flashcard_decks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    subject_id TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_decks_user_id ON flashcard_decks(user_id);

  CREATE TABLE IF NOT EXISTS flashcards (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    deck_id TEXT NOT NULL,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    mastered INTEGER NOT NULL DEFAULT 0,
    review_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (deck_id) REFERENCES flashcard_decks(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_flashcards_user_id ON flashcards(user_id);
  CREATE INDEX IF NOT EXISTS idx_flashcards_deck_id ON flashcards(deck_id);
`);

export function todayIsoDate(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function seedStarterWorkspace(userId: string, includeSampleActivity = true): void {
  const now = new Date().toISOString();

  const insertPref = db.prepare(`
    INSERT OR IGNORE INTO user_preferences (user_id, theme, focus_minutes, short_break_minutes, long_break_minutes, daily_goal_minutes)
    VALUES (?, 'light', 25, 5, 15, 120)
  `);
  insertPref.run(userId);

  const existingSubjectCount = db
    .prepare('SELECT COUNT(*) as count FROM subjects WHERE user_id = ?')
    .get(userId) as { count: number };

  if (existingSubjectCount.count > 0) {
    return;
  }

  const mathId = crypto.randomUUID();
  const englishId = crypto.randomUUID();
  const scienceId = crypto.randomUUID();
  const historyId = crypto.randomUUID();

  const insertSubject = db.prepare(`
    INSERT INTO subjects (id, user_id, name, color, target_minutes, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertSubject.run(mathId, userId, 'Mathematics', '#EF4444', 180, now);
  insertSubject.run(englishId, userId, 'English', '#3B82F6', 150, now);
  insertSubject.run(scienceId, userId, 'Science', '#22C55E', 150, now);
  insertSubject.run(historyId, userId, 'History', '#EAB308', 120, now);

  if (!includeSampleActivity) {
    return;
  }

  const insertTask = db.prepare(`
    INSERT INTO tasks (id, user_id, subject_id, title, due_date, priority, completed, completed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertTask.run(
    crypto.randomUUID(),
    userId,
    mathId,
    'Complete Calculus problem set 4',
    todayIsoDate(0),
    'high',
    1,
    now,
    now,
  );
  insertTask.run(
    crypto.randomUUID(),
    userId,
    scienceId,
    'Review cellular respiration notes',
    todayIsoDate(0),
    'medium',
    0,
    null,
    now,
  );
  insertTask.run(
    crypto.randomUUID(),
    userId,
    englishId,
    'Draft thesis outline for literary essay',
    todayIsoDate(1),
    'medium',
    0,
    null,
    now,
  );

  const insertSession = db.prepare(`
    INSERT INTO study_sessions (id, user_id, subject_id, mode, duration_minutes, date_str, created_at)
    VALUES (?, ?, ?, 'focus', ?, ?, ?)
  `);

  // Weekly study activity matching a balanced 7-day curve
  insertSession.run(crypto.randomUUID(), userId, mathId, 30, todayIsoDate(-3), now);
  insertSession.run(crypto.randomUUID(), userId, englishId, 60, todayIsoDate(-2), now);
  insertSession.run(crypto.randomUUID(), userId, mathId, 45, todayIsoDate(-1), now);
  insertSession.run(crypto.randomUUID(), userId, scienceId, 60, todayIsoDate(0), now);
  insertSession.run(crypto.randomUUID(), userId, englishId, 15, todayIsoDate(0), now);

  const mathDeckId = crypto.randomUUID();
  const scienceDeckId = crypto.randomUUID();

  const insertDeck = db.prepare(`
    INSERT INTO flashcard_decks (id, user_id, subject_id, title, description, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertDeck.run(mathDeckId, userId, mathId, 'Calculus Derivatives', 'Core differentiation rules and limits', now);
  insertDeck.run(scienceDeckId, userId, scienceId, 'Cell Biology Basics', 'Organelles, ATP synthesis, and transport', now);

  const insertCard = db.prepare(`
    INSERT INTO flashcards (id, user_id, deck_id, front, back, mastered, review_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertCard.run(crypto.randomUUID(), userId, mathDeckId, 'Power Rule for Derivatives', 'd/dx [x^n] = n * x^(n - 1)', 1, 3, now);
  insertCard.run(crypto.randomUUID(), userId, mathDeckId, 'Chain Rule', 'd/dx [f(g(x))] = f\'(g(x)) * g\'(x)', 0, 2, now);
  insertCard.run(crypto.randomUUID(), userId, mathDeckId, 'Derivative of ln(x)', 'd/dx [ln(x)] = 1 / x for x > 0', 0, 1, now);
  insertCard.run(crypto.randomUUID(), userId, scienceDeckId, 'Primary function of Mitochondria', 'Generates most of the cell\'s supply of ATP via oxidative phosphorylation.', 1, 2, now);
  insertCard.run(crypto.randomUUID(), userId, scienceDeckId, 'Osmosis vs Diffusion', 'Osmosis is specifically the passive movement of water across a semipermeable membrane.', 0, 1, now);
}
