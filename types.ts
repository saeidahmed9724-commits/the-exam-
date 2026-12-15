export enum AppStep {
  INTRO = 'INTRO',
  GRADE_SELECTION = 'GRADE_SELECTION',
  SUBJECT_SELECTION = 'SUBJECT_SELECTION',
  MODE_SELECTION = 'MODE_SELECTION',
  EXAM_MCQ = 'EXAM_MCQ',
  EXAM_TF = 'EXAM_TF',
  EXAM_ESSAY = 'EXAM_ESSAY',
  GRADING = 'GRADING',
  RESULT = 'RESULT',
  ADMIN = 'ADMIN',
  VIEW_QUESTIONS = 'VIEW_QUESTIONS',
  STUDENT_PROFILE = 'STUDENT_PROFILE'
}

export type Grade = '1' | '2' | '3';
export type BuiltInSubject =
  | 'BUSINESS_ANALYTICS'
  | 'FINANCIAL_MANAGEMENT'
  | 'MIS'
  | 'FINANCIAL_ACCOUNTING'
  | 'ENGLISH'
  | 'PRODUCTION_OPERATIONS';
export type Subject = BuiltInSubject | (string & {});
export type QuestionType = 'MCQ' | 'TF' | 'ESSAY';
export type ExamMode = 'FULL' | 'MCQ' | 'TF' | 'TRANSLATION';

export interface Question {
  id: string;
  text: string;
  type: QuestionType;
  subject?: Subject; // Optional for backward compatibility or specifically for Grade 2
  options?: string[]; // For MCQ
  correctAnswer: string; // Index for MCQ/TF ("0", "1"...), Text for Essay
  modelAnswer?: string; // For Essay (to help AI)
  context?: string;
  isImportant?: boolean;
  media?: {
    type: 'image' | 'video' | 'audio';
    url: string;
  };
}

export interface UserAnswer {
  questionId: string;
  answer: string;
}

export interface ExamConfig {
  mcqCount: number;
  tfCount: number;
  essayCount: number;
  passingScore: number;
  questionTimer: number; // Seconds per question
}

export interface ExamResult {
  totalScore: number;
  maxScore: number;
  mcqScore: number;
  tfScore: number;
  essayScore: number;
  isPassed: boolean;
  details: {
    correctCount: number;
    wrongCount: number;
    wrongQuestions?: {
      question: Question;
      userAnswer: string;
    }[];
  };
  feedback?: string;
  durationSeconds?: number;
}

export interface ExamAttemptRecord {
  id: string;
  grade: Grade;
  gradeTitle: string;
  subject?: Subject | null;
  subjectTitle: string;
  mode: ExamMode;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  totalScore: number;
  maxScore: number;
  percentage: number;
  isPassed: boolean;
  durationSeconds: number;
  createdAt: string;
}

export interface StudentProfileData {
  key: string;
  name: string;
  committee: string;
  studentId?: string | null;
  visits: number;
  firstSeen: string;
  lastSeen: string;
  attempts: ExamAttemptRecord[];
}

export type NotificationLevel = 'info' | 'exam' | 'urgent';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  level: NotificationLevel;
  link?: string;
  createdAt: string;
}

export interface GradeSettingItem {
  grade: Grade;
  title: string;
  subtitle: string;
  enabled: boolean;
}

export interface SubjectSettingItem {
  id: Subject;
  grade?: Grade;
  title: string;
  desc: string;
  badge: string;
  enabled: boolean;
}

export interface StudyResourceItem {
  id: string;
  grade: Grade;
  subjectId: Subject;
  kind: 'pdf' | 'video';
  sourceType: 'drive' | 'upload';
  title: string;
  description?: string;
  url: string;
  fileName?: string;
  mimeType?: string;
  createdAt: string;
}

export interface SiteSettings {
  topBar: {
    enabled: boolean;
    text: string;
    buttonText: string;
    link: string;
  };
  header: {
    noticeText: string;
    whatsappLabel: string;
    whatsappUrl: string;
  };
  whatsappPopup: {
    enabled: boolean;
    title: string;
    description: string;
    buttonText: string;
    link: string;
  };
  hero: {
    badgePrefix: string;
    eyebrow: string;
    titleStart: string;
    titleHighlight: string;
    description: string;
    primaryBtn: string;
    secondaryBtn: string;
  };
  about: {
    eyebrow: string;
    titleStart: string;
    titleHighlight: string;
    bullets: string[];
  };
  features: {
    eyebrow: string;
    titleStart: string;
    titleHighlight: string;
    titleEnd: string;
    labels: string[];
  };
  gradesSection: {
    eyebrow: string;
    titleStart: string;
    titleHighlight: string;
    ctaButtonText: string;
    items: GradeSettingItem[];
  };
  subjectsSection: {
    eyebrowSuffix: string;
    titleStart: string;
    titleHighlight: string;
    items: SubjectSettingItem[];
  };
  gradeSubjects?: Record<Grade, SubjectSettingItem[]>;
}