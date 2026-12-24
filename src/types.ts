export type NavPage =
  | 'dashboard'
  | 'create'
  | 'papers'
  | 'bank'
  | 'materials'
  | 'answers'
  | 'settings';

export interface QuestionTypeMeta {
  id: string;
  label: string;
  shortLabel: string;
  defaultMarks: number;
  sectionHint: string;
  hasOptions: boolean;
  category: 'objective' | 'subjective' | 'analytical';
}

export interface Board {
  id: string;
  name: string;
  code: string;
  description: string;
  is_custom: number;
}

export interface AcademicClass {
  id: string;
  board_id: string;
  name: string;
  code: string;
  sort_order: number;
  is_custom: number;
}

export interface Subject {
  id: string;
  class_id: string;
  name: string;
  code: string;
  supported_mediums: string[];
  sort_order: number;
  is_custom: number;
}

export interface Chapter {
  id: string;
  subject_id: string;
  number: number;
  title: string;
  unit_name: string;
  verification_status: 'reference' | 'verified' | 'custom';
  notes: string;
  material_count?: number;
  bank_count?: number;
}

export interface Catalog {
  boards: Board[];
  classes: AcademicClass[];
  subjects: Subject[];
  chapters: Chapter[];
  questionTypes: QuestionTypeMeta[];
}

export interface StudyMaterial {
  id: string;
  board_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  chapter_id: string | null;
  title: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  extracted_text: string;
  material_type: string;
  verification_status: string;
  created_at: string;
  class_code?: string;
  subject_name?: string;
  chapter_title?: string;
}

export interface MatchPair {
  left: string;
  right: string;
}

export interface MarkingStep {
  step: string;
  marks: number;
}

export interface PaperQuestion {
  id: string;
  paper_id: string;
  order_index: number;
  section_label: string;
  question_type: string;
  chapter_id: string | null;
  chapter_title: string;
  marks: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  question_text: string;
  options: string[];
  match_pairs: MatchPair[];
  diagram_prompt: string;
  case_passage: string;
  needs_review: boolean;
  review_note: string;
  source: string;
}

export interface QuestionPaper {
  id: string;
  title: string;
  board_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  medium: string;
  chapter_ids: string[];
  material_ids: string[];
  total_marks: number;
  duration_minutes: number;
  difficulty: string;
  instructions: string[];
  config_json: Record<string, unknown>;
  provider_used: string;
  model_used: string;
  is_sample: boolean;
  follow_board_pattern: boolean;
  pattern_note: string;
  status: string;
  created_at: string;
  updated_at: string;
  board_name: string;
  class_name: string;
  class_code: string;
  subject_name: string;
  question_count: number;
  actual_marks: number;
  review_count: number;
  answer_key_id: string | null;
  has_answer_key: boolean;
  questions?: PaperQuestion[];
}

export interface AnswerKeyItem {
  id: string;
  answer_key_id: string;
  question_id: string;
  order_index: number;
  correct_answer: string;
  explanation: string;
  numerical_steps: string[];
  key_points: string[];
  marking_scheme: MarkingStep[];
  total_marks: number;
  needs_review: boolean;
  review_note: string;
  question_text: string;
  question_type: string;
  question_marks: number;
  section_label: string;
  chapter_title: string;
  difficulty: string;
  options: string[];
  match_pairs: MatchPair[];
  case_passage: string;
  diagram_prompt: string;
}

export interface AnswerKeySummary {
  id: string;
  paper_id: string;
  title: string;
  general_notes: string;
  provider_used: string;
  model_used: string;
  created_at: string;
  updated_at: string;
  paper_title: string;
  subject_name: string;
  class_code: string;
  total_marks: number;
  medium: string;
  item_count: number;
  review_count: number;
}

export interface AnswerKeyDetail {
  id: string;
  paper_id: string;
  title: string;
  general_notes: string;
  provider_used: string;
  model_used: string;
  created_at: string;
  updated_at: string;
  paper: QuestionPaper | null;
  items: AnswerKeyItem[];
}

export interface BankQuestion {
  id: string;
  board_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  chapter_id: string | null;
  medium: string;
  question_type: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  marks: number;
  question_text: string;
  options: string[];
  match_pairs: MatchPair[];
  diagram_prompt: string;
  case_passage: string;
  answer_text: string;
  explanation: string;
  numerical_steps: string[];
  key_points: string[];
  marking_scheme: MarkingStep[];
  verification_status: string;
  tags: string[];
  class_code?: string;
  subject_name?: string;
  chapter_title?: string;
  created_at: string;
  updated_at: string;
}

export interface ActivityItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  created_at: string;
}

export interface DashboardData {
  tutorName: string;
  instituteName: string;
  aiProvider: string;
  aiConfigured: boolean;
  stats: {
    totalTestsGenerated: number;
    savedPapers: number;
    questionBankCount: number;
    materialsCount: number;
    answerKeysCount: number;
    reviewPendingCount: number;
  };
  recentPapers: QuestionPaper[];
  recentActivity: ActivityItem[];
  subjectStats: {
    id: string;
    name: string;
    class_code: string;
    paper_count: number;
    total_marks: number;
  }[];
}

export interface AppSettings {
  tutor_name: string;
  institute_name: string;
  paper_footer: string;
  default_medium: string;
  ai_provider: 'gemini' | 'openai' | 'local';
  ai_model: string;
  ai_base_url: string;
  ai_api_key: string;
  has_api_key?: boolean;
  theme: 'light' | 'dark' | 'system';
}

export interface QuestionPlanRow {
  type: string;
  enabled: boolean;
  count: number;
  marksPerQuestion: number;
}
