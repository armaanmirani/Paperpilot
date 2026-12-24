import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  ArrowLeft,
  Printer,
  Trash2,
  Pencil,
  AlertTriangle,
  Download,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AnswerKeyDetail,
  AnswerKeyItem,
  AnswerKeySummary,
  AppSettings,
  QuestionPaper,
} from '../types';
import { Badge, Button, EmptyState, Field, Modal, Spinner, inputCls, textareaCls } from '../components/ui';
import { downloadTextFile, formatDate, providerLabel } from '../lib/utils';

interface AnswerKeysProps {
  selectedAnswerKeyId: string | null;
  settings: AppSettings;
  onSelectAnswerKey: (id: string | null) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AnswerKeys({
  selectedAnswerKeyId,
  settings,
  onSelectAnswerKey,
  onToast,
}: AnswerKeysProps) {
  const [keys, setKeys] = useState<AnswerKeySummary[]>([]);
  const [papersWithoutKey, setPapersWithoutKey] = useState<QuestionPaper[]>([]);
  const [detail, setDetail] = useState<AnswerKeyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatingPaperId, setGeneratingPaperId] = useState<string | null>(null);
  const [showExplanations, setShowExplanations] = useState(true);
  const [editingItem, setEditingItem] = useState<AnswerKeyItem | null>(null);

  async function loadList() {
    setLoading(true);
    try {
      const [list, allPapers] = await Promise.all([api.answerKeys(), api.papers()]);
      setKeys(list);
      setPapersWithoutKey(allPapers.filter((p) => !p.has_answer_key));
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (selectedAnswerKeyId) {
      setLoading(true);
      api
        .answerKey(selectedAnswerKeyId)
        .then(setDetail)
        .catch((err) => onToast('error', err.message))
        .finally(() => setLoading(false));
    } else {
      setDetail(null);
      loadList();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAnswerKeyId]);

  async function handleGenerateForPaper(paperId: string) {
    setGeneratingPaperId(paperId);
    try {
      const ak = await api.generateAnswerKey(paperId);
      onToast('success', 'Answer key & marking scheme generated!');
      onSelectAnswerKey(ak.id);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setGeneratingPaperId(null);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this answer key?')) return;
    try {
      await api.deleteAnswerKey(id);
      if (selectedAnswerKeyId === id) {
        onSelectAnswerKey(null);
      } else {
        loadList();
      }
      onToast('info', 'Answer key deleted.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function handleSaveItemEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !editingItem) return;
    try {
      const updated = await api.updateAnswerKeyItem(detail.id, editingItem.id, {
        correct_answer: editingItem.correct_answer,
        explanation: editingItem.explanation,
        numerical_steps: editingItem.numerical_steps,
        key_points: editingItem.key_points,
        marking_scheme: editingItem.marking_scheme,
        needs_review: editingItem.needs_review,
        review_note: editingItem.review_note,
      });
      setDetail(updated);
      setEditingItem(null);
      onToast('success', 'Answer key item updated.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  function handleExportMarkdown() {
    if (!detail) return;
    const lines = [
      `# ${detail.title}`,
      `**Institute:** ${settings.institute_name} | **Tutor:** ${settings.tutor_name}`,
      detail.general_notes ? `> ${detail.general_notes}` : '',
      '',
    ];
    for (const item of detail.items) {
      lines.push(
        `### Q.${item.order_index} (${item.total_marks} ${item.total_marks === 1 ? 'mark' : 'marks'})`,
        `**Question:** ${item.question_text}`,
        `**Correct Answer:** ${item.correct_answer}`
      );
      if (item.numerical_steps?.length) {
        lines.push('', '**Step-by-step Solution:**');
        item.numerical_steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
      }
      if (item.key_points?.length) {
        lines.push('', '**Expected Key Points:**');
        item.key_points.forEach((pt) => lines.push(`- ${pt}`));
      }
      if (item.explanation && showExplanations) {
        lines.push('', `**Explanation:** ${item.explanation}`);
      }
      if (item.marking_scheme?.length) {
        lines.push('', '**Suggested Marking Scheme:**');
        item.marking_scheme.forEach((ms) => lines.push(`- ${ms.step}: **${ms.marks} mark(s)**`));
      }
      lines.push('');
    }
    downloadTextFile(`${detail.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.md`, lines.join('\n'));
    onToast('success', 'Exported answer key Markdown.');
  }

  // Detail View
  if (selectedAnswerKeyId) {
    if (loading || !detail) return <Spinner label="Loading answer key..." />;

    return (
      <div className="space-y-4 fade-in">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="ghost" size="sm" onClick={() => onSelectAnswerKey(null)}>
              <ArrowLeft className="w-4 h-4" /> All Answer Keys
            </Button>
            <Badge tone={detail.provider_used === 'local' ? 'warning' : 'success'}>
              {providerLabel(detail.provider_used)}
            </Badge>
            <Badge tone="neutral">{detail.items.length} solutions</Badge>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] mr-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showExplanations}
                onChange={(e) => setShowExplanations(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Show Explanations
            </label>
            <Button variant="outline" size="sm" onClick={handleExportMarkdown}>
              <Download className="w-3.5 h-3.5" /> Export MD
            </Button>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={generatingPaperId === detail.paper_id}
              onClick={() => handleGenerateForPaper(detail.paper_id)}
            >
              <Sparkles className="w-3.5 h-3.5" /> Regenerate
            </Button>
          </div>
        </div>

        <div className="surface-card print-sheet p-6 sm:p-10 max-w-4xl mx-auto space-y-6">
          <div className="text-center border-b-2 border-[var(--border-strong)] pb-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
              {settings.institute_name} · Tutor Copy
            </p>
            <h1 className="text-xl font-bold text-[var(--text-primary)] mt-1">{detail.title}</h1>
            {detail.paper && (
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {detail.paper.class_name} · {detail.paper.subject_name} · Medium: {detail.paper.medium} · Total Marks: {detail.paper.actual_marks || detail.paper.total_marks}
              </p>
            )}
          </div>

          {detail.general_notes && (
            <div className="subtle-panel p-3 text-xs text-[var(--text-secondary)] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>{detail.general_notes}</span>
            </div>
          )}

          <div className="space-y-5">
            {detail.items.map((item) => {
              const schemeSum = (item.marking_scheme || []).reduce(
                (acc, s) => acc + Number(s.marks || 0),
                0
              );
              const sumMismatch = Math.abs(schemeSum - item.total_marks) > 0.01;
              return (
                <div
                  key={item.id}
                  className="print-break-avoid border border-[var(--border)] rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold font-mono text-[var(--text-primary)]">
                          Q.{item.order_index}
                        </span>
                        <Badge tone="neutral">{item.total_marks}M</Badge>
                        {item.chapter_title && <Badge tone="neutral">{item.chapter_title}</Badge>}
                        {item.needs_review && (
                          <Badge tone="warning">
                            <AlertTriangle className="w-3 h-3" /> Review Recommended
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {item.question_text}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        setEditingItem({
                          ...item,
                          numerical_steps: [...(item.numerical_steps || [])],
                          key_points: [...(item.key_points || [])],
                          marking_scheme: (item.marking_scheme || []).map((s) => ({ ...s })),
                        })
                      }
                      className="no-print p-1.5 rounded-md hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                      title="Edit answer & marking scheme"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Correct Answer */}
                  <div className="bg-emerald-500/8 border border-emerald-500/20 rounded-lg px-3 py-2 text-xs text-[var(--text-primary)]">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Answer:{' '}
                    </span>
                    <span className="whitespace-pre-line">{item.correct_answer}</span>
                  </div>

                  {/* Numerical Step-by-Step Solution */}
                  {item.numerical_steps?.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Step-by-Step Solution
                      </div>
                      <ol className="list-decimal list-inside space-y-1 text-xs font-mono bg-[var(--bg-subtle)] rounded-lg p-3 text-[var(--text-primary)]">
                        {item.numerical_steps.map((step, i) => (
                          <li key={i} className="leading-relaxed">
                            {step}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {/* Expected Key Points */}
                  {item.key_points?.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Expected Key Points
                      </div>
                      <ul className="list-disc list-inside space-y-0.5 text-xs text-[var(--text-secondary)]">
                        {item.key_points.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Explanation */}
                  {showExplanations && item.explanation && (
                    <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      <span className="font-semibold text-[var(--text-primary)]">
                        Explanation:{' '}
                      </span>
                      {item.explanation}
                    </div>
                  )}

                  {/* Step-wise Marking Scheme */}
                  {item.marking_scheme?.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border)]">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Suggested Marking Scheme
                        </span>
                        <span
                          className={`text-[11px] font-mono ${
                            sumMismatch ? 'text-amber-600 font-semibold' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          Sum: {schemeSum} / {item.total_marks} marks
                        </span>
                      </div>
                      <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] overflow-hidden">
                        {item.marking_scheme.map((ms, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between px-3 py-1.5 text-xs bg-[var(--bg-subtle)]/40"
                          >
                            <span className="text-[var(--text-secondary)]">{ms.step}</span>
                            <span className="font-mono font-semibold text-[var(--text-primary)]">
                              {ms.marks} {ms.marks === 1 ? 'mark' : 'marks'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {item.needs_review && item.review_note && (
                    <p className="no-print text-[11px] text-amber-700 dark:text-amber-400">
                      Review note: {item.review_note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Edit Item Modal */}
        <Modal
          open={Boolean(editingItem)}
          onClose={() => setEditingItem(null)}
          title={editingItem ? `Edit Answer for Q.${editingItem.order_index}` : 'Edit Answer'}
          maxWidth="max-w-2xl"
        >
          {editingItem && (
            <form onSubmit={handleSaveItemEdit} className="space-y-4">
              <Field label="Correct Answer" required>
                <textarea
                  rows={2}
                  className={textareaCls}
                  value={editingItem.correct_answer}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, correct_answer: e.target.value })
                  }
                  required
                />
              </Field>
              <Field label="Explanation">
                <textarea
                  rows={2}
                  className={textareaCls}
                  value={editingItem.explanation}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, explanation: e.target.value })
                  }
                />
              </Field>
              <Field label="Step-by-step Solution (one step per line)">
                <textarea
                  rows={3}
                  className={textareaCls}
                  value={(editingItem.numerical_steps || []).join('\n')}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      numerical_steps: e.target.value.split('\n').filter(Boolean),
                    })
                  }
                />
              </Field>
              <Field label="Expected Key Points (one per line)">
                <textarea
                  rows={3}
                  className={textareaCls}
                  value={(editingItem.key_points || []).join('\n')}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      key_points: e.target.value.split('\n').filter(Boolean),
                    })
                  }
                />
              </Field>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Marking Scheme Allocation (Total: {editingItem.total_marks}M)
                </span>
                {(editingItem.marking_scheme || []).map((ms, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      className={inputCls}
                      value={ms.step}
                      onChange={(e) => {
                        const next = [...editingItem.marking_scheme];
                        next[idx] = { ...next[idx], step: e.target.value };
                        setEditingItem({ ...editingItem, marking_scheme: next });
                      }}
                    />
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      className={`${inputCls} w-24 font-mono`}
                      value={ms.marks}
                      onChange={(e) => {
                        const next = [...editingItem.marking_scheme];
                        next[idx] = { ...next[idx], marks: Number(e.target.value) };
                        setEditingItem({ ...editingItem, marking_scheme: next });
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingItem({
                          ...editingItem,
                          marking_scheme: editingItem.marking_scheme.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-2 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setEditingItem({
                      ...editingItem,
                      marking_scheme: [...editingItem.marking_scheme, { step: '', marks: 0.5 }],
                    })
                  }
                >
                  + Add Marking Step
                </Button>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingItem.needs_review}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, needs_review: e.target.checked })
                  }
                  className="accent-[var(--accent)]"
                />
                Flag for tutor review
              </label>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setEditingItem(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save Answer
                </Button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    );
  }

  // List View
  return (
    <div className="space-y-6 fade-in">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Answer Keys &amp; Marking Schemes
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Detailed solutions, step-by-step numerical workings, expected key points, and step-wise marks allocation.
        </p>
      </div>

      {loading ? (
        <Spinner label="Loading answer keys..." />
      ) : (
        <>
          {papersWithoutKey.length > 0 && (
            <div className="surface-card p-4 space-y-3">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Papers without an answer key ({papersWithoutKey.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {papersWithoutKey.map((p) => (
                  <div
                    key={p.id}
                    className="subtle-panel px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {p.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {p.class_code} · {p.subject_name} · {p.actual_marks || p.total_marks}M
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={generatingPaperId === p.id}
                      onClick={() => handleGenerateForPaper(p.id)}
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Generate
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {keys.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="w-5 h-5" />}
              title="No answer keys generated yet"
              description="Open any question paper and click Generate Answer Key, or generate one above."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {keys.map((ak) => (
                <div
                  key={ak.id}
                  onClick={() => onSelectAnswerKey(ak.id)}
                  className="surface-card p-4 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge tone="accent">{ak.class_code || '—'}</Badge>
                        <Badge tone="success">
                          <CheckCircle2 className="w-3 h-3" /> {ak.item_count} items
                        </Badge>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                        {ak.total_marks}M
                      </span>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)] line-clamp-2">
                        {ak.title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {ak.subject_name} · {ak.medium}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={ak.provider_used === 'local' ? 'warning' : 'success'}>
                        {providerLabel(ak.provider_used)}
                      </Badge>
                      {ak.review_count > 0 && (
                        <Badge tone="warning">
                          <AlertTriangle className="w-3 h-3" /> {ak.review_count} review
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div
                    className="flex items-center justify-between pt-3 border-t border-[var(--border)]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {formatDate(ak.updated_at)}
                    </span>
                    <button
                      onClick={() => handleDelete(ak.id)}
                      className="p-1.5 rounded-md hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                      title="Delete answer key"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
