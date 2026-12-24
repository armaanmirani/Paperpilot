import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FilePlus2,
  FileText,
  BookOpen,
  FolderOpen,
  KeyRound,
  Settings as SettingsIcon,
  Sun,
  Moon,
  Menu,
  X,
  GraduationCap,
} from 'lucide-react';
import { api } from './lib/api';
import type { AppSettings, Catalog, NavPage, QuestionPaper } from './types';
import { Spinner, ToastContainer, type ToastMessage } from './components/ui';
import { Dashboard } from './pages/Dashboard';
import { CreateTest } from './pages/CreateTest';
import { Papers } from './pages/Papers';
import { PaperDetail } from './pages/PaperDetail';
import { QuestionBank } from './pages/QuestionBank';
import { StudyMaterials } from './pages/StudyMaterials';
import { AnswerKeys } from './pages/AnswerKeys';
import { Settings } from './pages/Settings';
import { cn } from './lib/utils';

const NAV_ITEMS: { id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'create', label: 'Create Test', icon: FilePlus2 },
  { id: 'papers', label: 'My Question Papers', icon: FileText },
  { id: 'bank', label: 'Question Bank', icon: BookOpen },
  { id: 'materials', label: 'Study Materials', icon: FolderOpen },
  { id: 'answers', label: 'Answer Keys', icon: KeyRound },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [page, setPage] = useState<NavPage>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [bootError, setBootError] = useState('');

  const [activePaper, setActivePaper] = useState<QuestionPaper | null>(null);
  const [activeAnswerKeyId, setActiveAnswerKeyId] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const pushToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      setCatalog(await api.catalog());
    } catch (err) {
      pushToast('error', (err as Error).message);
    }
  }, [pushToast]);

  useEffect(() => {
    Promise.all([api.catalog(), api.settings()])
      .then(([cat, set]) => {
        setCatalog(cat);
        setSettings(set);
      })
      .catch((err) => setBootError(err.message));
  }, []);

  // Apply theme
  useEffect(() => {
    const pref = settings?.theme || 'system';
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = pref === 'dark' || (pref === 'system' && media.matches);
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings?.theme]);

  async function toggleQuickTheme() {
    const nextTheme = isDark ? 'light' : 'dark';
    if (settings) {
      setSettings({ ...settings, theme: nextTheme });
    }
    try {
      await api.updateSettings({ theme: nextTheme });
    } catch {
      // ignore
    }
  }

  function navigate(target: NavPage) {
    setPage(target);
    setMobileOpen(false);
    if (target !== 'papers') setActivePaper(null);
    if (target !== 'answers') setActiveAnswerKeyId(null);
  }

  async function openPaper(paperId: string) {
    try {
      const p = await api.paper(paperId);
      setActivePaper(p);
      setPage('papers');
      setMobileOpen(false);
    } catch (err) {
      pushToast('error', (err as Error).message);
    }
  }

  function openAnswerKey(akId: string) {
    setActiveAnswerKeyId(akId);
    setActivePaper(null);
    setPage('answers');
    setMobileOpen(false);
  }

  if (bootError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="surface-card p-6 max-w-md w-full space-y-2 text-center">
          <h1 className="text-base font-semibold text-[var(--text-primary)]">
            Could not connect to PaperPilot server
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">{bootError}</p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Make sure the backend server is running on port 3001 (`npm start` or `npm run dev`).
          </p>
        </div>
      </div>
    );
  }

  if (!catalog || !settings) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner label="Starting PaperPilot..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 bg-black/40 z-30 lg:hidden no-print"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-[248px] shrink-0 flex flex-col border-r border-[var(--border)] bg-[var(--bg-surface)] transition-transform duration-200',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand */}
        <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--border)]">
          <button
            onClick={() => navigate('dashboard')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-7 h-7 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center shadow-xs">
              <GraduationCap className="w-4 h-4" />
            </div>
            <div className="text-left leading-none">
              <div className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                PaperPilot
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                SSC &amp; HSC Studio
              </div>
            </div>
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                )}
              >
                <Icon
                  className={cn(
                    'w-4 h-4 shrink-0',
                    active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                  )}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Tutor Footer + Theme Toggle */}
        <div className="p-3 border-t border-[var(--border)] space-y-2">
          <div className="flex items-center justify-between px-2 py-1">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                {settings.tutor_name}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] truncate">
                {catalog.boards[0]?.code || 'MSBSHSE'} ·{' '}
                {settings.ai_provider === 'local'
                  ? 'Local Bank'
                  : settings.has_api_key
                  ? settings.ai_provider.toUpperCase()
                  : 'No AI Key'}
              </div>
            </div>
            <button
              onClick={toggleQuickTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Bar */}
        <header className="no-print lg:hidden sticky top-0 z-20 h-13 px-4 flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg-surface)]/95 backdrop-blur">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-sm font-semibold">PaperPilot</span>
          <button
            onClick={toggleQuickTheme}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {page === 'dashboard' && (
            <Dashboard
              onNavigate={navigate}
              onOpenPaper={openPaper}
              onOpenAnswerKey={openAnswerKey}
            />
          )}

          {page === 'create' && (
            <CreateTest
              catalog={catalog}
              settings={settings}
              onPaperCreated={() => {}}
              onOpenAnswerKey={openAnswerKey}
              onToast={pushToast}
            />
          )}

          {page === 'papers' && activePaper && (
            <PaperDetail
              paper={activePaper}
              questionTypes={catalog.questionTypes}
              instituteName={settings.institute_name}
              tutorName={settings.tutor_name}
              paperFooter={settings.paper_footer}
              onBack={() => setActivePaper(null)}
              onPaperUpdated={setActivePaper}
              onAnswerKeyReady={openAnswerKey}
              onToast={pushToast}
            />
          )}

          {page === 'papers' && !activePaper && (
            <Papers
              catalog={catalog}
              onCreateNew={() => navigate('create')}
              onOpenPaper={openPaper}
              onOpenAnswerKey={openAnswerKey}
              onToast={pushToast}
            />
          )}

          {page === 'bank' && <QuestionBank catalog={catalog} onToast={pushToast} />}

          {page === 'materials' && <StudyMaterials catalog={catalog} onToast={pushToast} />}

          {page === 'answers' && (
            <AnswerKeys
              selectedAnswerKeyId={activeAnswerKeyId}
              settings={settings}
              onSelectAnswerKey={setActiveAnswerKeyId}
              onToast={pushToast}
            />
          )}

          {page === 'settings' && (
            <Settings
              settings={settings}
              catalog={catalog}
              onSettingsSaved={setSettings}
              onCatalogChanged={refreshCatalog}
              onToast={pushToast}
            />
          )}
        </main>
      </div>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
