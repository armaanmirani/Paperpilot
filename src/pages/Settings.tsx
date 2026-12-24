import React, { useState } from 'react';
import {
  Save,
  Sparkles,
  Sun,
  Moon,
  Monitor,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Layers,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AppSettings, Catalog } from '../types';
import { Badge, Button, Field, inputCls } from '../components/ui';
import { cn } from '../lib/utils';

interface SettingsProps {
  settings: AppSettings;
  catalog: Catalog;
  onSettingsSaved: (s: AppSettings) => void;
  onCatalogChanged: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function Settings({
  settings,
  catalog,
  onSettingsSaved,
  onCatalogChanged,
  onToast,
}: SettingsProps) {
  const [form, setForm] = useState<AppSettings>({ ...settings });
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // Academic extensibility forms
  const [newBoardName, setNewBoardName] = useState('');
  const [newClassName, setNewClassName] = useState('');
  const [newClassBoard, setNewClassBoard] = useState(catalog.boards[0]?.id || '');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectClass, setNewSubjectClass] = useState(catalog.classes[0]?.id || '');
  const [newSubjectMediums, setNewSubjectMediums] = useState<string[]>(['English']);
  const [newChapterSubject, setNewChapterSubject] = useState(catalog.subjects[0]?.id || '');
  const [newChapterTitle, setNewChapterTitle] = useState('');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateSettings(form);
      setForm(updated);
      onSettingsSaved(updated);
      onToast('success', 'Settings saved.');
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleTestAi() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testAi(form);
      setTestResult(res);
      onToast(res.ok ? 'success' : 'error', res.message);
    } catch (err) {
      const msg = (err as Error).message;
      setTestResult({ ok: false, message: msg });
      onToast('error', msg);
    } finally {
      setTesting(false);
    }
  }

  async function addBoard() {
    if (!newBoardName.trim()) return;
    try {
      await api.addBoard({ name: newBoardName.trim() });
      setNewBoardName('');
      onCatalogChanged();
      onToast('success', 'New board added.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function addClass() {
    if (!newClassName.trim() || !newClassBoard) return;
    try {
      await api.addClass({ board_id: newClassBoard, name: newClassName.trim() });
      setNewClassName('');
      onCatalogChanged();
      onToast('success', 'New class added.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function addSubject() {
    if (!newSubjectName.trim() || !newSubjectClass) return;
    try {
      await api.addSubject({
        class_id: newSubjectClass,
        name: newSubjectName.trim(),
        supported_mediums: newSubjectMediums.length ? newSubjectMediums : ['English'],
      });
      setNewSubjectName('');
      onCatalogChanged();
      onToast('success', 'New subject added.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  async function addChapter() {
    if (!newChapterTitle.trim() || !newChapterSubject) return;
    try {
      await api.addChapter({
        subject_id: newChapterSubject,
        title: newChapterTitle.trim(),
        verification_status: 'custom',
      });
      setNewChapterTitle('');
      onCatalogChanged();
      onToast('success', 'New chapter added.');
    } catch (err) {
      onToast('error', (err as Error).message);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl fade-in">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Configure your tutor profile, AI provider, theme, and extensible syllabus structure.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* Tutor & Print Header Profile */}
        <div className="surface-card p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Tutor &amp; Institute Profile
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Tutor Name">
              <input
                className={inputCls}
                value={form.tutor_name}
                onChange={(e) => setForm({ ...form, tutor_name: e.target.value })}
              />
            </Field>
            <Field label="Institute / Classes Name">
              <input
                className={inputCls}
                value={form.institute_name}
                onChange={(e) => setForm({ ...form, institute_name: e.target.value })}
              />
            </Field>
            <Field label="Default Medium">
              <select
                className={inputCls}
                value={form.default_medium}
                onChange={(e) => setForm({ ...form, default_medium: e.target.value })}
              >
                <option value="English">English</option>
                <option value="Marathi">Marathi</option>
                <option value="Hindi">Hindi</option>
              </select>
            </Field>
            <Field label="Printed Paper Footer Note">
              <input
                className={inputCls}
                value={form.paper_footer}
                onChange={(e) => setForm({ ...form, paper_footer: e.target.value })}
              />
            </Field>
          </div>
        </div>

        {/* AI Integration */}
        <div className="surface-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" /> AI Provider Configuration
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                API keys are saved locally in your PaperPilot SQLite database and never exposed in full.
              </p>
            </div>
            <Badge tone={form.has_api_key ? 'success' : 'warning'}>
              {form.ai_provider === 'local'
                ? 'Local Bank Mode'
                : form.has_api_key
                ? 'API Key Saved'
                : 'No Key Configured'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                { id: 'gemini', name: 'Google Gemini', desc: 'Fast, structured JSON, great Marathi/Hindi' },
                { id: 'openai', name: 'OpenAI-Compatible', desc: 'OpenAI, Groq, OpenRouter, or local Ollama' },
                { id: 'local', name: 'Local Bank Only', desc: 'Offline mode using your Question Bank' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    ai_provider: opt.id,
                    ai_model:
                      opt.id === 'gemini'
                        ? 'gemini-3.5-flash-lite'
                        : opt.id === 'openai'
                        ? 'gpt-4o-mini'
                        : 'local-question-bank',
                  })
                }
                className={cn(
                  'p-3 rounded-xl border text-left transition-colors cursor-pointer',
                  form.ai_provider === opt.id
                    ? 'bg-[var(--accent-soft)] border-indigo-500/40'
                    : 'border-[var(--border)] hover:bg-[var(--bg-subtle)]'
                )}
              >
                <div className="text-xs font-semibold text-[var(--text-primary)]">{opt.name}</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>

          {form.ai_provider !== 'local' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Model Name" hint={form.ai_provider === 'gemini' ? 'e.g. gemini-3.5-flash-lite' : 'e.g. gpt-4o-mini'}>
                <input
                  className={cn(inputCls, 'font-mono text-xs')}
                  value={form.ai_model}
                  onChange={(e) => setForm({ ...form, ai_model: e.target.value })}
                />
              </Field>
              <Field label="API Key" hint="Stored server-side only">
                <input
                  type="password"
                  className={cn(inputCls, 'font-mono text-xs')}
                  placeholder={form.ai_provider === 'gemini' ? 'AIza...' : 'sk-...'}
                  value={form.ai_api_key}
                  onChange={(e) => setForm({ ...form, ai_api_key: e.target.value })}
                />
              </Field>
              {form.ai_provider === 'openai' && (
                <div className="sm:col-span-2">
                  <Field
                    label="Base URL"
                    hint="e.g. https://api.openai.com/v1 or http://localhost:11434/v1"
                  >
                    <input
                      className={cn(inputCls, 'font-mono text-xs')}
                      value={form.ai_base_url}
                      onChange={(e) => setForm({ ...form, ai_base_url: e.target.value })}
                    />
                  </Field>
                </div>
              )}
            </div>
          )}

          {testResult && (
            <div
              className={cn(
                'px-3.5 py-2.5 rounded-lg text-xs flex items-center gap-2 border',
                testResult.ok
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20'
              )}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button type="button" variant="outline" loading={testing} onClick={handleTestAi}>
              Test AI Connection
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              <Save className="w-4 h-4" /> Save Settings
            </Button>
          </div>
        </div>

        {/* Appearance */}
        <div className="surface-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Appearance</h2>
          <div className="flex gap-2.5 flex-wrap">
            {(
              [
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    const next = { ...form, theme: t.id };
                    setForm(next);
                    onSettingsSaved(next);
                    api.updateSettings({ theme: t.id }).catch(() => {});
                  }}
                  className={cn(
                    'h-9 px-4 rounded-lg border text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors',
                    form.theme === t.id
                      ? 'bg-[var(--accent-soft)] border-indigo-500/40 text-[var(--accent-ink)]'
                      : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </form>

      {/* Extensible Academic Structure Manager */}
      <div className="surface-card p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--accent)]" /> Boards, Classes, Subjects &amp; Chapters
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Expand PaperPilot anytime — add CBSE/ICSE, Class 9/11, new electives, or custom chapters.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Add Board */}
          <div className="subtle-panel p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-primary)]">Add Board</div>
            <div className="flex gap-2">
              <input
                className={inputCls}
                placeholder="e.g., CBSE"
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
              />
              <Button variant="secondary" onClick={addBoard}>
                <Plus className="w-4 h-4" />
              </Button>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Current: {catalog.boards.map((b) => b.code).join(', ')}
            </div>
          </div>

          {/* Add Class */}
          <div className="subtle-panel p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-primary)]">Add Class</div>
            <select
              className={inputCls}
              value={newClassBoard}
              onChange={(e) => setNewClassBoard(e.target.value)}
            >
              {catalog.boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                className={inputCls}
                placeholder="e.g., Class 9"
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
              />
              <Button variant="secondary" onClick={addClass}>
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Add Subject */}
          <div className="subtle-panel p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-primary)]">Add Subject</div>
            <select
              className={inputCls}
              value={newSubjectClass}
              onChange={(e) => setNewSubjectClass(e.target.value)}
            >
              {catalog.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              className={inputCls}
              placeholder="e.g., Computer Science"
              value={newSubjectName}
              onChange={(e) => setNewSubjectName(e.target.value)}
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-2 text-[11px] text-[var(--text-secondary)]">
                {['English', 'Marathi', 'Hindi'].map((m) => (
                  <label key={m} className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSubjectMediums.includes(m)}
                      onChange={(e) =>
                        setNewSubjectMediums((prev) =>
                          e.target.checked ? [...prev, m] : prev.filter((x) => x !== m)
                        )
                      }
                      className="accent-[var(--accent)]"
                    />
                    {m}
                  </label>
                ))}
              </div>
              <Button variant="secondary" size="sm" onClick={addSubject}>
                <Plus className="w-3.5 h-3.5" /> Add
              </Button>
            </div>
          </div>

          {/* Add Chapter */}
          <div className="subtle-panel p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-primary)]">Add Chapter</div>
            <select
              className={inputCls}
              value={newChapterSubject}
              onChange={(e) => setNewChapterSubject(e.target.value)}
            >
              {catalog.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                className={inputCls}
                placeholder="Chapter title..."
                value={newChapterTitle}
                onChange={(e) => setNewChapterTitle(e.target.value)}
              />
              <Button variant="secondary" onClick={addChapter}>
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
