import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Upload,
  FileText,
  Search,
  AlertTriangle,
  Wand2,
  BookOpen,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AppSettings,
  Catalog,
  QuestionPaper,
  QuestionPlanRow,
  StudyMaterial,
} from '../types';
import { Badge, Button, Field, inputCls, textareaCls } from '../components/ui';
import { PaperDetail } from './PaperDetail';
import { cn, formatFileSize } from '../lib/utils';

interface CreateTestProps {
  catalog: Catalog;
  settings: AppSettings;
  onPaperCreated: (paper: QuestionPaper) => void;
  onOpenAnswerKey: (akId: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const STEPS = [
  { id: 1, title: 'Academic Details', desc: 'Board, class, subject & medium' },
  { id: 2, title: 'Chapters', desc: 'Select syllabus or upload PDF' },
  { id: 3, title: 'Test Configuration', desc: 'Marks, difficulty & question types' },
  { id: 4, title: 'Generation', desc: 'Review, edit & answer key' },
];

function defaultPlanForTypes(catalog: Catalog): QuestionPlanRow[] {
  const starterEnabled = new Set(['mcq', 'fill_blank', 'short', 'numerical', 'long']);
  const starterCounts: Record<string, number> = {
    mcq: 4,
    fill_blank: 2,
    true_false: 2,
    match: 1,
    very_short: 2,
    short: 3,
    long: 1,
    numerical: 2,
    diagram: 1,
    application: 1,
    case_based: 1,
  };
  return catalog.questionTypes.map((t) => ({
    type: t.id,
    enabled: starterEnabled.has(t.id),
    count: starterCounts[t.id] || 1,
    marksPerQuestion: t.defaultMarks,
  }));
}

export function CreateTest({
  catalog,
  settings,
  onPaperCreated,
  onOpenAnswerKey,
  onToast,
}: CreateTestProps) {
  const [step, setStep] = useState(1);

  // Step 1: Academic details
  const [boardId, setBoardId] = useState(catalog.boards[0]?.id || '');
  const boardClasses = useMemo(
    () => catalog.classes.filter((c) => c.board_id === boardId),
    [catalog.classes, boardId]
  );
  const [classId, setClassId] = useState(boardClasses[0]?.id || catalog.classes[0]?.id || '');
  const classSubjects = useMemo(
    () => catalog.subjects.filter((s) => s.class_id === classId),
    [catalog.subjects, classId]
  );
  const [subjectId, setSubjectId] = useState(
    classSubjects.find((s) => s.id === 'subj_ssc_sci1')?.id || classSubjects[0]?.id || ''
  );

  const selectedSubject = catalog.subjects.find((s) => s.id === subjectId);
  const supportedMediums = selectedSubject?.supported_mediums || ['English'];
  const [medium, setMedium] = useState(
    supportedMediums.includes(settings.default_medium)
      ? settings.default_medium
      : supportedMediums[0] || 'English'
  );

  // Sync dependent dropdowns
  useEffect(() => {
    if (!boardClasses.some((c) => c.id === classId)) {
      setClassId(boardClasses[0]?.id || '');
    }
  }, [boardId, boardClasses, classId]);

  useEffect(() => {
    if (!classSubjects.some((s) => s.id === subjectId)) {
      setSubjectId(classSubjects[0]?.id || '');
    }
  }, [classId, classSubjects, subjectId]);

  useEffect(() => {
    if (!supportedMediums.includes(medium)) {
      setMedium(supportedMediums[0] || 'English');
    }
  }, [subjectId, supportedMediums, medium]);

  // Step 2: Chapters & materials
  const subjectChapters = useMemo(
    () => catalog.chapters.filter((c) => c.subject_id === subjectId),
    [catalog.chapters, subjectId]
  );
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [chapterSearch, setChapterSearch] = useState('');
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedChapterIds([]);
    if (!subjectId) return;
    api
      .materials({ subject_id: subjectId })
      .then(setMaterials)
      .catch(() => setMaterials([]));
  }, [subjectId]);

  const filteredChapters = useMemo(() => {
    const q = chapterSearch.trim().toLowerCase();
    if (!q) return subjectChapters;
    return subjectChapters.filter(
      (c) => c.title.toLowerCase().includes(q) || `ch ${c.number}`.includes(q)
    );
  }, [subjectChapters, chapterSearch]);

  // Step 3: Configuration
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [targetMarks, setTargetMarks] = useState(22);
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard' | 'Mixed'>('Mixed');
  const [mixedSplit, setMixedSplit] = useState({ easy: 30, medium: 50, hard: 20 });
  const [followBoardPattern, setFollowBoardPattern] = useState(false);
  const [strictGrounding, setStrictGrounding] = useState(false);
  const [customNotes, setCustomNotes] = useState('');
  const [plan, setPlan] = useState<QuestionPlanRow[]>(() => defaultPlanForTypes(catalog));

  useEffect(() => {
    const cls = catalog.classes.find((c) => c.id === classId);
    const subj = catalog.subjects.find((s) => s.id === subjectId);
    if (subj) {
      setTitle(`${cls?.code || ''} ${subj.name} — Unit Test`.trim());
    }
  }, [classId, subjectId, catalog.classes, catalog.subjects]);

  const planTotals = useMemo(() => {
    let qCount = 0;
    let marks = 0;
    for (const row of plan) {
      if (row.enabled && row.count > 0) {
        qCount += row.count;
        marks += row.count * row.marksPerQuestion;
      }
    }
    return { qCount, marks };
  }, [plan]);

  // Step 4: Generation
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [generatedPaper, setGeneratedPaper] = useState<QuestionPaper | null>(null);

  function toggleChapter(id: string) {
    setSelectedChapterIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function selectAllChapters() {
    setSelectedChapterIds(subjectChapters.map((c) => c.id));
  }

  function updatePlanRow(typeId: string, patch: Partial<QuestionPlanRow>) {
    setPlan((prev) => prev.map((r) => (r.type === typeId ? { ...r, ...patch } : r)));
  }

  function applyPreset(preset: 'unit20' | 'mid40' | 'full80') {
    if (preset === 'unit20') {
      setTargetMarks(20);
      setDurationMinutes(45);
      setPlan(
        catalog.questionTypes.map((t) => {
          const map: Record<string, [boolean, number, number]> = {
            mcq: [true, 4, 1],
            fill_blank: [true, 2, 1],
            true_false: [true, 2, 1],
            short: [true, 3, 2],
            numerical: [true, 2, 3],
          };
          const [en, cnt, m] = map[t.id] || [false, 1, t.defaultMarks];
          return { type: t.id, enabled: en, count: cnt, marksPerQuestion: m };
        })
      );
    } else if (preset === 'mid40') {
      setTargetMarks(40);
      setDurationMinutes(120);
      setPlan(
        catalog.questionTypes.map((t) => {
          const map: Record<string, [boolean, number, number]> = {
            mcq: [true, 5, 1],
            fill_blank: [true, 3, 1],
            true_false: [true, 2, 1],
            match: [true, 1, 2],
            very_short: [true, 2, 1],
            short: [true, 4, 2],
            numerical: [true, 2, 3],
            diagram: [true, 1, 3],
            application: [true, 1, 3],
            long: [true, 1, 4],
            case_based: [true, 1, 4],
          };
          const [en, cnt, m] = map[t.id] || [false, 1, t.defaultMarks];
          return { type: t.id, enabled: en, count: cnt, marksPerQuestion: m };
        })
      );
    } else {
      setTargetMarks(80);
      setDurationMinutes(180);
      setPlan(
        catalog.questionTypes.map((t) => {
          const map: Record<string, [boolean, number, number]> = {
            mcq: [true, 8, 1],
            fill_blank: [true, 4, 1],
            true_false: [true, 4, 1],
            match: [true, 2, 2],
            very_short: [true, 4, 1],
            short: [true, 8, 2],
            numerical: [true, 4, 3],
            diagram: [true, 2, 3],
            application: [true, 2, 3],
            long: [true, 3, 4],
            case_based: [true, 2, 4],
          };
          const [en, cnt, m] = map[t.id] || [false, 1, t.defaultMarks];
          return { type: t.id, enabled: en, count: cnt, marksPerQuestion: m };
        })
      );
    }
    onToast('info', 'Preset applied. Fine-tune counts below as needed.');
  }

  async function handleInlineUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('board_id', boardId);
      fd.append('class_id', classId);
      fd.append('subject_id', subjectId);
      if (selectedChapterIds.length === 1) {
        fd.append('chapter_id', selectedChapterIds[0]);
      }
      fd.append('title', file.name.replace(/\.[^.]+$/, ''));
      fd.append('material_type', 'chapter_pdf');
      const { material, warning } = await api.uploadMaterial(fd);
      setMaterials((prev) => [material, ...prev]);
      setSelectedMaterialIds((prev) => [...prev, material.id]);
      onToast(
        warning ? 'info' : 'success',
        warning ? `${material.title} uploaded. ${warning}` : `${material.title} uploaded & attached.`
      );
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleGenerate() {
    if (planTotals.qCount === 0) {
      onToast('error', 'Enable at least one question type before generating.');
      return;
    }
    setStep(4);
    setGenerating(true);
    setGenError('');
    setGeneratedPaper(null);
    try {
      const paper = await api.generatePaper({
        boardId,
        classId,
        subjectId,
        medium,
        chapterIds: selectedChapterIds,
        materialIds: selectedMaterialIds,
        title: title.trim() || 'Untitled Test',
        totalMarks: planTotals.marks,
        durationMinutes,
        difficulty,
        mixedSplit,
        questionPlan: plan.filter((r) => r.enabled && r.count > 0),
        followBoardPattern,
        strictGrounding,
        customNotes,
      });
      setGeneratedPaper(paper);
      onPaperCreated(paper);
      onToast(
        'success',
        `Generated "${paper.title}" (${paper.actual_marks} marks, ${paper.question_count} questions).`
      );
    } catch (err) {
      setGenError((err as Error).message);
      onToast('error', (err as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  const canNextStep1 = Boolean(boardId && classId && subjectId && medium);
  const canNextStep2 = selectedChapterIds.length > 0 || selectedMaterialIds.length > 0;

  return (
    <div className="space-y-6 fade-in">
      {/* Page Title */}
      <div className="no-print">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          AI Question Paper Generator
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Create board-oriented practice tests, unit tests, and full mock papers grounded in your chapters &amp; uploaded PDFs.
        </p>
      </div>

      {/* Stepper */}
      <div className="surface-card p-3 sm:p-4 no-print">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                onClick={() => {
                  if (s.id < step || (s.id === 4 && generatedPaper)) setStep(s.id);
                }}
                className={cn(
                  'flex items-center gap-2.5 p-2.5 rounded-lg text-left transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--accent-soft)] border border-indigo-500/25'
                    : done
                    ? 'hover:bg-[var(--bg-subtle)] border border-transparent'
                    : 'opacity-60 border border-transparent cursor-default'
                )}
              >
                <div
                  className={cn(
                    'w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0',
                    active
                      ? 'bg-[var(--accent)] text-white'
                      : done
                      ? 'bg-emerald-500 text-white'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border)]'
                  )}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : s.id}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {s.title}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate hidden sm:block">
                    {s.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: Academic Details */}
      {step === 1 && (
        <div className="surface-card p-6 space-y-6 max-w-3xl">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Step 1 · Academic Details
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Choose board, class, subject, and examination medium. Additional boards/subjects can be added in Settings.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Board" required>
              <select
                className={inputCls}
                value={boardId}
                onChange={(e) => setBoardId(e.target.value)}
              >
                {catalog.boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Class" required>
              <select
                className={inputCls}
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                {boardClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Subject" required>
              <select
                className={inputCls}
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              >
                {classSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.code ? `(${s.code})` : ''}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Medium" hint="Supported for subject">
              <div className="flex gap-2 flex-wrap">
                {supportedMediums.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMedium(m)}
                    className={cn(
                      'h-9 px-4 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                      medium === m
                        ? 'bg-[var(--accent)] text-white border-transparent'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--bg-subtle)]'
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </Field>
          </div>

          <div className="subtle-panel p-3.5 text-xs text-[var(--text-secondary)] flex items-start gap-2.5">
            <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <span>
              Maharashtra State Board chapter lists are included as editable reference data. Always verify chapter names and syllabus updates against the latest Balbharati textbook before conducting official exams.
            </span>
          </div>

          <div className="flex justify-end">
            <Button variant="primary" disabled={!canNextStep1} onClick={() => setStep(2)}>
              Continue to Chapters <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 2: Chapters */}
      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 surface-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Step 2 · Select Chapters
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {selectedSubject?.name} · {selectedChapterIds.length} of {subjectChapters.length} selected
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={selectAllChapters}>
                  Select Entire Syllabus
                </Button>
                {selectedChapterIds.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={() => setSelectedChapterIds([])}>
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                className={cn(inputCls, 'pl-8')}
                placeholder="Filter chapters..."
                value={chapterSearch}
                onChange={(e) => setChapterSearch(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[380px] overflow-y-auto pr-1">
              {filteredChapters.map((ch) => {
                const checked = selectedChapterIds.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleChapter(ch.id)}
                    className={cn(
                      'flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer',
                      checked
                        ? 'bg-[var(--accent-soft)] border-indigo-500/40'
                        : 'bg-[var(--bg-surface)] border-[var(--border)] hover:bg-[var(--bg-subtle)]'
                    )}
                  >
                    <div
                      className={cn(
                        'w-4 h-4 rounded mt-0.5 flex items-center justify-center shrink-0 border',
                        checked
                          ? 'bg-[var(--accent)] border-transparent text-white'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                      )}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[var(--text-primary)] leading-snug">
                        <span className="font-mono text-[var(--text-muted)] mr-1">
                          {ch.number}.
                        </span>
                        {ch.title}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <Badge tone={ch.verification_status === 'verified' ? 'success' : 'neutral'}>
                          {ch.verification_status}
                        </Badge>
                        {Boolean(ch.bank_count) && (
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {ch.bank_count} bank Qs
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Chapter / PDF Upload */}
          <div className="surface-card p-5 flex flex-col gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Reference PDF / Study Material
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Upload a custom chapter PDF, notes, or verified board blueprint to ground AI questions accurately.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md"
              className="hidden"
              onChange={handleInlineUpload}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-[var(--border-strong)] rounded-xl p-5 text-center hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/40 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-5 h-5 mx-auto text-[var(--accent)] mb-1.5" />
              <div className="text-xs font-medium text-[var(--text-primary)]">
                {uploading ? 'Extracting text...' : 'Upload PDF / TXT / MD'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Max 20 MB · Automatically attached
              </div>
            </button>

            <div className="space-y-2 flex-1">
              <div className="text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                Available for this subject ({materials.length})
              </div>
              {materials.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-3">
                  No uploaded materials for this subject yet. You can still generate using selected syllabus chapters.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {materials.map((m) => {
                    const attached = selectedMaterialIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setSelectedMaterialIds((prev) =>
                            prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                          )
                        }
                        className={cn(
                          'w-full flex items-center gap-2 p-2.5 rounded-lg border text-left transition-colors cursor-pointer',
                          attached
                            ? 'bg-[var(--accent-soft)] border-indigo-500/40'
                            : 'border-[var(--border)] hover:bg-[var(--bg-subtle)]'
                        )}
                      >
                        <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {m.title}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {formatFileSize(m.file_size)} · {m.verification_status}
                          </div>
                        </div>
                        {attached && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-between gap-2 pt-2 border-t border-[var(--border)]">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ChevronLeft className="w-4 h-4" /> Back
              </Button>
              <Button
                variant="primary"
                disabled={!canNextStep2}
                onClick={() => setStep(3)}
              >
                Configure Test <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Test Configuration */}
      {step === 3 && (
        <div className="space-y-5">
          <div className="surface-card p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Step 3 · Test Configuration
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Customize test metadata, difficulty mix, and exact question type distribution.
                </p>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button variant="outline" size="sm" onClick={() => applyPreset('unit20')}>
                  Unit Test (20M)
                </Button>
                <Button variant="outline" size="sm" onClick={() => applyPreset('mid40')}>
                  Mid-Term (40M)
                </Button>
                <Button variant="outline" size="sm" onClick={() => applyPreset('full80')}>
                  Full Paper (80M)
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <Field label="Test Title" required>
                  <input
                    className={inputCls}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., SSC Science I — Chapter 1 to 4 Unit Test"
                  />
                </Field>
              </div>

              <Field label="Target Total Marks">
                <input
                  type="number"
                  min={1}
                  className={cn(inputCls, 'font-mono')}
                  value={targetMarks}
                  onChange={(e) => setTargetMarks(Number(e.target.value))}
                />
              </Field>

              <Field label="Duration (minutes)">
                <input
                  type="number"
                  min={10}
                  step={5}
                  className={cn(inputCls, 'font-mono')}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Field label="Difficulty Level">
                <div className="flex gap-2 flex-wrap">
                  {(['Easy', 'Medium', 'Hard', 'Mixed'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={cn(
                        'h-9 px-3.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                        difficulty === d
                          ? 'bg-[var(--accent)] text-white border-transparent'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--bg-subtle)]'
                      )}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </Field>

              {difficulty === 'Mixed' && (
                <Field label="Mixed Difficulty Split (%)" hint={`Sum: ${mixedSplit.easy + mixedSplit.medium + mixedSplit.hard}%`}>
                  <div className="grid grid-cols-3 gap-2">
                    {(['easy', 'medium', 'hard'] as const).map((k) => (
                      <div key={k} className="relative">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          className={cn(inputCls, 'font-mono pr-12')}
                          value={mixedSplit[k]}
                          onChange={(e) =>
                            setMixedSplit({ ...mixedSplit, [k]: Number(e.target.value) })
                          }
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] capitalize text-[var(--text-muted)]">
                          {k}
                        </span>
                      </div>
                    ))}
                  </div>
                </Field>
              )}
            </div>

            {/* Question Types Builder */}
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Question Types &amp; Marks Allocation (all 11 types supported)
                </span>
                <div className="flex items-center gap-2">
                  <Badge tone="neutral">{planTotals.qCount} questions</Badge>
                  <Badge
                    tone={planTotals.marks === targetMarks ? 'success' : 'warning'}
                  >
                    Planned: {planTotals.marks} / Target: {targetMarks} marks
                  </Badge>
                  {planTotals.marks !== targetMarks && (
                    <button
                      type="button"
                      onClick={() => setTargetMarks(planTotals.marks)}
                      className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Sync target
                    </button>
                  )}
                </div>
              </div>

              <div className="border border-[var(--border)] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[var(--bg-subtle)] border-b border-[var(--border)] text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                        <th className="py-2 px-3 w-10">Use</th>
                        <th className="py-2 px-3">Question Type</th>
                        <th className="py-2 px-3 w-28">Count</th>
                        <th className="py-2 px-3 w-32">Marks Each</th>
                        <th className="py-2 px-3 w-24 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {catalog.questionTypes.map((meta) => {
                        const row = plan.find((r) => r.type === meta.id) || {
                          type: meta.id,
                          enabled: false,
                          count: 1,
                          marksPerQuestion: meta.defaultMarks,
                        };
                        const sub = row.enabled ? row.count * row.marksPerQuestion : 0;
                        return (
                          <tr
                            key={meta.id}
                            className={cn(
                              'transition-colors',
                              row.enabled ? 'bg-[var(--bg-surface)]' : 'opacity-60'
                            )}
                          >
                            <td className="py-2 px-3">
                              <input
                                type="checkbox"
                                checked={row.enabled}
                                onChange={(e) =>
                                  updatePlanRow(meta.id, { enabled: e.target.checked })
                                }
                                className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <div className="text-xs font-medium text-[var(--text-primary)]">
                                {meta.label}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)] capitalize">
                                {meta.category}
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min={1}
                                max={50}
                                disabled={!row.enabled}
                                className={cn(inputCls, 'h-8 font-mono text-xs')}
                                value={row.count}
                                onChange={(e) =>
                                  updatePlanRow(meta.id, { count: Math.max(1, Number(e.target.value)) })
                                }
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min={0.5}
                                max={20}
                                step={0.5}
                                disabled={!row.enabled}
                                className={cn(inputCls, 'h-8 font-mono text-xs')}
                                value={row.marksPerQuestion}
                                onChange={(e) =>
                                  updatePlanRow(meta.id, {
                                    marksPerQuestion: Math.max(0.5, Number(e.target.value)),
                                  })
                                }
                              />
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-xs font-medium text-[var(--text-primary)]">
                              {sub}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Grounding & Tutor Notes */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
              <div className="subtle-panel p-3.5 space-y-2.5">
                <label className="flex items-start gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={followBoardPattern}
                    onChange={(e) => setFollowBoardPattern(e.target.checked)}
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <span>
                    <strong>Follow Maharashtra Board-style format</strong>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      PaperPilot never invents official blueprints. Attach verified pattern PDFs in Study Materials for exact board formatting.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={strictGrounding}
                    onChange={(e) => setStrictGrounding(e.target.checked)}
                    disabled={selectedMaterialIds.length === 0}
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <span>
                    <strong>Prioritize uploaded reference material strictly</strong>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {selectedMaterialIds.length > 0
                        ? `${selectedMaterialIds.length} reference file(s) attached.`
                        : 'Upload/attach study material in Step 2 to enable.'}
                    </span>
                  </span>
                </label>
              </div>

              <Field label="Additional Tutor Instructions (optional)">
                <textarea
                  rows={3}
                  className={textareaCls}
                  placeholder="e.g., Focus more on numericals from Ohm's law, include real-life Marathi context examples, avoid proof of Theorem 3..."
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                />
              </Field>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
              <Button variant="ghost" onClick={() => setStep(2)}>
                <ChevronLeft className="w-4 h-4" /> Back to Chapters
              </Button>
              <Button
                variant="primary"
                size="lg"
                disabled={planTotals.qCount === 0}
                onClick={handleGenerate}
              >
                <Sparkles className="w-4 h-4" />
                Generate Question Paper ({planTotals.marks} Marks)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Generation & Review */}
      {step === 4 && (
        <div>
          {generating && (
            <div className="surface-card p-12 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                <Wand2 className="w-6 h-6 animate-pulse" />
              </div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Generating your question paper…
              </h3>
              <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                Balancing marks ({planTotals.marks}), matching difficulty ({difficulty}), preventing duplicates, and flagging uncertain items for tutor review.
              </p>
            </div>
          )}

          {!generating && genError && (
            <div className="surface-card p-8 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 mx-auto text-red-500" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Generation failed
              </h3>
              <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">{genError}</p>
              <div className="flex justify-center gap-2">
                <Button variant="secondary" onClick={() => setStep(3)}>
                  Back to Configuration
                </Button>
                <Button variant="primary" onClick={handleGenerate}>
                  Retry
                </Button>
              </div>
            </div>
          )}

          {!generating && generatedPaper && (
            <PaperDetail
              paper={generatedPaper}
              questionTypes={catalog.questionTypes}
              instituteName={settings.institute_name}
              tutorName={settings.tutor_name}
              paperFooter={settings.paper_footer}
              onBack={() => setStep(3)}
              onPaperUpdated={(p) => {
                setGeneratedPaper(p);
                onPaperCreated(p);
              }}
              onAnswerKeyReady={onOpenAnswerKey}
              onToast={onToast}
            />
          )}
        </div>
      )}
    </div>
  );
}
