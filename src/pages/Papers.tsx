import React, { useEffect, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Copy,
  Trash2,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Catalog, QuestionPaper } from '../types';
import { Badge, Button, EmptyState, Spinner, inputCls } from '../components/ui';
import { cn, formatDate, formatDuration, providerLabel } from '../lib/utils';

interface PapersProps {
  catalog: Catalog;
  onCreateNew: () => void;
  onOpenPaper: (paperId: string) => void;
  onOpenAnswerKey: (akId: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function Papers({
  catalog,
  onCreateNew,
  onOpenPaper,
  onOpenAnswerKey,
  onToast,
}: PapersProps) {
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [diffFilter, setDiffFilter] = useState('');
  const [genKeyId, setGenKeyId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const list = await api.papers({
        search,
        class_id: classFilter,
        subject_id: subjectFilter,
        difficulty: diffFilter,
      });
      setPapers(list);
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
  }, [search, classFilter, subjectFilter, diffFilter]);

  async function handleDuplicate(id: string) {
    try {
      const copy = await api.duplicatePaper(id);
      setPapers((prev) => [copy, ...prev]);
      onToast('success', 'Paper duplicated.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function handleDelete(p: QuestionPaper) {
    if (!confirm(`Delete "${p.title}" and its linked answer key?`)) return;
    try {
      await api.deletePaper(p.id);
      setPapers((prev) => prev.filter((x) => x.id !== p.id));
      onToast('info', 'Question paper deleted.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function handleQuickAnswerKey(paperId: string) {
    setGenKeyId(paperId);
    try {
      const ak = await api.generateAnswerKey(paperId);
      onToast('success', 'Answer key generated!');
      onOpenAnswerKey(ak.id);
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setGenKeyId(null);
    }
  }

  return (
    <div className="space-y-5 fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            My Question Papers
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            {papers.length} saved paper{papers.length === 1 ? '' : 's'} — edit, print, duplicate, or generate answer keys.
          </p>
        </div>
        <Button variant="primary" onClick={onCreateNew}>
          <Plus className="w-4 h-4" /> Create New Test
        </Button>
      </div>

      {/* Filters */}
      <div className="surface-card p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className={cn(inputCls, 'pl-8')}
            placeholder="Search paper title..."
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
          value={diffFilter}
          onChange={(e) => setDiffFilter(e.target.value)}
        >
          <option value="">All Difficulties</option>
          <option value="Easy">Easy</option>
          <option value="Medium">Medium</option>
          <option value="Hard">Hard</option>
          <option value="Mixed">Mixed</option>
        </select>
      </div>

      {loading ? (
        <Spinner label="Loading question papers..." />
      ) : papers.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No matching question papers"
          description="Create your first test using the 4-step AI Question Paper Generator."
          action={
            <Button variant="primary" onClick={onCreateNew}>
              <Plus className="w-4 h-4" /> Create New Test
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {papers.map((p) => (
            <div
              key={p.id}
              onClick={() => onOpenPaper(p.id)}
              className="surface-card p-4 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge tone="accent">{p.class_code || '—'}</Badge>
                    <Badge tone="neutral">{p.medium}</Badge>
                    {p.is_sample && <Badge tone="neutral">Sample</Badge>}
                  </div>
                  <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                    {p.actual_marks || p.total_marks}M
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] line-clamp-2">
                    {p.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {p.subject_name} · {p.question_count} questions · {formatDuration(p.duration_minutes)}
                  </p>
                </div>

                <div className="flex items-center flex-wrap gap-1.5">
                  <Badge tone="neutral">{p.difficulty}</Badge>
                  <Badge tone={p.provider_used === 'local' ? 'warning' : 'success'}>
                    {providerLabel(p.provider_used)}
                  </Badge>
                  {p.review_count > 0 && (
                    <Badge tone="warning">
                      <AlertTriangle className="w-3 h-3" /> {p.review_count} review
                    </Badge>
                  )}
                </div>
              </div>

              <div
                className="flex items-center justify-between pt-3 border-t border-[var(--border)] gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-[11px] text-[var(--text-muted)]">
                  {formatDate(p.updated_at)}
                </span>
                <div className="flex items-center gap-1">
                  {p.has_answer_key && p.answer_key_id ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onOpenAnswerKey(p.answer_key_id!)}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Key
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      loading={genKeyId === p.id}
                      onClick={() => handleQuickAnswerKey(p.id)}
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Gen Key
                    </Button>
                  )}
                  <button
                    title="Duplicate paper"
                    onClick={() => handleDuplicate(p.id)}
                    className="p-1.5 rounded-md hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    title="Delete paper"
                    onClick={() => handleDelete(p)}
                    className="p-1.5 rounded-md hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
