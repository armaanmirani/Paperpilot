import React, { useEffect, useRef, useState } from 'react';
import {
  FolderOpen,
  Upload,
  FileText,
  Trash2,
  Eye,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Catalog, StudyMaterial } from '../types';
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
import { formatDate, formatFileSize } from '../lib/utils';

interface StudyMaterialsProps {
  catalog: Catalog;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function StudyMaterials({ catalog, onToast }: StudyMaterialsProps) {
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [preview, setPreview] = useState<StudyMaterial | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState({
    title: '',
    class_id: catalog.classes[0]?.id || '',
    subject_id: catalog.subjects.find((s) => s.class_id === catalog.classes[0]?.id)?.id || '',
    chapter_id: '',
    material_type: 'chapter_pdf',
    verification_status: 'verified',
    pasted_text: '',
  });
  const [file, setFile] = useState<File | null>(null);

  async function load() {
    setLoading(true);
    try {
      setMaterials(await api.materials());
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file && !form.pasted_text.trim()) {
      onToast('error', 'Choose a PDF/TXT/MD file or paste reference text.');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      if (file) fd.append('file', file);
      fd.append('title', form.title || file?.name.replace(/\.[^.]+$/, '') || 'Study Notes');
      fd.append('board_id', catalog.boards[0]?.id || '');
      fd.append('class_id', form.class_id);
      fd.append('subject_id', form.subject_id);
      if (form.chapter_id) fd.append('chapter_id', form.chapter_id);
      fd.append('material_type', form.material_type);
      fd.append('verification_status', form.verification_status);
      if (form.pasted_text.trim()) fd.append('pasted_text', form.pasted_text.trim());

      const { material, warning } = await api.uploadMaterial(fd);
      setMaterials((prev) => [material, ...prev]);
      setUploadOpen(false);
      setFile(null);
      setForm({ ...form, title: '', pasted_text: '' });
      onToast(
        warning ? 'info' : 'success',
        warning ? `Uploaded with note: ${warning}` : `"${material.title}" uploaded & extracted.`
      );
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleVerified(m: StudyMaterial) {
    const next = m.verification_status === 'verified' ? 'uploaded' : 'verified';
    try {
      const updated = await api.updateMaterial(m.id, { verification_status: next });
      setMaterials((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...updated } : x)));
      onToast('success', next === 'verified' ? 'Marked as verified reference.' : 'Marked as unverified.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function handleDelete(m: StudyMaterial) {
    if (!confirm(`Delete "${m.title}"?`)) return;
    try {
      await api.deleteMaterial(m.id);
      setMaterials((prev) => prev.filter((x) => x.id !== m.id));
      onToast('info', 'Study material deleted.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  return (
    <div className="space-y-5 fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Study Materials
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Upload chapter PDFs, Balbharati notes, or verified board blueprints to ground AI question papers.
          </p>
        </div>
        <Button variant="primary" onClick={() => setUploadOpen(true)}>
          <Plus className="w-4 h-4" /> Upload Material
        </Button>
      </div>

      {loading ? (
        <Spinner label="Loading materials..." />
      ) : materials.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="w-5 h-5" />}
          title="No study materials uploaded yet"
          description="Upload PDF, TXT, or Markdown notes — or paste textbook excerpts and verified board blueprints so PaperPilot never guesses."
          action={
            <Button variant="primary" onClick={() => setUploadOpen(true)}>
              <Upload className="w-4 h-4" /> Upload First Material
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {materials.map((m) => (
            <div key={m.id} className="surface-card p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {m.class_code && <Badge tone="accent">{m.class_code}</Badge>}
                    <Badge tone={m.verification_status === 'verified' ? 'success' : 'neutral'}>
                      {m.verification_status === 'verified' ? 'Verified' : 'Uploaded'}
                    </Badge>
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] line-clamp-2">
                    {m.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {m.subject_name || 'General'}
                    {m.chapter_title ? ` · ${m.chapter_title}` : ''}
                  </p>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {m.file_name} · {formatFileSize(m.file_size)} ·{' '}
                  {m.extracted_text ? `${m.extracted_text.length.toLocaleString()} chars extracted` : 'No text extracted'}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                <span className="text-[11px] text-[var(--text-muted)]">
                  {formatDate(m.created_at)}
                </span>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setPreview(m)}>
                    <Eye className="w-3.5 h-3.5" /> View
                  </Button>
                  <button
                    title="Toggle verified status"
                    onClick={() => toggleVerified(m)}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      m.verification_status === 'verified'
                        ? 'text-emerald-600 bg-emerald-500/10'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    title="Delete"
                    onClick={() => handleDelete(m)}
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

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Study Material"
        subtitle="Supported: PDF (selectable text), TXT, MD — or paste reference text directly."
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <Field label="Title" required>
            <input
              className={inputCls}
              placeholder="e.g., SSC Science I Ch.1 Gravitation Notes"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Class">
              <select
                className={inputCls}
                value={form.class_id}
                onChange={(e) => {
                  const cid = e.target.value;
                  const first = catalog.subjects.find((s) => s.class_id === cid)?.id || '';
                  setForm({ ...form, class_id: cid, subject_id: first, chapter_id: '' });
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
                  .filter((s) => s.class_id === form.class_id)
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
                <option value="">All / General</option>
                {catalog.chapters
                  .filter((c) => c.subject_id === form.subject_id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      Ch.{c.number} — {c.title}
                    </option>
                  ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Material Type">
              <select
                className={inputCls}
                value={form.material_type}
                onChange={(e) => setForm({ ...form, material_type: e.target.value })}
              >
                <option value="chapter_pdf">Chapter PDF / Textbook</option>
                <option value="notes">Tutor Notes</option>
                <option value="blueprint">Official Board Blueprint</option>
                <option value="past_paper">Previous Year Paper</option>
              </select>
            </Field>
            <Field label="Trust Status">
              <select
                className={inputCls}
                value={form.verification_status}
                onChange={(e) => setForm({ ...form, verification_status: e.target.value })}
              >
                <option value="verified">Verified Reference Material</option>
                <option value="uploaded">Unverified Draft / Upload</option>
              </select>
            </Field>
          </div>

          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.md"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full border-2 border-dashed border-[var(--border-strong)] rounded-xl p-5 text-center hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/30 transition-colors cursor-pointer"
            >
              <Upload className="w-5 h-5 mx-auto text-[var(--accent)] mb-1" />
              <div className="text-xs font-medium text-[var(--text-primary)]">
                {file ? `${file.name} (${formatFileSize(file.size)})` : 'Click to select PDF, TXT, or MD file'}
              </div>
            </button>
          </div>

          <Field label="Or paste text / notes / blueprint excerpt">
            <textarea
              rows={4}
              className={textareaCls}
              placeholder="Paste key formulas, definitions, textbook text, or official paper format notes..."
              value={form.pasted_text}
              onChange={(e) => setForm({ ...form, pasted_text: e.target.value })}
            />
          </Field>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Material
            </Button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.title || 'Preview'}
        subtitle={preview ? `${preview.file_name} · ${formatFileSize(preview.file_size)}` : ''}
        maxWidth="max-w-3xl"
      >
        {preview && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge tone={preview.verification_status === 'verified' ? 'success' : 'neutral'}>
                {preview.verification_status}
              </Badge>
              <Badge tone="neutral">{preview.material_type.replace('_', ' ')}</Badge>
            </div>
            <pre className="whitespace-pre-wrap text-xs font-sans leading-relaxed text-[var(--text-secondary)] bg-[var(--bg-subtle)] border border-[var(--border)] rounded-xl p-4 max-h-[55vh] overflow-y-auto">
              {preview.extracted_text || 'No extracted text available for this file.'}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
}
