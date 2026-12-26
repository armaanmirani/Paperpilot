import type {
  AppSettings,
  AnswerKeyDetail,
  AnswerKeySummary,
  BankQuestion,
  Catalog,
  DashboardData,
  PaperQuestion,
  QuestionPaper,
  StudyMaterial,
} from '../types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers:
      options?.body instanceof FormData
        ? undefined
        : { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });

  if (res.status === 401) window.location.reload(); // session expired
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.error) message = err.error;
      else if (err?.message) message = err.message;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  dashboard: () => request<DashboardData>('/api/dashboard'),
  catalog: () => request<Catalog>('/api/catalog'),

  // Academic extensibility
  addBoard: (data: { name: string; code?: string; description?: string }) =>
    request('/api/boards', { method: 'POST', body: JSON.stringify(data) }),
  addClass: (data: { board_id: string; name: string; code?: string }) =>
    request('/api/classes', { method: 'POST', body: JSON.stringify(data) }),
  addSubject: (data: {
    class_id: string;
    name: string;
    code?: string;
    supported_mediums: string[];
  }) => request('/api/subjects', { method: 'POST', body: JSON.stringify(data) }),
  addChapter: (data: {
    subject_id: string;
    number?: number;
    title: string;
    notes?: string;
    verification_status?: string;
  }) => request('/api/chapters', { method: 'POST', body: JSON.stringify(data) }),
  updateChapter: (id: string, data: Record<string, unknown>) =>
    request(`/api/chapters/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteChapter: (id: string) => request(`/api/chapters/${id}`, { method: 'DELETE' }),

  // Study materials
  materials: (params?: { subject_id?: string; class_id?: string; chapter_id?: string }) => {
    const q = new URLSearchParams();
    if (params?.subject_id) q.set('subject_id', params.subject_id);
    if (params?.class_id) q.set('class_id', params.class_id);
    if (params?.chapter_id) q.set('chapter_id', params.chapter_id);
    return request<StudyMaterial[]>(`/api/materials${q.toString() ? `?${q}` : ''}`);
  },
  uploadMaterial: (formData: FormData) =>
    request<{ material: StudyMaterial; warning: string }>('/api/materials/upload', {
      method: 'POST',
      body: formData,
    }),
  updateMaterial: (id: string, data: Record<string, unknown>) =>
    request<StudyMaterial>(`/api/materials/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteMaterial: (id: string) => request(`/api/materials/${id}`, { method: 'DELETE' }),

  // Question Bank
  bank: (params?: Record<string, string>) => {
    const q = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v) q.set(k, v);
    });
    return request<BankQuestion[]>(`/api/bank${q.toString() ? `?${q}` : ''}`);
  },
  addBankQuestion: (data: Record<string, unknown>) =>
    request<BankQuestion>('/api/bank', { method: 'POST', body: JSON.stringify(data) }),
  updateBankQuestion: (id: string, data: Record<string, unknown>) =>
    request<BankQuestion>(`/api/bank/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteBankQuestion: (id: string) => request(`/api/bank/${id}`, { method: 'DELETE' }),

  // Question Papers
  papers: (params?: Record<string, string>) => {
    const q = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v) q.set(k, v);
    });
    return request<QuestionPaper[]>(`/api/papers${q.toString() ? `?${q}` : ''}`);
  },
  paper: (id: string) => request<QuestionPaper>(`/api/papers/${id}`),
  updatePaper: (id: string, data: Record<string, unknown>) =>
    request<QuestionPaper>(`/api/papers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  duplicatePaper: (id: string) =>
    request<QuestionPaper>(`/api/papers/${id}/duplicate`, { method: 'POST' }),
  deletePaper: (id: string) => request(`/api/papers/${id}`, { method: 'DELETE' }),

  updatePaperQuestion: (paperId: string, qId: string, data: Record<string, unknown>) =>
    request<QuestionPaper>(`/api/papers/${paperId}/questions/${qId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  addPaperQuestion: (paperId: string, data: Record<string, unknown>) =>
    request<QuestionPaper>(`/api/papers/${paperId}/questions`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deletePaperQuestion: (paperId: string, qId: string) =>
    request<QuestionPaper>(`/api/papers/${paperId}/questions/${qId}`, { method: 'DELETE' }),
  saveQuestionToBank: (paperId: string, qId: string) =>
    request<{ ok: boolean; id: string }>(`/api/papers/${paperId}/questions/${qId}/save-to-bank`, {
      method: 'POST',
    }),

  // Generation
  generatePaper: (payload: Record<string, unknown>) =>
    request<QuestionPaper>('/api/generate/paper', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  regenerateQuestion: (paperId: string, questionId: string) =>
    request<{ providerUsed: string; question: PaperQuestion }>('/api/generate/question', {
      method: 'POST',
      body: JSON.stringify({ paperId, questionId }),
    }),
  generateAnswerKey: (paperId: string) =>
    request<AnswerKeyDetail>('/api/generate/answer-key', {
      method: 'POST',
      body: JSON.stringify({ paperId }),
    }),

  // Answer Keys
  answerKeys: () => request<AnswerKeySummary[]>('/api/answer-keys'),
  answerKey: (id: string) => request<AnswerKeyDetail>(`/api/answer-keys/${id}`),
  updateAnswerKeyItem: (akId: string, itemId: string, data: Record<string, unknown>) =>
    request<AnswerKeyDetail>(`/api/answer-keys/${akId}/items/${itemId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteAnswerKey: (id: string) => request(`/api/answer-keys/${id}`, { method: 'DELETE' }),

  // Settings
  settings: () => request<AppSettings>('/api/settings'),
  updateSettings: (data: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(data) }),
  testAi: (data?: Partial<AppSettings>) =>
    request<{ ok: boolean; message: string }>('/api/settings/test-ai', {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),
};
