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
  STUDENT_PROFILE = 'STUDENT_PROFILE',
  MISTAKES_QUEUE = 'MISTAKES_QUEUE',
  CHALLENGE = 'CHALLENGE',
  QUIZ_ANSWERS = 'QUIZ_ANSWERS',
  FRIENDS = 'FRIENDS'
}

export type Grade = '1' | '2' | '3';
export type Grade3Branch = 'BANKS' | 'PROJECTS';
export type AcademicTerm = '1' | '2';
export type BuiltInSubject =
  | 'BUSINESS_ANALYTICS'
  | 'FINANCIAL_MANAGEMENT'
  | 'MIS'
  | 'FINANCIAL_ACCOUNTING'
  | 'ENGLISH'
  | 'PRODUCTION_OPERATIONS'
  | 'MICROECONOMICS'
  | 'RISK_INSURANCE'
  | 'INVESTMENT_PRINCIPLES'
  | 'BUSINESS_ETHICS'
  | 'COST_SYSTEMS'
  | 'MACROECONOMICS';
export type Subject = BuiltInSubject | (string & {});
export type QuestionType = 'MCQ' | 'TF' | 'ESSAY';
export type ExamMode = 'FULL' | 'MCQ' | 'TF' | 'TRANSLATION';

export interface QuestionPart {
  label: string; // 'I' | 'II' | 'III' | 'IV'
  text: string;
  options: string[];
  correctAnswer: string;
}

export interface Question {
  id: string;
  text: string;
  type: QuestionType;
  subject?: Subject; // Optional for backward compatibility or specifically for Grade 2
  branch?: Grade3Branch;
  options?: string[]; // For MCQ
  // One numbered question with several statements (I / II / III), each with
  // its own four choices and its own answer. Kept verbatim from the مذكرة.
  parts?: QuestionPart[];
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

export interface ClientTelemetryInfo {
  ip?: string;
  country?: string;
  region?: string;
  city?: string;
  deviceLabel?: string;
  os?: string;
  browser?: string;
  screen?: string;
  language?: string;
  timezone?: string;
  networkType?: string;
  referrer?: string;
  isApk?: boolean;
  collectedAt: string;
}

export interface GeneralVisitorRecord {
  visitorId: string;
  studentName?: string;
  studentCommittee?: string;
  visits: number;
  firstSeen: string;
  lastSeen: string;
  telemetry: ClientTelemetryInfo;
}

export interface MistakeItemState {
  questionId: string;
  grade: Grade;
  subject?: Subject | null;
  subjectTitle?: string;
  text: string;
  type: QuestionType;
  /** Kept so the student can review the full question (and the right answer) later. */
  options?: string[];
  correctAnswer?: string;
  lastAnswer?: string;
  wrongCount: number;
  consecutiveCorrect: number;
  mastered: boolean;
  dueAtExam: number;
  cooldownExams: number;
  lastWrongAt: string;
  lastAnsweredAt: string;
  masteredAt?: string;
}

export interface QuestionOutcomeStat {
  questionId: string;
  grade: Grade;
  subject?: Subject | null;
  subjectTitle?: string;
  text: string;
  attempts: number;
  wrongCount: number;
  lastSeenAt: string;
}

export interface AdaptiveMistakeState {
  examCountsBySubject: Record<string, number>;
  items: Record<string, MistakeItemState>;
  questionStats: Record<string, QuestionOutcomeStat>;
}

export interface StudentProfileData {
  key: string;
  name: string;
  committee: string;
  /** Third-year track the student picked on the entry screen (BANKS / PROJECTS / OTHER). */
  branch?: Grade3Branch | 'OTHER' | null;
  studentId?: string | null;
  visits: number;
  firstSeen: string;
  lastSeen: string;
  deviceLabel?: string;
  usedAndroidBrowser?: boolean;
  telemetry?: ClientTelemetryInfo;
  ipHistory?: string[];
  attempts: ExamAttemptRecord[];
  adaptiveMistakes?: AdaptiveMistakeState;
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
  branch?: Grade3Branch;
  term?: AcademicTerm;
  title: string;
  desc: string;
  badge: string;
  enabled: boolean;
}

export interface StudyResourceItem {
  id: string;
  grade: Grade;
  subjectId: Subject;
  kind: 'pdf' | 'video' | 'image';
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

// ==================== MULTIPLAYER CHALLENGE TYPES ====================

export type ChallengeDifficulty = 'easy' | 'medium' | 'hard';
export type ChallengeRoomStatus = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'FINISHED' | 'CLOSED';
export type ChallengeParticipantPhase = 'WAITING' | 'READY' | 'PLAYING' | 'FINISHED' | 'WITHDRAWN';

export interface ChallengeParticipant {
  profileKey: string;
  name: string;
  committee: string;
  isHost: boolean;
  isOnline: boolean;
  phase: ChallengeParticipantPhase;
  answeredCount: number;
  score: number | null;
  maxScore: number | null;
  durationSeconds: number | null;
  finishedAtMs: number | null;
  joinedAtMs: number;
  lastHeartbeatMs: number;
  /** What this player picked, question id -> canonical answer. Published so the
   *  end screen can show every player's answer and the shared mistakes. */
  answers?: Record<string, string>;
}

export interface ChallengeRoom {
  code: string;
  round: number;
  hostKey: string;
  status: ChallengeRoomStatus;
  maxPlayers: 2 | 3 | 4;
  grade: Grade;
  gradeTitle: string;
  subjectId: Subject | 'ALL';
  subjectTitle: string;
  lessonFilter: 'ALL' | 'IMPORTANT';
  difficulty: ChallengeDifficulty;
  questionCount: number;
  durationSeconds: number;
  questionIds: string[];
  /** Authoritative snapshots from the room host's bank so all players get the exact same questions */
  questionsSnapshot: Question[];
  createdAtMs: number;
  expiresAtMs: number;
  countdownStartAtMs: number | null;
  startedAtMs: number | null;
  endsAtMs: number | null;
  /** Fixed seconds every player gets on each question. */
  questionSeconds: number;
  /** When question 1 opened (server clock). Everyone derives the current
   *  question and the remaining seconds from this one number. */
  questionStartAtMs: number | null;
  participants: ChallengeParticipant[];
  kickedKeys: string[];
}

export interface ChallengeStanding extends ChallengeParticipant {
  rank: number;
  percentage: number;
  /** 1-based position in the sorted list (differs from rank only inside a tie). */
  displayPosition: number;
  /** How many players share this player's rank (1 = no tie). */
  tieCount: number;
}

export interface ChallengeHistoryEntry {
  id: string;
  roomCode: string;
  round: number;
  subjectTitle: string;
  gradeTitle: string;
  difficulty: ChallengeDifficulty;
  myRank: number;
  myScore: number;
  maxScore: number;
  myDurationSeconds: number;
  totalPlayers: number;
  didWin: boolean;
  withdrawn: boolean;
  standings: {
    profileKey: string;
    name: string;
    committee: string;
    rank: number;
    score: number;
    maxScore: number;
    durationSeconds: number;
    withdrawn: boolean;
  }[];
  playedAt: string;
}

export interface ChallengeLeaderboardRow {
  profileKey: string;
  name: string;
  committee: string;
  matches: number;
  wins: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  avgPct: number;
  updatedAt: string;
}

export interface ChallengeInvitation {
  id: string;
  roomCode: string;
  fromName: string;
  fromCommittee: string;
  subjectTitle: string;
  gradeTitle: string;
  createdAt: string;
}

// ==================== CALENDAR EVENTS TYPES ====================

export type CalendarEventCategory = 'exam' | 'revision' | 'deadline' | 'live' | 'general';

/** Outcome of persisting the question bank to Supabase. */
export interface QuestionSaveResult {
  /** true only when the server confirmed the write. */
  ok: boolean;
  /** true when this save also pushed edits that an earlier failed save left pending. */
  recovered: boolean;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  /** HH:mm — when the event ends. Falls back to start + default duration. */
  endTime?: string;
  category: CalendarEventCategory;
  subjectTitle?: string;
  description?: string;
  link?: string;
  createdAt: string;
}

// ==================== MODERATION (WARNINGS & BANS) TYPES ====================

export interface StudentWarningItem {
  id: string;
  reason: string;
  createdAt: string;
  acknowledgedAt?: string;
  /** 'identity_fix' = wrong name/committee: the account locks itself after the deadline. */
  kind?: 'general' | 'identity_fix';
  /** Only on identity_fix warnings: the moment the account gets blocked. */
  deadlineAt?: string;
  /** Set when the admin lifts the lock (or the student fixes the data). */
  resolvedAt?: string;
}

export interface StudentModerationRecord {
  profileKey: string;
  name: string;
  committee: string;
  isBanned: boolean;
  banReason?: string;
  bannedAt?: string;
  warnings: StudentWarningItem[];
  updatedAt: string;
}

// ==================== QUIZ ANSWERS HUB TYPES ====================

export interface QuizAnswerEntry {
  id: string;
  question: string;
  options?: string[];
  answer: string;
  explanation?: string;
}

export interface QuizItem {
  id: string;
  title: string;
  grade: Grade;
  branch?: Grade3Branch;
  subjectId?: string;
  subjectTitle: string;
  description?: string;
  externalUrl?: string;
  items: QuizAnswerEntry[];
  createdAt: string;
  updatedAt: string;
}
