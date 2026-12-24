export const QUESTION_TYPES = [
  {
    id: 'mcq',
    label: 'Multiple Choice Questions',
    shortLabel: 'MCQ',
    defaultMarks: 1,
    sectionHint: 'Choose the correct alternative.',
    hasOptions: true,
    category: 'objective',
  },
  {
    id: 'fill_blank',
    label: 'Fill in the blanks',
    shortLabel: 'Fill in Blanks',
    defaultMarks: 1,
    sectionHint: 'Fill in the blanks with appropriate words.',
    hasOptions: false,
    category: 'objective',
  },
  {
    id: 'true_false',
    label: 'True or False',
    shortLabel: 'True / False',
    defaultMarks: 1,
    sectionHint: 'State whether the following statements are True or False.',
    hasOptions: false,
    category: 'objective',
  },
  {
    id: 'match',
    label: 'Match the following',
    shortLabel: 'Match Following',
    defaultMarks: 2,
    sectionHint: 'Match the items in Column A with Column B.',
    hasOptions: false,
    category: 'objective',
  },
  {
    id: 'very_short',
    label: 'Very short answers',
    shortLabel: 'Very Short',
    defaultMarks: 1,
    sectionHint: 'Answer the following in one sentence or word.',
    hasOptions: false,
    category: 'subjective',
  },
  {
    id: 'short',
    label: 'Short answers',
    shortLabel: 'Short Answer',
    defaultMarks: 2,
    sectionHint: 'Answer the following questions briefly.',
    hasOptions: false,
    category: 'subjective',
  },
  {
    id: 'long',
    label: 'Long answers',
    shortLabel: 'Long Answer',
    defaultMarks: 4,
    sectionHint: 'Answer the following questions in detail.',
    hasOptions: false,
    category: 'subjective',
  },
  {
    id: 'numerical',
    label: 'Numerical problems',
    shortLabel: 'Numerical',
    defaultMarks: 3,
    sectionHint: 'Solve the following numerical problems. Show complete steps and units.',
    hasOptions: false,
    category: 'analytical',
  },
  {
    id: 'diagram',
    label: 'Diagram-based questions',
    shortLabel: 'Diagram-Based',
    defaultMarks: 3,
    sectionHint: 'Observe / draw the diagram and answer the questions.',
    hasOptions: false,
    category: 'analytical',
  },
  {
    id: 'application',
    label: 'Application-based questions',
    shortLabel: 'Application',
    defaultMarks: 3,
    sectionHint: 'Apply your conceptual understanding to answer the following.',
    hasOptions: false,
    category: 'analytical',
  },
  {
    id: 'case_based',
    label: 'Case-based questions',
    shortLabel: 'Case-Based',
    defaultMarks: 4,
    sectionHint: 'Read the passage / scenario carefully and answer the questions that follow.',
    hasOptions: false,
    category: 'analytical',
  },
];

export const QUESTION_TYPE_MAP = Object.fromEntries(
  QUESTION_TYPES.map((t) => [t.id, t])
);

export const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Mixed'];

export const DEFAULT_SETTINGS = {
  tutor_name: 'Prof. Sharma',
  institute_name: 'PaperPilot Tutoring Classes',
  paper_footer: 'All the best! Write neatly and show all necessary steps.',
  default_medium: 'English',
  ai_provider: 'gemini', // 'gemini' | 'openai' | 'local'
  ai_model: 'gemini-3.5-flash-lite',
  ai_base_url: 'https://api.openai.com/v1',
  ai_api_key: '',
  theme: 'system', // 'light' | 'dark' | 'system'
};
