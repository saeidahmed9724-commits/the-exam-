import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AppStep, Question, QuestionSaveResult, ExamConfig, UserAnswer, ExamResult, ExamMode, Grade, Grade3Branch, Subject, SiteSettings, AppNotification, StudentProfileData, ExamAttemptRecord, StudyResourceItem, ChallengeInvitation, CalendarEventItem, StudentModerationRecord, QuizItem } from './types';
import GradeSelection from './components/GradeSelection';
import SubjectSelection from './components/SubjectSelection';
import LoadingSpinner from './components/LoadingSpinner';
import {
  startSharedViewTransition,
  useMagneticButton,
  useParallaxCollapse,
} from './utils/motion';
import { ProgressMorphButton, SkeletonHandoff } from './components/MotionPrimitives';
import StudentIdentityGate from './components/StudentIdentity';
import FriendsPage from './components/FriendsPage';
import FriendRequestsCard from './components/FriendRequestsCard';
import InboxSheet from './components/InboxSheet';
import { useFriendsBadge } from './hooks/useFriends';
import AnimatedBackdrop from './components/AnimatedBackdrop';
import TiltCard from './components/TiltCard';
import Glossy3DObject from './components/Glossy3DObject';
import ThemeLogo from './components/ThemeLogo';
import { isDefaultImportantQuestionId } from './data/importantQuestionIds';
import { hasOrderDependentOptions } from './utils/questionOptions';
import {
  buildAdaptiveExamSelection,
  formatRemainingMistakesLabel,
  getActiveMistakes,
  recordExamOutcomesToAdaptiveState,
} from './services/adaptiveMistakesService';
import { lazyWithRetry } from './utils/lazyWithRetry';

const ExamPaper = lazyWithRetry(() => import('./components/ExamPaper'));
const ResultCard = lazyWithRetry(() => import('./components/ResultCard'));
const AdminPanel = lazyWithRetry(() => import('./components/AdminPanel'));
const InfoModal = lazyWithRetry(() => import('./components/InfoModal'));
const QuestionsViewer = lazyWithRetry(() => import('./components/QuestionsViewer'));
const RegistrationsView = lazyWithRetry(() => import('./components/RegistrationsView'));
const StudentProfileView = lazyWithRetry(() => import('./components/StudentProfileView'));
const MistakesQueueView = lazyWithRetry(() => import('./components/MistakesQueueView'));
const ChallengeHub = lazyWithRetry(() => import('./components/ChallengeHub'));
const ChallengeGuestJoin = lazyWithRetry(() => import('./components/ChallengeGuestJoin'));
const CalendarModal = lazyWithRetry(() => import('./components/CalendarModal'));
const QuizAnswersView = lazyWithRetry(() => import('./components/QuizAnswersView'));
const SiteRating = lazyWithRetry(() => import('./components/SiteRating'));

// The identity-correction popup is dismissed per device (the moderation row itself is
// admin-only to write, so the "seen it" flag lives in localStorage on this device).
const IDENTITY_FIX_DISMISSED_KEY = 'exam_identity_fix_dismissed_v1';
function readDismissedIdentityFix(): string {
  try {
    return localStorage.getItem(IDENTITY_FIX_DISMISSED_KEY) || '';
  } catch {
    return '';
  }
}
function persistDismissedIdentityFix(id: string): void {
  try {
    localStorage.setItem(IDENTITY_FIX_DISMISSED_KEY, id);
  } catch {
    /* ignore */
  }
}
import { reportDeviceSession, reportDeviceExam } from './services/deviceSessionService';
import { loadIdentity, saveIdentity, recordSignin, recordStudentIdentityChange, StudentBranchChoice, StudentIdentity, loadGuestIdentity, saveGuestIdentity, clearGuestIdentity } from './services/registrationService';
import { logActivity, resumeActivity } from './services/activityService';
import { isTestName } from './services/testIdentity';

/** Arabic labels for the steps we show in the registrations activity trail. */
const STEP_ACTIVITY: Partial<Record<AppStep, { label: string; kind: 'nav' | 'challenge' | 'quiz' | 'profile' }>> = {
  [AppStep.GRADE_SELECTION]: { label: 'شاشة اختيار الصف', kind: 'nav' },
  [AppStep.SUBJECT_SELECTION]: { label: 'شاشة اختيار المادة', kind: 'nav' },
  [AppStep.MODE_SELECTION]: { label: 'شاشة اختيار نمط الامتحان', kind: 'nav' },
  [AppStep.EXAM_MCQ]: { label: 'داخل أسئلة الاختيار', kind: 'nav' },
  [AppStep.EXAM_TF]: { label: 'داخل أسئلة الصح والغلط', kind: 'nav' },
  [AppStep.EXAM_ESSAY]: { label: 'داخل الأسئلة المقالية', kind: 'nav' },
  [AppStep.GRADING]: { label: 'جاري التصحيح', kind: 'nav' },
  [AppStep.RESULT]: { label: 'شاشة النتيجة', kind: 'nav' },
  [AppStep.VIEW_QUESTIONS]: { label: 'عرض بنك الأسئلة', kind: 'nav' },
  [AppStep.STUDENT_PROFILE]: { label: 'فتح الملف الشخصي', kind: 'profile' },
  [AppStep.MISTAKES_QUEUE]: { label: 'فتح صفحة أخطائي', kind: 'profile' },
  [AppStep.CHALLENGE]: { label: 'فتح التحديات', kind: 'challenge' },
  [AppStep.QUIZ_ANSWERS]: { label: 'فتح بنك الأسئلة والإجابات', kind: 'quiz' },
};

const MODE_AR_LABELS: Record<string, string> = {
  FULL: 'شامل',
  MCQ: 'اختيارات',
  TF: 'صح وغلط',
  TRANSLATION: 'مقال / ترجمة',
};
import {
  fetchTodayVisitorsCount,
  recordGeneralVisitorEntry,
  VISITOR_LOG_KEY,
} from './services/visitorLogService';
import {
  buildProfileKey,
  isAndroidMobileBrowser,
  isAndroidNativeApp,
  loadLocalStudentProfile,
  recordExamAttemptToProfile,
  syncStudentProfileOnEntry,
  updateProfileIdentity, profileKeyOf } from './services/profileService';
import { dismissChallengeInvitation, fetchMyChallengeInvitations, loadActiveChallengeSession } from './services/challengeService';
import {
  fetchCalendarEvents,
  getDaysLeftBadge,
  getNearestUpcomingEvent,
  getUpcomingCalendarEvents,
  loadLocalCalendarEvents,
  saveCalendarEvents,
} from './services/calendarService';
import {
  fetchQuizItems,
  loadLocalQuizItems,
  QUIZ_ANSWERS_KEY,
  saveQuizItems,
} from './services/quizAnswersService';
import { gradeEssayQuestions } from './services/geminiService';
import { loginAdminServer } from './services/adminAuthService';
import { recordAdminAuditLog } from './services/auditService';
import {
  acknowledgeStudentWarning,
  fetchStudentModeration,
  getActiveIdentityFix,
  isIdentityFixExpired,
  isStudentBlocked,
  MODERATION_PREFIX,
} from './services/moderationService';
import { idbGetJson, idbSetJson, reportClientError } from './services/resilienceService';
import {
  dismissQuestionFixNotice,
  fetchQuestionFixNotices,
  noticeGradeLabel,
  QuestionFixNotice,
} from './services/questionNoticeService';
import { loadAppState, saveAppState, saveExamResult, supabase, supabaseEnabled, getSupabaseCredentials } from './services/supabaseService';
import { DEFAULT_SITE_SETTINGS, getSubjectsForGrade, mergeSiteSettings } from './services/siteSettings';
import { adminContactUrl, communityGroupUrl } from './services/communityLinks';
import {
  loadLocalStudyResources,
  resolveStudyResourceUrl,
  syncLoadStudyResources,
  syncSaveStudyResources,
} from './services/resourceService';
import {
  fetchLatestNotification,
  fetchNotificationHistory,
  getSeenNotificationIds,
  loadLocalNotificationHistory,
  markNotificationSeen,
  triggerDeviceNotification,
} from './services/notificationService';

// Default / Initial Data
const INITIAL_CONFIG: ExamConfig = {
  mcqCount: 20,
  tfCount: 20,
  essayCount: 0,
  passingScore: 50,
  questionTimer: 30
};

const SUBJECT_NAMES_AR: Record<Subject, string> = {
  'BUSINESS_ANALYTICS': 'تحليلات الأعمال',
  'FINANCIAL_MANAGEMENT': 'مبادئ الإدارة المالية',
  'MIS': 'نظم المعلومات الإدارية',
  'FINANCIAL_ACCOUNTING': 'مبادئ المحاسبة الإدارية',
  'ENGLISH': 'اللغة الانجليزية',
  'PRODUCTION_OPERATIONS': 'إدارة الإنتاج والعمليات',
  'MICROECONOMICS': 'اقتصاد جزئي',
  'RISK_INSURANCE': 'التأمين وإدارة المخاطر',
  'INVESTMENT_PRINCIPLES': 'مبادئ الاستثمار',
  'BUSINESS_ETHICS': 'أخلاقيات الأعمال والحوكمة',
  'COST_SYSTEMS': 'نظم التكاليف',
  'MACROECONOMICS': 'مبادئ اقتصاد كلي',
  'LOGISTICS_SCM': 'ادارة لوجيستيات وسلاسل الامداد',
  'COMMERCIAL_LAW': 'قانون التجاري',
  'COST_ACCOUNTING': 'محاسبة التكاليف',
  'MARKETING_PRINCIPLES': 'مبادئ التسويق'
};

const CANCELLED_ENGLISH_MCQ_IDS = new Set<string>([
  'eng_mcq_4', 'eng_mcq_6', 'eng_mcq_7', 'eng_mcq_9', 'eng_mcq_12',
  'eng_mcq_13', 'eng_mcq_17', 'eng_mcq_18', 'eng_mcq_19', 'eng_mcq_23',
  'eng_mcq_30', 'eng_mcq_34', 'eng_mcq_35', 'eng_mcq_36', 'eng_mcq_41',
  'eng_mcq_42', 'eng_mcq_44', 'eng_mcq_46', 'eng_mcq_49', 'eng_mcq_50'
]);

const EMPTY_GRADE_QUESTIONS: Record<Grade, Question[]> = { '1': [], '2': [], '3': [] };
const SOLO_EXAM_SESSION_KEY = 'exam_active_solo_session_v1';

/**
 * Supabase is the source of truth for the question bank. The bundled bank in
 * data/defaultQuestions.ts is only a first-run seed: it fills a grade that has
 * nothing stored yet, and it never overwrites or re-adds a question the admin
 * edited or deleted from the admin page.
 */
function normalizeQuestionBank(
  bank: Partial<Record<Grade, Question[]>> | null | undefined
): Record<Grade, Question[]> {
  const out: Record<Grade, Question[]> = { '1': [], '2': [], '3': [] };
  if (bank && typeof bank === 'object') {
    (['1', '2', '3'] as Grade[]).forEach((grade) => {
      const list = (bank as any)[grade];
      if (Array.isArray(list)) {
        out[grade] = list
          .filter((q: any) => q && typeof q === 'object' && typeof q.id === 'string')
          .map((q: Question) =>
            typeof q.isImportant !== 'boolean' && isDefaultImportantQuestionId(q.id)
              ? { ...q, isImportant: true }
              : q
          );
      }
    });
  }
  return out;
}

function seedFromDefaults(
  loaded: Partial<Record<Grade, Question[]>> | null | undefined,
  defaultBank: Record<Grade, Question[]>
): Record<Grade, Question[]> {
  const base = normalizeQuestionBank(loaded);
  const seeds = normalizeQuestionBank(defaultBank);
  (['1', '2', '3'] as Grade[]).forEach((grade) => {
    if (base[grade].length === 0) base[grade] = seeds[grade];
  });
  // Ensure newly-added Grade 3 Projects subjects are seeded if missing from cached bank
  const grade3SeedSubjects: Subject[] = [
    'RISK_INSURANCE',
    'INVESTMENT_PRINCIPLES',
    'BUSINESS_ETHICS',
    'COST_SYSTEMS',
    'MACROECONOMICS',
  ];
  grade3SeedSubjects.forEach((subj) => {
    if (!base['3'].some((q) => q.subject === subj)) {
      const additions = seeds['3'].filter((q) => q.subject === subj);
      if (additions.length > 0) base['3'] = [...base['3'], ...additions];
    }
  });
  // Replace legacy Grade 3 Projects banks once with updated banks
  const grade3V2Migrations: { subject: Subject; prefix: string }[] = [
    { subject: 'RISK_INSURANCE', prefix: 'risk_v3_mcq_' },
    { subject: 'INVESTMENT_PRINCIPLES', prefix: 'inv_v3_' },
    { subject: 'COST_SYSTEMS', prefix: 'cost_v2_' },
  ];
  grade3V2Migrations.forEach(({ subject, prefix }) => {
    const hasV2 = base['3'].some((q) => q.subject === subject && q.id.startsWith(prefix));
    if (!hasV2) {
      const v2Items = seeds['3'].filter((q) => q.subject === subject);
      if (v2Items.length > 0) {
        base['3'] = [
          ...base['3'].filter((q) => q.subject !== subject),
          ...v2Items,
        ];
      }
    }
  });
  return base;
}

type ThemeName = 'dark' | 'light';

/** Applies the theme to the document (attribute, theme-color meta, icons). */
function applyThemeDom(theme: ThemeName): void {
  const root = document.documentElement;
  if (theme === 'light') {
    root.setAttribute('data-theme', 'light');
  } else {
    root.removeAttribute('data-theme');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'light' ? '#A6F0E4' : '#0D0102');
  }
  const favicon = document.getElementById('favicon-icon') as HTMLLinkElement | null;
  if (favicon) {
    favicon.href = theme === 'light' ? '/logo-icon-light.png' : '/logo-icon.png';
  }
  const appleIcon = document.getElementById('apple-touch-icon-link') as HTMLLinkElement | null;
  if (appleIcon) {
    appleIcon.href = theme === 'light' ? '/logo-icon-light.png' : '/logo-icon.png';
  }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Switches the theme smoothly: a cross-fade through the View Transitions API
 * where the browser supports it (Chrome / Android WebView), otherwise a short
 * colour-transition window on the whole tree. Reduced-motion users get the
 * instant switch.
 */
function switchTheme(
  next: ThemeName,
  commit: (value: ThemeName) => void,
  onFallbackStart?: () => void,
  onFallbackEnd?: () => void
): void {
  if (prefersReducedMotion()) {
    applyThemeDom(next);
    commit(next);
    return;
  }

  const startViewTransition = (document as any).startViewTransition as
    | ((callback: () => void) => { finished?: Promise<unknown> })
    | undefined;

  if (typeof startViewTransition === 'function') {
    try {
      startViewTransition.call(document, () => {
        applyThemeDom(next);
        flushSync(() => commit(next));
      });
      return;
    } catch {
      // fall through to the CSS transition path
    }
  }

  onFallbackStart?.();
  applyThemeDom(next);
  commit(next);
  window.setTimeout(() => onFallbackEnd?.(), 520);
}

/**
 * Asks a student whose track was never recorded to pick their شعبة once.
 * Blocking on purpose: the admin track statistic can only count what students tell it.
 */
const TrackPrompt: React.FC<{
  onPick: (branch: StudentBranchChoice) => void;
  onOpenAdmin: () => void;
}> = ({ onPick, onOpenAdmin }) => (
  <div
    className="fixed inset-0 z-[210] flex items-end sm:items-center justify-center p-0 sm:p-4"
    dir="rtl"
  >
    <div className="absolute inset-0 bg-[#0D0102]/92 backdrop-blur-lg animate-fade-in" />
    <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md relative overflow-hidden animate-sheet-up sm:animate-card-3d-in p-5 sm:p-6 space-y-4">
      <div className="text-center space-y-1.5">
        <h3 className="text-lg sm:text-xl font-black text-white">اختار شعبتك الأول</h3>
        <p className="text-xs font-bold text-[#E8D6D6]/75 leading-relaxed">
          محتاجين نعرف شعبتك عشان نظبطلك المواد والكويزات والمواعيد اللي تخصك.
        </p>
        <p className="text-[11px] font-black text-[#FF4B4B]">
          مش هتقدر تكمل غير لما تختار شعبتك.
        </p>
      </div>
      <div className="space-y-2">
        {(
          [
            { id: 'BANKS', label: '🏦 شعبة بنوك' },
            { id: 'PROJECTS', label: '🏭 مشروعات' },
            { id: 'OTHER', label: '📚 صف آخر' },
          ] as { id: StudentBranchChoice; label: string }[]
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onPick(opt.id)}
            className="touch-press w-full py-3.5 rounded-2xl bg-[#2A0306]/70 hover:bg-[#2A0306] border border-[#FF4B4B]/35 hover:border-[#FF4B4B]/70 text-white text-sm font-black cursor-pointer transition-all"
          >
            {opt.label}
          </button>
        ))}
      </div>
      <p className="text-[10.5px] font-bold text-[#E8D6D6]/55 text-center leading-relaxed">
        تقدر تغيّرها بعدين من تعديل بياناتك، لكن لازم تختارها دلوقتي عشان تفتح الموقع.
      </p>
      <button
        type="button"
        onClick={onOpenAdmin}
        className="w-full text-[10.5px] font-bold text-[#E8D6D6]/40 hover:text-[#E8D6D6]/80 cursor-pointer transition-colors"
      >
        دخول الإدارة
      </button>
    </div>
  </div>
);

const App: React.FC = () => {
  // --- STATE ---
  const [theme, setTheme] = useState<ThemeName>(() => {
    try {
      return localStorage.getItem('exam_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('exam_theme', theme);
    } catch {
      // ignore storage quota errors
    }
    applyThemeDom(theme);
  }, [theme]);

  const [themeSquashing, setThemeSquashing] = useState(false);
  const parallaxHeader = useParallaxCollapse(220);
  const startExamMagnetic = useMagneticButton<HTMLButtonElement>(4);
  const [startingExam, setStartingExam] = useState(false);

  const handleThemeToggle = () => {
    setThemeSquashing(true);
    window.setTimeout(() => setThemeSquashing(false), 240);
    const root = document.documentElement;
    switchTheme(
      theme === 'light' ? 'dark' : 'light',
      setTheme,
      () => root.classList.add('theme-switching'),
      () => root.classList.remove('theme-switching')
    );
  };

  // The grade is asked once and stored with the identity: a returning student
  // lands on their subjects instead of picking the grade again every visit.
  const [step, setStep] = useState<AppStep>(() =>
    loadIdentity()?.grade ? AppStep.SUBJECT_SELECTION : AppStep.GRADE_SELECTION
  );
  const [selectedGrade, setSelectedGrade] = useState<Grade | null>(() => loadIdentity()?.grade ?? null);
  const [selectedBranch, setSelectedBranch] = useState<Grade3Branch | null>(() => {
    const saved = loadIdentity();
    return saved?.branch === 'BANKS' || saved?.branch === 'PROJECTS' ? saved.branch : null;
  });
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);

  // Toggle for English grade 2 settings
  const [includeCancelledQuestions, setIncludeCancelledQuestions] = useState<boolean>(false);
  const [includeEssayQuestions, setIncludeEssayQuestions] = useState<boolean>(true);
  const [importantOnly, setImportantOnly] = useState<boolean>(false);
  const [blindMode, setBlindMode] = useState<boolean>(false);

  // Load cached questions synchronously, then asynchronously merge lazily-loaded default bank & IndexedDB cache
  const questionsDirtyRef = useRef(false);
  const defaultQuestionsRef = useRef<Record<Grade, Question[]> | null>(null);
  const [allQuestions, setAllQuestions] = useState<Record<Grade, Question[]>>(() => {
    const stored = localStorage.getItem('custom_grade_questions');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object') {
          return normalizeQuestionBank(parsed);
        }
      } catch (e) {
        reportClientError('parse_local_questions', e);
      }
    }
    return { ...EMPTY_GRADE_QUESTIONS };
  });

  // Data & Site CMS Settings
  const [questionPool, setQuestionPool] = useState<Question[]>([]);
  const [config, setConfig] = useState<ExamConfig>(INITIAL_CONFIG);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => {
    try {
      const raw = localStorage.getItem('site_settings');
      return raw ? mergeSiteSettings(JSON.parse(raw)) : DEFAULT_SITE_SETTINGS;
    } catch {
      return DEFAULT_SITE_SETTINGS;
    }
  });

  const displayedQuestionPool = React.useMemo(() => {
    let pool = questionPool;
    if (selectedGrade === '2' && selectedSubject === 'ENGLISH' && !includeCancelledQuestions) {
      pool = pool.filter(q => !CANCELLED_ENGLISH_MCQ_IDS.has(q.id));
    }
    if (importantOnly) {
      pool = pool.filter(q => q.isImportant);
    }
    return pool;
  }, [questionPool, selectedGrade, selectedSubject, includeCancelledQuestions, importantOnly]);

  const subjectCountsForSelectedGrade = React.useMemo(() => {
    const counts: Record<string, number> = {};
    const activeGrade: Grade = selectedGrade || '2';
    const gradeQs = allQuestions[activeGrade] || [];
    const list = getSubjectsForGrade(siteSettings, activeGrade);
    list.forEach((subj) => {
      counts[subj.id] = gradeQs.filter((q) => {
        if (activeGrade === '2' && subj.id === 'FINANCIAL_MANAGEMENT') {
          return q.subject === 'FINANCIAL_MANAGEMENT' || (!q.subject && !q.id.startsWith('g1'));
        }
        return q.subject === subj.id;
      }).length;
    });
    return counts;
  }, [allQuestions, selectedGrade, siteSettings]);

  const totalGrade2Count = React.useMemo(() => (allQuestions['2'] || []).length, [allQuestions]);
  
  // Current Exam Session
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [userAnswers, setUserAnswers] = useState<UserAnswer[]>([]);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [examMode, setExamMode] = useState<ExamMode | null>(null);
  const [isMistakesExam, setIsMistakesExam] = useState<boolean>(false);
  const [mistakesExamPool, setMistakesExamPool] = useState<Question[]>([]);
  const [todayVisitorsCount, setTodayVisitorsCount] = useState<number | null>(null);
  const [todayStudents, setTodayStudents] = useState<number | null>(null);

  // Student identity (name + committee number), saved once per device
  const [studentIdentity, setStudentIdentity] = useState<StudentIdentity | null>(() => loadIdentity());
  // A challenge guest: opened an invite link and only typed a name. Kept apart
  // from the full identity so the grade/branch gate is untouched.
  const [guestIdentity, setGuestIdentity] = useState<StudentIdentity | null>(() =>
    loadGuestIdentity()
  );
  const [guestJoinDismissed, setGuestJoinDismissed] = useState(false);
  const challengeIdentity = studentIdentity ?? guestIdentity;
  const friendsBadge = useFriendsBadge(challengeIdentity);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [studentProfile, setStudentProfile] = useState<StudentProfileData | null>(() => {
    const id = loadIdentity();
    return id ? loadLocalStudentProfile(id) : null;
  });
  const [studentModeration, setStudentModeration] = useState<StudentModerationRecord | null>(null);
  const [showEditIdentity, setShowEditIdentity] = useState(false);
  const runningInAndroidBrowser = isAndroidMobileBrowser();
  // Access model (Dec 24, 2026): the site opens as a normal website on every device,
  // Android phones included. Downloading the Android app is optional, so no browser is
  // locked out and a past Android-browser visit no longer blocks the site elsewhere.
  const isAndroidBrowserBlocked = false;
  const hideAdminEntryOnAndroid = runningInAndroidBrowser || isAndroidBrowserBlocked;
  const examStartAtRef = useRef<number>(Date.now());

  // Hidden private registrations view (no link anywhere in the site)
  const [hashPath, setHashPath] = useState(() =>
    typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '').split('?')[0] : ''
  );
  useEffect(() => {
    const onHashChange = () => {
      setHashPath(window.location.hash.replace(/^#/, '').split('?')[0]);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const isRegistrationsRoute = hashPath === 'registrations' || hashPath.startsWith('registrations/');
  const registrationsKey = hashPath.startsWith('registrations/')
    ? decodeURIComponent(hashPath.slice('registrations/'.length))
    : undefined;

  // Every page load logs general visitor telemetry (IP, geo, device, OS, browser, screen, referrer)
  const generalVisitRecorded = useRef(false);
  useEffect(() => {
    if (generalVisitRecorded.current || isRegistrationsRoute) return;
    generalVisitRecorded.current = true;
    void recordGeneralVisitorEntry(studentIdentity, true).then(() => {
      void fetchTodayVisitorsCount().then((cnt) => setTodayVisitorsCount(cnt));
    });
  }, [isRegistrationsRoute]);

  // Every page load counts as a visit for the saved student (once per load) & syncs profile.
  const visitRecorded = useRef(false);
  useEffect(() => {
    if (!studentIdentity || visitRecorded.current || isRegistrationsRoute) return;
    visitRecorded.current = true;
    void syncStudentProfileOnEntry(studentIdentity, true).then((prof) => {
      setStudentProfile(prof);
    });
    // Device session: fire-and-forget, never blocks the page or the exam.
    reportDeviceSession(studentIdentity);
    void recordSignin(studentIdentity).then((id) => {
      if (!id || id === studentIdentity.id) return;
      const next = { ...studentIdentity, id };
      saveIdentity(next);
      setStudentIdentity(next);
      resumeActivity(next);
    });
  }, [studentIdentity, isRegistrationsRoute]);

  // Activity trail: one entry line per page load, then one line per screen the
  // student moves through. Failures are queued on the device by activityService.
  const entryLogged = useRef(false);
  useEffect(() => {
    if (!studentIdentity || isRegistrationsRoute || entryLogged.current) return;
    entryLogged.current = true;
    logActivity({ kind: 'entry', label: 'فتح الموقع' }, studentIdentity);
  }, [studentIdentity, isRegistrationsRoute]);

  const lastActivityStep = useRef<AppStep | null>(null);
  useEffect(() => {
    if (!studentIdentity || isRegistrationsRoute) return;
    if (lastActivityStep.current === step) return;
    lastActivityStep.current = step;
    const meta = STEP_ACTIVITY[step];
    if (!meta) return;
    logActivity(
      { kind: meta.kind, label: meta.label, subject: selectedSubject ? String(selectedSubject) : null },
      studentIdentity
    );
  }, [step, studentIdentity, isRegistrationsRoute, selectedSubject]);

  // Backfill telemetry automatically on tab resume/focus if an older session didn't record IP yet
  const telemetryBackfilled = useRef(false);
  useEffect(() => {
    if (!studentIdentity || isRegistrationsRoute || studentProfile?.telemetry?.ip) return;
    const backfill = () => {
      if (telemetryBackfilled.current || document.hidden) return;
      telemetryBackfilled.current = true;
      void recordGeneralVisitorEntry(studentIdentity, false);
      void syncStudentProfileOnEntry(studentIdentity, false).then(setStudentProfile);
    };
    window.addEventListener('focus', backfill);
    document.addEventListener('visibilitychange', backfill);
    return () => {
      window.removeEventListener('focus', backfill);
      document.removeEventListener('visibilitychange', backfill);
    };
  }, [studentIdentity, studentProfile?.telemetry?.ip, isRegistrationsRoute]);

  // Check Student Moderation Status (Bans & Warnings) in real-time + on entry/focus
  useEffect(() => {
    if (!studentIdentity || isRegistrationsRoute) {
      setStudentModeration(null);
      return;
    }
    const myKey = profileKeyOf(studentIdentity);
    let cancelled = false;

    const refreshMod = async () => {
      const rec = await fetchStudentModeration(myKey);
      if (!cancelled) setStudentModeration(rec);
    };

    void refreshMod();

    const ch =
      supabaseEnabled && supabase
        ? supabase
            .channel(`student_mod_${myKey}`)
            .on(
              'postgres_changes',
              {
                event: '*',
                schema: 'public',
                table: 'app_state',
                filter: `key=eq.${MODERATION_PREFIX}${myKey}`,
              },
              () => {
                void refreshMod();
              }
            )
            .subscribe()
        : null;

    const onStorageOrFocus = () => {
      void refreshMod();
    };
    window.addEventListener('focus', onStorageOrFocus);
    window.addEventListener('storage', onStorageOrFocus);
    window.addEventListener('exam-moderation-updated', onStorageOrFocus);
    const modPoll = setInterval(() => {
      if (!document.hidden) void refreshMod();
    }, 45000);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', onStorageOrFocus);
      window.removeEventListener('storage', onStorageOrFocus);
      window.removeEventListener('exam-moderation-updated', onStorageOrFocus);
      clearInterval(modPoll);
      if (ch && supabase) {
        void supabase.removeChannel(ch);
      }
    };
  }, [studentIdentity, isRegistrationsRoute]);

  const unackedWarning = React.useMemo(
    () =>
      studentModeration?.warnings?.find(
        (w) => !w.acknowledgedAt && w.kind !== 'identity_fix'
      ) ?? null,
    [studentModeration]
  );

  const handleAcknowledgeWarning = async (warningId: string) => {
    if (!studentIdentity) return;
    const myKey = profileKeyOf(studentIdentity);
    const updated = await acknowledgeStudentWarning(myKey, warningId);
    if (updated) setStudentModeration(updated);
  };

  // Wrong name / committee: the student gets a 2-day window to fix it from the profile.
  // Fixing the data changes the profile key, so the warning stops applying on its own;
  // if the deadline passes first, the account locks itself (same gate as an admin ban).
  const activeIdentityFix = React.useMemo(
    () => getActiveIdentityFix(studentModeration),
    [studentModeration]
  );
  const identityFixExpired = React.useMemo(
    () => isIdentityFixExpired(studentModeration),
    [studentModeration]
  );
  const studentBlocked = isStudentBlocked(studentModeration);
  const autoBlockedOnly = identityFixExpired && !studentModeration?.isBanned;
  const [dismissedIdentityFixId, setDismissedIdentityFixId] = React.useState<string>(() =>
    readDismissedIdentityFix()
  );
  const identityFixNotice =
    activeIdentityFix && activeIdentityFix.id !== dismissedIdentityFixId ? activeIdentityFix : null;
  const identityFixDeadlineLabel = activeIdentityFix?.deadlineAt
    ? new Date(activeIdentityFix.deadlineAt).toLocaleString('ar-EG', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '';
  const handleDismissIdentityFix = (openEditor: boolean) => {
    if (activeIdentityFix) {
      setDismissedIdentityFixId(activeIdentityFix.id);
      persistDismissedIdentityFix(activeIdentityFix.id);
      void handleAcknowledgeWarning(activeIdentityFix.id);
    }
    if (openEditor) setShowEditIdentity(true);
  };

  // «السؤال اللي بلّغت عنه اتعدّل»: waiting for the student on their own device,
  // keyed to the name + committee they reported under. Stays until they dismiss it.
  const [questionFixNotices, setQuestionFixNotices] = React.useState<QuestionFixNotice[]>([]);
  const noticeName = studentIdentity?.name || '';
  const noticeCommittee = studentIdentity?.committee || '';
  React.useEffect(() => {
    if (!noticeName || !noticeCommittee || isRegistrationsRoute) {
      setQuestionFixNotices([]);
      return;
    }
    let cancelled = false;
    const load = () => {
      void fetchQuestionFixNotices({ name: noticeName, committee: noticeCommittee }).then(
        (list) => {
          if (!cancelled) setQuestionFixNotices(list);
        }
      );
    };
    load();
    window.addEventListener('focus', load);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', load);
    };
  }, [noticeName, noticeCommittee, isRegistrationsRoute]);

  const activeQuestionFixNotice = questionFixNotices[0] || null;
  const handleDismissQuestionFixNotice = (noticeId: string) => {
    if (!noticeName || !noticeCommittee) return;
    setQuestionFixNotices((prev) => prev.filter((notice) => notice.noticeId !== noticeId));
    void dismissQuestionFixNotice({ name: noticeName, committee: noticeCommittee }, noticeId);
  };

  /** Student picked their شعبة from the one-time prompt: keep it on the device and on the server. */
  const handlePickTrack = (branch: StudentBranchChoice) => {
    if (!studentIdentity) return;
    const nextIdentity: StudentIdentity = { ...studentIdentity, branch };
    saveIdentity(nextIdentity);
    setStudentIdentity(nextIdentity);
    setSelectedBranch(branch === 'BANKS' || branch === 'PROJECTS' ? branch : null);
    void syncStudentProfileOnEntry(nextIdentity, false).then((prof) => setStudentProfile(prof));
  };

  const handleSelectStudentBranch = (branch: StudentBranchChoice) => {
    setSelectedBranch(branch === 'BANKS' || branch === 'PROJECTS' ? branch : null);
    if (!studentIdentity) return;
    const nextIdentity: StudentIdentity = { ...studentIdentity, branch };
    saveIdentity(nextIdentity);
    setStudentIdentity(nextIdentity);
  };

  const handleEditStudentIdentity = (nextIdentity: StudentIdentity) => {
    if (!studentIdentity || studentBlocked) {
      setShowEditIdentity(false);
      return;
    }
    const nameOrCommitteeChanged =
      nextIdentity.name !== studentIdentity.name ||
      nextIdentity.committee !== studentIdentity.committee;
    const branchChanged = (nextIdentity.branch ?? null) !== (studentIdentity.branch ?? null);
    if (!nameOrCommitteeChanged && !branchChanged) {
      setShowEditIdentity(false);
      return;
    }

    const prevIdentity = studentIdentity;
    // Editing the name/branch must not throw away the grade picked once, and it
    // must not mint a second profile: the key stays the one they registered with.
    nextIdentity = {
      ...nextIdentity,
      grade: studentIdentity.grade ?? null,
      profileKey: studentIdentity.profileKey || profileKeyOf(studentIdentity),
    };
    saveIdentity(nextIdentity);
    setStudentIdentity(nextIdentity);
    if (nextIdentity.branch === 'BANKS' || nextIdentity.branch === 'PROJECTS') {
      setSelectedBranch(nextIdentity.branch);
    } else if (nextIdentity.branch === 'OTHER') {
      setSelectedBranch(null);
    }
    setShowEditIdentity(false);

    if (!nameOrCommitteeChanged) return;
    if (isTestName(nextIdentity.name)) return;

    void updateProfileIdentity(prevIdentity, nextIdentity).then((updatedProf) => {
      setStudentProfile(updatedProf);
    });
    void recordSignin(nextIdentity).then((id) => {
      if (id) {
        const synced = { ...nextIdentity, id };
        saveIdentity(synced);
        setStudentIdentity(synced);
      }
      void recordStudentIdentityChange(prevIdentity, nextIdentity);
    });
  };

  // Manual Question Count
  const [customCount, setCustomCount] = useState<number>(20);

  // Admin
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminPass, setAdminPass] = useState('');
  const [adminLoginLoading, setAdminLoginLoading] = useState(false);
  const [adminLoginError, setAdminLoginError] = useState<string | null>(null);

  // Live Notifications
  const [notifications, setNotifications] = useState<AppNotification[]>(() => loadLocalNotificationHistory());
  const [activeToastNotif, setActiveToastNotif] = useState<AppNotification | null>(null);
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [hasUnreadNotifs, setHasUnreadNotifs] = useState(false);

  // Public Events Calendar (Admin manages, everyone sees)
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>(() => loadLocalCalendarEvents());
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  // Events shown to a student follow his شعبة: his track's exams plus anything not tied to a track.
  const eventsForStudent = React.useMemo(() => {
    const branch =
      studentIdentity?.branch === 'BANKS' || studentIdentity?.branch === 'PROJECTS'
        ? studentIdentity.branch
        : null;
    if (!branch) return calendarEvents;
    return calendarEvents.filter((e) => {
      const sub = e.subjectTitle || '';
      const isBanks = sub.includes('البنوك');
      const isProjects = sub.includes('المشروعات');
      if (!isBanks && !isProjects) return true;
      return branch === 'BANKS' ? isBanks : isProjects;
    });
  }, [calendarEvents, studentIdentity?.branch]);

  const upcomingCalendarEvents = React.useMemo(
    () => getUpcomingCalendarEvents(eventsForStudent),
    [eventsForStudent]
  );

  // Quiz Answers Hub (Admin adds Q&A, all students browse)
  const [quizzes, setQuizzes] = useState<QuizItem[]>(() => loadLocalQuizItems());

  // Study Resources (PDFs & Videos per grade + subject)
  const [studyResources, setStudyResources] = useState<StudyResourceItem[]>(() => loadLocalStudyResources());
  const [activePdfIdx, setActivePdfIdx] = useState<number>(0);
  const [resolvedPdfUrl, setResolvedPdfUrl] = useState<{ playableUrl: string; externalUrl: string }>({
    playableUrl: '',
    externalUrl: '',
  });
  const [activeVideoRes, setActiveVideoRes] = useState<StudyResourceItem | null>(null);
  const [resolvedVideoUrl, setResolvedVideoUrl] = useState<{
    playableUrl: string;
    externalUrl: string;
    isIframe: boolean;
  }>({ playableUrl: '', externalUrl: '', isIframe: true });

  // Multiplayer Challenge deep link / active invite
  const [challengeJoinCode, setChallengeJoinCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const qp = new URLSearchParams(window.location.search).get('challenge');
    if (qp && /^\d{6}$/.test(qp)) return qp;
    return null;
  });
  const [pendingChallengeInvite, setPendingChallengeInvite] = useState<ChallengeInvitation | null>(null);

  // A friend link (?friend=EX-123456) opens the friends page so the visitor can
  // add the person who sent it without typing anything.
  const [friendDeepLink, setFriendDeepLink] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const qp = new URLSearchParams(window.location.search).get('friend');
    return qp && /^EX-?[A-Za-z0-9]{4,8}$/i.test(qp) ? qp.toUpperCase() : null;
  });

  useEffect(() => {
    if (!friendDeepLink || !challengeIdentity) return;
    setStep(AppStep.FRIENDS);
  }, [friendDeepLink, challengeIdentity]);

  useEffect(() => {
    if (challengeJoinCode && challengeIdentity) {
      setStep(AppStep.CHALLENGE);
      return;
    }
    const activeSess = loadActiveChallengeSession();
    if (activeSess && challengeIdentity) {
      const myK = profileKeyOf(challengeIdentity);
      if (activeSess.profileKey === myK) {
        setStep(AppStep.CHALLENGE);
      }
    }
  }, [challengeJoinCode, challengeIdentity]);

  useEffect(() => {
    if (!studentIdentity || step === AppStep.CHALLENGE) return;
    const myK = profileKeyOf(studentIdentity);
    const checkInvites = async () => {
      const invs = await fetchMyChallengeInvitations(myK);
      if (invs.length > 0) {
        setPendingChallengeInvite(invs[0]);
      }
    };
    void checkInvites();
    const timer = setInterval(() => void checkInvites(), 12000);
    return () => clearInterval(timer);
  }, [studentIdentity, step]);

  // --- EFFECTS ---
  useEffect(() => {
    // The identity is the source of truth: a grade picked once there wins over
    // whatever an older build left in localStorage.
    const savedGrade = (loadIdentity()?.grade ?? (localStorage.getItem('selectedGrade') as Grade | null));
    const savedSubject = localStorage.getItem('selectedSubject') as Subject | null;
    
    if (savedGrade && allQuestions[savedGrade]) {
      setSelectedGrade(savedGrade);
      if (savedGrade === '2' && savedSubject) {
        setSelectedSubject(savedSubject);
        const filtered = (allQuestions['2'] || []).filter(q => {
          if (savedSubject === 'FINANCIAL_MANAGEMENT') return q.subject === 'FINANCIAL_MANAGEMENT' || (!q.subject && !q.id.startsWith('g1'));
          return q.subject === savedSubject;
        });
        setQuestionPool(filtered);
      } else {
        setQuestionPool(allQuestions[savedGrade] || []);
      }
    }

    const savedConfig = localStorage.getItem('examConfig');
    if (savedConfig) {
      try {
        setConfig(JSON.parse(savedConfig));
      } catch {
        setConfig(INITIAL_CONFIG);
      }
    }
  }, []);

  useEffect(() => {
    void idbSetJson('custom_grade_questions_idb', allQuestions);
    try {
      localStorage.setItem('custom_grade_questions', JSON.stringify(allQuestions));
    } catch {
      // IndexedDB handles large storage gracefully when localStorage quota is reached
    }
  }, [allQuestions]);

  // Warm the screens a student is most likely to need next. If a deploy lands
  // while they are browsing, the exam code is already here and their session
  // never has to fetch a file that the new build replaced.
  useEffect(() => {
    const warm = () => {
      void import('./components/ExamPaper');
      void import('./components/ResultCard');
    };
    const w = window as any;
    const id = typeof w.requestIdleCallback === 'function' ? w.requestIdleCallback(warm) : window.setTimeout(warm, 2500);
    return () => {
      if (typeof w.cancelIdleCallback === 'function') w.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, []);

  // Recover active solo exam session across refreshes / brief disconnects
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SOLO_EXAM_SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.examQuestions) || saved.examQuestions.length === 0) return;
      if (typeof saved.savedAt === 'number' && Date.now() - saved.savedAt > 3 * 60 * 60 * 1000) {
        localStorage.removeItem(SOLO_EXAM_SESSION_KEY);
        return;
      }
      setSelectedGrade(saved.selectedGrade ?? null);
      setSelectedSubject(saved.selectedSubject ?? null);
      setExamMode(saved.examMode ?? null);
      setIsMistakesExam(Boolean(saved.isMistakesExam));
      setMistakesExamPool(Array.isArray(saved.mistakesExamPool) ? saved.mistakesExamPool : []);
      setBlindMode(Boolean(saved.blindMode));
      setExamQuestions(saved.examQuestions);
      setUserAnswers(Array.isArray(saved.userAnswers) ? saved.userAnswers : []);
      if (typeof saved.examStartAt === 'number') {
        examStartAtRef.current = saved.examStartAt;
      }
      if (
        saved.step === AppStep.EXAM_MCQ ||
        saved.step === AppStep.EXAM_TF ||
        saved.step === AppStep.EXAM_ESSAY
      ) {
        setStep(saved.step);
      }
    } catch {
      localStorage.removeItem(SOLO_EXAM_SESSION_KEY);
    }
  }, []);

  useEffect(() => {
    const inSoloExam =
      step === AppStep.EXAM_MCQ || step === AppStep.EXAM_TF || step === AppStep.EXAM_ESSAY;
    if (!inSoloExam || examQuestions.length === 0) return;
    try {
      localStorage.setItem(
        SOLO_EXAM_SESSION_KEY,
        JSON.stringify({
          step,
          selectedGrade,
          selectedSubject,
          examMode,
          isMistakesExam,
          mistakesExamPool,
          blindMode,
          examQuestions,
          userAnswers,
          examStartAt: examStartAtRef.current,
          savedAt: Date.now(),
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [step, selectedGrade, selectedSubject, examMode, examQuestions, userAnswers]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [mod, idbCached] = await Promise.all([
        import('./data/defaultQuestions'),
        idbGetJson<Record<Grade, Question[]>>('custom_grade_questions_idb'),
      ]);
      if (cancelled) return;
      defaultQuestionsRef.current = mod.GRADE_QUESTIONS;
      setAllQuestions((prev) => {
        const base =
          idbCached &&
          ((idbCached['2']?.length || 0) > (prev['2']?.length || 0) ||
            (idbCached['1']?.length || 0) > 0 ||
            (idbCached['3']?.length || 0) > 0)
            ? idbCached
            : prev;
        return seedFromDefaults(base, mod.GRADE_QUESTIONS);
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (selectedGrade) {
      localStorage.setItem('selectedGrade', selectedGrade);
      if (selectedSubject) {
        localStorage.setItem('selectedSubject', selectedSubject);
      } else {
        localStorage.removeItem('selectedSubject');
      }
      localStorage.setItem('questionPool', JSON.stringify(questionPool));
    }
    localStorage.setItem('examConfig', JSON.stringify(config));
  }, [selectedGrade, selectedSubject, questionPool, config]);

  // --- Supabase (shared storage) ---
  // On first load, pull the shared question bank, exam config, and site CMS settings from Supabase
  // so every device sees the same data. localStorage stays as the offline cache.
  useEffect(() => {
    const creds = getSupabaseCredentials();
    if (creds) {
      try {
        window.AndroidBridge?.saveSupabaseConfig?.(creds.url, creds.anonKey);
      } catch {
        // ignore if not inside Android APK
      }
    }

    if (!supabaseEnabled) return;
    let cancelled = false;
    (async () => {
      const [remoteQuestions, remoteConfig, remoteSite, remoteResources] = await Promise.all([
        loadAppState<Record<Grade, Question[]>>('custom_grade_questions'),
        loadAppState<ExamConfig>('examConfig'),
        loadAppState<Partial<SiteSettings>>('site_settings'),
        syncLoadStudyResources(),
      ]);
      if (cancelled) return;
      if (remoteQuestions && typeof remoteQuestions === 'object') {
        // What is stored in Supabase is the bank, exactly as it is: editing or
        // deleting a question from the admin page must stick after a reload.
        // Also ensure built-in Grade 3 Projects subjects seed cleanly when missing.
        const defaults =
          defaultQuestionsRef.current ?? (await import('./data/defaultQuestions')).GRADE_QUESTIONS;
        if (cancelled) return;
        setAllQuestions(seedFromDefaults(remoteQuestions, defaults));
      }
      if (remoteConfig && typeof remoteConfig === 'object') {
        setConfig(remoteConfig);
      }
      if (remoteSite && typeof remoteSite === 'object') {
        const merged = mergeSiteSettings(remoteSite);
        setSiteSettings(merged);
        try {
          localStorage.setItem('site_settings', JSON.stringify(merged));
        } catch {
          // ignore
        }
      }
      if (remoteResources) {
        setStudyResources(remoteResources);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Keep the visible pool in sync when the bank itself changes, so questions the
  // admin adds or edits in Supabase show up without re-picking the subject.
  useEffect(() => {
    if (!selectedGrade) return;
    const list = allQuestions[selectedGrade] || [];
    if (!selectedSubject) {
      setQuestionPool(list);
      return;
    }
    const filtered = list.filter((q) => {
      if (selectedGrade === '2' && selectedSubject === 'FINANCIAL_ACCOUNTING') {
        return q.subject === 'FINANCIAL_ACCOUNTING';
      }
      if (selectedGrade === '2' && selectedSubject === 'FINANCIAL_MANAGEMENT') {
        return q.subject === 'FINANCIAL_MANAGEMENT' || (!q.subject && !q.id.startsWith('g1'));
      }
      return q.subject === selectedSubject;
    });
    setQuestionPool(filtered);
  }, [allQuestions]);

  const handleUpdateStudyResources = (next: StudyResourceItem[]) => {
    setStudyResources(next);
    void syncSaveStudyResources(next);
  };

  // Sync latest notifications & calendar on mount + Supabase Realtime (replaces 25s polling)
  useEffect(() => {
    let cancelled = false;
    const syncNotifications = async () => {
      const [latest, history] = await Promise.all([
        fetchLatestNotification(),
        fetchNotificationHistory(),
      ]);
      if (cancelled) return;
      if (history.length > 0) setNotifications(history);
      if (latest && latest.id) {
        const seen = getSeenNotificationIds();
        if (!seen.includes(latest.id)) {
          markNotificationSeen(latest.id);
          setActiveToastNotif(latest);
          setHasUnreadNotifs(true);
          triggerDeviceNotification(latest);
        }
      }
    };

    void syncNotifications();
    void fetchCalendarEvents().then((evs) => {
      if (!cancelled) setCalendarEvents(evs);
    });
    void fetchQuizItems().then((qs) => {
      if (!cancelled) setQuizzes(qs);
    });
    void fetchTodayVisitorsCount().then((cnt) => {
      if (!cancelled) setTodayVisitorsCount(cnt);
    });

    const channel =
      supabaseEnabled && supabase
        ? supabase
            .channel('global_app_state_updates')
            .on(
              'postgres_changes',
              { event: '*', schema: 'public', table: 'app_state' },
              (payload: any) => {
                const changedKey = payload?.new?.key;
                if (changedKey === 'latest_notification' || changedKey === 'notification_history') {
                  void syncNotifications();
                } else if (changedKey === 'calendar_events_v1') {
                  void fetchCalendarEvents().then((evs) => {
                    if (!cancelled) setCalendarEvents(evs);
                  });
                } else if (changedKey === VISITOR_LOG_KEY) {
                  void fetchTodayVisitorsCount().then((cnt) => {
                    if (!cancelled) setTodayVisitorsCount(cnt);
                  });
                } else if (changedKey === QUIZ_ANSWERS_KEY) {
                  void fetchQuizItems().then((qs) => {
                    if (!cancelled) setQuizzes(qs);
                  });
                }
              }
            )
            .subscribe()
        : null;

    // Low-frequency 120s safety fallback if Realtime socket drops
    const fallbackInterval = setInterval(() => {
      if (document.hidden) return;
      void syncNotifications();
      void fetchCalendarEvents().then((evs) => {
        if (!cancelled) setCalendarEvents(evs);
      });
      void fetchQuizItems().then((qs) => {
        if (!cancelled) setQuizzes(qs);
      });
    }, 120000);

    return () => {
      cancelled = true;
      clearInterval(fallbackInterval);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, []);

  const handleUpdateCalendarEvents = (next: CalendarEventItem[]) => {
    void saveCalendarEvents(next).then(setCalendarEvents);
  };

  const handleUpdateQuizzes = (next: QuizItem[]) => {
    void saveQuizItems(next).then(setQuizzes);
  };

  const handleUpdateSiteSettings = (next: SiteSettings) => {
    setSiteSettings(next);
    try {
      localStorage.setItem('site_settings', JSON.stringify(next));
    } catch {
      // ignore
    }
    if (supabaseEnabled) {
      void saveAppState('site_settings', next);
    }
  };

  // --- Question bank persistence -------------------------------------------
  // The admin panel only reports "saved" after the server confirms the write.
  // A failed save (expired admin session, 502, 413, offline) keeps the bank
  // queued so the next save pushes it, and never looks like success.
  const pendingQuestionSaveRef = useRef<{
    bank: Record<Grade, Question[]> | null;
    timer: number | null;
    waiters: Array<(result: QuestionSaveResult) => void>;
  }>({ bank: null, timer: null, waiters: [] });
  const questionSaveFailedRef = useRef(false);

  const flushQuestionBank = useCallback(async (): Promise<QuestionSaveResult> => {
    const state = pendingQuestionSaveRef.current;
    if (state.timer !== null) {
      window.clearTimeout(state.timer);
      state.timer = null;
    }
    const bank = state.bank;
    const waiters = state.waiters;
    state.bank = null;
    state.waiters = [];

    if (!bank) {
      const idle: QuestionSaveResult = { ok: true, recovered: false };
      waiters.forEach((resolve) => resolve(idle));
      return idle;
    }

    let ok = false;
    try {
      ok = await saveAppState('custom_grade_questions', bank);
    } catch {
      ok = false;
    }

    const recovered = ok && questionSaveFailedRef.current;
    if (ok) {
      questionsDirtyRef.current = false;
      questionSaveFailedRef.current = false;
    } else {
      questionsDirtyRef.current = true;
      questionSaveFailedRef.current = true;
      state.bank = bank; // keep it so the next save retries the whole bank
    }

    const result: QuestionSaveResult = { ok, recovered };
    waiters.forEach((resolve) => resolve(result));
    return result;
  }, []);

  const queueQuestionBankSave = useCallback(
    (bank: Record<Grade, Question[]>): Promise<QuestionSaveResult> => {
      const state = pendingQuestionSaveRef.current;
      state.bank = bank;
      return new Promise<QuestionSaveResult>((resolve) => {
        state.waiters.push(resolve);
        if (state.timer !== null) window.clearTimeout(state.timer);
        state.timer = window.setTimeout(() => {
          state.timer = null;
          void flushQuestionBank();
        }, 600);
      });
    },
    [flushQuestionBank]
  );

  // Best effort: if the tab is hidden or closed right after an edit, push the
  // pending save instead of waiting for the debounce.
  useEffect(() => {
    const flush = () => {
      if (pendingQuestionSaveRef.current.bank) void flushQuestionBank();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushQuestionBank]);

  useEffect(() => {
    if (!supabaseEnabled) return;
    const timer = setTimeout(() => { void saveAppState('examConfig', config); }, 1500);
    return () => clearTimeout(timer);
  }, [config]);

  useEffect(() => {
    if (customCount > displayedQuestionPool.length && displayedQuestionPool.length > 0) {
      setCustomCount(displayedQuestionPool.length);
    }
  }, [displayedQuestionPool, customCount]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [step]);


  // Anonymous "students today" counter for the home page. Never shows names.
  useEffect(() => {
    let live = true;
    const sync = async () => {
      try {
        const res = await fetch('/api/exam-stats');
        if (!res.ok) return;
        const data = await res.json();
        if (live && Number.isFinite(data?.studentsToday)) {
          setTodayStudents(Number(data.studentsToday));
        }
      } catch {
        /* stats unavailable: keep the counter hidden instead of faking it */
      }
    };
    void sync();
    const timer = window.setInterval(() => {
      if (!document.hidden) void sync();
    }, 120000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, []);

  // Nearest upcoming calendar event — the same rule the calendar header uses.
  const nextExamEvent = React.useMemo(
    () => getNearestUpcomingEvent(eventsForStudent),
    [eventsForStudent]
  );

  /** Home is the original home screen: the grade cards and the quick launcher. */
  const goHome = () => setStep(AppStep.GRADE_SELECTION);

  const handleGradeSelect = (grade: Grade) => {
    const current = studentIdentity ?? loadIdentity();
    if (current) {
      const nextIdentity = { ...current, grade };
      saveIdentity(nextIdentity);
      setStudentIdentity(nextIdentity);
    }
    startSharedViewTransition(() => {
      setSelectedGrade(grade);
      setSelectedBranch(
        grade === '3' && (studentIdentity?.branch === 'BANKS' || studentIdentity?.branch === 'PROJECTS')
          ? studentIdentity.branch
          : null
      );
      setSelectedSubject(null);
      setImportantOnly(false);
      setStep(AppStep.SUBJECT_SELECTION);
    });
  };

  const handleSubjectSelect = (subject: Subject) => {
    const activeGrade = selectedGrade || '2';
    const filteredQuestions = (allQuestions[activeGrade] || []).filter(q => {
      if (activeGrade === '2' && subject === 'FINANCIAL_ACCOUNTING') {
        return q.subject === 'FINANCIAL_ACCOUNTING';
      }
      if (activeGrade === '2' && subject === 'FINANCIAL_MANAGEMENT') {
        return q.subject === 'FINANCIAL_MANAGEMENT' || (!q.subject && !q.id.startsWith('g1'));
      }
      return q.subject === subject;
    });
    const subjectTitle =
      getSubjectsForGrade(siteSettings, activeGrade).find((s) => s.id === subject)?.title ||
      SUBJECT_NAMES_AR[subject] ||
      String(subject);

    startSharedViewTransition(() => {
      setSelectedSubject(subject);
      setImportantOnly(false);
      setQuestionPool(filteredQuestions);
      setCustomCount(Math.min(20, filteredQuestions.length));
      setStep(AppStep.MODE_SELECTION);
    });
    logActivity(
      {
        kind: 'subject',
        subject: String(subject),
        label: `فتح مادة ${subjectTitle}`,
        detail: { grade: activeGrade, questions: filteredQuestions.length },
      },
      studentIdentity
    );
    setStep(AppStep.MODE_SELECTION);
  };

  // Fisher-Yates Shuffle Algorithm
  const shuffleArray = <T extends unknown>(array: T[]): T[] => {
    const newArr = [...array];
    for (let i = newArr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
    }
    return newArr;
  };

  /** Same key for the start and the end of one exam, so a browser's exams line up. */
  const examDeviceKey = (mode: ExamMode | null) =>
    `${selectedGrade || ''}:${selectedSubject || ''}:${mode || ''}`;

  const startExam = (mode: ExamMode) => {
    if (studentIdentity) reportDeviceExam(studentIdentity, examDeviceKey(mode), 'start');
    setIsMistakesExam(false);
    setMistakesExamPool([]);
    setExamMode(mode);

    const isEnglishGrade2 = selectedGrade === '2' && selectedSubject === 'ENGLISH';
    const currentAdaptive =
      studentProfile?.adaptiveMistakes ??
      (studentIdentity ? loadLocalStudentProfile(studentIdentity).adaptiveMistakes : undefined);

    const { selectedMcqs, selectedTfs, selectedEssays } = buildAdaptiveExamSelection({
      pool: displayedQuestionPool,
      mode,
      customCount,
      isEnglishGrade2,
      includeEssayQuestions,
      grade: selectedGrade || '2',
      subject: selectedSubject,
      adaptiveState: currentAdaptive,
    });

    if (selectedMcqs.length === 0 && selectedTfs.length === 0 && selectedEssays.length === 0) {
      alert("لا توجد أسئلة كافية في بنك الأسئلة لهذا النوع.");
      return;
    }

    const processedMcqs = selectedMcqs.map((q: Question) => {
      // Multi-statement question: shuffle each statement's own choices.
      if (q.parts && q.parts.length > 0) {
        const shuffledParts = q.parts.map((part) => {
          if (!part.options || part.options.length === 0) return part;
          if (hasOrderDependentOptions(part.options)) return part;
          const correctText = part.options[parseInt(part.correctAnswer)];
          const shuffled = shuffleArray(part.options);
          return { ...part, options: shuffled, correctAnswer: shuffled.indexOf(correctText).toString() };
        });
        return {
          ...q,
          parts: shuffledParts,
          correctAnswer: shuffledParts.map((part) => String(part.correctAnswer)).join('|'),
        };
      }
      if (!q.options || q.options.length === 0) return q;
      if (hasOrderDependentOptions(q.options)) return q;
      const correctIndex = parseInt(q.correctAnswer);
      const correctText = q.options[correctIndex];
      const shuffledOptions = shuffleArray(q.options);
      const newCorrectIndex = shuffledOptions.indexOf(correctText);
      return {
        ...q,
        options: shuffledOptions,
        correctAnswer: newCorrectIndex.toString()
      };
    });

    setExamQuestions([...processedMcqs, ...selectedTfs, ...selectedEssays]);
    setUserAnswers([]);
    setResult(null);
    examStartAtRef.current = Date.now();
    logActivity(
      {
        kind: 'exam_start',
        subject: selectedSubject ? String(selectedSubject) : null,
        label: `بدأ امتحان ${MODE_AR_LABELS[mode] || mode} — ${processedMcqs.length + selectedTfs.length + selectedEssays.length} سؤال`,
        detail: {
          mode: MODE_AR_LABELS[mode] || mode,
          questions: processedMcqs.length + selectedTfs.length + selectedEssays.length,
          grade: selectedGrade || '2',
        },
      },
      studentIdentity
    );
    
    if (processedMcqs.length > 0) setStep(AppStep.EXAM_MCQ);
    else if (selectedTfs.length > 0) setStep(AppStep.EXAM_TF);
    else setStep(AppStep.EXAM_ESSAY);
  };

  const handleAnswer = (qId: string, val: string) => {
    setUserAnswers(prev => {
      const existingIndex = prev.findIndex(a => a.questionId === qId);
      if (existingIndex !== -1) {
        const updatedAnswers = [...prev];
        updatedAnswers[existingIndex] = { questionId: qId, answer: val };
        return updatedAnswers;
      }
      return [...prev, { questionId: qId, answer: val }];
    });
  };

  const handleNextSection = async () => {
    if (step === AppStep.EXAM_MCQ) {
       const hasTF = examQuestions.some(q => q.type === 'TF');
       if (hasTF) setStep(AppStep.EXAM_TF);
       else {
         const hasEssay = examQuestions.some(q => q.type === 'ESSAY');
         if (hasEssay) setStep(AppStep.EXAM_ESSAY);
         else finishExam();
       }
    } else if (step === AppStep.EXAM_TF) {
       const hasEssay = examQuestions.some(q => q.type === 'ESSAY');
       if (hasEssay) setStep(AppStep.EXAM_ESSAY);
       else finishExam();
    } else if (step === AppStep.EXAM_ESSAY) {
       finishExam();
    }
  };

  const finishExam = async () => {
    try {
      localStorage.removeItem(SOLO_EXAM_SESSION_KEY);
    } catch {
      // ignore
    }
    setStep(AppStep.GRADING);

    const mcqs = examQuestions.filter(q => q.type === 'MCQ');
    const tfs = examQuestions.filter(q => q.type === 'TF');
    const essays = examQuestions.filter(q => q.type === 'ESSAY');
    
    let mcqScore = 0;
    let tfScore = 0;
    let correctCount = 0;

    const wrongQuestions: { question: Question; userAnswer: string }[] = [];

    mcqs.forEach(q => {
      const userAns = userAnswers.find(a => a.questionId === q.id)?.answer;
      if (userAns && q.correctAnswer && userAns.trim() === q.correctAnswer.trim()) {
        mcqScore++;
        correctCount++;
      } else {
        wrongQuestions.push({ question: q, userAnswer: userAns || '' });
      }
    });

    tfs.forEach(q => {
      const userAns = userAnswers.find(a => a.questionId === q.id)?.answer;
      if (userAns && q.correctAnswer && userAns.trim() === q.correctAnswer.trim()) {
        tfScore++;
        correctCount++;
      } else {
        wrongQuestions.push({ question: q, userAnswer: userAns || '' });
      }
    });

    let essayScore = 0;
    let essayCorrectCount = 0;
    const essayWrongIds = new Set<string>();
    if (essays.length > 0) {
      try {
        const gradedEssays = await gradeEssayQuestions(essays, userAnswers);
        gradedEssays.forEach(g => {
          essayScore += g.score;
          if (g.score >= 7) {
            essayCorrectCount++;
          } else {
            essayWrongIds.add(g.questionId);
            const qObj = essays.find(eq => eq.id === g.questionId);
            if (qObj) {
              const uAns = userAnswers.find(ua => ua.questionId === g.questionId)?.answer || '';
              wrongQuestions.push({ question: qObj, userAnswer: uAns });
            }
          }
        });
      } catch (e) {
        console.error("Failed to grade essay questions", e);
      }
    }

    const maxScore = mcqs.length + tfs.length + (essays.length * 10); 
    const totalScore = mcqScore + tfScore + essayScore;
    const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
    const isPassed = percentage >= config.passingScore;
    const durationSeconds = Math.max(1, Math.round((Date.now() - examStartAtRef.current) / 1000));
    const totalQuestionsCount = mcqs.length + tfs.length + essays.length;
    const totalCorrectCount = correctCount + essayCorrectCount;
    const totalWrongCount = totalQuestionsCount - totalCorrectCount;

    const finalResult: ExamResult = {
      totalScore,
      maxScore,
      mcqScore,
      tfScore,
      essayScore,
      isPassed,
      durationSeconds,
      details: {
        correctCount: totalCorrectCount, 
        wrongCount: totalWrongCount,
        wrongQuestions
      }
    };

    setResult(finalResult);
    void saveExamResult(finalResult, {
      studentId: studentIdentity?.id ?? null,
      studentName: studentIdentity?.name ?? null,
      grade: selectedGrade,
      subject: selectedSubject,
      mode: examMode
    });
    logActivity(
      {
        kind: 'exam_finish',
        subject: selectedSubject ? String(selectedSubject) : null,
        label: `خلّص امتحان ${MODE_AR_LABELS[examMode] || examMode} — ${percentage}%`,
        detail: {
          mode: MODE_AR_LABELS[examMode] || examMode,
          score: totalScore,
          max: maxScore,
          pct: percentage,
          passed: isPassed,
          duration: durationSeconds,
          correct: totalCorrectCount,
          wrong: totalWrongCount,
          grade: selectedGrade || '2',
        },
      },
      studentIdentity
    );

    if (studentIdentity) {
      const gradeCfg = siteSettings.gradesSection.items.find((g) => g.grade === (selectedGrade || '2'));
      const subjCfg = selectedSubject
        ? siteSettings.subjectsSection.items.find((s) => s.id === selectedSubject)
        : undefined;
      const resolvedGradeTitle = gradeCfg?.title || `الصف ${selectedGrade || '2'}`;
      const resolvedSubjectTitle = selectedSubject
        ? subjCfg?.title || SUBJECT_NAMES_AR[selectedSubject]
        : resolvedGradeTitle;

      const attempt: ExamAttemptRecord = {
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        grade: selectedGrade || '2',
        gradeTitle: resolvedGradeTitle,
        subject: selectedSubject,
        subjectTitle: resolvedSubjectTitle,
        mode: examMode,
        totalQuestions: totalQuestionsCount,
        correctCount: totalCorrectCount,
        wrongCount: totalWrongCount,
        totalScore,
        maxScore,
        percentage,
        isPassed,
        durationSeconds,
        createdAt: new Date().toISOString(),
      };
      const nextAdaptiveMistakes = recordExamOutcomesToAdaptiveState(
        studentProfile?.adaptiveMistakes ?? loadLocalStudentProfile(studentIdentity).adaptiveMistakes,
        {
          grade: selectedGrade || '2',
          subject: selectedSubject,
          subjectTitle: resolvedSubjectTitle,
          examQuestions,
          userAnswers,
          essayWrongIds,
        }
      );

      reportDeviceExam(studentIdentity, examDeviceKey(examMode), 'end');
      void recordExamAttemptToProfile(studentIdentity, attempt, nextAdaptiveMistakes).then((updated) => {
        setStudentProfile(updated);
      });

    }

    setStep(AppStep.RESULT);
  };

  const checkAdmin = async () => {
    if (adminLoginLoading) return;
    setAdminLoginLoading(true);
    setAdminLoginError(null);
    try {
      const res = await loginAdminServer(adminPass);
      if (res.ok) {
        void recordAdminAuditLog('ADMIN_LOGIN', 'لوحة الإدارة', 'تسجيل دخول إلى لوحة الإدارة بنجاح');
        setStep(AppStep.ADMIN);
        setShowAdminLogin(false);
        setAdminPass('');
      } else {
        setAdminLoginError(res.error || 'كلمة المرور خاطئة');
      }
    } finally {
      setAdminLoginLoading(false);
    }
  };

  const handleRestart = () => {
    setIsMistakesExam(false);
    setMistakesExamPool([]);
    goHome();
  };

  const startMistakesExam = () => {
    const mistakes =
      isMistakesExam && mistakesExamPool.length > 0
        ? mistakesExamPool
        : (result?.details.wrongQuestions || []).map(wq => wq.question);

    if (mistakes.length === 0) {
      alert("لا توجد أخطاء للامتحان بها!");
      return;
    }

    if (!isMistakesExam || mistakesExamPool.length === 0) {
      setMistakesExamPool(mistakes);
      setIsMistakesExam(true);
    }

    // Shuffle all mistakes together; start sections in MCQ -> TF -> ESSAY order
    // so handleNextSection visits every question type present in the pool.
    const shuffledMistakes = shuffleArray(mistakes);

    setExamQuestions(shuffledMistakes);
    setUserAnswers([]);
    setResult(null);
    examStartAtRef.current = Date.now();
    
    if (shuffledMistakes.some(q => q.type === 'MCQ')) setStep(AppStep.EXAM_MCQ);
    else if (shuffledMistakes.some(q => q.type === 'TF')) setStep(AppStep.EXAM_TF);
    else setStep(AppStep.EXAM_ESSAY);
  };

  /** Practice exactly the mistakes the student is looking at. */
  const startMistakesPractice = (questions: Question[]) => {
    if (!questions.length) return;
    const shuffled = shuffleArray(questions);
    setMistakesExamPool(shuffled);
    setIsMistakesExam(true);
    setExamQuestions(shuffled);
    setUserAnswers([]);
    setResult(null);
    examStartAtRef.current = Date.now();
    logActivity(
      {
        kind: 'exam_start',
        subject: selectedSubject ? String(selectedSubject) : null,
        label: `بدأ مراجعة أخطائه — ${shuffled.length} سؤال`,
        detail: { mode: 'مراجعة أخطاء', questions: shuffled.length },
      },
      studentIdentity
    );
    if (shuffled.some((q) => q.type === 'MCQ')) setStep(AppStep.EXAM_MCQ);
    else if (shuffled.some((q) => q.type === 'TF')) setStep(AppStep.EXAM_TF);
    else setStep(AppStep.EXAM_ESSAY);
  };

  const currentQuestions = examQuestions.filter(q => {
    if (step === AppStep.EXAM_MCQ) return q.type === 'MCQ';
    if (step === AppStep.EXAM_TF) return q.type === 'TF';
    if (step === AppStep.EXAM_ESSAY) return q.type === 'ESSAY';
    return false;
  });

  const isLastSection = (() => {
    if (step === AppStep.EXAM_ESSAY) return true;
    if (step === AppStep.EXAM_TF) {
      return !examQuestions.some(q => q.type === 'ESSAY');
    }
    if (step === AppStep.EXAM_MCQ) {
      return !examQuestions.some(q => q.type === 'TF' || q.type === 'ESSAY');
    }
    return false;
  })();

  const subjectPdfs = React.useMemo(
    () =>
      studyResources.filter(
        (r) =>
          r.grade === (selectedGrade || '2') &&
          r.subjectId === selectedSubject &&
          (r.kind === 'pdf' || r.kind === 'image')
      ),
    [studyResources, selectedGrade, selectedSubject]
  );

  const subjectVideos = React.useMemo(
    () =>
      studyResources.filter(
        (r) =>
          r.grade === (selectedGrade || '2') &&
          r.subjectId === selectedSubject &&
          r.kind === 'video'
      ),
    [studyResources, selectedGrade, selectedSubject]
  );

  const hasPdfSummary = subjectPdfs.length > 0;

  const activeSubjectTitle = selectedSubject
    ? getSubjectsForGrade(siteSettings, selectedGrade || '2').find((s) => s.id === selectedSubject)?.title ||
      SUBJECT_NAMES_AR[selectedSubject] ||
      String(selectedSubject)
    : 'بنك الأسئلة';

  useEffect(() => {
    if (!showPdfModal || subjectPdfs.length === 0) return;
    const current = subjectPdfs[Math.min(activePdfIdx, subjectPdfs.length - 1)];
    if (!current) return;
    let cancelled = false;
    void resolveStudyResourceUrl(current.url).then((res) => {
      if (!cancelled) {
        setResolvedPdfUrl({ playableUrl: res.playableUrl, externalUrl: res.externalUrl });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [showPdfModal, activePdfIdx, subjectPdfs]);

  useEffect(() => {
    if (!activeVideoRes) return;
    let cancelled = false;
    void resolveStudyResourceUrl(activeVideoRes.url).then((res) => {
      if (!cancelled) {
        setResolvedVideoUrl(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeVideoRes]);

  if (isRegistrationsRoute) {
    return (
      <Suspense fallback={<LoadingSpinner />}>
        <RegistrationsView accessKey={registrationsKey} siteSettings={siteSettings} />
      </Suspense>
    );
  }

  const isExamActiveStep =
    step === AppStep.EXAM_MCQ ||
    step === AppStep.EXAM_TF ||
    step === AppStep.EXAM_ESSAY ||
    step === AppStep.CHALLENGE;

  return (
    <div
      className={`min-h-screen font-sans flex flex-col transition-colors duration-300 relative ${
        theme === 'light'
          ? 'bg-[#A6F0E4] text-[#072B25]'
          : 'bg-[#0D0102] text-[#E8D6D6]'
      }`}
    >
      {/* Cinematic Red-on-Black OR Mint-Emerald Light Backdrop (pauses during exams) */}
      <AnimatedBackdrop paused={isExamActiveStep} theme={theme} />

      {/* Subtle Top Announcement Strip for Official Channel */}
      {siteSettings.topBar.enabled && (
        <div
          id="sticky-whatsapp-bar"
          className="relative z-[55] w-full bg-[#140305] text-[#E8D6D6] py-1.5 px-3 sm:px-4 flex items-center justify-between sm:justify-center gap-2 sm:gap-3 text-right sm:text-center select-none border-b border-white/[0.07] pt-safe"
        >
          <div className="flex items-center gap-2 font-bold text-[11px] sm:text-xs min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF4B4B] shrink-0 animate-pulse" />
            <span className="truncate">{siteSettings.topBar.text}</span>
          </div>
          <a
            href={communityGroupUrl(siteSettings.topBar.link)}
            target="_blank"
            rel="noopener noreferrer"
            className="touch-press bg-[#D90D0D]/20 hover:bg-[#D90D0D] border border-[#FF4B4B]/40 text-[#FFD6D6] hover:text-white px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black transition-colors inline-flex items-center gap-1 shrink-0"
          >
            <span>{siteSettings.topBar.buttonText}</span>
            <span>←</span>
          </a>
        </div>
      )}

      {/* Identity-correction banner: stays visible until the student fixes the name/committee */}
      {!isAndroidBrowserBlocked &&
        studentIdentity &&
        activeIdentityFix &&
        !studentBlocked &&
        step !== AppStep.ADMIN && (
          <div
            id="identity-fix-banner"
            dir="rtl"
            className="relative z-[60] w-full bg-amber-950/95 border-b border-amber-400/55 shadow-[0_4px_18px_rgba(0,0,0,0.45)]"
          >
            <div className="max-w-5xl lg:max-w-7xl mx-auto px-3 sm:px-5 lg:px-8 py-2.5 flex flex-wrap items-center gap-2 text-right">
              <span className="text-base shrink-0">⚠️</span>
              <p className="flex-1 min-w-[190px] text-[11px] sm:text-xs font-black text-amber-100 leading-snug">
                اسمك أو رقم لجنتك على الموقع غلط — عدّلهم قبل{' '}
                <span dir="ltr" className="text-white">
                  {identityFixDeadlineLabel}
                </span>{' '}
                وإلا هيتوقف حسابك.
              </p>
              <button
                type="button"
                onClick={() => handleDismissIdentityFix(true)}
                className="touch-press shrink-0 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#2A0306] text-[11px] font-black cursor-pointer"
              >
                تعديل بياناتي ←
              </button>
            </div>
          </div>
        )}

      {/* «السؤال اللي بلّغت عنه اتعدّل»: he fixed a question this student reported */}
      {!isAndroidBrowserBlocked &&
        studentIdentity &&
        activeQuestionFixNotice &&
        !studentBlocked &&
        step !== AppStep.ADMIN && (
          <div
            id="question-fix-notice"
            dir="rtl"
            className="relative z-[60] w-full bg-emerald-950/95 border-b border-emerald-400/55 shadow-[0_4px_18px_rgba(0,0,0,0.45)]"
          >
            <div className="max-w-5xl lg:max-w-7xl mx-auto px-3 sm:px-5 lg:px-8 py-2.5 flex flex-wrap items-center gap-2 text-right">
              <span className="text-base shrink-0">✅</span>
              <div className="flex-1 min-w-[190px] text-right space-y-0.5">
                <p className="text-[11px] sm:text-xs font-black text-emerald-100 leading-snug">
                  السؤال اللي بلّغت عنه اتعدّل
                  {activeQuestionFixNotice.subjectTitle ? (
                    <>
                      {' '}
                      في {activeQuestionFixNotice.subjectTitle}
                    </>
                  ) : null}
                  {noticeGradeLabel(activeQuestionFixNotice.grade) ? (
                    <span className="text-emerald-300/80">
                      {' '}
                      — {noticeGradeLabel(activeQuestionFixNotice.grade)}
                    </span>
                  ) : null}
                  {questionFixNotices.length > 1 ? (
                    <span className="text-emerald-300/80">
                      {' '}
                      (+{questionFixNotices.length - 1} بلاغ تاني اتعدّل)
                    </span>
                  ) : null}
                </p>
                {activeQuestionFixNotice.questionQuote && (
                  <p className="text-[10px] sm:text-[11px] font-bold text-emerald-200/80 leading-snug">
                    «{activeQuestionFixNotice.questionQuote}»
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleDismissQuestionFixNotice(activeQuestionFixNotice.noticeId)}
                className="touch-press shrink-0 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052E1A] text-[11px] font-black cursor-pointer"
              >
                تمام، شكراً 👍
              </button>
            </div>
          </div>
        )}

      {/* Ban Lockout Gate (Blocks student access when banned by Admin) */}
      {!isAndroidBrowserBlocked && studentBlocked && step !== AppStep.ADMIN && (
        <div
          id="student-ban-lockout"
          className="fixed inset-0 z-[200] bg-[#0D0102] flex items-center justify-center p-4 animate-fade-in text-right"
          dir="rtl"
        >
          <div className="w-full max-w-md red-glass-panel holo-border rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-[0_0_60px_rgba(217,13,13,0.55)] border border-[#D90D0D]/80">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#D90D0D]/25 border border-[#FF4B4B]/60 flex items-center justify-center text-4xl shadow-[0_0_25px_rgba(217,13,13,0.6)]">
              🚫
            </div>

            <div className="space-y-1.5">
              <span className="inline-block px-3 py-1 rounded-full bg-[#D90D0D] text-white text-[11px] font-black">
                {autoBlockedOnly ? 'الحساب موقوف — بياناتك لم تتصحح' : 'تم إيقاف الحساب من الإدارة'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                {autoBlockedOnly
                  ? `عذراً يا ${studentIdentity?.name}، تم إيقاف حسابك`
                  : `عذراً يا ${studentIdentity?.name}، تم حظرك من استخدام الموقع`}
              </h2>
              {studentIdentity?.committee && (
                <p className="text-xs font-bold text-[#E8D6D6]/75">
                  لجنة #{studentIdentity.committee}
                </p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#2A0306]/85 border border-[#FF4B4B]/45 text-right space-y-1.5">
              <div className="text-xs font-black text-[#FF4B4B]">
                {autoBlockedOnly ? 'سبب الإيقاف:' : 'سبب الحظر من الإدارة:'}
              </div>
              <p className="text-sm font-bold text-white leading-relaxed whitespace-pre-wrap">
                {autoBlockedOnly
                  ? 'اسمك أو رقم لجنتك على الموقع غير صحيح، ولم يتم تعديله خلال المهلة المحددة (يومين).'
                  : studentModeration?.banReason || 'مخالفة قواعد استخدام المنصة.'}
              </p>
              {autoBlockedOnly && identityFixDeadlineLabel && (
                <div className="text-[10px] text-[#E8D6D6]/60 pt-1">
                  انتهت المهلة: <span dir="ltr">{identityFixDeadlineLabel}</span>
                </div>
              )}
              {!autoBlockedOnly && studentModeration?.bannedAt && (
                <div className="text-[10px] text-[#E8D6D6]/60 pt-1">
                  تاريخ الحظر:{' '}
                  {new Date(studentModeration.bannedAt).toLocaleString('ar-EG', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </div>
              )}
            </div>

            <a
              href={adminContactUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-press main-cta-btn shine-sweep w-full py-3 text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2"
            >
              <span>التواصل مع الإدارة لمراجعة الحظر</span>
              <span>←</span>
            </a>

            {!hideAdminEntryOnAndroid && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAdminLogin(true)}
                  className="text-[11px] text-[#E8D6D6]/80 hover:text-white font-bold cursor-pointer"
                  title="دخول الإدارة"
                >
                  ⚙️ دخول الإدارة
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Official Ban Warning Modal (Must read reason & acknowledge) */}
      {!isAndroidBrowserBlocked && !studentBlocked && unackedWarning && step !== AppStep.ADMIN && (
        <div
          id="student-warning-modal"
          className="fixed inset-0 z-[190] bg-[#0D0102]/96 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in text-right"
          dir="rtl"
        >
          <div className="w-full max-w-md red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-6 pb-safe sm:pb-6 space-y-4 shadow-[0_0_50px_rgba(245,158,11,0.35)] border border-amber-500/60 animate-sheet-up sm:animate-card-3d-in">
            <div className="sm:hidden w-12 h-1.5 rounded-full bg-amber-400/50 mx-auto" />

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-950/80 border border-amber-400/60 flex items-center justify-center text-2xl shrink-0">
                ⚠️
              </div>
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-black mb-1">
                  تحذير إداري بالحظر ({studentModeration?.warnings.length || 1})
                </span>
                <h3 className="text-base sm:text-lg font-black text-white">
                  تنبيه هام يا {studentIdentity?.name}
                </h3>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#2A0306]/85 border border-amber-500/45 space-y-1.5">
              <div className="text-xs font-black text-amber-300">سبب التحذير بالحظر:</div>
              <p className="text-sm font-bold text-white leading-relaxed whitespace-pre-wrap">
                {unackedWarning.reason}
              </p>
              <div className="text-[10px] text-[#E8D6D6]/60 pt-1">
                {new Date(unackedWarning.createdAt).toLocaleString('ar-EG', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
              </div>
            </div>

            <p className="text-xs text-[#E8D6D6]/80 leading-relaxed">
              يرجى الالتزام بقواعد المنصة فوراً، حيث قد يؤدي تكرار المخالفة إلى حظر حسابك نهائياً من الدخول إلى الموقع.
            </p>

            <button
              type="button"
              onClick={() => void handleAcknowledgeWarning(unackedWarning.id)}
              className="touch-press main-cta-btn shine-sweep w-full py-3.5 text-sm font-black cursor-pointer"
            >
              فهمت التحذير وسألتزم ←
            </button>
          </div>
        </div>
      )}

      {/* Identity-correction warning (wrong name / committee, 2-day deadline) */}
      {!isAndroidBrowserBlocked && identityFixNotice && !studentBlocked && step !== AppStep.ADMIN && (
        <div
          id="identity-fix-modal"
          className="fixed inset-0 z-[195] bg-[#0D0102]/96 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in text-right"
          dir="rtl"
        >
          <div className="w-full max-w-md red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-6 pb-safe sm:pb-6 space-y-4 shadow-[0_0_50px_rgba(245,158,11,0.35)] border border-amber-500/60 animate-sheet-up sm:animate-card-3d-in">
            <div className="sm:hidden w-12 h-1.5 rounded-full bg-amber-400/50 mx-auto" />

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-950/80 border border-amber-400/60 flex items-center justify-center text-2xl shrink-0">
                ⚠️
              </div>
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-black mb-1">
                  مطلوب تصحيح بياناتك
                </span>
                <h3 className="text-base sm:text-lg font-black text-white">
                  صحّح بياناتك يا {studentIdentity?.name}
                </h3>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#2A0306]/85 border border-amber-500/45 space-y-1.5">
              <div className="text-xs font-black text-amber-300">السبب:</div>
              <p className="text-sm font-bold text-white leading-relaxed whitespace-pre-wrap">
                {identityFixNotice.reason}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0D0102]/80 border border-amber-500/35 space-y-1">
              <div className="text-xs font-black text-white">
                عندك يومين تعدّل اسمك ورقم لجنتك الصح
              </div>
              <div className="text-[11px] font-bold text-amber-200">
                آخر ميعاد: <span dir="ltr">{identityFixDeadlineLabel}</span>
              </div>
              <p className="text-[11px] text-[#E8D6D6]/80 leading-relaxed">
                لو عدّلتهم من «تعديل بياناتك» التحذير بيتشال لوحده. لو ماعدلتهمش، الحساب هيتوقف
                عن الامتحانات.
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleDismissIdentityFix(true)}
              className="touch-press main-cta-btn shine-sweep w-full py-3.5 text-sm font-black cursor-pointer"
            >
              تعديل بياناتي الآن ←
            </button>
            <button
              type="button"
              onClick={() => handleDismissIdentityFix(false)}
              className="touch-press w-full py-2.5 rounded-2xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-[#E8D6D6] hover:text-white cursor-pointer"
            >
              هعدّل بعدين
            </button>
          </div>
        </div>
      )}

      {!isAndroidBrowserBlocked &&
        studentIdentity &&
        !studentIdentity.branch &&
        !showEditIdentity &&
        !studentBlocked &&
        !unackedWarning &&
        step !== AppStep.ADMIN && (
          <TrackPrompt
            onPick={handlePickTrack}
            onOpenAdmin={() => setShowAdminLogin(true)}
          />
        )}

      {!isAndroidBrowserBlocked &&
        !challengeIdentity &&
        challengeJoinCode &&
        !guestJoinDismissed && (
          <Suspense fallback={null}>
            <ChallengeGuestJoin
              code={challengeJoinCode}
              onJoin={(identity) => {
                saveGuestIdentity(identity);
                setGuestIdentity(identity);
                setStep(AppStep.CHALLENGE);
              }}
              onFullSignup={() => setGuestJoinDismissed(true)}
            />
          </Suspense>
        )}

      {!isAndroidBrowserBlocked && !challengeIdentity && !(challengeJoinCode && !guestJoinDismissed) && (
        <StudentIdentityGate
          onSave={(identity) => {
            const withKey = {
              ...identity,
              profileKey: identity.profileKey || buildProfileKey(identity.name, identity.committee),
            };
            saveIdentity(withKey);
            setStudentIdentity(withKey);
            void recordGeneralVisitorEntry(identity, false);
            if (identity.branch === 'BANKS' || identity.branch === 'PROJECTS') {
              setSelectedBranch(identity.branch);
            }
          }}
        />
      )}

      {!isAndroidBrowserBlocked && studentIdentity && showEditIdentity && !studentBlocked && !unackedWarning && (
        <StudentIdentityGate
          initialIdentity={studentIdentity}
          onSave={handleEditStudentIdentity}
          onCancel={() => setShowEditIdentity(false)}
        />
      )}

      {showInfoModal && (
        <Suspense fallback={null}>
          <InfoModal onClose={() => setShowInfoModal(false)} />
        </Suspense>
      )}

      {/* Minimal Translucent Sticky Navigation Bar */}
      <header className="sticky top-0 z-50 w-full backdrop-blur-xl bg-[#0D0102]/95 border-b border-white/[0.1]">
        <div className="max-w-5xl lg:max-w-7xl mx-auto px-3 sm:px-5 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Right (RTL Start): Clean Brand Mark */}
          <button
            type="button"
            onClick={goHome}
            className="touch-press flex items-center gap-2.5 select-none cursor-pointer group shrink-0"
            title="الصفحة الرئيسية"
          >
            <ThemeLogo
              variant="full"
              alt="EXAM COMMUNITY"
              width={72}
              height={34}
              darkClassName="h-8 sm:h-9 lg:h-11 w-auto object-contain bg-transparent group-hover:drop-shadow-[0_0_12px_rgba(255,75,75,0.45)] transition-all"
              lightClassName="h-8 sm:h-9 lg:h-11 w-auto object-contain bg-transparent"
            />
          </button>

          {/* Center: Clean Ghost Nav Links (Desktop) */}
          {step !== AppStep.ADMIN && (
            <nav className="hidden md:flex items-center gap-1 lg:gap-2" aria-label="التنقل السريع">
              <button
                type="button"
                onClick={goHome}
                className={`px-3 lg:px-4 py-1.5 lg:py-2 rounded-lg text-xs lg:text-sm font-bold transition-colors cursor-pointer ${
                  step === AppStep.GRADE_SELECTION
                    ? 'bg-white/[0.08] text-white'
                    : 'text-[#E8D6D6]/70 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                الصفحة الرئيسية
              </button>
              <button
                type="button"
                onClick={() => setStep(AppStep.QUIZ_ANSWERS)}
                className={`px-3 lg:px-4 py-1.5 lg:py-2 rounded-lg text-xs lg:text-sm font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  step === AppStep.QUIZ_ANSWERS
                    ? 'bg-white/[0.08] text-white'
                    : 'text-[#E8D6D6]/70 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <span>الكويزات</span>
                {quizzes.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-[10px] lg:text-[11px] font-black text-[#E8D6D6] leading-none">
                    {quizzes.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowCalendarModal(true)}
                className="px-3 lg:px-4 py-1.5 lg:py-2 rounded-lg text-xs lg:text-sm font-bold text-[#E8D6D6]/70 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <span>الكالندر</span>
                {upcomingCalendarEvents.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#D90D0D]/30 text-[#FFD6D6] text-[10px] lg:text-[11px] font-black leading-none">
                    {upcomingCalendarEvents.length}
                  </span>
                )}
              </button>
              {studentIdentity && (
                <button
                  type="button"
                  onClick={() => setStep(AppStep.MISTAKES_QUEUE)}
                  className={`px-3 lg:px-4 py-1.5 lg:py-2 rounded-lg text-xs lg:text-sm font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                    step === AppStep.MISTAKES_QUEUE
                      ? 'bg-white/[0.08] text-white'
                      : 'text-[#E8D6D6]/70 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <span>أسئلة بتغلطها</span>
                  {(() => {
                    const cnt = getActiveMistakes(
                      studentProfile?.adaptiveMistakes ?? loadLocalStudentProfile(studentIdentity).adaptiveMistakes
                    ).length;
                    return cnt > 0 ? (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#D90D0D]/35 text-[#FFD6D6] text-[10px] lg:text-[11px] font-black leading-none">
                        {cnt}
                      </span>
                    ) : null;
                  })()}
                </button>
              )}
              {studentIdentity && (
                <button
                  type="button"
                  onClick={() => {
                    setChallengeJoinCode(null);
                    setStep(AppStep.CHALLENGE);
                  }}
                  className={`px-3 lg:px-4 py-1.5 lg:py-2 rounded-lg text-xs lg:text-sm font-bold transition-colors cursor-pointer ${
                    step === AppStep.CHALLENGE
                      ? 'bg-white/[0.08] text-white'
                      : 'text-[#E8D6D6]/70 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  تحدي الأصدقاء
                </button>
              )}
              {studentIdentity && (
                <button
                  type="button"
                  onClick={() => setStep(AppStep.FRIENDS)}
                  className={`px-3 lg:px-4 py-1.5 lg:py-2 rounded-lg text-xs lg:text-sm font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                    step === AppStep.FRIENDS
                      ? 'bg-white/[0.08] text-white'
                      : 'text-[#E8D6D6]/70 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <span>الأصدقاء</span>
                  {friendsBadge.incoming + friendsBadge.unread > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#D90D0D]/35 text-[#FFD6D6] text-[10px] lg:text-[11px] font-black leading-none">
                      {friendsBadge.incoming + friendsBadge.unread}
                    </span>
                  )}
                </button>
              )}
            </nav>
          )}

          {/* Left (RTL End): Minimal Utilities */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleThemeToggle}
              className="touch-press h-9 px-1.5 rounded-full flex items-center gap-1.5 border border-white/[0.14] bg-white/[0.06] text-[#E8D6D6]/90 hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B]"
              title={theme === 'light' ? 'التبديل للثيم الداكن' : 'التبديل للثيم الفاتح (Mint)'}
              aria-label={theme === 'light' ? 'تبديل للثيم الداكن' : 'تبديل للثيم الفاتح'}
              aria-pressed={theme === 'light'}
            >
              <span className="relative w-11 h-6 rounded-full bg-black/25 border border-white/10 p-0.5 flex items-center">
                <span
                  data-squashing={themeSquashing ? 'true' : 'false'}
                  className={`toggle-squash-knob w-5 h-5 rounded-full flex items-center justify-center shadow-sm ${
                    theme === 'light'
                      ? 'translate-x-0 bg-[#149682] text-white'
                      : '-translate-x-5 bg-[#F4F0F0] text-[#8A0A0A]'
                  }`}
                >
                  {theme === 'light' ? (
                    <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="4" />
                      <path d="M12 2v2M12 20v2m-7.07-15.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-15.66 5.66-1.41 1.41m14.14-14.14-1.41 1.41" />
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                    </svg>
                  )}
                </span>
              </span>
              <span className="hidden lg:inline text-xs font-bold pl-1.5">
                {theme === 'light' ? 'فاتح' : 'داكن'}
              </span>
            </button>

            <a
              href={communityGroupUrl(siteSettings.header.whatsappUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-press w-9 h-9 rounded-full flex items-center justify-center text-[#E8D6D6]/75 hover:text-white hover:bg-white/[0.07] transition-colors shrink-0"
              title="قناة التحديثات"
              aria-label="WhatsApp"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.017-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
              </svg>
            </a>

            {challengeIdentity && (
              <button
                type="button"
                onClick={() => setInboxOpen(true)}
                className="touch-press relative w-9 h-9 rounded-full flex items-center justify-center text-[#E8D6D6]/75 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
                title="الطلبات"
                aria-label="الطلبات"
              >
                <span className="text-base leading-none">📥</span>
                {friendsBadge.incoming + friendsBadge.invites > 0 && (
                  <span className="absolute -top-0.5 -left-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D90D0D] text-white text-[9px] font-black flex items-center justify-center">
                    {friendsBadge.incoming + friendsBadge.invites}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowNotifDrawer(true);
                setHasUnreadNotifs(false);
                void fetchNotificationHistory().then((history) => {
                  if (history.length > 0) setNotifications(history);
                });
              }}
              className="touch-press relative w-9 h-9 rounded-full flex items-center justify-center text-[#E8D6D6]/75 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
              title="الإشعارات"
              aria-label="الإشعارات"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {(hasUnreadNotifs || notifications.length > 0) && (
                <span
                  className={`absolute top-2 right-2 w-2 h-2 rounded-full bg-[#FF4B4B] ${
                    hasUnreadNotifs ? 'animate-ping' : ''
                  }`}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowInfoModal(true)}
              className="hidden sm:flex touch-press w-9 h-9 rounded-full items-center justify-center text-[#E8D6D6]/75 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
              title="عن المنصة"
              aria-label="عن المنصة"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="16" x2="12" y2="12"></line>
                <line x1="12" y1="8" x2="12.01" y2="8"></line>
              </svg>
            </button>

            {studentIdentity && step !== AppStep.ADMIN && (
              <button
                type="button"
                onClick={() => setStep(AppStep.STUDENT_PROFILE)}
                className="touch-press flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-xs font-bold text-[#E8D6D6] hover:text-white transition-colors cursor-pointer shrink-0"
                title="بروفايلي وإحصائياتي"
                aria-label="بروفايلي وإحصائياتي"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#FF4B4B]">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span className="hidden sm:inline max-w-[110px] truncate text-white">{studentIdentity.name}</span>
              </button>
            )}

            {step !== AppStep.ADMIN && !hideAdminEntryOnAndroid && (
              <button
                type="button"
                onClick={() => setShowAdminLogin(true)}
                className="touch-press h-9 px-3 rounded-full border border-white/[0.1] hover:border-white/25 text-[11px] font-bold text-[#E8D6D6]/75 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
              >
                الإدارة
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Quiet Inline Next-Event Ticker Pill (Shown only when upcoming events exist) */}
      {upcomingCalendarEvents.length > 0 &&
        step !== AppStep.ADMIN &&
        step !== AppStep.EXAM_MCQ &&
        step !== AppStep.EXAM_TF &&
        step !== AppStep.EXAM_ESSAY &&
        step !== AppStep.GRADING && (
          <div className="relative z-40 px-3 pt-2.5 flex justify-center">
            <button
              type="button"
              onClick={() => setShowCalendarModal(true)}
              className="touch-press max-w-full inline-flex items-center gap-2 rounded-full bg-[#160305]/90 hover:bg-[#220508] border border-white/[0.08] hover:border-[#FF4B4B]/40 px-3.5 py-1.5 text-right cursor-pointer transition-colors shadow-[0_6px_18px_rgba(0,0,0,0.35)]"
            >
              <span className="w-2 h-2 rounded-full bg-[#FF4B4B] shrink-0" />
              <span className="text-[10px] font-black text-[#FF4B4B] shrink-0">
                {getDaysLeftBadge(upcomingCalendarEvents[0].date)}
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-white truncate max-w-[200px] sm:max-w-[360px]">
                {upcomingCalendarEvents[0].title}
              </span>
              {upcomingCalendarEvents.length > 1 && (
                <span className="text-[10px] font-bold text-[#E8D6D6]/80 shrink-0">
                  +{upcomingCalendarEvents.length - 1}
                </span>
              )}
              <span className="text-[11px] text-[#E8D6D6]/80 shrink-0">←</span>
            </button>
          </div>
        )}

      {challengeIdentity &&
        step !== AppStep.CHALLENGE &&
        step !== AppStep.FRIENDS &&
        step !== AppStep.EXAM_MCQ &&
        step !== AppStep.EXAM_TF &&
        step !== AppStep.EXAM_ESSAY && (
        <FriendRequestsCard identity={challengeIdentity} onOpenFriends={() => setStep(AppStep.FRIENDS)} />
      )}

      <main className="flex-1 flex flex-col items-center justify-center p-2.5 sm:p-5 lg:px-8 lg:py-6 relative z-10 min-h-[82dvh]">
        <Suspense fallback={<LoadingSpinner />}>

        {step === AppStep.GRADE_SELECTION && (
          <GradeSelection
            onSelect={handleGradeSelect}
            availableGrades={siteSettings.gradesSection.items.filter(g => g.enabled).map(g => g.grade)}
            onOpenInfo={() => setShowInfoModal(true)}
            onOpenProfile={studentIdentity ? () => setStep(AppStep.STUDENT_PROFILE) : undefined}
            onOpenMistakesQueue={studentIdentity ? () => setStep(AppStep.MISTAKES_QUEUE) : undefined}
            remainingMistakesCount={
              studentIdentity
                ? getActiveMistakes(
                    studentProfile?.adaptiveMistakes ?? loadLocalStudentProfile(studentIdentity).adaptiveMistakes
                  ).length
                : 0
            }
            onEditIdentity={studentIdentity ? () => setShowEditIdentity(true) : undefined}
            onOpenQuizAnswers={() => setStep(AppStep.QUIZ_ANSWERS)}
            onOpenCalendar={() => setShowCalendarModal(true)}
            upcomingEventsCount={upcomingCalendarEvents.length}
            quizzesCount={quizzes.length}
            onOpenChallenge={
              studentIdentity
                ? () => {
                    setChallengeJoinCode(null);
                    setStep(AppStep.CHALLENGE);
                  }
                : undefined
            }
            studentName={studentIdentity?.name}
            studentCommittee={studentIdentity?.committee}
            totalBankCount={totalGrade2Count}
            siteSettings={siteSettings}
            studentsToday={todayStudents}
            nextExam={nextExamEvent}
          />
        )}

        {step === AppStep.CHALLENGE && challengeIdentity && (
          <ChallengeHub
            key={challengeJoinCode || 'hub'}
            identity={challengeIdentity}
            allQuestions={allQuestions}
            siteSettings={siteSettings}
            initialJoinCode={challengeJoinCode}
            onExit={() => {
              setChallengeJoinCode(null);
              if (typeof window !== 'undefined' && window.location.search.includes('challenge=')) {
                window.history.replaceState({}, '', window.location.pathname);
              }
              // A guest has no home yet: drop the guest seat so the normal
              // registration gate comes back.
              if (!studentIdentity) {
                clearGuestIdentity();
                setGuestIdentity(null);
              }
              goHome();
            }}
            onProfileAttemptAdded={() => {
              if (studentIdentity) setStudentProfile(loadLocalStudentProfile(studentIdentity));
            }}
          />
        )}

        {inboxOpen && challengeIdentity && (
          <InboxSheet
            identity={challengeIdentity}
            onClose={() => setInboxOpen(false)}
            onEnterRoom={(code) => {
              setInboxOpen(false);
              setChallengeJoinCode(code);
              setStep(AppStep.CHALLENGE);
            }}
            onOpenFriends={() => setStep(AppStep.FRIENDS)}
          />
        )}

        {step === AppStep.FRIENDS && challengeIdentity && (
          <FriendsPage
            identity={challengeIdentity}
            initialFriendQuery={friendDeepLink}
            allQuestions={allQuestions}
            siteSettings={siteSettings}
            onEnterRoom={(code) => {
              setChallengeJoinCode(code);
              setStep(AppStep.CHALLENGE);
            }}
            onExit={goHome}
          />
        )}

        {step === AppStep.STUDENT_PROFILE && studentIdentity && (
          <StudentProfileView
            profile={studentProfile || loadLocalStudentProfile(studentIdentity)}
            onBack={goHome}
            onStartExam={goHome}
            onOpenMistakesQueue={() => setStep(AppStep.MISTAKES_QUEUE)}
            onEditIdentity={() => setShowEditIdentity(true)}
          />
        )}

        {step === AppStep.MISTAKES_QUEUE && studentIdentity && (
          <MistakesQueueView
            adaptiveState={(studentProfile || loadLocalStudentProfile(studentIdentity)).adaptiveMistakes}
            questionBank={Object.values(allQuestions).flat()}
            onBack={goHome}
            onStartExam={goHome}
            onPracticeMistakes={startMistakesPractice}
          />
        )}

        {step === AppStep.QUIZ_ANSWERS && (
          <QuizAnswersView
            quizzes={quizzes}
            onBack={goHome}
            initialGrade={selectedGrade}
            initialBranch={selectedBranch}
            studentBranch={studentIdentity?.branch ?? null}
            onSelectStudentBranch={handleSelectStudentBranch}
          />
        )}

        {step === AppStep.SUBJECT_SELECTION && (
          <SubjectSelection
            grade={selectedGrade || '2'}
            branch={selectedBranch}
            onSelectBranch={setSelectedBranch}
            onSelect={handleSubjectSelect}
            onBack={() => setStep(AppStep.GRADE_SELECTION)}
            onChangeGrade={() => setStep(AppStep.GRADE_SELECTION)}
            subjectCounts={subjectCountsForSelectedGrade}
            siteSettings={siteSettings}
            gradeTitle={siteSettings.gradesSection.items.find(g => g.grade === (selectedGrade || '2'))?.title}
          />
        )}

        {step === AppStep.MODE_SELECTION && (
          <div className="w-full max-w-4xl mx-auto flex flex-col gap-5 sm:gap-7 py-2 px-0.5 sm:px-1 pb-24 lg:pb-6">
            {/* Top Subject Mission Bar (Parallax Header Collapse + Shared-Element Morph) */}
            <div
              style={{ viewTransitionName: 'subject-hero', ...parallaxHeader.style }}
              className="red-glass-panel holo-border rounded-2xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3 animate-pop-spring relative overflow-hidden"
            >
              <div
                className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full blur-[70px] opacity-45"
                style={{ background: 'radial-gradient(circle, #D90D0D 0%, transparent 72%)' }}
              />
              <div className="flex items-center gap-3 min-w-0 relative z-10">
                <button
                  onClick={() => setStep(AppStep.SUBJECT_SELECTION)}
                  className="touch-press flex items-center gap-1.5 text-white bg-[#2A0306] hover:bg-[#D90D0D] border border-[#FF4B4B]/35 px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl cursor-pointer shrink-0 text-xs sm:text-sm font-black transition-all"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="19" y1="12" x2="5" y2="12"></line>
                    <polyline points="12 19 5 12 12 5"></polyline>
                  </svg>
                  <span>تغيير المادة</span>
                </button>

                {/* A secondary offer, not the main action: straight to the
                    challenge page from the exam setup screen. */}
                {challengeIdentity && (
                  <button
                    onClick={() => {
                      setChallengeJoinCode(null);
                      setStep(AppStep.CHALLENGE);
                    }}
                    title="افتح صفحة التحدي"
                    className="touch-press flex items-center gap-1.5 bg-transparent hover:bg-[#2A0306] text-[#E8D6D6] hover:text-white border border-[#FF4B4B]/30 px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl cursor-pointer shrink-0 text-[11px] sm:text-xs font-black transition-all"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M13 2 4 14h6l-1 8 9-12h-6z" />
                    </svg>
                    <span>تحدي الأصدقاء</span>
                  </button>
                )}

                <div className="text-right min-w-0">
                  <span className="text-[11px] font-medium text-[#E8D6D6] block">إعداد الامتحان</span>
                  <h2 className="text-lg sm:text-2xl font-black text-white truncate">
                    {selectedSubject
                      ? getSubjectsForGrade(siteSettings, selectedGrade || '2').find((s) => s.id === selectedSubject)?.title ||
                        SUBJECT_NAMES_AR[selectedSubject] ||
                        selectedSubject
                      : 'بنك الأسئلة'}
                  </h2>
                </div>
              </div>

              {questionPool.length > 0 && (
                <div className="relative z-10 flex items-center gap-1.5 sm:gap-2 flex-wrap w-full sm:w-auto text-[11px] sm:text-xs font-black">
                  <span className="px-2.5 sm:px-3 py-1 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A]">
                    الإجمالي: {displayedQuestionPool.length}
                  </span>
                  <span className="px-2.5 sm:px-3 py-1 rounded-2xl bg-[#2A0306]/85 border border-[#FF4B4B]/25 text-[#E8D6D6]">
                    {displayedQuestionPool.filter(q => q.type === 'MCQ').length} اختيارات
                  </span>
                  <span className="px-2.5 sm:px-3 py-1 rounded-2xl bg-[#2A0306]/85 border border-[#FF4B4B]/25 text-[#E8D6D6]">
                    {displayedQuestionPool.filter(q => q.type === 'TF').length} صح وغلط
                  </span>
                  {displayedQuestionPool.some(q => q.type === 'ESSAY') && (
                    <span className="px-2.5 sm:px-3 py-1 rounded-2xl bg-[#2A0306]/85 border border-[#FF4B4B]/25 text-[#E8D6D6]">
                      {displayedQuestionPool.filter(q => q.type === 'ESSAY').length} ترجمة
                    </span>
                  )}
                </div>
              )}
            </div>

            {questionPool.length === 0 ? (
              <div className="red-glass-panel holo-border rounded-2xl p-8 sm:p-10 text-center space-y-5 flex flex-col items-center max-w-xl mx-auto animate-pop-spring">
                <div className="w-20 h-20">
                  <Glossy3DObject type="folder" className="w-full h-full" />
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-white">{activeSubjectTitle}</h3>
                <p className="text-sm sm:text-base text-[#E8D6D6] leading-relaxed text-center">
                  {hasPdfSummary
                    ? `ملفات PDF مادة "${activeSubjectTitle}" جاهزة للتحميل من هنا، والأسئلة هتتضاف قريباً!`
                    : `عذراً، لا توجد أسئلة مضافة حالياً في مادة "${activeSubjectTitle}". سيتم إضافتها قريباً!`}
                </p>
                {hasPdfSummary && (
                  <button
                    onClick={() => {
                      setActivePdfIdx(0);
                      setShowPdfModal(true);
                    }}
                    className="touch-press neon-glow-btn-primary shine-sweep py-3.5 px-8 w-full cursor-pointer font-black"
                  >
                    PDF المادة ({subjectPdfs.length}) ←
                  </button>
                )}
                <button
                  onClick={() => setStep(AppStep.SUBJECT_SELECTION)}
                  className="touch-press main-cta-btn shine-sweep py-3.5 px-8 w-full cursor-pointer"
                >
                  العودة لاختيار مادة أخرى
                </button>
              </div>
            ) : (
              <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Configuration Control Deck */}
                <div className="lg:col-span-5 flex flex-col gap-4 animate-pop-spring" style={{ animationDelay: '70ms' }}>
                  <div className="red-glass-panel holo-border rounded-2xl p-4 sm:p-6 space-y-5">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-[11px] sm:text-xs font-black text-white bg-[#D90D0D]/30 border border-[#FF4B4B]/45 px-2.5 py-0.5 rounded-2xl">
                          {config.questionTimer === 0 ? 'مفتوح ∞' : `${config.questionTimer} ثانية`}
                        </span>
                        <h3 className="text-white font-black text-sm sm:text-base flex items-center gap-1.5">
                          <span>✦</span>
                          <span>وقت السؤال</span>
                        </h3>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {[0, 5, 10, 15, 20, 30].map(time => {
                          const active = config.questionTimer === time;
                          return (
                            <button
                              key={time}
                              onClick={() => setConfig({ ...config, questionTimer: time })}
                              className={`touch-press py-2 sm:py-2.5 px-2 rounded-2xl font-black text-xs transition-all cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_18px_rgba(255,75,75,0.45)]'
                                  : 'bg-[#2A0306]/75 border border-[#FF4B4B]/25 text-[#E8D6D6] hover:border-[#FF4B4B] hover:text-white'
                              }`}
                            >
                              {time === 0 ? 'بدون وقت ∞' : `${time} ث`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#FF4B4B]/20 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]">
                          أقصى عدد: {displayedQuestionPool.length}
                        </span>
                        <h3 className="text-white font-black text-sm sm:text-base flex items-center gap-1.5">
                          <span>✦</span>
                          <span>عدد الأسئلة</span>
                        </h3>
                      </div>

                      <div className="flex items-center justify-between gap-3 bg-[#0D0102]/80 border border-[#FF4B4B]/30 rounded-2xl p-2">
                        <button
                          type="button"
                          onClick={() => setCustomCount(c => Math.max(1, c - 1))}
                          className="touch-press w-10 h-10 rounded-xl bg-[#2A0306] hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white font-black text-xl transition-all cursor-pointer"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={displayedQuestionPool.length}
                          value={customCount}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            if (!isNaN(val)) setCustomCount(Math.min(Math.max(1, val), displayedQuestionPool.length));
                          }}
                          className="bg-transparent text-white w-20 text-center text-xl sm:text-2xl font-black outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setCustomCount(c => Math.min(displayedQuestionPool.length, c + 1))}
                          className="touch-press w-10 h-10 rounded-xl bg-[#2A0306] hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white font-black text-xl transition-all cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      <input
                        type="range"
                        min={1}
                        max={Math.max(1, displayedQuestionPool.length)}
                        value={customCount}
                        onChange={(e) => setCustomCount(parseInt(e.target.value) || 1)}
                        className="w-full cyber-range cursor-pointer"
                      />

                      <div className="flex flex-wrap gap-1.5 sm:gap-2 justify-center">
                        {[10, 20, 30, displayedQuestionPool.length]
                          .filter((v, i, arr) => v > 0 && v <= displayedQuestionPool.length && arr.indexOf(v) === i)
                          .map(preset => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setCustomCount(preset)}
                              className={`touch-press px-2.5 sm:px-3 py-1 rounded-2xl text-[11px] font-black transition-all cursor-pointer border ${
                                customCount === preset
                                  ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                                  : 'bg-[#2A0306] text-[#E8D6D6] border-[#FF4B4B]/25 hover:border-[#FF4B4B]'
                              }`}
                            >
                              {preset === displayedQuestionPool.length ? `الكل (${preset})` : `${preset} سؤال`}
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>

                  {/* Filters & Toggles */}
                  <div className="red-glass-panel rounded-2xl p-3.5 sm:p-5 space-y-2.5">
                    <div
                      id="blind-mode-toggle-card"
                      className={`flex items-center justify-between p-3 sm:p-3.5 rounded-2xl border transition-all ${
                        blindMode
                          ? 'bg-[#D90D0D]/25 border-[#FF4B4B] shadow-[0_0_20px_rgba(217,13,13,0.28)]'
                          : 'bg-[#2A0306]/70 border-[#FF4B4B]/25'
                      }`}
                    >
                      <div className="text-right pr-1 min-w-0">
                        <span className="text-white font-black text-xs sm:text-sm flex items-center gap-1.5">
                          <span>وضع الاختبار الأعمى</span>
                        </span>
                        <span className="text-[10px] sm:text-[11px] text-[#E8D6D6]/85 block mt-0.5">
                          بدون إظهار صح أو غلط أو مؤثرات أثناء الحل — النتيجة والتصحيح بعد التسليم فقط
                        </span>
                      </div>
                      <button
                        id="blind-mode-toggle-btn"
                        type="button"
                        role="switch"
                        aria-checked={blindMode}
                        aria-label="وضع الاختبار الأعمى"
                        onClick={() => setBlindMode((prev) => !prev)}
                        className={`w-14 h-7 rounded-full transition-colors relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] shrink-0 cursor-pointer ${
                          blindMode ? 'bg-[#D90D0D]' : 'bg-[#0D0102] border border-[#FF4B4B]/30'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-[#F4F0F0] shadow-md transition-transform duration-200 ${
                            blindMode ? 'translate-x-7' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {(questionPool.some(q => q.isImportant) || (selectedGrade === '2' && selectedSubject === 'ENGLISH')) && (
                      <>
                      {questionPool.some(q => q.isImportant) && (() => {
                        const impQuestions = questionPool.filter(q => q.isImportant);
                        const impMcqCount = impQuestions.filter(q => q.type === 'MCQ').length;
                        const impTfCount = impQuestions.filter(q => q.type === 'TF').length;
                        return (
                          <div
                            id="important-questions-toggle-card"
                            className={`flex items-center justify-between p-3 sm:p-3.5 rounded-2xl border transition-all ${
                              importantOnly
                                ? 'bg-[#D90D0D]/25 border-[#FF4B4B] shadow-[0_0_20px_rgba(217,13,13,0.28)]'
                                : 'bg-[#6E0508]/35 border-[#FF4B4B]/35'
                            }`}
                          >
                            <div className="text-right pr-1 min-w-0">
                              <span className="text-white font-black text-xs sm:text-sm flex items-center gap-1.5">
                                <span className="text-[#FF4B4B]">✦</span>
                                <span>الأسئلة الهامّة فقط ({impQuestions.length})</span>
                              </span>
                              <span className="text-[10px] sm:text-[11px] text-[#E8D6D6]/85 block mt-0.5">
                                {impMcqCount > 0 || impTfCount > 0
                                  ? `${impMcqCount} اختيارات · ${impTfCount} صح وغلط${importantOnly ? ' (مفعل الآن)' : ''}`
                                  : 'تصفية الامتحان للأسئلة المهمة فقط'}
                              </span>
                            </div>
                            <button
                              id="important-questions-toggle-btn"
                              type="button"
                              role="switch"
                              aria-checked={importantOnly}
                              aria-label="الأسئلة الهامّة فقط"
                              onClick={() => {
                                const next = !importantOnly;
                                setImportantOnly(next);
                                if (next && customCount > impQuestions.length && impQuestions.length > 0) {
                                  setCustomCount(impQuestions.length);
                                }
                              }}
                              className={`w-14 h-7 rounded-full transition-colors relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] shrink-0 cursor-pointer ${
                                importantOnly ? 'bg-[#D90D0D]' : 'bg-[#0D0102] border border-[#FF4B4B]/30'
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-[#F4F0F0] shadow-md transition-transform duration-200 ${
                                  importantOnly ? 'translate-x-7' : ''
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })()}

                      {selectedGrade === '2' && selectedSubject === 'ENGLISH' && (
                        <>
                          <div className="flex items-center justify-between bg-[#2A0306]/70 p-3 sm:p-3.5 rounded-2xl border border-[#FF4B4B]/25">
                            <div className="text-right pr-1">
                              <span className="text-white font-black text-xs sm:text-sm block">الأسئلة الملغية</span>
                              <span className="text-[10px] sm:text-[11px] text-[#E8D6D6]/75">إدراج الأسئلة الملغية في الامتحان</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIncludeCancelledQuestions(!includeCancelledQuestions)}
                              className={`w-14 h-7 rounded-full transition-colors relative focus:outline-none shrink-0 cursor-pointer ${
                                includeCancelledQuestions ? 'bg-[#D90D0D]' : 'bg-[#0D0102] border border-[#FF4B4B]/30'
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-[#F4F0F0] shadow-md transition-transform duration-200 ${
                                  includeCancelledQuestions ? 'translate-x-7' : ''
                                }`}
                              />
                            </button>
                          </div>

                          <div className="flex items-center justify-between bg-[#2A0306]/70 p-3 sm:p-3.5 rounded-2xl border border-[#FF4B4B]/25">
                            <div className="text-right pr-1">
                              <span className="text-white font-black text-xs sm:text-sm block">الأسئلة المقالية (الترجمة)</span>
                              <span className="text-[10px] sm:text-[11px] text-[#E8D6D6]/75">تضمين سؤالين ترجمة في الشامل</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIncludeEssayQuestions(!includeEssayQuestions)}
                              className={`w-14 h-7 rounded-full transition-colors relative focus:outline-none shrink-0 cursor-pointer ${
                                includeEssayQuestions ? 'bg-[#D90D0D]' : 'bg-[#0D0102] border border-[#FF4B4B]/30'
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-[#F4F0F0] shadow-md transition-transform duration-200 ${
                                  includeEssayQuestions ? 'translate-x-7' : ''
                                }`}
                              />
                            </button>
                          </div>
                        </>
                      )}
                      </>
                    )}
                  </div>
                </div>

                {/* RIGHT/MAIN: Exam Modes + Resources */}
                <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 animate-pop-spring" style={{ animationDelay: '110ms' }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg sm:text-2xl font-black text-white">
                        اختر <span className="red-glow-underline">نوع الامتحان</span>
                      </h3>
                      {importantOnly && (
                        <span className="px-2.5 py-1 rounded-full bg-[#D90D0D] text-white text-[10px] sm:text-xs font-black border border-[#FF4B4B]/60">
                          ✦ المهم فقط ({displayedQuestionPool.length})
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold text-[#E8D6D6]">اضغط للبدء فوراً</span>
                  </div>

                  {/* 2-Column Mobile & Desktop Bento Grid */}
                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    <TiltCard
                      onClick={() => startExam('FULL')}
                      maxTilt={8}
                      style={{ animationDelay: '140ms' }}
                      className="col-span-2 sm:col-span-1 animate-pop-spring touch-press glass-card holo-border glass-card-hover shine-sweep shine-auto rounded-2xl p-4 sm:p-6 text-right flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 sm:min-h-[168px] cursor-pointer group overflow-hidden"
                    >
                      <div className="flex items-center sm:items-start justify-between relative z-10 shrink-0">
                        <span className="bg-[#F4F0F0] text-[#8A0A0A] rounded-2xl w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center shadow-[0_0_22px_rgba(255,75,75,0.45)] group-hover:scale-110 transition-transform">
                          <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
                            <path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" />
                          </svg>
                        </span>
                        <span className="hidden sm:inline-block px-2.5 py-1 rounded-2xl bg-[#D90D0D]/30 border border-[#FF4B4B]/50 text-white text-[10px] font-black">
                          ✦ الأكثر شمولاً
                        </span>
                      </div>
                      <div className="relative z-10 flex-1 sm:mt-4">
                        <h4 className="text-base sm:text-xl font-black text-white">امتحان شامل</h4>
                        <p className="text-[#E8D6D6]/85 text-[11px] sm:text-xs mt-0.5 sm:mt-1">كوكتيل أسئلة (اختيارات + صح وغلط + مقالي)</p>
                      </div>
                      <span className="sm:hidden text-[#F4F0F0] text-lg font-black shrink-0">←</span>
                    </TiltCard>

                    <TiltCard
                      onClick={() => startExam('MCQ')}
                      maxTilt={8}
                      style={{ animationDelay: '190ms' }}
                      className="animate-pop-spring touch-press glass-card glass-card-hover shine-sweep rounded-2xl p-4 sm:p-6 text-right flex flex-col justify-between min-h-[136px] sm:min-h-[168px] cursor-pointer group overflow-hidden"
                    >
                      <div className="flex items-start justify-between relative z-10">
                        <span className="bg-[#F4F0F0] text-[#8A0A0A] rounded-2xl w-11 h-11 sm:w-14 sm:h-14 flex items-center justify-center shadow-[0_0_18px_rgba(255,75,75,0.35)] group-hover:scale-110 transition-transform">
                          <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 sm:w-6 sm:h-6">
                            <path d="M4 6h2v2H4V6zm0 5h2v2H4v-2zm0 5h2v2H4v-2zm4-10h12v2H8V6zm0 5h12v2H8v-2zm0 5h12v2H8v-2z" />
                          </svg>
                        </span>
                        <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-2xl bg-[#2A0306] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[9px] sm:text-[10px] font-black">
                          MCQ
                        </span>
                      </div>
                      <div className="relative z-10 mt-3 sm:mt-4">
                        <h4 className="text-sm sm:text-xl font-black text-white">اختيارات فقط</h4>
                        <p className="text-[#E8D6D6]/80 text-[10px] sm:text-xs mt-0.5 sm:mt-1 line-clamp-2">أسئلة الاختيار من متعدد</p>
                      </div>
                    </TiltCard>

                    <TiltCard
                      onClick={() => startExam('TF')}
                      maxTilt={8}
                      style={{ animationDelay: '240ms' }}
                      className="animate-pop-spring touch-press glass-card glass-card-hover shine-sweep rounded-2xl p-4 sm:p-6 text-right flex flex-col justify-between min-h-[136px] sm:min-h-[168px] cursor-pointer group overflow-hidden"
                    >
                      <div className="flex items-start justify-between relative z-10">
                        <span className="bg-[#F4F0F0] text-[#8A0A0A] rounded-2xl w-11 h-11 sm:w-14 sm:h-14 flex items-center justify-center shadow-[0_0_18px_rgba(255,75,75,0.35)] group-hover:scale-110 transition-transform font-black text-lg sm:text-xl">
                          ✓
                        </span>
                        <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-2xl bg-[#2A0306] border border-[#FF4B4B]/30 text-[#E8D6D6] text-[9px] sm:text-[10px] font-black">
                          T / F
                        </span>
                      </div>
                      <div className="relative z-10 mt-3 sm:mt-4">
                        <h4 className="text-sm sm:text-xl font-black text-white">صح و غلط فقط</h4>
                        <p className="text-[#E8D6D6]/80 text-[10px] sm:text-xs mt-0.5 sm:mt-1 line-clamp-2">أسئلة الصواب والخطأ</p>
                      </div>
                    </TiltCard>

                    {questionPool.some(q => q.type === 'ESSAY') && (
                      <TiltCard
                        onClick={() => startExam('TRANSLATION')}
                        maxTilt={8}
                        style={{ animationDelay: '290ms' }}
                        className="col-span-2 sm:col-span-1 animate-pop-spring touch-press glass-card glass-card-hover shine-sweep rounded-2xl p-4 sm:p-6 text-right flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-3 sm:gap-0 sm:min-h-[168px] cursor-pointer group overflow-hidden"
                      >
                        <div className="flex items-start justify-between relative z-10 shrink-0">
                          <span className="bg-[#F4F0F0] text-[#8A0A0A] rounded-2xl w-11 h-11 sm:w-14 sm:h-14 flex items-center justify-center shadow-[0_0_18px_rgba(255,75,75,0.35)] group-hover:scale-110 transition-transform font-black text-base sm:text-lg">
                            En
                          </span>
                          <span className="hidden sm:inline-block px-2.5 py-1 rounded-2xl bg-[#D90D0D]/30 border border-[#FF4B4B]/45 text-white text-[10px] font-black">
                            تقييم AI
                          </span>
                        </div>
                        <div className="relative z-10 flex-1 sm:mt-4">
                          <h4 className="text-base sm:text-xl font-black text-white">امتحان ترجمة فقط</h4>
                          <p className="text-[#E8D6D6]/80 text-[11px] sm:text-xs mt-0.5 sm:mt-1">ترجمة الجمل من الإنجليزية إلى العربية</p>
                        </div>
                        <span className="sm:hidden text-[#F4F0F0] text-lg font-black shrink-0">←</span>
                      </TiltCard>
                    )}
                  </div>

                  {/* Study Resources Dock (Questions Viewer + PDF) */}
                  <div className={`grid ${hasPdfSummary ? 'grid-cols-2' : 'grid-cols-1'} gap-3 sm:gap-4 animate-pop-spring`} style={{ animationDelay: '330ms' }}>
                    <button
                      onClick={() => setStep(AppStep.VIEW_QUESTIONS)}
                      className="touch-press group relative main-cta-btn shine-sweep rounded-2xl p-3.5 sm:p-5 flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-right cursor-pointer"
                    >
                      <span className="bg-[#8A0A0A] text-[#F4F0F0] rounded-2xl w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                        <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 sm:w-6 sm:h-6">
                          <path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z" />
                        </svg>
                      </span>
                      <div className="flex-1 select-none">
                        <h4 className="text-sm sm:text-lg font-black text-[#8A0A0A] leading-tight">الأسئلة بالإجابات</h4>
                        <p className="hidden sm:block text-[#8A0A0A]/80 text-xs mt-0.5">راجع كل الأسئلة والأجوبة الصح</p>
                      </div>
                    </button>

                    {hasPdfSummary && (
                      <button
                        onClick={() => {
                          setActivePdfIdx(0);
                          setShowPdfModal(true);
                        }}
                        className="touch-press group relative neon-glow-btn-primary shine-sweep rounded-2xl p-3.5 sm:p-5 flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-right cursor-pointer"
                      >
                        <span className="bg-[#F4F0F0] text-[#8A0A0A] rounded-2xl w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                          <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 sm:w-6 sm:h-6">
                            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zm1 7V3.5L18.5 7H15zm-7 4h8v2H8v-2zm0 4h5v2H8v-2z" />
                          </svg>
                        </span>
                        <div className="flex-1 select-none">
                          <h4 className="text-sm sm:text-lg font-black text-white leading-tight">
                            PDF المادة ({subjectPdfs.length})
                          </h4>
                          <p className="hidden sm:block text-white/85 text-xs mt-0.5">ملفات PDF ومذكرات المنهج</p>
                        </div>
                      </button>
                    )}
                  </div>

                  {/* Dynamic Study Videos Section (Google Drive + Uploaded Videos) */}
                  {subjectVideos.length > 0 && (
                    <div id="essay-videos-section" className="red-glass-panel rounded-2xl p-5 space-y-4 animate-pop-spring relative overflow-hidden" style={{ animationDelay: '410ms' }}>
                      <div className="flex items-center gap-3 border-b border-[#FF4B4B]/20 pb-3">
                        <span className="text-white text-xl">✦</span>
                        <div className="text-right">
                          <h3 className="text-base font-black text-white">
                            فيديوهات الشرح ({subjectVideos.length})
                          </h3>
                          <p className="text-[11px] text-[#E8D6D6]/80 font-medium">
                            اضغط لمشاهدة فيديوهات وشروحات المادة
                          </p>
                        </div>
                      </div>

                      <div className={`grid grid-cols-1 ${subjectVideos.length > 1 ? 'sm:grid-cols-2' : ''} gap-3`}>
                        {subjectVideos.map((vid, vIdx) => (
                          <button
                            key={vid.id}
                            type="button"
                            onClick={() => setActiveVideoRes(vid)}
                            className="touch-press group relative overflow-hidden glass-card shine-sweep rounded-2xl p-4 transition-all duration-300 flex justify-between items-center text-right cursor-pointer"
                          >
                            <div className="flex items-center gap-3.5 z-10 min-w-0">
                              <div className="bg-[#F4F0F0] text-[#8A0A0A] rounded-2xl w-11 h-11 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(255,75,75,0.4)] group-hover:scale-110 transition-transform text-sm font-black">
                                ▶
                              </div>
                              <div className="space-y-0.5 min-w-0">
                                <span className="inline-block bg-[#D90D0D]/30 text-white border border-[#FF4B4B]/40 text-[10px] font-black px-2 py-0.5 rounded-2xl">
                                  فيديو {vIdx + 1}
                                </span>
                                <h4 className="text-sm font-black text-white truncate">{vid.title}</h4>
                                {vid.description && (
                                  <p className="text-[11px] text-[#E8D6D6]/75 truncate">{vid.description}</p>
                                )}
                              </div>
                            </div>
                            <span className="text-[#FF4B4B] group-hover:-translate-x-1 transition-transform z-10 text-sm shrink-0">◀</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* Mobile Sticky Bottom Quick-Launch Thumb Bar */}
                  {questionPool.length > 0 && (
                    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 px-3 pt-2 pb-safe bg-gradient-to-t from-[#0D0102] via-[#0D0102]/95 to-transparent">
                      <div className="red-glass-panel holo-border rounded-2xl p-2 flex items-center gap-2 shadow-[0_-8px_30px_rgba(0,0,0,0.75)]">
                        <ProgressMorphButton
                          ref={startExamMagnetic.ref}
                          style={startExamMagnetic.style}
                          onPointerMove={startExamMagnetic.onPointerMove}
                          onPointerLeave={startExamMagnetic.onPointerLeave}
                          loading={startingExam}
                          loadingLabel="جاري التجهيز..."
                          onClick={() => {
                            setStartingExam(true);
                            window.setTimeout(() => {
                              setStartingExam(false);
                              startExam('FULL');
                            }, 180);
                          }}
                          className="touch-press main-cta-btn shine-sweep flex-1 py-2.5 px-3 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span>ابدأ امتحان شامل ({customCount})</span>
                          <span>←</span>
                        </ProgressMorphButton>
                        <button
                          onClick={() => setStep(AppStep.VIEW_QUESTIONS)}
                          className="touch-press px-3.5 py-2.5 rounded-2xl bg-[#2A0306] border border-[#FF4B4B]/40 text-white font-black text-xs flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <span>الأسئلة</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              </>
            )}
          </div>
        )}

        {(step === AppStep.EXAM_MCQ || step === AppStep.EXAM_TF || step === AppStep.EXAM_ESSAY) && (
          <ExamPaper
            questions={currentQuestions}
            currentSectionTitle={
              step === AppStep.EXAM_MCQ ? 'أسئلة الاختيار من متعدد' :
              step === AppStep.EXAM_TF ? 'أسئلة الصواب والخطأ' :
              selectedSubject === 'ENGLISH' ? 'الترجمة إلى العربية' : 'الأسئلة المقالية'
            }
            answers={userAnswers}
            onAnswer={handleAnswer}
            onNext={handleNextSection}
            isLastSection={isLastSection}
            totalQuestionsCount={examQuestions.length}
            timerSeconds={config.questionTimer}
            blindMode={blindMode}
            onExit={() => {
              try {
                localStorage.removeItem(SOLO_EXAM_SESSION_KEY);
              } catch {
                // ignore
              }
              setIsMistakesExam(false);
              setMistakesExamPool([]);
              goHome();
            }}
          />
        )}

        {(step === AppStep.GRADING) && (
          <SkeletonHandoff variant="results" />
        )}

        {step === AppStep.RESULT && result && (
          <>
            <ResultCard
              result={result}
              onRestart={handleRestart}
              onStartMistakesExam={startMistakesExam}
              isMistakesExam={isMistakesExam}
              mistakesPoolCount={mistakesExamPool.length}
              examQuestions={examQuestions}
            />
            <Suspense fallback={null}>
              <SiteRating studentId={studentIdentity?.id ?? null} />
            </Suspense>
          </>
        )}

        {step === AppStep.VIEW_QUESTIONS && (
          <Suspense fallback={<SkeletonHandoff variant="bank" />}>
            <QuestionsViewer questions={questionPool} onBack={() => setStep(AppStep.MODE_SELECTION)} grade={selectedGrade} subject={selectedSubject} />
          </Suspense>
        )}

        {step === AppStep.ADMIN && (
          <AdminPanel
            allQuestions={allQuestions}
            onUpdateAllQuestions={(nextAll) => {
              questionsDirtyRef.current = true;
              setAllQuestions(nextAll);
              const g = selectedGrade || '2';
              const qs = nextAll[g] || [];
              if (g === '2' && selectedSubject) {
                setQuestionPool(qs.filter(q => {
                  if (selectedSubject === 'FINANCIAL_ACCOUNTING') {
                    return q.subject === 'FINANCIAL_ACCOUNTING';
                  }
                  if (selectedSubject === 'FINANCIAL_MANAGEMENT') {
                    return q.subject === 'FINANCIAL_MANAGEMENT' || !q.subject;
                  }
                  return q.subject === selectedSubject;
                }));
              } else {
                setQuestionPool(qs);
              }
              return queueQuestionBankSave(nextAll);
            }}
            config={config}
            onUpdateConfig={setConfig}
            siteSettings={siteSettings}
            onUpdateSiteSettings={handleUpdateSiteSettings}
            studyResources={studyResources}
            onUpdateStudyResources={handleUpdateStudyResources}
            calendarEvents={calendarEvents}
            onUpdateCalendarEvents={handleUpdateCalendarEvents}
            quizzes={quizzes}
            onUpdateQuizzes={handleUpdateQuizzes}
            notifications={notifications}
            onNotificationsChange={setNotifications}
            onClose={goHome}
          />
        )}

        </Suspense>
      </main>

      {/* Interactive Public Calendar Modal */}
      {showCalendarModal && (
        <Suspense fallback={null}>
          <CalendarModal
            events={calendarEvents}
            initialBranch={
              studentIdentity?.branch === 'BANKS' || studentIdentity?.branch === 'PROJECTS'
                ? studentIdentity.branch
                : selectedBranch
            }
            onClose={() => setShowCalendarModal(false)}
          />
        </Suspense>
      )}

      {/* Admin Password Login Modal */}
      {showAdminLogin && !hideAdminEntryOnAndroid && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[250] p-0 sm:p-4 animate-fade-in">
          <div className="w-full max-w-sm red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-6 pb-safe sm:pb-6 space-y-4 animate-sheet-up sm:animate-card-3d-in text-right">
            <div className="sm:hidden w-12 h-1.5 rounded-full bg-[#FF4B4B]/45 mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">دخول لوحة الإدارة</h3>
              <button
                type="button"
                onClick={() => {
                  setShowAdminLogin(false);
                  setAdminPass('');
                }}
                className="p-2 rounded-xl bg-[#2A0306] text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
              >
                ✕
              </button>
            </div>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={adminPass}
              onChange={(e) => {
                setAdminPass(e.target.value);
                if (adminLoginError) setAdminLoginError(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && void checkAdmin()}
              className="w-full px-4 py-3 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-white text-center text-lg tracking-widest focus:outline-none focus:border-[#FF4B4B]"
              placeholder="كلمة مرور الإدارة"
            />
            {adminLoginError && (
              <p className="text-xs font-bold text-[#FF4B4B] text-center">{adminLoginError}</p>
            )}
            <button
              type="button"
              disabled={adminLoginLoading}
              onClick={() => void checkAdmin()}
              className="touch-press main-cta-btn shine-sweep w-full py-3.5 text-sm font-black cursor-pointer disabled:opacity-50"
            >
              {adminLoginLoading ? 'جاري التحقق من الخادم...' : 'دخول لوحة التحكم ←'}
            </button>
          </div>
        </div>
      )}

      {/* Live Challenge Invite Notification */}
      {pendingChallengeInvite && step !== AppStep.CHALLENGE && (
        <div className="fixed top-16 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-[96] animate-sheet-up">
          <div className="red-glass-panel holo-border rounded-2xl p-4 shadow-[0_12px_40px_rgba(217,13,13,0.6)] space-y-2 text-right">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-[#FF4B4B]">⚔️ دعوة تحدي مباشرة</span>
              <button
                type="button"
                onClick={() => {
                  if (studentIdentity) {
                    const myK = profileKeyOf(studentIdentity);
                    void dismissChallengeInvitation(myK, pendingChallengeInvite.id);
                  }
                  setPendingChallengeInvite(null);
                }}
                className="text-xs text-[#E8D6D6]/70 hover:text-white font-black cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-sm font-black text-white">
              {pendingChallengeInvite.fromName} يدعوك لتحدي في {pendingChallengeInvite.subjectTitle}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const code = pendingChallengeInvite.roomCode;
                  if (studentIdentity) {
                    const myK = profileKeyOf(studentIdentity);
                    void dismissChallengeInvitation(myK, pendingChallengeInvite.id);
                  }
                  setPendingChallengeInvite(null);
                  setChallengeJoinCode(code);
                  setStep(AppStep.CHALLENGE);
                }}
                className="touch-press main-cta-btn px-4 py-1.5 text-xs font-black cursor-pointer"
              >
                قبول ودخول الغرفة ({pendingChallengeInvite.roomCode}) ←
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Notification Toast */}
      {activeToastNotif && (
        <div className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-[95] animate-sheet-up">
          <div className="red-glass-panel holo-border rounded-2xl p-4 shadow-[0_12px_40px_rgba(217,13,13,0.55)] flex items-start gap-3">
            <ThemeLogo
              variant="icon"
              alt="EXAM COMMUNITY"
              className="w-10 h-10 rounded-xl border border-[#FF4B4B]/40 shrink-0 object-contain"
            />
            <div className="flex-1 min-w-0 text-right space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#FF4B4B]">
                  {activeToastNotif.level === 'urgent' ? '🔥 تنبيه عاجل' : '🔔 إشعار جديد'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveToastNotif(null)}
                  className="text-xs text-[#E8D6D6]/70 hover:text-white font-black cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <h4 className="text-sm font-black text-white leading-snug">{activeToastNotif.title}</h4>
              <p className="text-xs text-[#E8D6D6]/90 leading-relaxed">{activeToastNotif.body}</p>
              {activeToastNotif.link && (
                <a
                  href={activeToastNotif.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 mt-1 px-3 py-1 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black"
                >
                  فتح الرابط ←
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Notification History Drawer Modal */}
      {showNotifDrawer && (
        <div className="fixed inset-0 bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center z-[110] p-0 sm:p-4 animate-fade-in">
          <div className="w-full max-w-md red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 pb-safe sm:pb-6 space-y-4 max-h-[82dvh] overflow-y-auto animate-sheet-up sm:animate-card-3d-in text-right">
            <div className="sm:hidden w-12 h-1.5 rounded-full bg-[#FF4B4B]/45 mx-auto" />
            <div className="flex items-center justify-between border-b border-[#FF4B4B]/20 pb-3">
              <div className="flex items-center gap-2">
                <ThemeLogo variant="icon" alt="EXAM COMMUNITY" className="w-8 h-8 rounded-lg object-contain" />
                <h3 className="text-base sm:text-lg font-black text-white">الإشعارات والتنبيهات</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNotifDrawer(false)}
                className="p-2 rounded-xl bg-[#2A0306] text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            {typeof Notification !== 'undefined' && Notification.permission === 'default' && !window.AndroidBridge && (
              <button
                type="button"
                onClick={() => {
                  void Notification.requestPermission();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-xs font-black text-white hover:bg-[#D90D0D] transition-colors cursor-pointer"
              >
                🔔 تفعيل إشعارات المتصفح للتنبيهات الجديدة
              </button>
            )}

            {notifications.length === 0 ? (
              <p className="text-center text-xs text-[#E8D6D6]/70 py-8">
                لا توجد إشعارات جديدة حالياً.
              </p>
            ) : (
              <div className="space-y-2.5">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className="bg-[#2A0306]/55 border border-[#FF4B4B]/25 rounded-xl p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-white">{n.title}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/40 text-white font-black">
                        {n.level === 'urgent' ? 'عاجل' : n.level === 'exam' ? 'امتحان' : 'إعلان'}
                      </span>
                    </div>
                    <p className="text-xs text-[#E8D6D6]/90 leading-relaxed">{n.body}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-[#E8D6D6]/80" dir="ltr">
                        {new Date(n.createdAt).toLocaleString('ar-EG')}
                      </span>
                      {n.link && (
                        <a
                          href={n.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-black text-[#FF4B4B] hover:text-white"
                        >
                          فتح ←
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Large Floating PDF Viewer Modal */}
      {showPdfModal && subjectPdfs.length > 0 && (
        <div id="pdf-viewer-overlay" className="fixed inset-0 bg-[#0D0102]/92 backdrop-blur-md flex items-end sm:items-center justify-center z-[120] p-0 sm:p-4 md:p-6 animate-fade-in">
          <div
            id="pdf-viewer-card"
            className="w-full max-w-5xl h-[92dvh] sm:h-[86vh] red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-3.5 sm:p-6 pb-safe sm:pb-6 shadow-2xl relative text-right flex flex-col justify-between animate-sheet-up sm:animate-card-3d-in"
          >
            <div className="sm:hidden flex justify-center pb-2">
              <span className="w-12 h-1.5 rounded-full bg-[#FF4B4B]/45" />
            </div>
            <div className="flex flex-row-reverse justify-between items-center border-b border-[#FF4B4B]/25 pb-3 sm:pb-4 mb-3 gap-2">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <span className="text-white text-xl shrink-0">✦</span>
                <div className="text-right min-w-0">
                  <h3 className="text-sm sm:text-lg md:text-xl font-black text-white truncate">
                    {subjectPdfs[Math.min(activePdfIdx, subjectPdfs.length - 1)]?.title || 'ملف PDF'}
                  </h3>
                  <p className="text-[10px] sm:text-xs text-[#E8D6D6] font-bold truncate">
                    عرض تفاعلي شامل بصيغة PDF
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {resolvedPdfUrl.externalUrl && (
                  <a
                    href={resolvedPdfUrl.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={subjectPdfs[Math.min(activePdfIdx, subjectPdfs.length - 1)]?.fileName || undefined}
                    className="touch-press main-cta-btn text-[11px] sm:text-xs font-black px-2.5 sm:px-3.5 py-2 flex items-center gap-1"
                  >
                    <span>فتح / تحميل</span>
                    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                      <polyline points="15 3 21 3 21 9"></polyline>
                      <line x1="10" y1="14" x2="21" y2="3"></line>
                    </svg>
                  </a>
                )}

                <button
                  id="pdf-close-btn"
                  onClick={() => setShowPdfModal(false)}
                  className="touch-press p-2 rounded-2xl bg-[#2A0306] hover:bg-[#D90D0D] text-white border border-[#FF4B4B]/40 transition-all cursor-pointer"
                  aria-label="إغلاق النافذة"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
              </div>
            </div>

            {subjectPdfs.length > 1 && (
              <div className="flex flex-wrap gap-2 pb-3">
                {subjectPdfs.map((pdf, idx) => (
                  <button
                    key={pdf.id}
                    type="button"
                    onClick={() => setActivePdfIdx(idx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                      idx === Math.min(activePdfIdx, subjectPdfs.length - 1)
                        ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                        : 'bg-[#2A0306] border border-[#FF4B4B]/30 text-[#E8D6D6]'
                    }`}
                  >
                    📄 {pdf.title}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 w-full bg-[#0D0102] rounded-2xl overflow-hidden relative border border-[#FF4B4B]/25 shadow-inner flex items-center justify-center">
              {resolvedPdfUrl.playableUrl ? (
                <iframe
                  src={resolvedPdfUrl.playableUrl}
                  className="w-full h-full border-0 absolute inset-0"
                  allow="autoplay"
                  title="مستعرض ملخص PDF"
                  referrerPolicy="no-referrer"
                ></iframe>
              ) : (
                <p className="text-xs font-bold text-[#E8D6D6]">جاري تحميل الملف...</p>
              )}
            </div>

            <div className="text-center pt-2.5 sm:pt-3 text-[11px] sm:text-sm text-[#FF4B4B] font-extrabold flex items-center justify-center gap-1.5 select-none animate-pulse">
              <span>✦</span>
              <span>لوضع أوضح على الموبايل اضغط "فتح / تحميل" بالأعلى</span>
            </div>
          </div>
        </div>
      )}

      {/* Video Player Modal (Drive + YouTube + Uploaded Videos) */}
      {activeVideoRes && (
        <div className="fixed inset-0 bg-[#0D0102]/92 backdrop-blur-md flex items-end sm:items-center justify-center z-[120] p-0 sm:p-4 animate-fade-in">
          <div className="w-full max-w-4xl red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-4 sm:p-6 pb-safe sm:pb-6 shadow-2xl space-y-4 animate-sheet-up sm:animate-card-3d-in text-right">
            <div className="flex flex-row-reverse items-center justify-between gap-2 border-b border-[#FF4B4B]/25 pb-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-lg font-black text-white truncate">{activeVideoRes.title}</h3>
                {activeVideoRes.description && (
                  <p className="text-xs text-[#E8D6D6]/75 truncate">{activeVideoRes.description}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {resolvedVideoUrl.externalUrl && (
                  <a
                    href={resolvedVideoUrl.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="touch-press main-cta-btn px-3 py-2 text-xs font-black"
                  >
                    فتح خارجياً ←
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setActiveVideoRes(null)}
                  className="p-2 rounded-xl bg-[#2A0306] text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="w-full aspect-video bg-[#0D0102] rounded-2xl overflow-hidden border border-[#FF4B4B]/25 flex items-center justify-center">
              {!resolvedVideoUrl.playableUrl ? (
                <p className="text-xs font-bold text-[#E8D6D6]">جاري تحميل الفيديو...</p>
              ) : resolvedVideoUrl.isIframe ? (
                <iframe
                  src={resolvedVideoUrl.playableUrl}
                  className="w-full h-full border-0"
                  allow="autoplay; fullscreen"
                  allowFullScreen
                  title={activeVideoRes.title}
                />
              ) : (
                <video
                  src={resolvedVideoUrl.playableUrl}
                  controls
                  autoPlay
                  className="w-full h-full object-contain bg-black"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Optional Android app download — the site itself opens on every device */}
      {step === AppStep.GRADE_SELECTION && !isAndroidNativeApp() && (
        <div className="relative z-[45] w-full text-center px-4 pb-5 pt-1">
          <a
            href="/app"
            className="inline-block text-[11px] font-bold text-[#E8D6D6]/85 hover:text-[#FF4B4B] underline decoration-dotted underline-offset-4"
          >
            تحميل تطبيق الأندرويد (اختياري)
          </a>
        </div>
      )}
    </div>
  );
};

export default App;
