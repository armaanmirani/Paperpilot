import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Plus, Search, Trash2, Pencil, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import type { BankQuestion, Catalog } from '../types';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  Spinner,
  inputCls,
  textareaCls,
} from '../components/ui';
import { cn } from '../lib/utils';

interface QuestionBankProps {
  catalog: Catalog;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function QuestionBank({ catalog, onToast }: QuestionBankProps) {
  const [items, setItems] = useState<BankQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [diffFilter, setDiffFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BankQuestion | null>(null);
  const [form, setForm] = useState({
    class_id: catalog.classes[0]?.id || '',
    subject_id: catalog.subjects[0]?.id || '',
    chapter_id: '',
    medium: 'English',
    question_type: 'short',
    difficulty: 'Medium' as 'Easy' | 'Medium' | 'Hard',
    marks: 2,
    question_text: '',
    optionsText: '',
    answer_text: '',
    explanation: '',
    verification_status: 'verified',
  });

  const typeMap = useMemo(
    () => Object.fromEntries(catalog.questionTypes.map((t) => [t.id, t.shortLabel])),
    [catalog.questionTypes]
  );

  async function load() {
    setLoading(true);
    try {
      const data = await api.bank({
        search,
        class_id: classFilter,
        subject_id: subjectFilter,
        question_type: typeFilter,
        difficulty: diffFilter,
      });
      setItems(data);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, classFilter, subjectFilter, typeFilter, diffFilter]);

  function openNew() {
    setEditing(null);
    setForm({
      class_id: catalog.classes[0]?.id || '',
      subject_id: catalog.subjects.find((s) => s.class_id === catalog.classes[0]?.id)?.id || '',
      chapter_id: '',
      medium: 'English',
      question_type: 'short',
      difficulty: 'Medium',
      marks: 2,
      question_text: '',
      optionsText: '',
      answer_text: '',
      explanation: '',
      verification_status: 'verified',
    });
    setModalOpen(true);
  }

  function openEdit(q: BankQuestion) {
    setEditing(q);
    setForm({
      class_id: q.class_id || '',
      subject_id: q.subject_id || '',
      chapter_id: q.chapter_id || '',
      medium: q.medium || 'English',
      question_type: q.question_type,
      difficulty: q.difficulty,
      marks: q.marks,
      question_text: q.question_text,
      optionsText: (q.options || []).join('\n'),
      answer_text: q.answer_text || '',
      explanation: q.explanation || '',
      verification_status: q.verification_status || 'verified',
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      board_id: catalog.boards[0]?.id || null,
      class_id: form.class_id || null,
      subject_id: form.subject_id || null,
      chapter_id: form.chapter_id || null,
      medium: form.medium,
      question_type: form.question_type,
      difficulty: form.difficulty,
      marks: Number(form.marks) || 1,
      question_text: form.question_text.trim(),
      options:
        form.question_type === 'mcq'
          ? form.optionsText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      answer_text: form.answer_text.trim(),
      explanation: form.explanation.trim(),
      verification_status: form.verification_status,
    };

    try {
      if (editing) {
        await api.updateBankQuestion(editing.id, payload);
        onToast('success', 'Question updated.');
      } else {
        await api.addBankQuestion(payload);
        onToast('success', 'Question added to Question Bank.');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Remove this question from the Question Bank?')) return;
    try {
      await api.deleteBankQuestion(id);
      setItems((prev) => prev.filter((x) => x.id !== id));
      onToast('info', 'Question removed.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  return (
    <div className="space-y-5 fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Question Bank
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {items.length} reusable question{items.length === 1 ? '' : 's'} used by offline/local generation and tutor curation.
          </p>
        </div>
        <Button variant="primary" onClick={openNew}>
          <Plus className="w-4 h-4" /> Add Question
        </Button>
      </div>

      {/* Filters */}
      <div className="surface-card p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className={cn(inputCls, 'pl-8')}
            placeholder="Search text or answer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className={inputCls}
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            setSubjectFilter('');
          }}
        >
          <option value="">All Classes</option>
          {catalog.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className={inputCls}
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
        >
          <option value="">All Subjects</option>
          {catalog.subjects
            .filter((s) => !classFilter || s.class_id === classFilter)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
        <select
          className={inputCls}
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="">All Types</option>
          {catalog.questionTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <select
          className={inputCls}
          value={diffFilter}
          onChange={(e) => setDiffFilter(e.target.value)}
        >
          <option value="">All Difficulties</option>
          <option value="Easy">Easy</option>
          <option value="Medium">Medium</option>
          <option value="Hard">Hard</option>
        </select>
      </div>

      {loading ? (
        <Spinner label="Loading question bank..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="No questions match your filters"
          description="Add curated questions manually or save great questions directly from generated papers."
          action={
            <Button variant="primary" onClick={openNew}>
              <Plus className="w-4 h-4" /> Add Question
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((q) => (
            <div key={q.id} className="surface-card p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-1.5">
                    <Badge tone="accent">{q.class_code || '—'}</Badge>
                    <Badge tone="neutral">{typeMap[q.question_type] || q.question_type}</Badge>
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
                    <Badge tone="neutral">{q.marks}M</Badge>
                    {q.verification_status === 'verified' ? (
                      <Badge tone="success">
                        <CheckCircle2 className="w-3 h-3" /> Verified
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Reference</Badge>
                    )}
                    {q.subject_name && (
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {q.subject_name}
                        {q.chapter_title ? ` · ${q.chapter_title}` : ''}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--text-primary)] font-medium leading-relaxed">
                    {q.question_text}
                  </p>
                  {q.options?.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-[var(--text-secondary)]">
                      {q.options.map((opt, idx) => (
                        <span key={idx}>
                          ({String.fromCharCode(97 + idx)}) {opt}
                        </span>
                      ))}
                    </div>
                  )}
                  {q.answer_text && (
                    <div className="text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)] rounded-lg px-3 py-2 border border-[var(--border)]">
                      <span className="font-semibold text-[var(--text-primary)]">Answer: </span>
                      {q.answer_text}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openEdit(q)}
                    className="p-1.5 rounded-md hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    title="Edit"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(q.id)}
                    className="p-1.5 rounded-md hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Bank Question' : 'Add Question to Bank'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Class">
              <select
                className={inputCls}
                value={form.class_id}
                onChange={(e) => {
                  const cid = e.target.value;
                  const firstSubj = catalog.subjects.find((s) => s.class_id === cid)?.id || '';
                  setForm({ ...form, class_id: cid, subject_id: firstSubj, chapter_id: '' });
                }}
              >
                {catalog.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Subject">
              <select
                className={inputCls}
                value={form.subject_id}
                onChange={(e) => setForm({ ...form, subject_id: e.target.value, chapter_id: '' })}
              >
                {catalog.subjects
                  .filter((s) => !form.class_id || s.class_id === form.class_id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Chapter">
              <select
                className={inputCls}
                value={form.chapter_id}
                onChange={(e) => setForm({ ...form, chapter_id: e.target.value })}
              >
                <option value="">General / Unassigned</option>
                {catalog.chapters
                  .filter((ch) => ch.subject_id === form.subject_id)
                  .map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      Ch.{ch.number} — {ch.title}
                    </option>
                  ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="Type">
              <select
                className={inputCls}
                value={form.question_type}
                onChange={(e) => setForm({ ...form, question_type: e.target.value })}
              >
                {catalog.questionTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.shortLabel}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Difficulty">
              <select
                className={inputCls}
                value={form.difficulty}
                onChange={(e) =>
                  setForm({ ...form, difficulty: e.target.value as 'Easy' | 'Medium' | 'Hard' })
                }
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </Field>
            <Field label="Marks">
              <input
                type="number"
                min={0.5}
                step={0.5}
                className={inputCls}
                value={form.marks}
                onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })}
              />
            </Field>
            <Field label="Medium">
              <select
                className={inputCls}
                value={form.medium}
                onChange={(e) => setForm({ ...form, medium: e.target.value })}
              >
                <option value="English">English</option>
                <option value="Marathi">Marathi</option>
                <option value="Hindi">Hindi</option>
              </select>
            </Field>
          </div>

          <Field label="Question Text" required>
            <textarea
              rows={3}
              className={textareaCls}
              value={form.question_text}
              onChange={(e) => setForm({ ...form, question_text: e.target.value })}
              required
            />
          </Field>

          {form.question_type === 'mcq' && (
            <Field label="Options (one per line)">
              <textarea
                rows={4}
                className={textareaCls}
                placeholder={'Option A\nOption B\nOption C\nOption D'}
                value={form.optionsText}
                onChange={(e) => setForm({ ...form, optionsText: e.target.value })}
              />
            </Field>
          )}

          <Field label="Answer">
            <textarea
              rows={2}
              className={textareaCls}
              value={form.answer_text}
              onChange={(e) => setForm({ ...form, answer_text: e.target.value })}
            />
          </Field>

          <Field label="Explanation / Solution Note">
            <textarea
              rows={2}
              className={textareaCls}
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
            />
          </Field>

          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={form.verification_status === 'verified'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    verification_status: e.target.checked ? 'verified' : 'reference',
                  })
                }
                className="accent-[var(--accent)]"
              />
              Mark as Verified by Tutor
            </label>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Question
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
