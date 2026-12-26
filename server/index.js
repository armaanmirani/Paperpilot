import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  db,
  initSchema,
  uid,
  nowIso,
  safeJsonParse,
  logActivity,
  getAllSettings,
  setSetting,
  UPLOADS_DIR,
} from './db.js';
import { seedDatabase } from './seed.js';
import { auth } from './auth.js';
import { QUESTION_TYPES } from './constants.js';
import { extractTextFromFile } from './pdf.js';
import {
  testAiConnection,
  generateQuestionPaper,
  generateSingleQuestion,
  generateAnswerKey,
} from './ai.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3001);

initSchema();
seedDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use('/api', auth); // password protection: must stay above all routes
app.use(express.json({ limit: '5mb' }));

// File upload setup
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 12);
    cb(null, `${Date.now()}_${uid('mat')}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

function maskKey(key) {
  if (!key) return '';
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

function hydratePaper(paperRow, includeQuestions = false) {
  if (!paperRow) return null;
  const board = paperRow.board_id
    ? db.prepare(`SELECT id, name, code FROM boards WHERE id = ?`).get(paperRow.board_id)
    : null;
  const cls = paperRow.class_id
    ? db.prepare(`SELECT id, name, code FROM classes WHERE id = ?`).get(paperRow.class_id)
    : null;
  const subj = paperRow.subject_id
    ? db.prepare(`SELECT id, name, code FROM subjects WHERE id = ?`).get(paperRow.subject_id)
    : null;
  const ak = db
    .prepare(`SELECT id, title, provider_used, created_at FROM answer_keys WHERE paper_id = ?`)
    .get(paperRow.id);
  const qCountRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(marks), 0) AS total_marks,
              SUM(CASE WHEN needs_review = 1 THEN 1 ELSE 0 END) AS review_count
       FROM paper_questions WHERE paper_id = ?`
    )
    .get(paperRow.id);

  const hydrated = {
    ...paperRow,
    chapter_ids: safeJsonParse(paperRow.chapter_ids, []),
    material_ids: safeJsonParse(paperRow.material_ids, []),
    instructions: safeJsonParse(paperRow.instructions, []),
    config_json: safeJsonParse(paperRow.config_json, {}),
    is_sample: Boolean(paperRow.is_sample),
    follow_board_pattern: Boolean(paperRow.follow_board_pattern),
    board_name: board?.name || '',
    class_name: cls?.name || '',
    class_code: cls?.code || '',
    subject_name: subj?.name || '',
    question_count: qCountRow?.cnt || 0,
    actual_marks: qCountRow?.total_marks || 0,
    review_count: qCountRow?.review_count || 0,
    answer_key_id: ak?.id || null,
    has_answer_key: Boolean(ak),
  };

  if (includeQuestions) {
    const qRows = db
      .prepare(`SELECT * FROM paper_questions WHERE paper_id = ? ORDER BY order_index ASC`)
      .all(paperRow.id);
    hydrated.questions = qRows.map((q) => ({
      ...q,
      options: safeJsonParse(q.options_json, []),
      match_pairs: safeJsonParse(q.match_pairs_json, []),
      needs_review: Boolean(q.needs_review),
    }));
  }

  return hydrated;
}

function hydrateBankRow(row) {
  return {
    ...row,
    options: safeJsonParse(row.options_json, []),
    match_pairs: safeJsonParse(row.match_pairs_json, []),
    numerical_steps: safeJsonParse(row.numerical_steps_json, []),
    key_points: safeJsonParse(row.key_points_json, []),
    marking_scheme: safeJsonParse(row.marking_scheme_json, []),
    tags: safeJsonParse(row.tags, []),
  };
}

function hydrateAnswerKey(akRow) {
  if (!akRow) return null;
  const paper = db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(akRow.paper_id);
  const items = db
    .prepare(
      `SELECT aki.*, pq.question_text, pq.question_type, pq.marks AS question_marks,
              pq.section_label, pq.chapter_title, pq.difficulty, pq.options_json,
              pq.match_pairs_json, pq.case_passage, pq.diagram_prompt
       FROM answer_key_items aki
       JOIN paper_questions pq ON pq.id = aki.question_id
       WHERE aki.answer_key_id = ?
       ORDER BY aki.order_index ASC`
    )
    .all(akRow.id)
    .map((item) => ({
      ...item,
      options: safeJsonParse(item.options_json, []),
      match_pairs: safeJsonParse(item.match_pairs_json, []),
      numerical_steps: safeJsonParse(item.numerical_steps_json, []),
      key_points: safeJsonParse(item.key_points_json, []),
      marking_scheme: safeJsonParse(item.marking_scheme_json, []),
      needs_review: Boolean(item.needs_review),
    }));

  return {
    ...akRow,
    paper: paper ? hydratePaper(paper, false) : null,
    items,
  };
}

// Health
app.get('/api/health', (_req, res) => {
  const s = getAllSettings();
  const hasGeminiKey = Boolean((s.ai_provider === 'gemini' && s.ai_api_key) || process.env.GEMINI_API_KEY);
  const hasOpenAiKey = Boolean((s.ai_provider === 'openai' && s.ai_api_key) || process.env.OPENAI_API_KEY);
  res.json({
    ok: true,
    questionTypes: QUESTION_TYPES,
    aiProvider: s.ai_provider || 'gemini',
    aiConfigured: s.ai_provider === 'local' ? false : s.ai_provider === 'gemini' ? hasGeminiKey : hasOpenAiKey,
  });
});

// Dashboard summary
app.get('/api/dashboard', (_req, res) => {
  const papersCount = db.prepare(`SELECT COUNT(*) AS cnt FROM question_papers`).get().cnt;
  const generatedCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM activity_log WHERE action IN ('paper_generated', 'paper_seeded')`)
    .get().cnt;
  const bankCount = db.prepare(`SELECT COUNT(*) AS cnt FROM question_bank`).get().cnt;
  const materialsCount = db.prepare(`SELECT COUNT(*) AS cnt FROM study_materials`).get().cnt;
  const answerKeysCount = db.prepare(`SELECT COUNT(*) AS cnt FROM answer_keys`).get().cnt;
  const reviewPendingCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM paper_questions WHERE needs_review = 1`)
    .get().cnt;

  const recentPapers = db
    .prepare(`SELECT * FROM question_papers ORDER BY updated_at DESC LIMIT 6`)
    .all()
    .map((p) => hydratePaper(p, false));

  const recentActivity = db
    .prepare(`SELECT * FROM activity_log ORDER BY created_at DESC LIMIT 10`)
    .all();

  const subjectStats = db
    .prepare(
      `SELECT s.id, s.name, c.code AS class_code,
              COUNT(p.id) AS paper_count,
              COALESCE(SUM(p.total_marks), 0) AS total_marks
       FROM subjects s
       JOIN classes c ON c.id = s.class_id
       LEFT JOIN question_papers p ON p.subject_id = s.id
       GROUP BY s.id
       HAVING paper_count > 0
       ORDER BY paper_count DESC, s.name ASC
       LIMIT 8`
    )
    .all();

  const s = getAllSettings();
  res.json({
    tutorName: s.tutor_name || 'Tutor',
    instituteName: s.institute_name || 'PaperPilot Tutoring',
    aiProvider: s.ai_provider || 'gemini',
    aiConfigured: Boolean(
      s.ai_provider === 'gemini'
        ? s.ai_api_key || process.env.GEMINI_API_KEY
        : s.ai_provider === 'openai'
        ? s.ai_api_key || process.env.OPENAI_API_KEY || /localhost|127\.0\.0\.1/i.test(s.ai_base_url || '')
        : false
    ),
    stats: {
      totalTestsGenerated: Math.max(papersCount, generatedCount),
      savedPapers: papersCount,
      questionBankCount: bankCount,
      materialsCount,
      answerKeysCount,
      reviewPendingCount,
    },
    recentPapers,
    recentActivity,
    subjectStats,
  });
});

// Catalog (extensible hierarchy)
app.get('/api/catalog', (_req, res) => {
  const boards = db.prepare(`SELECT * FROM boards ORDER BY is_custom ASC, name ASC`).all();
  const classes = db.prepare(`SELECT * FROM classes ORDER BY sort_order ASC, name ASC`).all();
  const subjects = db
    .prepare(`SELECT * FROM subjects ORDER BY sort_order ASC, name ASC`)
    .all()
    .map((s) => ({
      ...s,
      supported_mediums: safeJsonParse(s.supported_mediums, ['English']),
    }));
  const chapters = db
    .prepare(
      `SELECT ch.*,
              (SELECT COUNT(*) FROM study_materials m WHERE m.chapter_id = ch.id) AS material_count,
              (SELECT COUNT(*) FROM question_bank qb WHERE qb.chapter_id = ch.id) AS bank_count
       FROM chapters ch
       ORDER BY ch.number ASC, ch.title ASC`
    )
    .all();

  res.json({ boards, classes, subjects, chapters, questionTypes: QUESTION_TYPES });
});

// Extensible academic CRUD
app.post('/api/boards', (req, res) => {
  const { name, code, description } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: 'Board name is required.' });
  const id = uid('board');
  try {
    db.prepare(
      `INSERT INTO boards (id, name, code, description, is_custom, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    ).run(id, name.trim(), (code || name.slice(0, 6)).trim().toUpperCase(), description || '', nowIso());
    logActivity('board_added', 'board', id, `Added board: ${name.trim()}`);
    res.status(201).json(db.prepare(`SELECT * FROM boards WHERE id = ?`).get(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/classes', (req, res) => {
  const { board_id, name, code } = req.body || {};
  if (!board_id || !name?.trim()) return res.status(400).json({ error: 'Board and class name are required.' });
  const id = uid('class');
  const maxOrder = db.prepare(`SELECT COALESCE(MAX(sort_order), 0) AS m FROM classes WHERE board_id = ?`).get(board_id).m;
  db.prepare(
    `INSERT INTO classes (id, board_id, name, code, sort_order, is_custom, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`
  ).run(id, board_id, name.trim(), (code || name.slice(0, 6)).trim().toUpperCase(), maxOrder + 1, nowIso());
  logActivity('class_added', 'class', id, `Added class: ${name.trim()}`);
  res.status(201).json(db.prepare(`SELECT * FROM classes WHERE id = ?`).get(id));
});

app.post('/api/subjects', (req, res) => {
  const { class_id, name, code, supported_mediums } = req.body || {};
  if (!class_id || !name?.trim()) return res.status(400).json({ error: 'Class and subject name are required.' });
  const id = uid('subj');
  const maxOrder = db.prepare(`SELECT COALESCE(MAX(sort_order), 0) AS m FROM subjects WHERE class_id = ?`).get(class_id).m;
  const mediums = Array.isArray(supported_mediums) && supported_mediums.length ? supported_mediums : ['English'];
  db.prepare(
    `INSERT INTO subjects (id, class_id, name, code, supported_mediums, sort_order, is_custom, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(id, class_id, name.trim(), (code || '').trim(), JSON.stringify(mediums), maxOrder + 1, nowIso());
  logActivity('subject_added', 'subject', id, `Added subject: ${name.trim()}`);
  const row = db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(id);
  res.status(201).json({ ...row, supported_mediums: mediums });
});

app.post('/api/chapters', (req, res) => {
  const { subject_id, number, title, notes, verification_status } = req.body || {};
  if (!subject_id || !title?.trim()) return res.status(400).json({ error: 'Subject and chapter title are required.' });
  const id = uid('ch');
  const nextNum =
    Number(number) ||
    db.prepare(`SELECT COALESCE(MAX(number), 0) + 1 AS n FROM chapters WHERE subject_id = ?`).get(subject_id).n;
  db.prepare(
    `INSERT INTO chapters (id, subject_id, number, title, unit_name, verification_status, notes, is_custom, created_at)
     VALUES (?, ?, ?, ?, '', ?, ?, 1, ?)`
  ).run(id, subject_id, nextNum, title.trim(), verification_status || 'custom', notes || '', nowIso());
  logActivity('chapter_added', 'chapter', id, `Added chapter: Ch.${nextNum} ${title.trim()}`);
  res.status(201).json(db.prepare(`SELECT * FROM chapters WHERE id = ?`).get(id));
});

app.delete('/api/chapters/:id', (req, res) => {
  db.prepare(`DELETE FROM chapters WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

app.put('/api/chapters/:id', (req, res) => {
  const { verification_status, title, notes } = req.body || {};
  const existing = db.prepare(`SELECT * FROM chapters WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Chapter not found.' });
  db.prepare(
    `UPDATE chapters SET title = ?, verification_status = ?, notes = ? WHERE id = ?`
  ).run(
    title ?? existing.title,
    verification_status ?? existing.verification_status,
    notes ?? existing.notes,
    req.params.id
  );
  res.json(db.prepare(`SELECT * FROM chapters WHERE id = ?`).get(req.params.id));
});

// Study Materials
app.get('/api/materials', (req, res) => {
  const { subject_id, class_id, chapter_id } = req.query;
  const where = [];
  const params = [];
  if (subject_id) {
    where.push('m.subject_id = ?');
    params.push(subject_id);
  }
  if (class_id) {
    where.push('m.class_id = ?');
    params.push(class_id);
  }
  if (chapter_id) {
    where.push('m.chapter_id = ?');
    params.push(chapter_id);
  }
  const sql = `
    SELECT m.*, c.code AS class_code, s.name AS subject_name, ch.title AS chapter_title
    FROM study_materials m
    LEFT JOIN classes c ON c.id = m.class_id
    LEFT JOIN subjects s ON s.id = m.subject_id
    LEFT JOIN chapters ch ON ch.id = m.chapter_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY m.created_at DESC
  `;
  res.json(db.prepare(sql).all(...params));
});

app.post('/api/materials/upload', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    const {
      board_id,
      class_id,
      subject_id,
      chapter_id,
      title,
      material_type,
      verification_status,
      pasted_text,
    } = req.body || {};

    let extractedText = (pasted_text || '').trim();
    let warning = '';
    let fileName = 'pasted-notes.txt';
    let filePath = null;
    let mimeType = 'text/plain';
    let fileSize = Buffer.byteLength(extractedText, 'utf-8');

    if (file) {
      fileName = file.originalname;
      filePath = file.path;
      mimeType = file.mimetype || 'application/octet-stream';
      fileSize = file.size;
      const result = await extractTextFromFile(file.path, file.mimetype, file.originalname);
      if (result.text) {
        extractedText = extractedText ? `${extractedText}\n\n${result.text}` : result.text;
      }
      warning = result.warning || '';
    } else if (!extractedText) {
      return res.status(400).json({ error: 'Please upload a PDF/TXT/MD file or paste study material text.' });
    }

    const id = uid('mat');
    const finalTitle = (title || fileName.replace(/\.[^.]+$/, '') || 'Uploaded Material').trim();

    db.prepare(
      `INSERT INTO study_materials (
        id, board_id, class_id, subject_id, chapter_id, title, file_name, file_path,
        mime_type, file_size, extracted_text, material_type, verification_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      board_id || null,
      class_id || null,
      subject_id || null,
      chapter_id || null,
      finalTitle,
      fileName,
      filePath,
      mimeType,
      fileSize,
      extractedText,
      material_type || 'notes',
      verification_status || 'uploaded',
      nowIso()
    );

    logActivity('material_uploaded', 'material', id, `Uploaded study material: ${finalTitle}`);
    const row = db
      .prepare(
        `SELECT m.*, c.code AS class_code, s.name AS subject_name, ch.title AS chapter_title
         FROM study_materials m
         LEFT JOIN classes c ON c.id = m.class_id
         LEFT JOIN subjects s ON s.id = m.subject_id
         LEFT JOIN chapters ch ON ch.id = m.chapter_id
         WHERE m.id = ?`
      )
      .get(id);

    res.status(201).json({ material: row, warning });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/materials/:id', (req, res) => {
  const existing = db.prepare(`SELECT * FROM study_materials WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Material not found.' });
  const { title, verification_status, extracted_text, material_type } = req.body || {};
  db.prepare(
    `UPDATE study_materials
     SET title = ?, verification_status = ?, extracted_text = ?, material_type = ?
     WHERE id = ?`
  ).run(
    title ?? existing.title,
    verification_status ?? existing.verification_status,
    extracted_text ?? existing.extracted_text,
    material_type ?? existing.material_type,
    req.params.id
  );
  res.json(db.prepare(`SELECT * FROM study_materials WHERE id = ?`).get(req.params.id));
});

app.delete('/api/materials/:id', (req, res) => {
  const existing = db.prepare(`SELECT * FROM study_materials WHERE id = ?`).get(req.params.id);
  if (existing?.file_path && fs.existsSync(existing.file_path)) {
    try {
      fs.unlinkSync(existing.file_path);
    } catch {
      // ignore cleanup errors
    }
  }
  db.prepare(`DELETE FROM study_materials WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// Question Bank
app.get('/api/bank', (req, res) => {
  const { class_id, subject_id, chapter_id, question_type, difficulty, medium, search } = req.query;
  const where = [];
  const params = [];
  if (class_id) { where.push('qb.class_id = ?'); params.push(class_id); }
  if (subject_id) { where.push('qb.subject_id = ?'); params.push(subject_id); }
  if (chapter_id) { where.push('qb.chapter_id = ?'); params.push(chapter_id); }
  if (question_type) { where.push('qb.question_type = ?'); params.push(question_type); }
  if (difficulty) { where.push('qb.difficulty = ?'); params.push(difficulty); }
  if (medium) { where.push('qb.medium = ?'); params.push(medium); }
  if (search) {
    where.push('(qb.question_text LIKE ? OR qb.answer_text LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const sql = `
    SELECT qb.*, c.code AS class_code, s.name AS subject_name, ch.title AS chapter_title
    FROM question_bank qb
    LEFT JOIN classes c ON c.id = qb.class_id
    LEFT JOIN subjects s ON s.id = qb.subject_id
    LEFT JOIN chapters ch ON ch.id = qb.chapter_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY qb.updated_at DESC
  `;
  res.json(db.prepare(sql).all(...params).map(hydrateBankRow));
});

app.post('/api/bank', (req, res) => {
  const b = req.body || {};
  if (!b.question_text?.trim() || !b.question_type) {
    return res.status(400).json({ error: 'Question text and type are required.' });
  }
  const id = uid('qb');
  const ts = nowIso();
  db.prepare(
    `INSERT INTO question_bank (
      id, board_id, class_id, subject_id, chapter_id, medium, question_type,
      difficulty, marks, question_text, options_json, match_pairs_json,
      diagram_prompt, case_passage, answer_text, explanation,
      numerical_steps_json, key_points_json, marking_scheme_json,
      verification_status, tags, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    b.board_id || null,
    b.class_id || null,
    b.subject_id || null,
    b.chapter_id || null,
    b.medium || 'English',
    b.question_type,
    b.difficulty || 'Medium',
    Number(b.marks) || 1,
    b.question_text.trim(),
    JSON.stringify(b.options || []),
    JSON.stringify(b.match_pairs || []),
    b.diagram_prompt || '',
    b.case_passage || '',
    b.answer_text || '',
    b.explanation || '',
    JSON.stringify(b.numerical_steps || []),
    JSON.stringify(b.key_points || []),
    JSON.stringify(b.marking_scheme || []),
    b.verification_status || 'verified',
    JSON.stringify(b.tags || []),
    ts,
    ts
  );
  logActivity('bank_question_added', 'question_bank', id, `Added question to bank (${b.question_type})`);
  res.status(201).json(hydrateBankRow(db.prepare(`SELECT * FROM question_bank WHERE id = ?`).get(id)));
});

app.put('/api/bank/:id', (req, res) => {
  const existing = db.prepare(`SELECT * FROM question_bank WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Question not found.' });
  const b = req.body || {};
  db.prepare(
    `UPDATE question_bank SET
      question_type = ?, difficulty = ?, marks = ?, question_text = ?,
      options_json = ?, match_pairs_json = ?, diagram_prompt = ?, case_passage = ?,
      answer_text = ?, explanation = ?, numerical_steps_json = ?, key_points_json = ?,
      marking_scheme_json = ?, verification_status = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    b.question_type ?? existing.question_type,
    b.difficulty ?? existing.difficulty,
    Number(b.marks ?? existing.marks),
    b.question_text ?? existing.question_text,
    JSON.stringify(b.options ?? safeJsonParse(existing.options_json, [])),
    JSON.stringify(b.match_pairs ?? safeJsonParse(existing.match_pairs_json, [])),
    b.diagram_prompt ?? existing.diagram_prompt,
    b.case_passage ?? existing.case_passage,
    b.answer_text ?? existing.answer_text,
    b.explanation ?? existing.explanation,
    JSON.stringify(b.numerical_steps ?? safeJsonParse(existing.numerical_steps_json, [])),
    JSON.stringify(b.key_points ?? safeJsonParse(existing.key_points_json, [])),
    JSON.stringify(b.marking_scheme ?? safeJsonParse(existing.marking_scheme_json, [])),
    b.verification_status ?? existing.verification_status,
    nowIso(),
    req.params.id
  );
  res.json(hydrateBankRow(db.prepare(`SELECT * FROM question_bank WHERE id = ?`).get(req.params.id)));
});

app.delete('/api/bank/:id', (req, res) => {
  db.prepare(`DELETE FROM question_bank WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// Generate Question Paper
app.post('/api/generate/paper', async (req, res) => {
  try {
    const body = req.body || {};
    const {
      boardId,
      classId,
      subjectId,
      medium = 'English',
      chapterIds = [],
      materialIds = [],
      title,
      totalMarks,
      durationMinutes = 90,
      difficulty = 'Mixed',
      mixedSplit,
      questionPlan = [],
      followBoardPattern = false,
      strictGrounding = false,
      customNotes = '',
    } = body;

    if (!subjectId || !title?.trim()) {
      return res.status(400).json({ error: 'Subject and test title are required.' });
    }
    const activePlan = questionPlan.filter((r) => r.enabled && Number(r.count) > 0);
    if (!activePlan.length) {
      return res.status(400).json({ error: 'Please enable at least one question type with 1 or more questions.' });
    }

    const board = db.prepare(`SELECT * FROM boards WHERE id = ?`).get(boardId);
    const cls = db.prepare(`SELECT * FROM classes WHERE id = ?`).get(classId);
    const subj = db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(subjectId);
    if (!subj) return res.status(400).json({ error: 'Invalid subject selected.' });

    const chapters = chapterIds.length
      ? db
          .prepare(
            `SELECT * FROM chapters WHERE id IN (${chapterIds.map(() => '?').join(',')}) ORDER BY number ASC`
          )
          .all(...chapterIds)
      : db.prepare(`SELECT * FROM chapters WHERE subject_id = ? ORDER BY number ASC`).all(subjectId);

    const materials = materialIds.length
      ? db
          .prepare(
            `SELECT * FROM study_materials WHERE id IN (${materialIds.map(() => '?').join(',')})`
          )
          .all(...materialIds)
      : [];

    const bankQuestions = db
      .prepare(
        chapterIds.length
          ? `SELECT * FROM question_bank WHERE subject_id = ? AND (chapter_id IN (${chapterIds.map(() => '?').join(',')}) OR chapter_id IS NULL)`
          : `SELECT * FROM question_bank WHERE subject_id = ?`
      )
      .all(subjectId, ...(chapterIds.length ? chapterIds : []))
      .map(hydrateBankRow);

    const generated = await generateQuestionPaper(
      {
        title: title.trim(),
        medium,
        totalMarks: Number(totalMarks) || activePlan.reduce((a, r) => a + r.count * r.marksPerQuestion, 0),
        durationMinutes: Number(durationMinutes) || 90,
        difficulty,
        mixedSplit,
        questionPlan: activePlan.map((r) => ({
          type: r.type,
          enabled: true,
          count: Number(r.count),
          marksPerQuestion: Number(r.marksPerQuestion),
        })),
        followBoardPattern: Boolean(followBoardPattern),
        strictGrounding: Boolean(strictGrounding),
        customNotes,
        chapters,
      },
      {
        boardName: board?.name || 'Maharashtra State Board',
        className: cls?.name || '',
        subjectName: subj.name,
        chapters,
        materials,
        bankQuestions,
      }
    );

    const paperId = uid('paper');
    const ts = nowIso();
    const computedMarks = generated.questions.reduce((acc, q) => acc + Number(q.marks || 0), 0);

    db.prepare(
      `INSERT INTO question_papers (
        id, title, board_id, class_id, subject_id, medium, chapter_ids, material_ids,
        total_marks, duration_minutes, difficulty, instructions, config_json,
        provider_used, model_used, is_sample, follow_board_pattern, pattern_note,
        status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'saved', ?, ?)`
    ).run(
      paperId,
      title.trim(),
      boardId || null,
      classId || null,
      subjectId,
      medium,
      JSON.stringify(chapters.map((c) => c.id)),
      JSON.stringify(materials.map((m) => m.id)),
      computedMarks || Number(totalMarks) || 40,
      Number(durationMinutes) || 90,
      difficulty,
      JSON.stringify(generated.instructions || []),
      JSON.stringify({ questionPlan: activePlan, mixedSplit, customNotes }),
      generated.providerUsed,
      generated.modelUsed || '',
      followBoardPattern ? 1 : 0,
      generated.patternNote || '',
      ts,
      ts
    );

    const insertQ = db.prepare(
      `INSERT INTO paper_questions (
        id, paper_id, order_index, section_label, question_type, chapter_id,
        chapter_title, marks, difficulty, question_text, options_json,
        match_pairs_json, diagram_prompt, case_passage, needs_review, review_note,
        source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    generated.questions.forEach((q, idx) => {
      insertQ.run(
        uid('pq'),
        paperId,
        idx + 1,
        q.sectionLabel || '',
        q.questionType,
        q.chapterId || null,
        q.chapterTitle || '',
        Number(q.marks) || 1,
        q.difficulty || 'Medium',
        q.questionText,
        JSON.stringify(q.options || []),
        JSON.stringify(q.matchPairs || []),
        q.diagramPrompt || '',
        q.casePassage || '',
        q.needsReview ? 1 : 0,
        q.reviewNote || '',
        q.source || 'ai',
        ts
      );
    });

    logActivity(
      'paper_generated',
      'paper',
      paperId,
      `Generated "${title.trim()}" (${computedMarks} marks, ${generated.questions.length} Qs via ${generated.providerUsed})`
    );

    const fullPaper = hydratePaper(
      db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(paperId),
      true
    );
    res.status(201).json(fullPaper);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to generate question paper.' });
  }
});

// Regenerate a single question in place
app.post('/api/generate/question', async (req, res) => {
  try {
    const { paperId, questionId } = req.body || {};
    const paper = db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(paperId);
    const q = db.prepare(`SELECT * FROM paper_questions WHERE id = ? AND paper_id = ?`).get(questionId, paperId);
    if (!paper || !q) return res.status(404).json({ error: 'Paper or question not found.' });

    const board = paper.board_id ? db.prepare(`SELECT * FROM boards WHERE id = ?`).get(paper.board_id) : null;
    const cls = paper.class_id ? db.prepare(`SELECT * FROM classes WHERE id = ?`).get(paper.class_id) : null;
    const subj = paper.subject_id ? db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(paper.subject_id) : null;
    const existingTexts = db
      .prepare(`SELECT question_text FROM paper_questions WHERE paper_id = ? AND id != ?`)
      .all(paperId, questionId)
      .map((r) => r.question_text);
    const chapters = db
      .prepare(`SELECT * FROM chapters WHERE subject_id = ? ORDER BY number ASC`)
      .all(paper.subject_id);
    const bankQuestions = db
      .prepare(`SELECT * FROM question_bank WHERE subject_id = ?`)
      .all(paper.subject_id)
      .map(hydrateBankRow);

    const result = await generateSingleQuestion(
      {
        medium: paper.medium,
        questionType: q.question_type,
        marks: q.marks,
        difficulty: q.difficulty,
        chapterTitle: q.chapter_title,
        existingTexts,
      },
      {
        boardName: board?.name || 'Maharashtra State Board',
        className: cls?.name || '',
        subjectName: subj?.name || '',
        chapters,
        bankQuestions,
      }
    );

    const nq = result.question;
    db.prepare(
      `UPDATE paper_questions SET
        question_text = ?, options_json = ?, match_pairs_json = ?,
        diagram_prompt = ?, case_passage = ?, needs_review = ?, review_note = ?, source = ?
       WHERE id = ?`
    ).run(
      nq.questionText,
      JSON.stringify(nq.options || []),
      JSON.stringify(nq.matchPairs || []),
      nq.diagramPrompt || '',
      nq.casePassage || '',
      nq.needsReview ? 1 : 0,
      nq.reviewNote || '',
      nq.source || 'ai',
      questionId
    );
    db.prepare(`UPDATE question_papers SET updated_at = ? WHERE id = ?`).run(nowIso(), paperId);

    const updated = db.prepare(`SELECT * FROM paper_questions WHERE id = ?`).get(questionId);
    res.json({
      providerUsed: result.providerUsed,
      question: {
        ...updated,
        options: safeJsonParse(updated.options_json, []),
        match_pairs: safeJsonParse(updated.match_pairs_json, []),
        needs_review: Boolean(updated.needs_review),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Question Papers CRUD
app.get('/api/papers', (req, res) => {
  const { class_id, subject_id, difficulty, medium, search } = req.query;
  const where = [];
  const params = [];
  if (class_id) { where.push('class_id = ?'); params.push(class_id); }
  if (subject_id) { where.push('subject_id = ?'); params.push(subject_id); }
  if (difficulty) { where.push('difficulty = ?'); params.push(difficulty); }
  if (medium) { where.push('medium = ?'); params.push(medium); }
  if (search) { where.push('title LIKE ?'); params.push(`%${search}%`); }

  const sql = `SELECT * FROM question_papers ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY updated_at DESC`;
  res.json(db.prepare(sql).all(...params).map((p) => hydratePaper(p, false)));
});

app.get('/api/papers/:id', (req, res) => {
  const paper = db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(req.params.id);
  if (!paper) return res.status(404).json({ error: 'Question paper not found.' });
  res.json(hydratePaper(paper, true));
});

app.put('/api/papers/:id', (req, res) => {
  const existing = db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Paper not found.' });
  const { title, duration_minutes, instructions, pattern_note, status, total_marks } = req.body || {};
  db.prepare(
    `UPDATE question_papers SET
      title = ?, duration_minutes = ?, instructions = ?, pattern_note = ?,
      status = ?, total_marks = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    title ?? existing.title,
    Number(duration_minutes ?? existing.duration_minutes),
    JSON.stringify(instructions ?? safeJsonParse(existing.instructions, [])),
    pattern_note ?? existing.pattern_note,
    status ?? existing.status,
    Number(total_marks ?? existing.total_marks),
    nowIso(),
    req.params.id
  );
  res.json(hydratePaper(db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(req.params.id), true));
});

app.post('/api/papers/:id/duplicate', (req, res) => {
  const orig = db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(req.params.id);
  if (!orig) return res.status(404).json({ error: 'Paper not found.' });
  const newId = uid('paper');
  const ts = nowIso();
  db.prepare(
    `INSERT INTO question_papers (
      id, title, board_id, class_id, subject_id, medium, chapter_ids, material_ids,
      total_marks, duration_minutes, difficulty, instructions, config_json,
      provider_used, model_used, is_sample, follow_board_pattern, pattern_note,
      status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'saved', ?, ?)`
  ).run(
    newId,
    `${orig.title} (Copy)`,
    orig.board_id,
    orig.class_id,
    orig.subject_id,
    orig.medium,
    orig.chapter_ids,
    orig.material_ids,
    orig.total_marks,
    orig.duration_minutes,
    orig.difficulty,
    orig.instructions,
    orig.config_json,
    orig.provider_used,
    orig.model_used,
    orig.follow_board_pattern,
    orig.pattern_note,
    ts,
    ts
  );
  const qs = db.prepare(`SELECT * FROM paper_questions WHERE paper_id = ? ORDER BY order_index ASC`).all(orig.id);
  const insertQ = db.prepare(
    `INSERT INTO paper_questions (
      id, paper_id, order_index, section_label, question_type, chapter_id,
      chapter_title, marks, difficulty, question_text, options_json,
      match_pairs_json, diagram_prompt, case_passage, needs_review, review_note,
      source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  qs.forEach((q) => {
    insertQ.run(
      uid('pq'), newId, q.order_index, q.section_label, q.question_type, q.chapter_id,
      q.chapter_title, q.marks, q.difficulty, q.question_text, q.options_json,
      q.match_pairs_json, q.diagram_prompt, q.case_passage, q.needs_review, q.review_note,
      q.source, ts
    );
  });
  logActivity('paper_duplicated', 'paper', newId, `Duplicated "${orig.title}"`);
  res.status(201).json(hydratePaper(db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(newId), true));
});

app.delete('/api/papers/:id', (req, res) => {
  const orig = db.prepare(`SELECT title FROM question_papers WHERE id = ?`).get(req.params.id);
  db.prepare(`DELETE FROM question_papers WHERE id = ?`).run(req.params.id);
  if (orig) logActivity('paper_deleted', 'paper', req.params.id, `Deleted paper "${orig.title}"`);
  res.json({ ok: true });
});

// Edit / add / delete individual questions in a paper
app.put('/api/papers/:paperId/questions/:qId', (req, res) => {
  const q = db
    .prepare(`SELECT * FROM paper_questions WHERE id = ? AND paper_id = ?`)
    .get(req.params.qId, req.params.paperId);
  if (!q) return res.status(404).json({ error: 'Question not found.' });
  const b = req.body || {};
  db.prepare(
    `UPDATE paper_questions SET
      question_text = ?, marks = ?, difficulty = ?, section_label = ?,
      options_json = ?, match_pairs_json = ?, diagram_prompt = ?, case_passage = ?,
      needs_review = ?, review_note = ?
     WHERE id = ?`
  ).run(
    b.question_text ?? q.question_text,
    Number(b.marks ?? q.marks),
    b.difficulty ?? q.difficulty,
    b.section_label ?? q.section_label,
    JSON.stringify(b.options ?? safeJsonParse(q.options_json, [])),
    JSON.stringify(b.match_pairs ?? safeJsonParse(q.match_pairs_json, [])),
    b.diagram_prompt ?? q.diagram_prompt,
    b.case_passage ?? q.case_passage,
    b.needs_review !== undefined ? (b.needs_review ? 1 : 0) : q.needs_review,
    b.review_note ?? q.review_note,
    req.params.qId
  );

  // Recalculate total marks
  const sum = db
    .prepare(`SELECT COALESCE(SUM(marks), 0) AS total FROM paper_questions WHERE paper_id = ?`)
    .get(req.params.paperId).total;
  db.prepare(`UPDATE question_papers SET total_marks = ?, updated_at = ? WHERE id = ?`).run(
    sum,
    nowIso(),
    req.params.paperId
  );

  res.json(hydratePaper(db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(req.params.paperId), true));
});

app.post('/api/papers/:paperId/questions', (req, res) => {
  const paper = db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(req.params.paperId);
  if (!paper) return res.status(404).json({ error: 'Paper not found.' });
  const b = req.body || {};
  const maxOrder = db
    .prepare(`SELECT COALESCE(MAX(order_index), 0) AS m FROM paper_questions WHERE paper_id = ?`)
    .get(req.params.paperId).m;
  const qId = uid('pq');
  db.prepare(
    `INSERT INTO paper_questions (
      id, paper_id, order_index, section_label, question_type, chapter_id,
      chapter_title, marks, difficulty, question_text, options_json,
      match_pairs_json, diagram_prompt, case_passage, needs_review, review_note,
      source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', 'manual', ?)`
  ).run(
    qId,
    req.params.paperId,
    maxOrder + 1,
    b.section_label || 'Additional Questions',
    b.question_type || 'short',
    b.chapter_id || null,
    b.chapter_title || '',
    Number(b.marks) || 2,
    b.difficulty || 'Medium',
    b.question_text || 'New question — click edit to customize.',
    JSON.stringify(b.options || []),
    JSON.stringify(b.match_pairs || []),
    b.diagram_prompt || '',
    b.case_passage || '',
    nowIso()
  );
  const sum = db
    .prepare(`SELECT COALESCE(SUM(marks), 0) AS total FROM paper_questions WHERE paper_id = ?`)
    .get(req.params.paperId).total;
  db.prepare(`UPDATE question_papers SET total_marks = ?, updated_at = ? WHERE id = ?`).run(
    sum,
    nowIso(),
    req.params.paperId
  );
  res.status(201).json(hydratePaper(db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(req.params.paperId), true));
});

app.delete('/api/papers/:paperId/questions/:qId', (req, res) => {
  db.prepare(`DELETE FROM paper_questions WHERE id = ? AND paper_id = ?`).run(
    req.params.qId,
    req.params.paperId
  );
  // Renumber
  const remaining = db
    .prepare(`SELECT id FROM paper_questions WHERE paper_id = ? ORDER BY order_index ASC`)
    .all(req.params.paperId);
  const upd = db.prepare(`UPDATE paper_questions SET order_index = ? WHERE id = ?`);
  remaining.forEach((r, idx) => upd.run(idx + 1, r.id));

  const sum = db
    .prepare(`SELECT COALESCE(SUM(marks), 0) AS total FROM paper_questions WHERE paper_id = ?`)
    .get(req.params.paperId).total;
  db.prepare(`UPDATE question_papers SET total_marks = ?, updated_at = ? WHERE id = ?`).run(
    sum,
    nowIso(),
    req.params.paperId
  );
  res.json(hydratePaper(db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(req.params.paperId), true));
});

// Save a question from a paper to the Question Bank
app.post('/api/papers/:paperId/questions/:qId/save-to-bank', (req, res) => {
  const paper = db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(req.params.paperId);
  const q = db
    .prepare(`SELECT * FROM paper_questions WHERE id = ? AND paper_id = ?`)
    .get(req.params.qId, req.params.paperId);
  if (!paper || !q) return res.status(404).json({ error: 'Question not found.' });

  const akItem = db
    .prepare(`SELECT * FROM answer_key_items WHERE question_id = ? LIMIT 1`)
    .get(q.id);

  const id = uid('qb');
  const ts = nowIso();
  db.prepare(
    `INSERT INTO question_bank (
      id, board_id, class_id, subject_id, chapter_id, medium, question_type,
      difficulty, marks, question_text, options_json, match_pairs_json,
      diagram_prompt, case_passage, answer_text, explanation,
      numerical_steps_json, key_points_json, marking_scheme_json,
      verification_status, tags, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', '[]', ?, ?)`
  ).run(
    id,
    paper.board_id,
    paper.class_id,
    paper.subject_id,
    q.chapter_id,
    paper.medium,
    q.question_type,
    q.difficulty,
    q.marks,
    q.question_text,
    q.options_json,
    q.match_pairs_json,
    q.diagram_prompt,
    q.case_passage,
    akItem?.correct_answer || '',
    akItem?.explanation || '',
    akItem?.numerical_steps_json || '[]',
    akItem?.key_points_json || '[]',
    akItem?.marking_scheme_json || '[]',
    ts,
    ts
  );
  logActivity('bank_question_added', 'question_bank', id, `Saved question from "${paper.title}" to Question Bank`);
  res.status(201).json({ ok: true, id });
});

// Generate Answer Key
app.post('/api/generate/answer-key', async (req, res) => {
  try {
    const { paperId } = req.body || {};
    const paperRow = db.prepare(`SELECT * FROM question_papers WHERE id = ?`).get(paperId);
    if (!paperRow) return res.status(404).json({ error: 'Question paper not found.' });

    const paper = hydratePaper(paperRow, true);
    const materialIds = paper.material_ids || [];
    const materials = materialIds.length
      ? db
          .prepare(`SELECT * FROM study_materials WHERE id IN (${materialIds.map(() => '?').join(',')})`)
          .all(...materialIds)
      : [];
    const bankQuestions = db
      .prepare(`SELECT * FROM question_bank WHERE subject_id = ?`)
      .all(paper.subject_id)
      .map(hydrateBankRow);

    const generated = await generateAnswerKey(paper, paper.questions, {
      className: paper.class_name,
      subjectName: paper.subject_name,
      materials,
      bankQuestions,
    });

    const ts = nowIso();
    const existingAk = db.prepare(`SELECT id FROM answer_keys WHERE paper_id = ?`).get(paperId);
    const akId = existingAk?.id || uid('ak');

    if (existingAk) {
      db.prepare(`DELETE FROM answer_key_items WHERE answer_key_id = ?`).run(akId);
      db.prepare(
        `UPDATE answer_keys SET title = ?, general_notes = ?, provider_used = ?, model_used = ?, updated_at = ? WHERE id = ?`
      ).run(
        `Answer Key — ${paper.title}`,
        generated.generalNotes || '',
        generated.providerUsed,
        generated.modelUsed || '',
        ts,
        akId
      );
    } else {
      db.prepare(
        `INSERT INTO answer_keys (id, paper_id, title, general_notes, provider_used, model_used, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        akId,
        paperId,
        `Answer Key — ${paper.title}`,
        generated.generalNotes || '',
        generated.providerUsed,
        generated.modelUsed || '',
        ts,
        ts
      );
    }

    const insertItem = db.prepare(
      `INSERT INTO answer_key_items (
        id, answer_key_id, question_id, order_index, correct_answer, explanation,
        numerical_steps_json, key_points_json, marking_scheme_json, total_marks,
        needs_review, review_note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    paper.questions.forEach((q, idx) => {
      const matched = generated.items.find((it) => it.questionId === q.id) || generated.items[idx];
      insertItem.run(
        uid('aki'),
        akId,
        q.id,
        idx + 1,
        matched?.correctAnswer || '[Tutor Review Needed]',
        matched?.explanation || '',
        JSON.stringify(matched?.numericalSteps || []),
        JSON.stringify(matched?.keyPoints || []),
        JSON.stringify(
          matched?.markingScheme?.length
            ? matched.markingScheme
            : [{ step: 'Complete accurate answer', marks: q.marks }]
        ),
        q.marks,
        matched?.needsReview ? 1 : 0,
        matched?.reviewNote || ''
      );
    });

    logActivity(
      'answer_key_created',
      'answer_key',
      akId,
      `Generated answer key for "${paper.title}" (${generated.providerUsed})`
    );

    res.status(201).json(hydrateAnswerKey(db.prepare(`SELECT * FROM answer_keys WHERE id = ?`).get(akId)));
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to generate answer key.' });
  }
});

// Answer Keys CRUD
app.get('/api/answer-keys', (_req, res) => {
  const rows = db.prepare(`SELECT * FROM answer_keys ORDER BY updated_at DESC`).all();
  res.json(
    rows.map((ak) => {
      const paper = db.prepare(`SELECT id, title, subject_id, class_id, total_marks, medium FROM question_papers WHERE id = ?`).get(ak.paper_id);
      const subj = paper?.subject_id ? db.prepare(`SELECT name FROM subjects WHERE id = ?`).get(paper.subject_id) : null;
      const cls = paper?.class_id ? db.prepare(`SELECT code FROM classes WHERE id = ?`).get(paper.class_id) : null;
      const counts = db
        .prepare(
          `SELECT COUNT(*) AS cnt, SUM(CASE WHEN needs_review = 1 THEN 1 ELSE 0 END) AS review_count
           FROM answer_key_items WHERE answer_key_id = ?`
        )
        .get(ak.id);
      return {
        ...ak,
        paper_title: paper?.title || 'Deleted paper',
        subject_name: subj?.name || '',
        class_code: cls?.code || '',
        total_marks: paper?.total_marks || 0,
        medium: paper?.medium || 'English',
        item_count: counts?.cnt || 0,
        review_count: counts?.review_count || 0,
      };
    })
  );
});

app.get('/api/answer-keys/:id', (req, res) => {
  const ak = db.prepare(`SELECT * FROM answer_keys WHERE id = ?`).get(req.params.id);
  if (!ak) return res.status(404).json({ error: 'Answer key not found.' });
  res.json(hydrateAnswerKey(ak));
});

app.put('/api/answer-keys/:id/items/:itemId', (req, res) => {
  const existing = db
    .prepare(`SELECT * FROM answer_key_items WHERE id = ? AND answer_key_id = ?`)
    .get(req.params.itemId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Answer key item not found.' });
  const b = req.body || {};
  db.prepare(
    `UPDATE answer_key_items SET
      correct_answer = ?, explanation = ?, numerical_steps_json = ?,
      key_points_json = ?, marking_scheme_json = ?, needs_review = ?, review_note = ?
     WHERE id = ?`
  ).run(
    b.correct_answer ?? existing.correct_answer,
    b.explanation ?? existing.explanation,
    JSON.stringify(b.numerical_steps ?? safeJsonParse(existing.numerical_steps_json, [])),
    JSON.stringify(b.key_points ?? safeJsonParse(existing.key_points_json, [])),
    JSON.stringify(b.marking_scheme ?? safeJsonParse(existing.marking_scheme_json, [])),
    b.needs_review !== undefined ? (b.needs_review ? 1 : 0) : existing.needs_review,
    b.review_note ?? existing.review_note,
    req.params.itemId
  );
  db.prepare(`UPDATE answer_keys SET updated_at = ? WHERE id = ?`).run(nowIso(), req.params.id);
  res.json(hydrateAnswerKey(db.prepare(`SELECT * FROM answer_keys WHERE id = ?`).get(req.params.id)));
});

app.delete('/api/answer-keys/:id', (req, res) => {
  db.prepare(`DELETE FROM answer_keys WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

// Settings
app.get('/api/settings', (_req, res) => {
  const s = getAllSettings();
  res.json({
    ...s,
    ai_api_key: s.ai_api_key ? maskKey(s.ai_api_key) : '',
    has_api_key: Boolean(
      s.ai_api_key ||
        (s.ai_provider === 'gemini' && process.env.GEMINI_API_KEY) ||
        (s.ai_provider === 'openai' && process.env.OPENAI_API_KEY)
    ),
  });
});

app.put('/api/settings', (req, res) => {
  const allowed = [
    'tutor_name',
    'institute_name',
    'paper_footer',
    'default_medium',
    'ai_provider',
    'ai_model',
    'ai_base_url',
    'ai_api_key',
    'theme',
  ];
  const body = req.body || {};
  for (const key of allowed) {
    if (body[key] === undefined) continue;
    if (key === 'ai_api_key' && String(body[key]).includes('••••')) continue;
    setSetting(key, body[key]);
  }
  logActivity('settings_updated', 'settings', null, 'Updated application & AI configuration');
  const s = getAllSettings();
  res.json({
    ...s,
    ai_api_key: s.ai_api_key ? maskKey(s.ai_api_key) : '',
    has_api_key: Boolean(s.ai_api_key),
  });
});

app.post('/api/settings/test-ai', async (req, res) => {
  try {
    const result = await testAiConnection(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, message: err.message });
  }
});

// Production static serving
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`PaperPilot API server running on http://localhost:${PORT}`);
});
