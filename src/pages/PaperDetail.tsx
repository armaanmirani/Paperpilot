import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Printer,
  KeyRound,
  RefreshCw,
  Pencil,
  Trash2,
  Plus,
  BookmarkPlus,
  Download,
  AlertTriangle,
  CheckCircle2,
  FileDown,
} from 'lucide-react';
import type { PaperQuestion, QuestionPaper, QuestionTypeMeta } from '../types';
import { api } from '../lib/api';
import { Badge, Button, Field, Modal, inputCls, textareaCls } from '../components/ui';
import { downloadTextFile, formatDuration, providerLabel } from '../lib/utils';

interface PaperDetailProps {
  paper: QuestionPaper;
  questionTypes: QuestionTypeMeta[];
  instituteName: string;
  tutorName: string;
  paperFooter: string;
  onBack?: () => void;
  onPaperUpdated: (paper: QuestionPaper) => void;
  onAnswerKeyReady: (akId: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function PaperDetail({
  paper,
  questionTypes,
  instituteName,
  tutorName,
  paperFooter,
  onBack,
  onPaperUpdated,
  onAnswerKeyReady,
  onToast,
}: PaperDetailProps) {
  const [generatingKey, setGeneratingKey] = useState(false);
  const [regenId, setRegenId] = useState<string | null>(null);
  const [editingQ, setEditingQ] = useState<PaperQuestion | null>(null);
  const [addingOpen, setAddingOpen] = useState(false);
  const [printMode, setPrintMode] = useState(false);

  const [newQ, setNewQ] = useState({
    section_label: 'Additional Questions',
    question_type: 'short',
    marks: 2,
    difficulty: 'Medium' as 'Easy' | 'Medium' | 'Hard',
    question_text: '',
    diagram_prompt: '',
    case_passage: '',
  });

  const typeLabelMap = useMemo(
    () => Object.fromEntries(questionTypes.map((t) => [t.id, t.shortLabel])),
    [questionTypes]
  );

  const questions = paper.questions || [];
  const totalMarks = questions.reduce((sum, q) => sum + Number(q.marks || 0), 0);

  // Group by section label preserving order
  const sections = useMemo(() => {
    const groups: { label: string; items: PaperQuestion[]; marks: number }[] = [];
    for (const q of questions) {
      const label = q.section_label || 'Questions';
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(q);
        last.marks += Number(q.marks || 0);
      } else {
        groups.push({ label, items: [q], marks: Number(q.marks || 0) });
      }
    }
    return groups;
  }, [questions]);

  async function handleGenerateAnswerKey() {
    setGeneratingKey(true);
    try {
      const ak = await api.generateAnswerKey(paper.id);
      const updated = await api.paper(paper.id);
      onPaperUpdated(updated);
      onToast('success', 'Answer key & marking scheme generated!');
      onAnswerKeyReady(ak.id);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setGeneratingKey(false);
    }
  }

  async function handleRegenerate(q: PaperQuestion) {
    setRegenId(q.id);
    try {
      await api.regenerateQuestion(paper.id, q.id);
      const updated = await api.paper(paper.id);
      onPaperUpdated(updated);
      onToast('success', `Q.${q.order_index} regenerated.`);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setRegenId(null);
    }
  }

  async function handleDelete(q: PaperQuestion) {
    if (!confirm(`Delete Q.${q.order_index}? Remaining questions will be renumbered.`)) return;
    try {
      const updated = await api.deletePaperQuestion(paper.id, q.id);
      onPaperUpdated(updated);
      onToast('info', 'Question removed and paper renumbered.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function handleSaveToBank(q: PaperQuestion) {
    try {
      await api.saveQuestionToBank(paper.id, q.id);
      onToast('success', `Saved Q.${q.order_index} to Question Bank.`);
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingQ) return;
    try {
      const updated = await api.updatePaperQuestion(paper.id, editingQ.id, {
        question_text: editingQ.question_text,
        marks: editingQ.marks,
        difficulty: editingQ.difficulty,
        section_label: editingQ.section_label,
        options: editingQ.options,
        match_pairs: editingQ.match_pairs,
        diagram_prompt: editingQ.diagram_prompt,
        case_passage: editingQ.case_passage,
        needs_review: editingQ.needs_review,
        review_note: editingQ.review_note,
      });
      onPaperUpdated(updated);
      setEditingQ(null);
      onToast('success', 'Question updated.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function handleAddQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!newQ.question_text.trim()) return;
    try {
      const updated = await api.addPaperQuestion(paper.id, newQ);
      onPaperUpdated(updated);
      setAddingOpen(false);
      setNewQ({
        section_label: 'Additional Questions',
        question_type: 'short',
        marks: 2,
        difficulty: 'Medium',
        question_text: '',
        diagram_prompt: '',
        case_passage: '',
      });
      onToast('success', 'Question added to paper.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  function handleExportMarkdown() {
    const lines = [
      `# ${instituteName}`,
      `## ${paper.title}`,
      `**Board:** ${paper.board_name} | **Class:** ${paper.class_name} | **Subject:** ${paper.subject_name}`,
      `**Medium:** ${paper.medium} | **Duration:** ${formatDuration(paper.duration_minutes)} | **Total Marks:** ${totalMarks}`,
      '',
      '### General Instructions',
      ...paper.instructions.map((ins, i) => `${i + 1}. ${ins}`),
      '',
    ];
    for (const sec of sections) {
      lines.push(`### ${sec.label} [${sec.marks} Marks]`, '');
      for (const q of sec.items) {
        lines.push(`**Q.${q.order_index}** ${q.question_text} *(${q.marks} ${q.marks === 1 ? 'mark' : 'marks'})*`);
        if (q.case_passage) lines.push(`> ${q.case_passage}`);
        if (q.options?.length) {
          q.options.forEach((o, i) => lines.push(`  - (${String.fromCharCode(97 + i)}) ${o}`));
        }
        if (q.match_pairs?.length) {
          lines.push('  | Column A | Column B |', '  | --- | --- |');
          q.match_pairs.forEach((p) => lines.push(`  | ${p.left} | ${p.right} |`));
        }
        if (q.diagram_prompt) lines.push(`  *[Diagram cue: ${q.diagram_prompt}]*`);
        lines.push('');
      }
    }
    downloadTextFile(`${paper.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.md`, lines.join('\n'));
    onToast('success', 'Downloaded Markdown copy.');
  }

  return (
    <div className="space-y-4 fade-in">
      {/* Action Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2.5 flex-wrap">
          {onBack && (
            <Button variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="w-4 h-4" /> Back
            </Button>
          )}
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge tone={paper.provider_used === 'local' ? 'warning' : 'success'}>
              {providerLabel(paper.provider_used)}
              {paper.model_used ? ` · ${paper.model_used}` : ''}
            </Badge>
            <Badge tone="accent">{paper.class_code}</Badge>
            <Badge tone="neutral">{paper.medium}</Badge>
            <Badge tone="neutral">{questions.length} Qs · {totalMarks} Marks</Badge>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => setAddingOpen(true)}>
            <Plus className="w-3.5 h-3.5" /> Add Q
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportMarkdown}>
            <Download className="w-3.5 h-3.5" /> Export MD
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setPrintMode(true);
              setTimeout(() => window.print(), 120);
            }}
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </Button>
          {paper.has_answer_key && paper.answer_key_id && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onAnswerKeyReady(paper.answer_key_id!)}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> View Answer Key
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            loading={generatingKey}
            onClick={handleGenerateAnswerKey}
          >
            <KeyRound className="w-3.5 h-3.5" />
            {paper.has_answer_key ? 'Regenerate Key' : 'Generate Answer Key'}
          </Button>
        </div>
      </div>

      {/* Honest pattern / source note */}
      {paper.pattern_note && (
        <div className="no-print px-4 py-2.5 rounded-xl border border-amber-500/25 bg-amber-500/5 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{paper.pattern_note}</span>
        </div>
      )}

      {/* Printable Question Paper Sheet */}
      <div className="surface-card print-sheet p-6 sm:p-10 max-w-4xl mx-auto">
        {/* Paper Header */}
        <div className="text-center border-b-2 border-[var(--border-strong)] pb-4 mb-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
            {instituteName}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] mt-1">
            {paper.title}
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {paper.board_name} · {paper.class_name} · {paper.subject_name} · Medium: {paper.medium}
          </p>
          <div className="mt-4 flex items-center justify-between text-xs font-medium text-[var(--text-primary)] pt-2 border-t border-[var(--border)]">
            <span>Time: {formatDuration(paper.duration_minutes)}</span>
            <span className="text-[var(--text-muted)] font-normal">Difficulty: {paper.difficulty}</span>
            <span>Max. Marks: {totalMarks}</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-4 text-left text-[11px] text-[var(--text-muted)] print-only">
            <div className="border-b border-black/40 pb-1">Student Name:</div>
            <div className="border-b border-black/40 pb-1">Roll No.:</div>
            <div className="border-b border-black/40 pb-1">Date:</div>
          </div>
        </div>

        {/* Instructions */}
        {paper.instructions?.length > 0 && (
          <div className="mb-6 pb-4 border-b border-dashed border-[var(--border)]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              General Instructions
            </h2>
            <ol className="list-decimal list-inside space-y-1 text-xs text-[var(--text-secondary)]">
              {paper.instructions.map((ins, i) => (
                <li key={i}>{ins}</li>
              ))}
            </ol>
          </div>
        )}

        {/* Sections & Questions */}
        <div className="space-y-6">
          {sections.map((sec, sIdx) => (
            <div key={`${sec.label}_${sIdx}`} className="space-y-3">
              <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-1.5">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">{sec.label}</h3>
                <span className="text-xs font-mono font-medium text-[var(--text-secondary)]">
                  [{sec.marks} {sec.marks === 1 ? 'Mark' : 'Marks'}]
                </span>
              </div>

              <div className="space-y-4">
                {sec.items.map((q) => (
                  <div
                    key={q.id}
                    className="group print-break-avoid rounded-lg p-2.5 -mx-2.5 hover:bg-[var(--bg-subtle)]/60 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-2.5 flex-1 min-w-0">
                        <span className="text-sm font-semibold font-mono text-[var(--text-primary)] shrink-0 mt-px">
                          Q.{q.order_index}
                        </span>
                        <div className="flex-1 min-w-0 space-y-2">
                          {/* Case passage */}
                          {q.case_passage && (
                            <div className="text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)] border-l-2 border-[var(--accent)] px-3 py-2 rounded-r-md leading-relaxed">
                              {q.case_passage}
                            </div>
                          )}

                          <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                            {q.question_text}
                          </p>

                          {/* MCQ options */}
                          {q.options?.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5 text-xs text-[var(--text-secondary)]">
                              {q.options.map((opt, idx) => (
                                <div key={idx} className="flex items-start gap-1.5">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    ({String.fromCharCode(97 + idx)})
                                  </span>
                                  <span>{opt}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Match the following */}
                          {q.match_pairs?.length > 0 && (
                            <table className="w-full max-w-lg text-xs border border-[var(--border)] rounded-md overflow-hidden">
                              <thead>
                                <tr className="bg-[var(--bg-subtle)]">
                                  <th className="py-1.5 px-3 text-left font-semibold border-r border-[var(--border)]">
                                    Column A
                                  </th>
                                  <th className="py-1.5 px-3 text-left font-semibold">Column B</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--border)]">
                                {q.match_pairs.map((p, idx) => (
                                  <tr key={idx}>
                                    <td className="py-1.5 px-3 border-r border-[var(--border)]">
                                      {idx + 1}. {p.left}
                                    </td>
                                    <td className="py-1.5 px-3">
                                      ({String.fromCharCode(97 + idx)}) {p.right}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}

                          {/* Diagram box */}
                          {q.diagram_prompt && (
                            <div className="text-[11px] text-[var(--text-muted)] border border-dashed border-[var(--border-strong)] rounded-lg px-3 py-2">
                              <span className="font-medium text-[var(--text-secondary)]">
                                Diagram note:
                              </span>{' '}
                              {q.diagram_prompt}
                            </div>
                          )}

                          {/* Tutor metadata pills (hidden on print) */}
                          <div className="no-print flex items-center flex-wrap gap-1.5 pt-0.5">
                            <Badge tone="neutral">{typeLabelMap[q.question_type] || q.question_type}</Badge>
                            {q.chapter_title && <Badge tone="neutral">{q.chapter_title}</Badge>}
                            <Badge
                              tone={
                                q.difficulty === 'Easy'
                                  ? 'success'
                                  : q.difficulty === 'Hard'
                                  ? 'danger'
                                  : 'info'
                              }
                            >
                              {q.difficulty}
                            </Badge>
                            {q.needs_review && (
                              <Badge tone="warning">
                                <AlertTriangle className="w-3 h-3" /> Needs Tutor Review
                              </Badge>
                            )}
                          </div>

                          {q.needs_review && q.review_note && (
                            <p className="no-print text-[11px] text-amber-700 dark:text-amber-400">
                              Note: {q.review_note}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className="text-xs font-mono font-semibold text-[var(--text-primary)]">
                          ({q.marks})
                        </span>
                        <div className="no-print flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                          <button
                            title="Edit question"
                            onClick={() => setEditingQ({ ...q, options: [...(q.options || [])], match_pairs: [...(q.match_pairs || [])] })}
                            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Regenerate question"
                            onClick={() => handleRegenerate(q)}
                            disabled={regenId === q.id}
                            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${regenId === q.id ? 'animate-spin' : ''}`} />
                          </button>
                          <button
                            title="Save to Question Bank"
                            onClick={() => handleSaveToBank(q)}
                            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            title="Delete question"
                            onClick={() => handleDelete(q)}
                            className="p-1.5 rounded-md hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Paper Footer */}
        <div className="mt-10 pt-4 border-t border-[var(--border)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>{paperFooter}</span>
          <span>Prepared by {tutorName}</span>
        </div>
      </div>

      {/* Edit Question Modal */}
      <Modal
        open={Boolean(editingQ)}
        onClose={() => setEditingQ(null)}
        title={editingQ ? `Edit Q.${editingQ.order_index}` : 'Edit Question'}
        subtitle="Changes automatically update paper total marks."
      >
        {editingQ && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Section Label">
                <input
                  className={inputCls}
                  value={editingQ.section_label}
                  onChange={(e) => setEditingQ({ ...editingQ, section_label: e.target.value })}
                />
              </Field>
              <Field label="Marks">
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  className={inputCls}
                  value={editingQ.marks}
                  onChange={(e) => setEditingQ({ ...editingQ, marks: Number(e.target.value) })}
                />
              </Field>
              <Field label="Difficulty">
                <select
                  className={inputCls}
                  value={editingQ.difficulty}
                  onChange={(e) =>
                    setEditingQ({
                      ...editingQ,
                      difficulty: e.target.value as 'Easy' | 'Medium' | 'Hard',
                    })
                  }
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </Field>
            </div>

            <Field label="Question Text" required>
              <textarea
                rows={4}
                className={textareaCls}
                value={editingQ.question_text}
                onChange={(e) => setEditingQ({ ...editingQ, question_text: e.target.value })}
                required
              />
            </Field>

            {editingQ.question_type === 'mcq' && (
              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Options</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <input
                      key={i}
                      className={inputCls}
                      placeholder={`Option ${String.fromCharCode(65 + i)}`}
                      value={editingQ.options?.[i] || ''}
                      onChange={(e) => {
                        const opts = [...(editingQ.options || ['', '', '', ''])];
                        opts[i] = e.target.value;
                        setEditingQ({ ...editingQ, options: opts });
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {(editingQ.question_type === 'diagram' || editingQ.diagram_prompt) && (
              <Field label="Diagram Prompt / Hint">
                <input
                  className={inputCls}
                  value={editingQ.diagram_prompt || ''}
                  onChange={(e) => setEditingQ({ ...editingQ, diagram_prompt: e.target.value })}
                />
              </Field>
            )}

            {(editingQ.question_type === 'case_based' || editingQ.case_passage) && (
              <Field label="Case Passage">
                <textarea
                  rows={3}
                  className={textareaCls}
                  value={editingQ.case_passage || ''}
                  onChange={(e) => setEditingQ({ ...editingQ, case_passage: e.target.value })}
                />
              </Field>
            )}

            <div className="subtle-panel p-3 space-y-2">
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingQ.needs_review}
                  onChange={(e) => setEditingQ({ ...editingQ, needs_review: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
                Flag this question for tutor review
              </label>
              {editingQ.needs_review && (
                <input
                  className={inputCls}
                  placeholder="Review note (e.g. confirm textbook constant)"
                  value={editingQ.review_note || ''}
                  onChange={(e) => setEditingQ({ ...editingQ, review_note: e.target.value })}
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditingQ(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add Question Modal */}
      <Modal
        open={addingOpen}
        onClose={() => setAddingOpen(false)}
        title="Add Question Manually"
      >
        <form onSubmit={handleAddQuestion} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Type">
              <select
                className={inputCls}
                value={newQ.question_type}
                onChange={(e) => setNewQ({ ...newQ, question_type: e.target.value })}
              >
                {questionTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Marks">
              <input
                type="number"
                min="0.5"
                step="0.5"
                className={inputCls}
                value={newQ.marks}
                onChange={(e) => setNewQ({ ...newQ, marks: Number(e.target.value) })}
              />
            </Field>
            <Field label="Difficulty">
              <select
                className={inputCls}
                value={newQ.difficulty}
                onChange={(e) =>
                  setNewQ({ ...newQ, difficulty: e.target.value as 'Easy' | 'Medium' | 'Hard' })
                }
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </Field>
          </div>
          <Field label="Section Label">
            <input
              className={inputCls}
              value={newQ.section_label}
              onChange={(e) => setNewQ({ ...newQ, section_label: e.target.value })}
            />
          </Field>
          <Field label="Question Text" required>
            <textarea
              rows={4}
              className={textareaCls}
              placeholder="Enter question..."
              value={newQ.question_text}
              onChange={(e) => setNewQ({ ...newQ, question_text: e.target.value })}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAddingOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              <FileDown className="w-4 h-4" /> Add to Paper
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
