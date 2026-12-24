import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '..', 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'paperpilot.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function uid(prefix = '') {
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return prefix ? `${prefix}_${id}` : id;
}

export function nowIso() {
  return new Date().toISOString();
}

export function safeJsonParse(str, fallback = null) {
  if (str === null || str === undefined || str === '') return fallback;
  if (typeof str === 'object') return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS boards (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL,
      description TEXT DEFAULT '',
      is_custom INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      board_id TEXT NOT NULL,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      is_custom INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      name TEXT NOT NULL,
      code TEXT DEFAULT '',
      supported_mediums TEXT NOT NULL DEFAULT '["English"]',
      sort_order INTEGER DEFAULT 0,
      is_custom INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL,
      number INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      unit_name TEXT DEFAULT '',
      verification_status TEXT NOT NULL DEFAULT 'reference',
      notes TEXT DEFAULT '',
      is_custom INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_materials (
      id TEXT PRIMARY KEY,
      board_id TEXT,
      class_id TEXT,
      subject_id TEXT,
      chapter_id TEXT,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT,
      mime_type TEXT DEFAULT 'text/plain',
      file_size INTEGER DEFAULT 0,
      extracted_text TEXT DEFAULT '',
      material_type TEXT DEFAULT 'notes',
      verification_status TEXT NOT NULL DEFAULT 'uploaded',
      created_at TEXT NOT NULL,
      FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE SET NULL,
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS question_papers (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      board_id TEXT,
      class_id TEXT,
      subject_id TEXT,
      medium TEXT NOT NULL DEFAULT 'English',
      chapter_ids TEXT NOT NULL DEFAULT '[]',
      material_ids TEXT NOT NULL DEFAULT '[]',
      total_marks INTEGER NOT NULL DEFAULT 40,
      duration_minutes INTEGER NOT NULL DEFAULT 90,
      difficulty TEXT NOT NULL DEFAULT 'Mixed',
      instructions TEXT NOT NULL DEFAULT '[]',
      config_json TEXT NOT NULL DEFAULT '{}',
      provider_used TEXT NOT NULL DEFAULT 'local',
      model_used TEXT DEFAULT '',
      is_sample INTEGER DEFAULT 0,
      follow_board_pattern INTEGER DEFAULT 0,
      pattern_note TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'saved',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE SET NULL,
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS paper_questions (
      id TEXT PRIMARY KEY,
      paper_id TEXT NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 1,
      section_label TEXT DEFAULT '',
      question_type TEXT NOT NULL,
      chapter_id TEXT,
      chapter_title TEXT DEFAULT '',
      marks INTEGER NOT NULL DEFAULT 1,
      difficulty TEXT NOT NULL DEFAULT 'Medium',
      question_text TEXT NOT NULL,
      options_json TEXT DEFAULT '[]',
      match_pairs_json TEXT DEFAULT '[]',
      diagram_prompt TEXT DEFAULT '',
      case_passage TEXT DEFAULT '',
      needs_review INTEGER DEFAULT 0,
      review_note TEXT DEFAULT '',
      source TEXT DEFAULT 'ai',
      created_at TEXT NOT NULL,
      FOREIGN KEY (paper_id) REFERENCES question_papers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS answer_keys (
      id TEXT PRIMARY KEY,
      paper_id TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      general_notes TEXT DEFAULT '',
      provider_used TEXT NOT NULL DEFAULT 'local',
      model_used TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (paper_id) REFERENCES question_papers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS answer_key_items (
      id TEXT PRIMARY KEY,
      answer_key_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 1,
      correct_answer TEXT NOT NULL,
      explanation TEXT DEFAULT '',
      numerical_steps_json TEXT DEFAULT '[]',
      key_points_json TEXT DEFAULT '[]',
      marking_scheme_json TEXT DEFAULT '[]',
      total_marks INTEGER NOT NULL DEFAULT 1,
      needs_review INTEGER DEFAULT 0,
      review_note TEXT DEFAULT '',
      FOREIGN KEY (answer_key_id) REFERENCES answer_keys(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES paper_questions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS question_bank (
      id TEXT PRIMARY KEY,
      board_id TEXT,
      class_id TEXT,
      subject_id TEXT,
      chapter_id TEXT,
      medium TEXT NOT NULL DEFAULT 'English',
      question_type TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'Medium',
      marks INTEGER NOT NULL DEFAULT 1,
      question_text TEXT NOT NULL,
      options_json TEXT DEFAULT '[]',
      match_pairs_json TEXT DEFAULT '[]',
      diagram_prompt TEXT DEFAULT '',
      case_passage TEXT DEFAULT '',
      answer_text TEXT DEFAULT '',
      explanation TEXT DEFAULT '',
      numerical_steps_json TEXT DEFAULT '[]',
      key_points_json TEXT DEFAULT '[]',
      marking_scheme_json TEXT DEFAULT '[]',
      verification_status TEXT NOT NULL DEFAULT 'reference',
      tags TEXT DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE SET NULL,
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
      FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chapters_subject ON chapters(subject_id);
    CREATE INDEX IF NOT EXISTS idx_papers_subject ON question_papers(subject_id);
    CREATE INDEX IF NOT EXISTS idx_paper_questions_paper ON paper_questions(paper_id);
    CREATE INDEX IF NOT EXISTS idx_bank_subject ON question_bank(subject_id);
    CREATE INDEX IF NOT EXISTS idx_materials_subject ON study_materials(subject_id);
    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at DESC);
  `);
}

export function logActivity(action, entityType, entityId, summary) {
  db.prepare(
    `INSERT INTO activity_log (id, action, entity_type, entity_id, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(uid('act'), action, entityType, entityId || null, summary, nowIso());
}

export function getSetting(key, fallback = '') {
  const row = db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, String(value ?? ''), nowIso());
}

export function getAllSettings() {
  const rows = db.prepare(`SELECT key, value FROM settings`).all();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}
