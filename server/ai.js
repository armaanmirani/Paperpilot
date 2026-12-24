import { z } from 'zod';
import { getAllSettings } from './db.js';
import { QUESTION_TYPE_MAP } from './constants.js';

function getAiConfig() {
  const s = getAllSettings();
  const provider = s.ai_provider || 'gemini';
  const envKey =
    provider === 'gemini'
      ? process.env.GEMINI_API_KEY || ''
      : process.env.OPENAI_API_KEY || '';
  const apiKey = (s.ai_api_key || envKey || '').trim();
  const model =
    (s.ai_model || '').trim() ||
    (provider === 'gemini' ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini');
  const baseUrl =
    (s.ai_base_url || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');

  return { provider, apiKey, model, baseUrl };
}

function extractJsonString(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) trimmed = fence[1].trim();
  const startObj = trimmed.indexOf('{');
  const startArr = trimmed.indexOf('[');
  let start = -1;
  if (startObj !== -1 && startArr !== -1) start = Math.min(startObj, startArr);
  else start = Math.max(startObj, startArr);
  if (start === -1) return trimmed;
  const endChar = trimmed[start] === '{' ? '}' : ']';
  const end = trimmed.lastIndexOf(endChar);
  return end > start ? trimmed.slice(start, end + 1) : trimmed.slice(start);
}

async function callGemini(config, systemPrompt, userPrompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.model
  )}:generateContent?key=${encodeURIComponent(config.apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.45,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  return text;
}

async function callOpenAiCompatible(config, systemPrompt, userPrompt) {
  const url = `${config.baseUrl}/chat/completions`;
  const headers = { 'Content-Type': 'application/json' };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: config.model,
      temperature: 0.45,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`AI API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('AI provider returned an empty response.');
  return text;
}

async function invokeModel(systemPrompt, userPrompt) {
  const config = getAiConfig();
  if (config.provider === 'local') {
    return { skipped: true, provider: 'local', model: 'local-question-bank' };
  }
  if (config.provider === 'gemini') {
    if (!config.apiKey) {
      return {
        skipped: true,
        reason: 'No Gemini API key configured. Used local question bank instead.',
        provider: 'local',
        model: 'local-question-bank',
      };
    }
    const raw = await callGemini(config, systemPrompt, userPrompt);
    return { raw, provider: 'gemini', model: config.model };
  }
  if (config.provider === 'openai') {
    const isLocalOllama = /localhost|127\.0\.0\.1/i.test(config.baseUrl);
    if (!config.apiKey && !isLocalOllama) {
      return {
        skipped: true,
        reason: 'No OpenAI-compatible API key configured. Used local question bank instead.',
        provider: 'local',
        model: 'local-question-bank',
      };
    }
    const raw = await callOpenAiCompatible(config, systemPrompt, userPrompt);
    return { raw, provider: 'openai', model: config.model };
  }
  return { skipped: true, provider: 'local', model: 'local-question-bank' };
}

export async function testAiConnection(overrideConfig) {
  const current = getAiConfig();
  const config = {
    provider: overrideConfig?.ai_provider || current.provider,
    model: overrideConfig?.ai_model || current.model,
    baseUrl: (overrideConfig?.ai_base_url || current.baseUrl).replace(/\/+$/, ''),
    apiKey:
      overrideConfig?.ai_api_key && !overrideConfig.ai_api_key.includes('••••')
        ? overrideConfig.ai_api_key.trim()
        : current.apiKey,
  };

  if (config.provider === 'local') {
    return { ok: true, message: 'Local Question Bank mode is active (no external API needed).' };
  }

  const sys = 'Respond ONLY with valid JSON: {"status":"ok","note":"connected"}.';
  const usr = 'Ping test.';

  if (config.provider === 'gemini') {
    if (!config.apiKey) return { ok: false, message: 'Please enter a Gemini API key first.' };
    await callGemini(config, sys, usr);
    return { ok: true, message: `Connected to Gemini (${config.model}) successfully.` };
  }

  await callOpenAiCompatible(config, sys, usr);
  return { ok: true, message: `Connected to OpenAI-compatible endpoint (${config.model}) successfully.` };
}

const PaperQuestionSchema = z.object({
  sectionLabel: z.string().default(''),
  questionType: z.string(),
  chapterTitle: z.string().default(''),
  marks: z.coerce.number().positive(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).default('Medium'),
  questionText: z.string().min(1),
  options: z.array(z.string()).default([]),
  matchPairs: z
    .array(z.object({ left: z.string(), right: z.string() }))
    .default([]),
  diagramPrompt: z.string().default(''),
  casePassage: z.string().default(''),
  needsReview: z.boolean().default(false),
  reviewNote: z.string().default(''),
});

const PaperResponseSchema = z.object({
  instructions: z.array(z.string()).default([]),
  patternNote: z.string().default(''),
  questions: z.array(PaperQuestionSchema).min(1),
});

const AnswerItemSchema = z.object({
  questionId: z.string(),
  correctAnswer: z.string().default(''),
  explanation: z.string().default(''),
  numericalSteps: z.array(z.string()).default([]),
  keyPoints: z.array(z.string()).default([]),
  markingScheme: z
    .array(z.object({ step: z.string(), marks: z.coerce.number().nonnegative() }))
    .default([]),
  needsReview: z.boolean().default(false),
  reviewNote: z.string().default(''),
});

const AnswerKeyResponseSchema = z.object({
  generalNotes: z.string().default(''),
  items: z.array(AnswerItemSchema).min(1),
});

function buildLocalPaper(params, context) {
  const { questionPlan, chapters, difficulty, medium, followBoardPattern } = params;
  const bankItems = context.bankQuestions || [];
  const usedIds = new Set();
  const usedTexts = new Set();
  const questions = [];

  let sectionCounter = 1;
  for (const row of questionPlan) {
    if (!row.enabled || row.count <= 0) continue;
    const typeMeta = QUESTION_TYPE_MAP[row.type] || {
      label: row.type,
      shortLabel: row.type,
      sectionHint: 'Answer the following questions.',
    };
    const sectionLabel = `Q.${sectionCounter} — ${typeMeta.label}`;
    sectionCounter += 1;

    const matchingPool = bankItems.filter(
      (b) =>
        b.question_type === row.type &&
        !usedIds.has(b.id) &&
        !usedTexts.has(b.question_text.trim().toLowerCase()) &&
        (difficulty === 'Mixed' || b.difficulty === difficulty)
    );
    const fallbackTypePool = bankItems.filter(
      (b) =>
        b.question_type === row.type &&
        !usedIds.has(b.id) &&
        !usedTexts.has(b.question_text.trim().toLowerCase())
    );
    const pool = [...matchingPool, ...fallbackTypePool];

    for (let i = 0; i < row.count; i += 1) {
      const picked = pool[i];
      if (picked) {
        usedIds.add(picked.id);
        usedTexts.add(picked.question_text.trim().toLowerCase());
        const ch = chapters.find((c) => c.id === picked.chapter_id);
        questions.push({
          sectionLabel,
          questionType: row.type,
          chapterId: picked.chapter_id || chapters[0]?.id || null,
          chapterTitle: ch?.title || chapters[0]?.title || '',
          marks: row.marksPerQuestion,
          difficulty: picked.difficulty,
          questionText: picked.question_text,
          options: picked.options || [],
          matchPairs: picked.match_pairs || [],
          diagramPrompt: picked.diagram_prompt || '',
          casePassage: picked.case_passage || '',
          needsReview: picked.marks !== row.marksPerQuestion || medium !== picked.medium,
          reviewNote:
            picked.marks !== row.marksPerQuestion
              ? `Re-scaled from ${picked.marks} mark(s) in bank to ${row.marksPerQuestion} mark(s). Please verify marking depth.`
              : medium !== picked.medium
              ? `Bank item is in ${picked.medium}. Translate to ${medium} or configure an AI API key in Settings.`
              : '',
          source: 'local-bank',
        });
      } else {
        const ch = chapters[(questions.length + i) % Math.max(chapters.length, 1)];
        const chName = ch ? ch.title : context.subjectName;
        questions.push({
          sectionLabel,
          questionType: row.type,
          chapterId: ch?.id || null,
          chapterTitle: chName,
          marks: row.marksPerQuestion,
          difficulty: difficulty === 'Mixed' ? ['Easy', 'Medium', 'Hard'][i % 3] : difficulty,
          questionText: `[Draft — Add AI Key or Edit] Write a ${row.marksPerQuestion}-mark ${typeMeta.shortLabel} question from "${chName}" (${context.subjectName}).`,
          options:
            row.type === 'mcq' ? ['Option A', 'Option B', 'Option C', 'Option D'] : [],
          matchPairs:
            row.type === 'match'
              ? [
                  { left: 'Item 1', right: 'Match 1' },
                  { left: 'Item 2', right: 'Match 2' },
                ]
              : [],
          diagramPrompt:
            row.type === 'diagram'
              ? `Add neat labelled diagram prompt related to ${chName}.`
              : '',
          casePassage:
            row.type === 'case_based'
              ? `Paste a short concept-based passage from "${chName}" here.`
              : '',
          needsReview: true,
          reviewNote:
            'No matching verified question found in your local Question Bank. Configure an AI provider in Settings to auto-generate, or edit manually.',
          source: 'placeholder',
        });
      }
    }
  }

  const instructions = [
    'All questions are compulsory.',
    'Figures to the right indicate full marks.',
    `Medium of examination: ${medium}.`,
    'For numerical problems, write given data, formula, substitution, and final answer with correct units.',
    'Draw neat, labelled diagrams wherever applicable.',
  ];

  return {
    providerUsed: 'local',
    modelUsed: 'local-question-bank',
    instructions,
    patternNote: followBoardPattern
      ? 'No verified official board blueprint uploaded for this paper. Standard structured sections were used — upload verified reference blueprints in Study Materials to ground official patterns.'
      : 'Generated using your local Question Bank (offline mode). Configure an AI API key in Settings for live AI generation.',
    questions,
  };
}

export async function generateQuestionPaper(params, context) {
  const activePlan = params.questionPlan.filter((r) => r.enabled && r.count > 0);
  const materialSnippets = (context.materials || [])
    .map((m, i) => `--- Reference Material ${i + 1}: ${m.title} (${m.verification_status}) ---\n${(m.extracted_text || '').slice(0, 6000)}`)
    .join('\n\n');

  const systemPrompt = `You are PaperPilot, a careful academic question paper designer assisting a Maharashtra State Board tutor.
CRITICAL ACCURACY RULES:
1. Never invent official Maharashtra State Board examination patterns, weightage claims, textbook page numbers, or syllabus details.
2. If uploaded reference material is provided, ground your questions strictly in it and the selected chapters.
3. Match the exact requested question counts, question types, and marks per question.
4. Ensure ZERO duplicate or near-duplicate questions.
5. Use clear, accurate academic language in the requested medium (${params.medium}). For Marathi or Hindi, write authentic Devanagari academic questions.
6. If you are uncertain about any specific fact, constant, textbook wording, or official syllabus rule, set "needsReview": true and briefly explain why in "reviewNote".
7. Respond ONLY with valid JSON matching the requested schema.`;

  const userPrompt = `Create a question paper with the following specifications:
- Board: ${context.boardName}
- Class: ${context.className}
- Subject: ${context.subjectName}
- Medium: ${params.medium}
- Title: ${params.title}
- Total Marks: ${params.totalMarks}
- Duration: ${params.durationMinutes} minutes
- Difficulty: ${params.difficulty}${params.difficulty === 'Mixed' && params.mixedSplit ? ` (Easy ${params.mixedSplit.easy}%, Medium ${params.mixedSplit.medium}%, Hard ${params.mixedSplit.hard}%)` : ''}
- Selected Chapters: ${context.chapters.map((c) => `Ch.${c.number}: ${c.title}`).join('; ')}
- Follow board-style format requested: ${params.followBoardPattern ? 'Yes (do NOT invent official blueprint claims; note if unverified)' : 'No'}
- Ground strictly in uploaded material: ${params.strictGrounding ? 'Yes' : 'Prefer uploaded material + selected syllabus'}
${params.customNotes ? `- Tutor Instructions: ${params.customNotes}` : ''}

EXACT QUESTION PLAN (produce EXACTLY these counts & marks):
${activePlan
  .map((r, i) => `${i + 1}. type="${r.type}" (${QUESTION_TYPE_MAP[r.type]?.label || r.type}): count=${r.count}, marksPerQuestion=${r.marksPerQuestion}`)
  .join('\n')}

${materialSnippets ? `\nUPLOADED REFERENCE MATERIAL:\n${materialSnippets.slice(0, 18000)}` : '\nNo uploaded study material attached. Use standard verified concepts from the selected chapters and flag textbook-specific details for tutor review.'}

Output JSON schema:
{
  "instructions": ["string", "..."],
  "patternNote": "Honest note stating whether verified reference material was used or tutor should verify official board pattern.",
  "questions": [
    {
      "sectionLabel": "Q.1 — Multiple Choice Questions",
      "questionType": "mcq | fill_blank | true_false | match | very_short | short | long | numerical | diagram | application | case_based",
      "chapterTitle": "exact title from selected chapters",
      "marks": 1,
      "difficulty": "Easy | Medium | Hard",
      "questionText": "Question text",
      "options": ["Option A text", "Option B text", "Option C text", "Option D text"],
      "matchPairs": [{"left": "...", "right": "..."}],
      "diagramPrompt": "Only for diagram-based questions",
      "casePassage": "Only for case-based questions",
      "needsReview": false,
      "reviewNote": ""
    }
  ]
}`;

  let result;
  try {
    result = await invokeModel(systemPrompt, userPrompt);
  } catch (err) {
    const fallback = buildLocalPaper(params, context);
    fallback.patternNote = `Live AI call failed (${err.message}). Fell back to local Question Bank. Please check your AI settings.`;
    fallback.fallbackReason = err.message;
    return fallback;
  }

  if (result.skipped) {
    const local = buildLocalPaper(params, context);
    if (result.reason) local.patternNote = result.reason;
    return local;
  }

  const parsedJson = JSON.parse(extractJsonString(result.raw));
  const validated = PaperResponseSchema.parse(parsedJson);

  // Deduplicate safeguards & map chapter IDs
  const seen = new Set();
  const mappedQuestions = validated.questions
    .filter((q) => {
      const key = q.questionText.trim().toLowerCase().slice(0, 120);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((q) => {
      const ch = context.chapters.find(
        (c) =>
          c.title.toLowerCase() === q.chapterTitle.toLowerCase() ||
          q.chapterTitle.toLowerCase().includes(c.title.toLowerCase()) ||
          c.title.toLowerCase().includes(q.chapterTitle.toLowerCase())
      );
      return {
        ...q,
        chapterId: ch?.id || context.chapters[0]?.id || null,
        chapterTitle: ch?.title || q.chapterTitle || context.chapters[0]?.title || '',
        source: 'ai',
      };
    });

  return {
    providerUsed: result.provider,
    modelUsed: result.model,
    instructions: validated.instructions.length
      ? validated.instructions
      : [
          'All questions are compulsory.',
          'Figures to the right indicate full marks.',
          'Write neat and clear answers with labelled diagrams where applicable.',
        ],
    patternNote:
      validated.patternNote ||
      (materialSnippets
        ? 'Generated using uploaded reference material. Please review before conducting the test.'
        : 'Generated without uploaded official board blueprint. Review questions against latest Balbharati textbook.'),
    questions: mappedQuestions,
  };
}

export async function generateSingleQuestion(params, context) {
  const typeMeta = QUESTION_TYPE_MAP[params.questionType] || {
    label: params.questionType,
    shortLabel: params.questionType,
  };

  const systemPrompt = `You are PaperPilot generating ONE replacement question for a Maharashtra State Board tutor.
Avoid repeating any existing question listed below. Use ${params.medium} medium.
Flag uncertain facts with needsReview: true. Output ONLY valid JSON.`;

  const userPrompt = `Generate 1 replacement question:
- Board/Class/Subject: ${context.boardName} / ${context.className} / ${context.subjectName}
- Chapter: ${params.chapterTitle || context.chapters[0]?.title || context.subjectName}
- Type: ${params.questionType} (${typeMeta.label})
- Marks: ${params.marks}
- Difficulty: ${params.difficulty}
- Existing questions to avoid: ${(params.existingTexts || []).slice(0, 20).join(' | ')}

Output JSON:
{
  "questionText": "...",
  "options": ["..."],
  "matchPairs": [{"left":"...","right":"..."}],
  "diagramPrompt": "",
  "casePassage": "",
  "needsReview": false,
  "reviewNote": ""
}`;

  try {
    const result = await invokeModel(systemPrompt, userPrompt);
    if (!result.skipped) {
      const parsed = JSON.parse(extractJsonString(result.raw));
      return {
        providerUsed: result.provider,
        modelUsed: result.model,
        question: {
          questionText: String(parsed.questionText || '').trim(),
          options: Array.isArray(parsed.options) ? parsed.options : [],
          matchPairs: Array.isArray(parsed.matchPairs) ? parsed.matchPairs : [],
          diagramPrompt: String(parsed.diagramPrompt || ''),
          casePassage: String(parsed.casePassage || ''),
          needsReview: Boolean(parsed.needsReview),
          reviewNote: String(parsed.reviewNote || ''),
          source: 'ai',
        },
      };
    }
  } catch (err) {
    return {
      providerUsed: 'local',
      modelUsed: 'local-question-bank',
      question: {
        questionText: `[Replacement Draft] Write a ${params.marks}-mark ${typeMeta.shortLabel} question from "${params.chapterTitle || context.subjectName}". (AI error: ${err.message})`,
        options: params.questionType === 'mcq' ? ['Option A', 'Option B', 'Option C', 'Option D'] : [],
        matchPairs: [],
        diagramPrompt: '',
        casePassage: '',
        needsReview: true,
        reviewNote: 'Auto-regeneration required a live AI key or bank match.',
        source: 'placeholder',
      },
    };
  }

  // Local fallback from bank
  const existing = new Set((params.existingTexts || []).map((t) => t.trim().toLowerCase()));
  const candidate = (context.bankQuestions || []).find(
    (b) =>
      b.question_type === params.questionType &&
      !existing.has(b.question_text.trim().toLowerCase())
  );
  if (candidate) {
    return {
      providerUsed: 'local',
      modelUsed: 'local-question-bank',
      question: {
        questionText: candidate.question_text,
        options: candidate.options || [],
        matchPairs: candidate.match_pairs || [],
        diagramPrompt: candidate.diagram_prompt || '',
        casePassage: candidate.case_passage || '',
        needsReview: candidate.marks !== params.marks,
        reviewNote: candidate.marks !== params.marks ? 'Re-scaled from local bank marks.' : '',
        source: 'local-bank',
      },
    };
  }

  return {
    providerUsed: 'local',
    modelUsed: 'local-question-bank',
    question: {
      questionText: `[Replacement Draft] Write a ${params.marks}-mark ${typeMeta.shortLabel} question on "${params.chapterTitle || context.subjectName}".`,
      options: params.questionType === 'mcq' ? ['Option A', 'Option B', 'Option C', 'Option D'] : [],
      matchPairs: [],
      diagramPrompt: '',
      casePassage: '',
      needsReview: true,
      reviewNote: 'Configure an AI provider in Settings to generate fresh replacement questions.',
      source: 'placeholder',
    },
  };
}

function buildLocalAnswerKey(paper, questions, bankQuestions) {
  const items = questions.map((q) => {
    const match = bankQuestions.find(
      (b) => b.question_text.trim().toLowerCase() === q.question_text.trim().toLowerCase()
    );
    if (match && match.answer_text) {
      const scheme =
        Array.isArray(match.marking_scheme) && match.marking_scheme.length
          ? match.marking_scheme
          : [{ step: 'Accurate complete answer', marks: q.marks }];
      return {
        questionId: q.id,
        correctAnswer: match.answer_text,
        explanation: match.explanation || '',
        numericalSteps: match.numerical_steps || [],
        keyPoints: match.key_points || [],
        markingScheme: scheme,
        needsReview: Boolean(q.needs_review),
        reviewNote: q.review_note || 'Matched from local reference bank. Verify before official grading.',
      };
    }

    const defaultSteps =
      q.question_type === 'numerical'
        ? [
            { step: 'Given data, unit conversion, and formula', marks: Math.max(0.5, Number((q.marks * 0.35).toFixed(1))) },
            { step: 'Correct substitution and calculation', marks: Math.max(0.5, Number((q.marks * 0.35).toFixed(1))) },
            { step: 'Final answer with correct unit', marks: Math.max(0.5, Number((q.marks - Math.max(0.5, Number((q.marks * 0.35).toFixed(1))) * 2).toFixed(1))) },
          ]
        : [{ step: 'Accurate answer covering key textbook points', marks: q.marks }];

    return {
      questionId: q.id,
      correctAnswer: '[Tutor Review Needed] Add verified answer here or configure an AI API key in Settings to auto-generate.',
      explanation: 'Local offline mode did not find an exact match for this question in your Question Bank.',
      numericalSteps:
        q.question_type === 'numerical'
          ? ['Given: ...', 'Formula: ...', 'Substitution: ...', 'Calculation: ...', 'Final Answer: ...']
          : [],
      keyPoints: ['Verify key definitions, formulas, and textbook keywords.'],
      markingScheme: defaultSteps,
      needsReview: true,
      reviewNote: 'No exact answer stored in local bank. Configure Gemini/OpenAI in Settings or edit manually.',
    };
  });

  return {
    providerUsed: 'local',
    modelUsed: 'local-question-bank',
    generalNotes:
      'Generated from local Question Bank (offline mode). Verify step-wise marks allocation before grading.',
    items,
  };
}

export async function generateAnswerKey(paper, questions, context) {
  const materialSnippets = (context.materials || [])
    .map((m, i) => `--- Reference Material ${i + 1}: ${m.title} ---\n${(m.extracted_text || '').slice(0, 5000)}`)
    .join('\n\n');

  const systemPrompt = `You are PaperPilot creating a rigorous, tutor-ready Answer Key and Marking Scheme for a Maharashtra State Board test.
CRITICAL RULES:
1. Provide accurate correct answers for EVERY question ID provided.
2. For numerical problems, provide clear step-by-step solutions (Given → Formula → Substitution → Calculation → Final Answer with SI units).
3. For descriptive/short/long/application/case-based questions, list concise "keyPoints" expected in student answers.
4. Provide a "markingScheme" array of steps where the SUM of step marks EQUALS that question's total marks.
5. Never invent official board marking scheme rules. Treat this as a suggested marking scheme for tutor review.
6. If any calculation, fact, or answer is uncertain, set "needsReview": true and explain clearly in "reviewNote".
7. Match the medium of the paper (${paper.medium}). Output ONLY valid JSON.`;

  const userPrompt = `Paper: ${paper.title}
Class/Subject: ${context.className} / ${context.subjectName}
Medium: ${paper.medium}

QUESTIONS:
${questions
  .map(
    (q) =>
      `ID: "${q.id}" | Q.${q.order_index} | Type: ${q.question_type} | Marks: ${q.marks} | Chapter: ${q.chapter_title}
Question: ${q.question_text}
${q.options?.length ? `Options: ${q.options.map((o, i) => `(${String.fromCharCode(97 + i)}) ${o}`).join(' | ')}` : ''}
${q.case_passage ? `Passage: ${q.case_passage}` : ''}
${q.match_pairs?.length ? `Pairs: ${q.match_pairs.map((p) => `${p.left} -> ${p.right}`).join('; ')}` : ''}`
  )
  .join('\n\n')}

${materialSnippets ? `\nREFERENCE MATERIAL:\n${materialSnippets.slice(0, 14000)}` : ''}

Output JSON schema:
{
  "generalNotes": "Brief tutor note about suggested marking scheme.",
  "items": [
    {
      "questionId": "exact ID from above",
      "correctAnswer": "Direct concise final answer",
      "explanation": "Clear explanation",
      "numericalSteps": ["Given: ...", "Formula: ...", "Substitution: ...", "Final Answer: ..."],
      "keyPoints": ["Expected point 1", "Expected point 2"],
      "markingScheme": [{"step": "Formula & given data", "marks": 1}],
      "needsReview": false,
      "reviewNote": ""
    }
  ]
}`;

  let result;
  try {
    result = await invokeModel(systemPrompt, userPrompt);
  } catch (err) {
    const local = buildLocalAnswerKey(paper, questions, context.bankQuestions || []);
    local.generalNotes = `Live AI call failed (${err.message}). Fell back to local bank matches.`;
    return local;
  }

  if (result.skipped) {
    return buildLocalAnswerKey(paper, questions, context.bankQuestions || []);
  }

  const parsedJson = JSON.parse(extractJsonString(result.raw));
  const validated = AnswerKeyResponseSchema.parse(parsedJson);

  return {
    providerUsed: result.provider,
    modelUsed: result.model,
    generalNotes:
      validated.generalNotes ||
      'Suggested marking scheme generated by AI. Tutor verification is recommended before official grading.',
    items: validated.items,
  };
}
