import React, { useEffect, useState } from 'react';
import {
  Plus,
  Upload,
  FileText,
  BookOpen,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Clock,
  KeyRound,
  FolderOpen,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../lib/api';
import type { DashboardData, NavPage } from '../types';
import { Badge, Button, Spinner } from '../components/ui';
import { formatDuration, formatRelativeTime, providerLabel } from '../lib/utils';

interface DashboardProps {
  onNavigate: (page: NavPage) => void;
  onOpenPaper: (paperId: string) => void;
  onOpenAnswerKey: (akId: string) => void;
}

export function Dashboard({ onNavigate, onOpenPaper, onOpenAnswerKey }: DashboardProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .dashboard()
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner label="Loading workspace..." />;
  if (error || !data) {
    return (
      <div className="surface-card p-6 text-sm text-red-600 dark:text-red-400">
        Failed to load dashboard: {error || 'Unknown error'}
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Tests Generated',
      value: data.stats.totalTestsGenerated,
      icon: Sparkles,
      hint: 'Across all classes & mediums',
    },
    {
      label: 'Question Papers Saved',
      value: data.stats.savedPapers,
      icon: FileText,
      hint: 'Ready to print or reuse',
    },
    {
      label: 'Question Bank Items',
      value: data.stats.questionBankCount,
      icon: BookOpen,
      hint: 'Verified & reference questions',
    },
    {
      label: 'Answer Keys Ready',
      value: data.stats.answerKeysCount,
      icon: KeyRound,
      hint: `${data.stats.materialsCount} study materials uploaded`,
    },
  ];

  const chartData = data.subjectStats.map((s) => ({
    name: `${s.class_code} ${s.name.length > 16 ? s.name.slice(0, 15) + '…' : s.name}`,
    fullName: `${s.class_code} — ${s.name}`,
    tests: s.paper_count,
    marks: s.total_marks,
  }));

  return (
    <div className="space-y-6 fade-in">
      {/* Welcome header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge tone={data.aiConfigured ? 'success' : 'warning'}>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  data.aiConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {data.aiConfigured
                ? `${providerLabel(data.aiProvider)} Ready`
                : 'Local Bank Mode — Add AI Key in Settings'}
            </Badge>
            {data.stats.reviewPendingCount > 0 && (
              <Badge tone="warning">
                <AlertTriangle className="w-3 h-3" />
                {data.stats.reviewPendingCount} item{data.stats.reviewPendingCount > 1 ? 's' : ''} flagged for review
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Welcome back, {data.tutorName}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            {data.instituteName} · Maharashtra State Board (SSC &amp; HSC) test workspace
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button variant="secondary" onClick={() => onNavigate('materials')}>
            <Upload className="w-4 h-4" />
            Upload Study Material
          </Button>
          <Button variant="primary" onClick={() => onNavigate('create')}>
            <Plus className="w-4 h-4" />
            Create New Test
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="surface-card p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {card.label}
                </span>
                <div className="w-7 h-7 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] flex items-center justify-center text-[var(--text-secondary)]">
                  <Icon className="w-3.5 h-3.5" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-semibold font-mono text-[var(--text-primary)]">
                  {card.value}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{card.hint}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Grid: Recently Generated Tests + Subject Stats Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 surface-card flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Recently Generated Tests
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Click any test to edit, print, or generate its answer key
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('papers')}>
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {data.recentPapers.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              No question papers yet. Create your first test to get started.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg-subtle)]/60">
                    <th className="py-2.5 px-5 text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                      Test Title
                    </th>
                    <th className="py-2.5 px-3 text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                      Class / Subject
                    </th>
                    <th className="py-2.5 px-3 text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                      Marks
                    </th>
                    <th className="py-2.5 px-3 text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                      Answer Key
                    </th>
                    <th className="py-2.5 px-5 text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider text-right">
                      Updated
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.recentPapers.map((paper) => (
                    <tr
                      key={paper.id}
                      onClick={() => onOpenPaper(paper.id)}
                      className="hover:bg-[var(--bg-subtle)]/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[var(--text-primary)] line-clamp-1">
                            {paper.title}
                          </span>
                          {paper.is_sample && <Badge tone="neutral">Sample</Badge>}
                          {paper.review_count > 0 && (
                            <Badge tone="warning">{paper.review_count} review</Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5 flex items-center gap-2">
                          <span>{paper.medium}</span>
                          <span>·</span>
                          <span>{paper.difficulty}</span>
                          <span>·</span>
                          <span>{formatDuration(paper.duration_minutes)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <Badge tone="accent">{paper.class_code || '—'}</Badge>
                          <span className="text-xs text-[var(--text-secondary)] truncate max-w-[140px]">
                            {paper.subject_name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[var(--text-primary)]">
                        {paper.actual_marks || paper.total_marks}
                      </td>
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        {paper.has_answer_key && paper.answer_key_id ? (
                          <button
                            onClick={() => onOpenAnswerKey(paper.answer_key_id!)}
                            className="cursor-pointer"
                          >
                            <Badge tone="success">
                              <CheckCircle2 className="w-3 h-3" /> Ready
                            </Badge>
                          </button>
                        ) : (
                          <Badge tone="neutral">Not generated</Badge>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {formatRelativeTime(paper.updated_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Subject-wise Test Statistics */}
        <div className="surface-card flex flex-col">
          <div className="px-5 py-3.5 border-b border-[var(--border)]">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Subject-wise Test Statistics
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Number of tests generated per subject
            </p>
          </div>
          <div className="p-4 flex-1 min-h-[240px]">
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                Generate tests to see subject statistics.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                    }}
                    formatter={(val: number, name: string) => [
                      val,
                      name === 'tests' ? 'Tests' : 'Marks',
                    ]}
                  />
                  <Bar
                    dataKey="tests"
                    fill="var(--accent)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={38}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Quick Setup Tip + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 surface-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Activity</h2>
            <Clock className="w-4 h-4 text-[var(--text-muted)]" />
          </div>
          {data.recentActivity.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No recent activity yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {data.recentActivity.slice(0, 6).map((act) => (
                <li
                  key={act.id}
                  className="py-2.5 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                    <span className="text-[var(--text-primary)] truncate">{act.summary}</span>
                  </div>
                  <span className="text-[var(--text-muted)] whitespace-nowrap shrink-0">
                    {formatRelativeTime(act.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="surface-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <FolderOpen className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Ground papers in real textbooks
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Upload Balbharati chapter PDFs, notes, or official board question-paper blueprints
              in Study Materials. PaperPilot grounds AI generation in your verified material and
              flags uncertain items for tutor review.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => onNavigate('materials')}
            >
              Manage Materials
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="flex-1"
              onClick={() => onNavigate('settings')}
            >
              AI Settings
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
