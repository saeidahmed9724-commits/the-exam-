import React, { useEffect, useMemo, useState } from 'react';
import ThemeLogo from './ThemeLogo';
import { QuestionPartsReadOnly } from './QuestionParts';
import {
  QuestionSaveResult,
  AcademicTerm,
  AppNotification,
  CalendarEventCategory,
  CalendarEventItem,
  ExamConfig,
  Grade,
  Grade3Branch,
  NotificationLevel,
  Question,
  QuestionType,
  QuizAnswerEntry,
  QuizItem,
  SiteSettings,
  StudentProfileData,
  StudyResourceItem,
  Subject,
  SubjectSettingItem,
} from '../types';
import {
  CALENDAR_CATEGORY_META,
  formatEventDateAr,
  formatEventTimeAr,
  getTodayYYYYMMDD,
} from '../services/calendarService';
import { ACADEMIC_TERMS, DEFAULT_SITE_SETTINGS, getSubjectsForGrade, GRADE3_BRANCHES } from '../services/siteSettings';
import { parseQuickQuizText } from '../services/quizAnswersService';
import { uploadStudyFile } from '../services/resourceService';
import {
  broadcastNotification,
  deleteNotificationFromHistory,
  triggerDeviceNotification,
} from '../services/notificationService';
import { AuditLogEntry, fetchAuditLogs, recordAdminAuditLog } from '../services/auditService';
import {
  banStudent,
  fetchAllModerationRecords,
  sendStudentBanWarning,
  unbanStudent,
} from '../services/moderationService';
import { sanitizePlainText } from '../utils/sanitize';
import {
  computeProfileStats,
  deleteStudentProfileForAdmin,
  fetchAllStudentProfilesForAdmin,
  formatDurationAr,
} from '../services/profileService';
import { StudentModerationRecord } from '../types';
import StudentProfileView from './StudentProfileView';
import ModerationActionModal from './ModerationActionModal';
import {
  clearQuestionReports,
  fetchQuestionReports,
  QuestionReportRow,
  reportReasonLabel,
} from '../services/questionReportService';
import { getSavedAdminToken } from '../services/adminAuthService';

interface AdminPanelProps {
  allQuestions: Record<Grade, Question[]>;
  onUpdateAllQuestions: (next: Record<Grade, Question[]>) => Promise<QuestionSaveResult>;
  config: ExamConfig;
  onUpdateConfig: (cfg: ExamConfig) => void;
  siteSettings: SiteSettings;
  onUpdateSiteSettings: (next: SiteSettings) => void;
  studyResources: StudyResourceItem[];
  onUpdateStudyResources: (next: StudyResourceItem[]) => void;
  calendarEvents: CalendarEventItem[];
  onUpdateCalendarEvents: (next: CalendarEventItem[]) => void;
  quizzes: QuizItem[];
  onUpdateQuizzes: (next: QuizItem[]) => void;
  notifications: AppNotification[];
  onNotificationsChange: (next: AppNotification[]) => void;
  onClose: () => void;
}

type AdminTab = 'notifications' | 'reports' | 'calendar' | 'quizzes' | 'subjects' | 'profiles' | 'site' | 'add' | 'list' | 'config' | 'audit';

const BUILTIN_SUBJECT_LABELS: Record<string, string> = {
  PRODUCTION_OPERATIONS: 'إدارة الإنتاج والعمليات',
  ENGLISH: 'اللغة الانجليزية',
  FINANCIAL_ACCOUNTING: 'مبادئ المحاسبة الإدارية',
  BUSINESS_ANALYTICS: 'تحليلات الأعمال',
  MIS: 'نظم المعلومات الإدارية',
  FINANCIAL_MANAGEMENT: 'مبادئ الإدارة المالية',
  MICROECONOMICS: 'اقتصاد جزئي',
  RISK_INSURANCE: 'التأمين وإدارة المخاطر',
  INVESTMENT_PRINCIPLES: 'مبادئ الاستثمار',
  BUSINESS_ETHICS: 'أخلاقيات الأعمال والحوكمة',
  COST_SYSTEMS: 'نظم التكاليف',
  MACROECONOMICS: 'مبادئ اقتصاد كلي',
};

const GRADE_LABELS: Record<Grade, string> = {
  '1': 'الصف الأول',
  '2': 'الصف الثاني 25/26',
  '3': 'الصف الثالث',
};

const AdminPanel: React.FC<AdminPanelProps> = ({
  allQuestions,
  onUpdateAllQuestions,
  config,
  onUpdateConfig,
  siteSettings,
  onUpdateSiteSettings,
  studyResources,
  onUpdateStudyResources,
  calendarEvents,
  onUpdateCalendarEvents,
  quizzes,
  onUpdateQuizzes,
  notifications,
  onNotificationsChange,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('notifications');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3200);
  };

  // ======================== 1) NOTIFICATIONS STATE ========================
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifLevel, setNotifLevel] = useState<NotificationLevel>('exam');
  const [notifLink, setNotifLink] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);

  const handleSendNotification = async () => {
    if (!notifTitle.trim() || !notifBody.trim()) {
      alert('اكتب عنوان الإشعار ونص الرسالة أولاً');
      return;
    }
    setSendingNotif(true);
    try {
      const { notification, pushSent, pushError } = await broadcastNotification({
        title: notifTitle,
        body: notifBody,
        level: notifLevel,
        link: notifLink,
      });
      void recordAdminAuditLog('NOTIFICATION_SENT', notification.title, `إرسال إشعار: ${notification.title}`);
      onNotificationsChange([notification, ...notifications].slice(0, 25));
      triggerDeviceNotification(notification);
      setNotifTitle('');
      setNotifBody('');
      setNotifLink('');
      if (pushError) {
        flashToast(`تم الحفظ والإرسال في الموقع/الأبليكيشن (تنبيه Push: ${pushError})`);
      } else if (pushSent) {
        flashToast('تم حفظ الإشعار وإرسال Push عبر Firebase بنجاح ✅');
      } else {
        flashToast('تم حفظ الإشعار، لكن لم يتم تأكيد وصول Push للأجهزة');
      }
    } finally {
      setSendingNotif(false);
    }
  };

  const handleDeleteNotification = async (id: string) => {
    const updated = await deleteNotificationFromHistory(id);
    onNotificationsChange(updated);
    void recordAdminAuditLog('NOTIFICATION_DELETED', id, `حذف إشعار ${id}`);
    flashToast('تم حذف الإشعار');
  };

  // ======================== 2) SITE CMS STATE ========================
  const [siteDraft, setSiteDraft] = useState<SiteSettings>(siteSettings);
  useEffect(() => {
    setSiteDraft(siteSettings);
  }, [siteSettings]);

  const handleSaveSiteSettings = () => {
    onUpdateSiteSettings(siteDraft);
    void recordAdminAuditLog('SITE_SETTINGS_UPDATED', 'site_settings', 'تحديث نصوص وعناوين وإعدادات الموقع');
    flashToast('تم حفظ ونشر تعديلات الموقع والعناوين بنجاح ✅');
  };

  const handleResetSiteSettings = () => {
    if (confirm('هل تريد استعادة جميع النصوص والعناوين الافتراضية للموقع؟')) {
      setSiteDraft(DEFAULT_SITE_SETTINGS);
      onUpdateSiteSettings(DEFAULT_SITE_SETTINGS);
      flashToast('تمت استعادة النصوص الافتراضية ✅');
    }
  };

  // ======================== SUBJECTS & RESOURCES (PDF / VIDEO) ========================
  const [resGrade, setResGrade] = useState<Grade>('1');
  const [resBranch, setResBranch] = useState<Grade3Branch>('BANKS');
  const [resTerm, setResTerm] = useState<AcademicTerm | 'ALL'>('ALL');
  const [newSubjTitle, setNewSubjTitle] = useState('');
  const [newSubjDesc, setNewSubjDesc] = useState('');
  const [newSubjBadge, setNewSubjBadge] = useState('بنك أسئلة');
  const [newSubjTerm, setNewSubjTerm] = useState<AcademicTerm>('1');

  const [editingSubjId, setEditingSubjId] = useState<string | null>(null);
  const [editSubjTitle, setEditSubjTitle] = useState('');
  const [editSubjDesc, setEditSubjDesc] = useState('');
  const [editSubjBadge, setEditSubjBadge] = useState('');
  const [editSubjTerm, setEditSubjTerm] = useState<AcademicTerm>('1');

  const [expandedSubjId, setExpandedSubjId] = useState<string | null>(null);
  const [resKind, setResKind] = useState<'pdf' | 'video'>('pdf');
  const [resSourceType, setResSourceType] = useState<'drive' | 'upload'>('drive');
  const [resTitle, setResTitle] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resUploading, setResUploading] = useState(false);

  const getSubjectTitle = (grade: Grade, subjId?: string): string => {
    if (!subjId) return 'عام';
    const fromGrade = getSubjectsForGrade(siteSettings, grade).find((s) => s.id === subjId);
    if (fromGrade) return fromGrade.title;
    return BUILTIN_SUBJECT_LABELS[subjId] || subjId;
  };

  const handleToggleGradeOpen = (grade: Grade) => {
    const updatedItems = siteSettings.gradesSection.items.map((g) =>
      g.grade === grade ? { ...g, enabled: !g.enabled } : g
    );
    const next: SiteSettings = {
      ...siteSettings,
      gradesSection: { ...siteSettings.gradesSection, items: updatedItems },
    };
    onUpdateSiteSettings(next);
    const isNowOpen = updatedItems.find((g) => g.grade === grade)?.enabled;
    flashToast(isNowOpen ? `تم فتح ${GRADE_LABELS[grade]} للطلاب ✅` : `تم غلق ${GRADE_LABELS[grade]} 🔒`);
  };

  const handleAddSubjectToGrade = () => {
    if (!newSubjTitle.trim()) return alert('اكتب اسم المادة أولاً');
    const newId = `subj_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const newItem: SubjectSettingItem = {
      id: newId,
      grade: resGrade,
      ...(resGrade === '3' ? { branch: resBranch } : {}),
      term: newSubjTerm,
      title: newSubjTitle.trim(),
      desc: newSubjDesc.trim() || 'بنك أسئلة وشروحات وملفات المادة',
      badge: newSubjBadge.trim() || 'بنك أسئلة',
      enabled: true,
    };
    const existingList = getSubjectsForGrade(siteSettings, resGrade);
    const nextGradeList = [...existingList, newItem];
    const nextSettings: SiteSettings = {
      ...siteSettings,
      subjectsSection:
        resGrade === '2'
          ? { ...siteSettings.subjectsSection, items: nextGradeList }
          : siteSettings.subjectsSection,
      gradeSubjects: {
        '1': getSubjectsForGrade(siteSettings, '1'),
        '2': getSubjectsForGrade(siteSettings, '2'),
        '3': getSubjectsForGrade(siteSettings, '3'),
        [resGrade]: nextGradeList,
      },
    };
    onUpdateSiteSettings(nextSettings);
    setNewSubjTitle('');
    setNewSubjDesc('');
    setExpandedSubjId(newId);
    const branchLabel = resGrade === '3' ? ` (${GRADE3_BRANCHES[resBranch].title})` : '';
    flashToast(`تمت إضافة "${newItem.title}" إلى ${GRADE_LABELS[resGrade]}${branchLabel} (${ACADEMIC_TERMS[newSubjTerm].label}) ✅`);
  };

  const handleUpdateSubjectTerm = (grade: Grade, subjId: string, term: AcademicTerm) => {
    const list = getSubjectsForGrade(siteSettings, grade).map((s) =>
      s.id === subjId ? { ...s, term } : s
    );
    onUpdateSiteSettings({
      ...siteSettings,
      subjectsSection:
        grade === '2' ? { ...siteSettings.subjectsSection, items: list } : siteSettings.subjectsSection,
      gradeSubjects: {
        '1': getSubjectsForGrade(siteSettings, '1'),
        '2': getSubjectsForGrade(siteSettings, '2'),
        '3': getSubjectsForGrade(siteSettings, '3'),
        [grade]: list,
      },
    });
    flashToast(`تم نقل المادة إلى ${ACADEMIC_TERMS[term].label} ✅`);
  };

  const startEditSubject = (subj: SubjectSettingItem) => {
    setEditingSubjId(subj.id);
    setEditSubjTitle(subj.title);
    setEditSubjDesc(subj.desc);
    setEditSubjBadge(subj.badge);
    setEditSubjTerm(subj.term === '2' ? '2' : '1');
  };

  const handleSaveEditSubject = (grade: Grade, subjId: string) => {
    if (!editSubjTitle.trim()) return alert('اكتب اسم المادة أولاً');
    const list = getSubjectsForGrade(siteSettings, grade).map((s) =>
      s.id === subjId
        ? {
            ...s,
            title: editSubjTitle.trim(),
            desc: editSubjDesc.trim() || s.desc,
            badge: editSubjBadge.trim() || s.badge,
            term: editSubjTerm,
          }
        : s
    );
    onUpdateSiteSettings({
      ...siteSettings,
      subjectsSection:
        grade === '2' ? { ...siteSettings.subjectsSection, items: list } : siteSettings.subjectsSection,
      gradeSubjects: {
        '1': getSubjectsForGrade(siteSettings, '1'),
        '2': getSubjectsForGrade(siteSettings, '2'),
        '3': getSubjectsForGrade(siteSettings, '3'),
        [grade]: list,
      },
    });
    setEditingSubjId(null);
    flashToast('تم تحديث بيانات المادة والترم ✅');
  };

  const handleToggleSubjectEnabled = (grade: Grade, subjId: string) => {
    const list = getSubjectsForGrade(siteSettings, grade).map((s) =>
      s.id === subjId ? { ...s, enabled: !s.enabled } : s
    );
    onUpdateSiteSettings({
      ...siteSettings,
      subjectsSection:
        grade === '2' ? { ...siteSettings.subjectsSection, items: list } : siteSettings.subjectsSection,
      gradeSubjects: {
        '1': getSubjectsForGrade(siteSettings, '1'),
        '2': getSubjectsForGrade(siteSettings, '2'),
        '3': getSubjectsForGrade(siteSettings, '3'),
        [grade]: list,
      },
    });
  };

  const handleDeleteSubject = (grade: Grade, subj: SubjectSettingItem) => {
    if (
      !confirm(
        `هل تريد حذف المادة "${subj.title}"؟ يمكنك أيضاً حذف أسئلتها من تبويب الأسئلة إذا أردت.`
      )
    ) {
      return;
    }
    const list = getSubjectsForGrade(siteSettings, grade).filter((s) => s.id !== subj.id);
    onUpdateSiteSettings({
      ...siteSettings,
      subjectsSection:
        grade === '2' ? { ...siteSettings.subjectsSection, items: list } : siteSettings.subjectsSection,
      gradeSubjects: {
        '1': getSubjectsForGrade(siteSettings, '1'),
        '2': getSubjectsForGrade(siteSettings, '2'),
        '3': getSubjectsForGrade(siteSettings, '3'),
        [grade]: list,
      },
    });
    onUpdateStudyResources(
      studyResources.filter((r) => !(r.grade === grade && r.subjectId === subj.id))
    );
    flashToast(`تم حذف "${subj.title}" 🗑️`);
  };

  const handleAddDriveResource = (grade: Grade, subjectId: string) => {
    if (!resTitle.trim()) return alert('اكتب عنوان الـ PDF أو الفيديو');
    if (!resUrl.trim()) return alert('ضع رابط Google Drive أو الرابط المباشر');
    const item: StudyResourceItem = {
      id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      grade,
      subjectId,
      kind: resKind,
      sourceType: 'drive',
      title: resTitle.trim(),
      description: resDesc.trim() || undefined,
      url: resUrl.trim(),
      createdAt: new Date().toISOString(),
    };
    onUpdateStudyResources([item, ...studyResources]);
    setResTitle('');
    setResDesc('');
    setResUrl('');
    flashToast(`تمت إضافة ${resKind === 'pdf' ? 'ملف PDF' : 'فيديو الشرح'} بنجاح ✅`);
  };

  const handleUploadStudyFileForSubject = async (
    grade: Grade,
    subjectId: string,
    file: File
  ) => {
    setResUploading(true);
    try {
      const uploaded = await uploadStudyFile(file);
      const item: StudyResourceItem = {
        id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        grade,
        subjectId,
        kind: resKind,
        sourceType: 'upload',
        title: resTitle.trim() || file.name.replace(/\.[^/.]+$/, ''),
        description: resDesc.trim() || undefined,
        url: uploaded.url,
        fileName: file.name,
        mimeType: file.type || undefined,
        createdAt: new Date().toISOString(),
      };
      onUpdateStudyResources([item, ...studyResources]);
      setResTitle('');
      setResDesc('');
      if (uploaded.note) {
        flashToast(uploaded.note);
      } else {
        flashToast(`تم رفع "${item.title}" للمادة بنجاح ✅`);
      }
    } catch (e: any) {
      alert(`تعذر رفع الملف: ${e?.message || 'خطأ غير معروف'}`);
    } finally {
      setResUploading(false);
    }
  };

  const handleDeleteResource = (resId: string) => {
    if (!confirm('هل تريد حذف هذا الملف/الفيديو من المادة؟')) return;
    onUpdateStudyResources(studyResources.filter((r) => r.id !== resId));
    flashToast('تم الحذف 🗑️');
  };

  // ======================== 3) QUESTIONS CRUD STATE ========================
  const [targetGrade, setTargetGrade] = useState<Grade>('2');
  const [targetBranch, setTargetBranch] = useState<Grade3Branch>('BANKS');
  const [targetSubject, setTargetSubject] = useState<Subject>('FINANCIAL_ACCOUNTING');

  // ======================== 3B) QUIZ ANSWERS MANAGER STATE ========================
  const [selectedQuizId, setSelectedQuizId] = useState<string>('NEW');
  const [qzTitle, setQzTitle] = useState('');
  const [qzGrade, setQzGrade] = useState<Grade>('3');
  const [qzBranch, setQzBranch] = useState<Grade3Branch>('PROJECTS');
  const [qzSubjectTitle, setQzSubjectTitle] = useState('');
  const [qzDesc, setQzDesc] = useState('');
  const [qzExternalUrl, setQzExternalUrl] = useState('');
  const [qzMode, setQzMode] = useState<'single' | 'bulk'>('single');
  const [qaQuestion, setQaQuestion] = useState('');
  const [qaOptionsText, setQaOptionsText] = useState('');
  const [qaAnswer, setQaAnswer] = useState('');
  const [qaExplanation, setQaExplanation] = useState('');
  const [qaBulkText, setQaBulkText] = useState('');

  const handleLoadQuizIntoEditor = (quiz: QuizItem) => {
    setSelectedQuizId(quiz.id);
    setQzTitle(quiz.title);
    setQzGrade(quiz.grade);
    setQzBranch(quiz.branch || 'PROJECTS');
    setQzSubjectTitle(quiz.subjectTitle);
    setQzDesc(quiz.description || '');
    setQzExternalUrl(quiz.externalUrl || '');
  };

  const handleSaveQuizEntries = (incomingEntries: QuizAnswerEntry[], labelForToast: string) => {
    if (!qzTitle.trim()) return alert('اكتب عنوان الكويز أولاً (مثال: Quiz 2)');
    if (!qzSubjectTitle.trim()) return alert('اكتب أو اختر اسم المادة أولاً');
    const now = new Date().toISOString();

    const existing = quizzes.find((q) => q.id === selectedQuizId);
    let nextList: QuizItem[];
    if (existing) {
      const updated: QuizItem = {
        ...existing,
        title: qzTitle.trim(),
        grade: qzGrade,
        branch: qzGrade === '3' ? qzBranch : undefined,
        subjectTitle: qzSubjectTitle.trim(),
        description: qzDesc.trim() || undefined,
        externalUrl: qzExternalUrl.trim() || undefined,
        items: [...(existing.items || []), ...incomingEntries],
        updatedAt: now,
      };
      nextList = quizzes.map((q) => (q.id === existing.id ? updated : q));
    } else {
      const created: QuizItem = {
        id: `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: qzTitle.trim(),
        grade: qzGrade,
        branch: qzGrade === '3' ? qzBranch : undefined,
        subjectTitle: qzSubjectTitle.trim(),
        description: qzDesc.trim() || undefined,
        externalUrl: qzExternalUrl.trim() || undefined,
        items: incomingEntries,
        createdAt: now,
        updatedAt: now,
      };
      nextList = [created, ...quizzes];
      setSelectedQuizId(created.id);
    }

    onUpdateQuizzes(nextList);
    void recordAdminAuditLog('QUIZ_ANSWERS_UPDATED', qzTitle.trim(), labelForToast);
    flashToast(labelForToast);
  };

  const handleAddSingleQuizEntry = () => {
    if (!qaQuestion.trim() || !qaAnswer.trim()) {
      return alert('اكتب نص السؤال والإجابة الصحيحة أولاً');
    }
    const opts = qaOptionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const entry: QuizAnswerEntry = {
      id: `qa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      question: qaQuestion.trim(),
      options: opts.length >= 2 ? opts : undefined,
      answer: qaAnswer.trim(),
      explanation: qaExplanation.trim() || undefined,
    };
    handleSaveQuizEntries([entry], `تمت إضافة السؤال وإجابته إلى "${qzTitle.trim()}" ✅`);
    setQaQuestion('');
    setQaOptionsText('');
    setQaAnswer('');
    setQaExplanation('');
  };

  const handleBulkImportQuizEntries = () => {
    const parsed = parseQuickQuizText(qaBulkText);
    if (parsed.length === 0) {
      return alert('لم يتم التعرف على أسئلة وإجابات. استخدم صيغة:\nس: نص السؤال\nج: نص الإجابة');
    }
    handleSaveQuizEntries(parsed, `تمت إضافة ${parsed.length} سؤال وإجابة إلى "${qzTitle.trim()}" ✅`);
    setQaBulkText('');
  };

  const handleDeleteQuizEntry = (quizId: string, entryId: string) => {
    if (!confirm('حذف هذا السؤال من الكويز؟')) return;
    const now = new Date().toISOString();
    const nextList = quizzes.map((q) =>
      q.id === quizId
        ? { ...q, items: (q.items || []).filter((e) => e.id !== entryId), updatedAt: now }
        : q
    );
    onUpdateQuizzes(nextList);
    flashToast('تم حذف السؤال من الكويز 🗑️');
  };

  const handleDeleteWholeQuiz = (quizId: string) => {
    if (!confirm('هل تريد حذف هذا الكويز بالكامل؟')) return;
    onUpdateQuizzes(quizzes.filter((q) => q.id !== quizId));
    if (selectedQuizId === quizId) {
      setSelectedQuizId('NEW');
      setQzTitle('');
      setQzDesc('');
      setQzExternalUrl('');
    }
    void recordAdminAuditLog('QUIZ_DELETED', quizId, 'حذف كويز من خانة إجابات الكويزات');
    flashToast('تم حذف الكويز بالكامل 🗑️');
  };
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingOriginGrade, setEditingOriginGrade] = useState<Grade>('2');
  const [qMediaUploading, setQMediaUploading] = useState(false);

  const [newQText, setNewQText] = useState('');
  const [newQType, setNewQType] = useState<QuestionType>('MCQ');
  const [newQOptions, setNewQOptions] = useState<string[]>(['', '', '', '']);
  const [newQCorrect, setNewQCorrect] = useState('');
  const [newQModelAnswer, setNewQModelAnswer] = useState('');
  const [newQImportant, setNewQImportant] = useState(false);
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video' | 'audio'>('none');
  const [mediaUrl, setMediaUrl] = useState('');

  // ======================== CALENDAR EVENTS STATE ========================
  const [evEditingId, setEvEditingId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(() => getTodayYYYYMMDD());
  const [evTime, setEvTime] = useState('');
  const [evCategory, setEvCategory] = useState<CalendarEventCategory>('exam');
  const [evSubjectTitle, setEvSubjectTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evLink, setEvLink] = useState('');

  const resetEventForm = () => {
    setEvEditingId(null);
    setEvTitle('');
    setEvDate(getTodayYYYYMMDD());
    setEvTime('');
    setEvCategory('exam');
    setEvSubjectTitle('');
    setEvDesc('');
    setEvLink('');
  };

  const handleSaveCalendarEvent = () => {
    if (!evTitle.trim()) return alert('اكتب عنوان الحدث');
    if (!evDate) return alert('اختر تاريخ الحدث');

    const item: CalendarEventItem = {
      id: evEditingId || `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: evTitle.trim(),
      date: evDate,
      time: evTime.trim() || undefined,
      category: evCategory,
      subjectTitle: evSubjectTitle.trim() || undefined,
      description: evDesc.trim() || undefined,
      link: evLink.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const next = evEditingId
      ? calendarEvents.map((e) => (e.id === evEditingId ? item : e))
      : [item, ...calendarEvents];
    onUpdateCalendarEvents(next);
    flashToast(
      evEditingId
        ? 'تم تحديث الحدث في الكالندر للجميع ✅'
        : 'تمت إضافة الحدث إلى الكالندر وسيظهر لجميع الطلاب ✅'
    );
    resetEventForm();
  };

  const handleEditCalendarEvent = (ev: CalendarEventItem) => {
    setEvEditingId(ev.id);
    setEvTitle(ev.title);
    setEvDate(ev.date);
    setEvTime(ev.time || '');
    setEvCategory(ev.category);
    setEvSubjectTitle(ev.subjectTitle || '');
    setEvDesc(ev.description || '');
    setEvLink(ev.link || '');
  };

  const handleDeleteCalendarEvent = (id: string) => {
    if (!confirm('هل تريد حذف هذا الحدث من الكالندر؟')) return;
    onUpdateCalendarEvents(calendarEvents.filter((e) => e.id !== id));
    if (evEditingId === id) resetEventForm();
    flashToast('تم حذف الحدث 🗑️');
  };

  // List filter & pagination state
  const [filterGrade, setFilterGrade] = useState<Grade>('2');
  const [filterSubject, setFilterSubject] = useState<Subject | 'ALL'>('ALL');
  const [filterType, setFilterType] = useState<QuestionType | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [qPage, setQPage] = useState(1);
  const Q_PAGE_SIZE = 25;

  useEffect(() => {
    setQPage(1);
  }, [filterGrade, filterSubject, filterType, searchQuery]);

  const resetForm = () => {
    setNewQText('');
    setNewQType('MCQ');
    setNewQOptions(['', '', '', '']);
    setNewQCorrect('');
    setNewQModelAnswer('');
    setNewQImportant(false);
    setMediaType('none');
    setMediaUrl('');
    setEditingId(null);
  };

  const [qSaving, setQSaving] = useState(false);

  const SAVE_FAILED_MSG =
    '⚠️ التعديل ما اتحفظش على السيرفر. متعملش تحديث للصفحة — التعديل لسه ظاهر عندك. سجّل دخول الإدارة تاني (أو اتأكد من النت) وجرّب تحفظ مرة كمان.';

  const handleSaveQuestion = async () => {
    if (!newQText.trim()) return alert('اكتب نص السؤال');

    const subjectsForTargetGrade = getSubjectsForGrade(
      siteSettings,
      targetGrade,
      targetGrade === '3' ? targetBranch : null
    );
    const resolvedSubjectObj =
      subjectsForTargetGrade.length > 0
        ? subjectsForTargetGrade.find((s) => s.id === targetSubject) || subjectsForTargetGrade[0]
        : undefined;
    const resolvedSubject = resolvedSubjectObj?.id;

    // Keep every field the form below does not expose (context/case data, explanation, ...).
    // Editing a question used to rebuild it from this list only, which silently dropped
    // `context` from the bank and left case-study questions showing just their sub-question.
    const existingQuestion = editingId
      ? (allQuestions[editingOriginGrade] || []).find((q) => q.id === editingId)
      : undefined;

    // A multi-statement question (parts) keeps its own per-statement choices and
    // answers; the flat options editor below does not describe it, so never let
    // saving from that form overwrite them.
    const keepsParts = Boolean(existingQuestion?.parts && existingQuestion.parts.length);

    const questionData: Question = {
      ...(existingQuestion || {}),
      id: editingId ? editingId : `custom_${Date.now()}`,
      text: sanitizePlainText(newQText, 2000),
      type: newQType,
      subject: resolvedSubject,
      ...(targetGrade === '3' ? { branch: resolvedSubjectObj?.branch || targetBranch } : {}),
      correctAnswer: keepsParts ? existingQuestion!.correctAnswer : newQCorrect,
      options: keepsParts
        ? existingQuestion!.options
        : newQType === 'MCQ'
          ? newQOptions.map((o) => sanitizePlainText(o, 500))
          : undefined,
      modelAnswer: newQType === 'ESSAY' ? sanitizePlainText(newQModelAnswer, 2000) : undefined,
      isImportant: newQImportant || undefined,
      media: mediaType !== 'none' && mediaUrl ? { type: mediaType, url: mediaUrl } : undefined,
    };

    const nextAll: Record<Grade, Question[]> = {
      '1': [...(allQuestions['1'] || [])],
      '2': [...(allQuestions['2'] || [])],
      '3': [...(allQuestions['3'] || [])],
    };

    if (editingId) {
      if (editingOriginGrade === targetGrade) {
        nextAll[targetGrade] = nextAll[targetGrade].map((q) =>
          q.id === editingId ? questionData : q
        );
      } else {
        nextAll[editingOriginGrade] = nextAll[editingOriginGrade].filter((q) => q.id !== editingId);
        nextAll[targetGrade] = [questionData, ...nextAll[targetGrade]];
      }
      setQSaving(true);
      const saved = await onUpdateAllQuestions(nextAll);
      setQSaving(false);
      if (!saved.ok) {
        flashToast(SAVE_FAILED_MSG);
        return;
      }
      void recordAdminAuditLog('QUESTION_UPDATED', questionData.id, `تعديل سؤال (${questionData.id}) في الصف ${targetGrade}`);
      flashToast(saved.recovered ? 'تم حفظ التعديل مع تعديلات كانت معلقة ✅' : 'تم تعديل السؤال وحفظه بنجاح ✅');
      // The question was just fixed, so the students' reports about it are done.
      const cleared = await clearQuestionReports(getSavedAdminToken(), [questionData.id]);
      if (cleared.ok && cleared.deleted > 0) {
        setQuestionReports((prev) => prev.filter((r) => r.questionId !== questionData.id));
        flashToast(`تم تعديل السؤال وحفظه ✅ — واتشال ${cleared.deleted} بلاغ عنه`);
      }
    } else {
      nextAll[targetGrade] = [questionData, ...nextAll[targetGrade]];
      setQSaving(true);
      const saved = await onUpdateAllQuestions(nextAll);
      setQSaving(false);
      if (!saved.ok) {
        // The new row already sits in the page state: switch the form into edit
        // mode for it so a retry replaces it instead of adding a duplicate.
        setEditingId(questionData.id);
        setEditingOriginGrade(targetGrade);
        flashToast(SAVE_FAILED_MSG);
        return;
      }
      void recordAdminAuditLog('QUESTION_ADDED', questionData.id, `إضافة سؤال (${questionData.id}) في الصف ${targetGrade}`);
      flashToast(saved.recovered ? 'تمت إضافة السؤال مع تعديلات كانت معلقة ✅' : 'تمت إضافة السؤال في البنك بنجاح ✅');
    }

    resetForm();
  };

  const handleEditClick = (q: Question, grade: Grade) => {
    setEditingId(q.id);
    setEditingOriginGrade(grade);
    setTargetGrade(grade);
    if (grade === '3' && q.branch) setTargetBranch(q.branch);
    setTargetSubject(q.subject || 'FINANCIAL_MANAGEMENT');
    setNewQText(q.text);
    setNewQType(q.type);
    setNewQCorrect(q.correctAnswer);
    setNewQModelAnswer(q.modelAnswer || '');
    setNewQOptions(q.options ? [...q.options] : ['', '', '', '']);
    setNewQImportant(Boolean(q.isImportant));

    if (q.media) {
      setMediaType(q.media.type);
      setMediaUrl(q.media.url);
    } else {
      setMediaType('none');
      setMediaUrl('');
    }
    setActiveTab('add');
  };

  const handleDeleteQuestion = async (id: string, grade: Grade) => {
    if (!confirm('هل أنت متأكد من حذف هذا السؤال؟')) return;
    const nextAll: Record<Grade, Question[]> = {
      ...allQuestions,
      [grade]: (allQuestions[grade] || []).filter((q) => q.id !== id),
    };
    const saved = await onUpdateAllQuestions(nextAll);
    setSelectedQIds((prev) => prev.filter((x) => x !== id));
    if (!saved.ok) {
      flashToast(SAVE_FAILED_MSG);
      return;
    }
    if (editingId === id) resetForm();
    void recordAdminAuditLog('QUESTION_DELETED', id, `حذف سؤال (${id}) من الصف ${grade}`);
    flashToast(saved.recovered ? 'تم الحذف مع تعديلات كانت معلقة ✅' : 'تم حذف السؤال بنجاح 🗑️');
  };

  // ======================== BULK SELECTION FOR QUESTIONS ========================
  const [selectedQIds, setSelectedQIds] = useState<string[]>([]);

  const toggleQuestionSelect = (id: string) => {
    setSelectedQIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkDeleteSelected = async () => {
    if (selectedQIds.length === 0) return;
    const count = selectedQIds.length;
    if (!confirm(`هل أنت متأكد من حذف ${count} سؤال دفعة واحدة؟ لا يمكن التراجع!`)) return;
    const idSet = new Set(selectedQIds);
    const nextAll: Record<Grade, Question[]> = {
      ...allQuestions,
      [filterGrade]: (allQuestions[filterGrade] || []).filter((q) => !idSet.has(q.id)),
    };
    const saved = await onUpdateAllQuestions(nextAll);
    if (!saved.ok) {
      flashToast(SAVE_FAILED_MSG);
      return;
    }
    if (editingId && idSet.has(editingId)) resetForm();
    setSelectedQIds([]);
    void recordAdminAuditLog('QUESTIONS_BULK_DELETED', `grade_${filterGrade}`, `حذف ${count} سؤال دفعة واحدة من الصف ${filterGrade}`);
    flashToast(saved.recovered ? `تم حذف ${count} سؤال مع تعديلات كانت معلقة ✅` : `تم حذف ${count} سؤال دفعة واحدة 🗑️`);
  };

  // ======================== AUDIT LOGS (SECURITY) ========================
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const loadAuditLogs = async () => {
    setAuditLoading(true);
    try {
      const list = await fetchAuditLogs();
      setAuditLogs(list);
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'audit') {
      void loadAuditLogs();
    }
  }, [activeTab]);

  // ======================== QUESTION REPORTS («السؤال ده غلط؟») ========================
  const [questionReports, setQuestionReports] = useState<QuestionReportRow[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [reportSort, setReportSort] = useState<'newest' | 'worst'>('newest');
  const [confirmClearKey, setConfirmClearKey] = useState<string | null>(null);

  const loadQuestionReports = async () => {
    setReportsLoading(true);
    setReportsError(null);
    const result = await fetchQuestionReports(getSavedAdminToken());
    if (result.ok) {
      setQuestionReports(result.reports);
    } else {
      setReportsError(result.error || 'تعذر تحميل البلاغات');
    }
    setReportsLoading(false);
  };

  useEffect(() => {
    if (activeTab === 'reports') {
      void loadQuestionReports();
    }
  }, [activeTab]);

  /** One entry per question, carrying every student who reported it. */
  const reportGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        questionId: string;
        questionText: string;
        grade: string;
        subjectTitle: string;
        count: number;
        lastAt: string;
        reports: QuestionReportRow[];
      }
    >();
    for (const report of questionReports) {
      const key = `${report.grade || ''}|${report.subject || ''}|${report.questionId}`;
      const current = groups.get(key);
      if (current) {
        current.count += 1;
        current.reports.push(report);
        if (String(report.updatedAt) > String(current.lastAt)) current.lastAt = report.updatedAt;
      } else {
        groups.set(key, {
          key,
          questionId: report.questionId,
          questionText: report.questionText || report.context || '',
          grade: report.grade || '',
          subjectTitle: report.subjectTitle || report.subject || '',
          count: 1,
          lastAt: report.updatedAt,
          reports: [report],
        });
      }
    }
    const list = Array.from(groups.values());
    for (const group of list) {
      group.reports.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    }
    list.sort((a, b) =>
      reportSort === 'worst'
        ? b.count - a.count || String(b.lastAt).localeCompare(String(a.lastAt))
        : String(b.lastAt).localeCompare(String(a.lastAt))
    );
    return list;
  }, [questionReports, reportSort]);

  const clearReportGroup = async (group: { questionId: string; count: number }) => {
    const result = await clearQuestionReports(getSavedAdminToken(), [group.questionId]);
    if (!result.ok) {
      flashToast('مقدرناش نمسح البلاغات — جرّب تاني');
      return;
    }
    flashToast(`اتشال ${result.deleted} بلاغ`);
    void loadQuestionReports();
  };

  const openReportedQuestion = (group: { questionId: string; grade: string }) => {
    const grade: Grade = group.grade === '2' || group.grade === '3' ? (group.grade as Grade) : '1';
    const found = (allQuestions[grade] || []).find((q) => q.id === group.questionId);
    if (!found) {
      flashToast('السؤال ده مش موجود في البنك دلوقتي — يمكن اتحذف أو اتعدل');
      return;
    }
    handleEditClick(found, grade);
  };

  // ======================== STUDENT PROFILES (ADMIN ONLY) ========================
  const [studentProfiles, setStudentProfiles] = useState<StudentProfileData[]>([]);
  const [moderationMap, setModerationMap] = useState<Record<string, StudentModerationRecord>>({});
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profileSearch, setProfileSearch] = useState('');
  const [inspectingProfile, setInspectingProfile] = useState<StudentProfileData | null>(null);
  const [modModal, setModModal] = useState<{
    mode: 'warn' | 'ban';
    profile: StudentProfileData;
  } | null>(null);
  const [modBusy, setModBusy] = useState(false);

  const loadProfiles = async () => {
    setProfilesLoading(true);
    try {
      const [list, modRecords] = await Promise.all([
        fetchAllStudentProfilesForAdmin(),
        fetchAllModerationRecords().catch(() => ({} as Record<string, StudentModerationRecord>)),
      ]);
      setStudentProfiles(list);
      setModerationMap(modRecords);
    } finally {
      setProfilesLoading(false);
    }
  };

  const handleConfirmProfileMod = async (reason: string) => {
    if (!modModal) return;
    setModBusy(true);
    try {
      const target = modModal.profile;
      const updated =
        modModal.mode === 'ban'
          ? await banStudent({ name: target.name, committee: target.committee, reason })
          : await sendStudentBanWarning({ name: target.name, committee: target.committee, reason });
      setModerationMap((prev) => ({ ...prev, [updated.profileKey]: updated }));
      flashToast(
        modModal.mode === 'ban'
          ? `تم حظر الطالب "${target.name}" من الموقع 🚫`
          : `تم إرسال تحذير بالحظر إلى "${target.name}" ⚠️`
      );
      setModModal(null);
    } finally {
      setModBusy(false);
    }
  };

  const handleUnbanProfile = async (p: StudentProfileData) => {
    if (!confirm(`هل تريد إلغاء حظر الطالب "${p.name}"؟`)) return;
    const updated = await unbanStudent({ name: p.name, committee: p.committee });
    setModerationMap((prev) => ({ ...prev, [updated.profileKey]: updated }));
    flashToast(`تم فك الحظر عن "${p.name}" بنجاح 🔓`);
  };

  useEffect(() => {
    if (activeTab === 'profiles') {
      void loadProfiles();
    }
  }, [activeTab]);

  const handleDeleteProfile = async (profile: StudentProfileData) => {
    if (!confirm(`هل تريد حذف بروفايل وإحصائيات الطالب "${profile.name}"؟`)) return;
    await deleteStudentProfileForAdmin(profile.key);
    setStudentProfiles((prev) => prev.filter((p) => p.key !== profile.key));
    if (inspectingProfile?.key === profile.key) setInspectingProfile(null);
    void recordAdminAuditLog('STUDENT_PROFILE_DELETED', profile.key, `حذف بروفايل الطالب: ${profile.name} (${profile.committee})`);
    flashToast('تم حذف بروفايل الطالب');
  };

  const filteredProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    if (!q) return studentProfiles;
    return studentProfiles.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.committee.toLowerCase().includes(q)
    );
  }, [studentProfiles, profileSearch]);

  const totalQuestionsCount =
    (allQuestions['1']?.length || 0) +
    (allQuestions['2']?.length || 0) +
    (allQuestions['3']?.length || 0);

  const filteredQuestions = useMemo(() => {
    const base = allQuestions[filterGrade] || [];
    const qLower = searchQuery.trim().toLowerCase();
    return base.filter((q) => {
      if (filterSubject !== 'ALL') {
        const effSubject =
          filterGrade === '2' ? q.subject || 'FINANCIAL_MANAGEMENT' : q.subject;
        if (effSubject !== filterSubject) return false;
      }
      if (filterType !== 'ALL' && q.type !== filterType) return false;
      if (qLower) {
        const matchText = q.text.toLowerCase().includes(qLower);
        const matchOpt = q.options?.some((o) => o.toLowerCase().includes(qLower));
        if (!matchText && !matchOpt) return false;
      }
      return true;
    });
  }, [allQuestions, filterGrade, filterSubject, filterType, searchQuery]);

  const totalQPages = Math.max(1, Math.ceil(filteredQuestions.length / Q_PAGE_SIZE));
  const safeQPage = Math.min(qPage, totalQPages);
  const visibleQuestions = filteredQuestions.slice(
    (safeQPage - 1) * Q_PAGE_SIZE,
    safeQPage * Q_PAGE_SIZE
  );

  const inputClass =
    'w-full p-2.5 sm:p-3 bg-[#0D0102] border border-[#FF4B4B]/30 text-white rounded-xl focus:outline-none focus:border-[#FF4B4B] placeholder:text-[#E8D6D6]/65 text-sm';

  return (
    <div className="w-full max-w-4xl mx-auto red-glass-panel holo-border rounded-2xl p-4 sm:p-6 overflow-y-auto max-h-[86dvh] text-right dir-rtl">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-5 border-b border-[#FF4B4B]/20 pb-4">
        <div className="flex items-center gap-2.5">
          <ThemeLogo
            variant="icon"
            alt="EXAM COMMUNITY"
            className="w-10 h-10 rounded-xl border border-[#FF4B4B]/40 shadow-[0_0_16px_rgba(217,13,13,0.45)] object-contain"
          />
          <div>
            <h2 className="text-lg sm:text-2xl font-black text-white">لوحة التحكم الشاملة</h2>
            <p className="text-[11px] sm:text-xs text-[#E8D6D6]/75 font-bold">
              إدارة الإشعارات • الأسئلة ({totalQuestionsCount}) • نصوص وإعدادات الموقع
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="touch-press bg-[#2A0306] hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-black cursor-pointer transition-colors"
        >
          خروج ✕
        </button>
      </div>

      {toastMsg && (
        <div className="mb-4 px-4 py-3 rounded-xl bg-[#D90D0D]/25 border border-[#FF4B4B]/60 text-white text-xs sm:text-sm font-black animate-fade-in">
          {toastMsg}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {(
          [
            { id: 'notifications', label: `🔔 الإشعارات (${notifications.length})` },
            { id: 'reports', label: `🚩 بلاغات الأسئلة${questionReports.length ? ` (${questionReports.length})` : ''}` },
            { id: 'calendar', label: `📅 الكالندر (${calendarEvents.length})` },
            { id: 'quizzes', label: `📝 إجابات الكويزات (${quizzes.length})` },
            { id: 'subjects', label: '📚 المواد والشُعب (PDF/فيديو)' },
            { id: 'profiles', label: `👥 بروفايلات الطلاب${studentProfiles.length ? ` (${studentProfiles.length})` : ''}` },
            { id: 'site', label: '🎨 تحكم الموقع والعناوين' },
            { id: 'add', label: editingId ? '✏️ تعديل سؤال' : '➕ إضافة سؤال' },
            { id: 'list', label: `🗂️ الأسئلة (${totalQuestionsCount})` },
            { id: 'config', label: '⚙️ إعدادات الامتحان' },
            { id: 'audit', label: '🛡️ سجل العمليات' },
          ] as { id: AdminTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              if (tab.id === 'add' && !editingId) resetForm();
            }}
            className={`touch-press px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-black cursor-pointer transition-all ${
              activeTab === tab.id
                ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_20px_rgba(255,75,75,0.4)]'
                : 'bg-[#2A0306]/80 border border-[#FF4B4B]/25 text-[#E8D6D6] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ================= TAB 1: NOTIFICATIONS ================= */}
      {activeTab === 'notifications' && (
        <div className="space-y-6">
          <div className="bg-[#2A0306]/60 border border-[#FF4B4B]/25 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-black text-white">
                  إرسال إشعار لكل المستخدمين والتطبيق
                </h3>
                <p className="text-xs text-[#E8D6D6]/75">
                  يظهر فوراً داخل الموقع وفي جرس الإشعارات، ويصل كإشعار أندرويد في الأبليكيشن.
                </p>
              </div>
              {typeof window !== 'undefined' && window.AndroidBridge && (
                <span className="px-2.5 py-1 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[11px] font-black">
                  ✦ متصل بتطبيق الأندرويد
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                  عنوان الإشعار
                </label>
                <input
                  type="text"
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  className={inputClass}
                  placeholder="مثال: نزل امتحان جديد في المحاسبة!"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">نوع الإشعار</label>
                <select
                  value={notifLevel}
                  onChange={(e) => setNotifLevel(e.target.value as NotificationLevel)}
                  className={inputClass}
                >
                  <option value="exam">📝 امتحان / مراجعة جديدة</option>
                  <option value="urgent">🔥 تنبيه عاجل ومهم</option>
                  <option value="info">📢 إعلان عام</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#E8D6D6] mb-1">نص الرسالة</label>
              <textarea
                value={notifBody}
                onChange={(e) => setNotifBody(e.target.value)}
                className={`${inputClass} h-24`}
                placeholder="اكتب تفاصيل الإشعار اللي هيوصل للطلاب..."
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                رابط اختياري عند الضغط على الإشعار (مثال: رابط ملخص أو واتساب)
              </label>
              <input
                type="url"
                dir="ltr"
                value={notifLink}
                onChange={(e) => setNotifLink(e.target.value)}
                className={`${inputClass} text-left`}
                placeholder="https://..."
              />
            </div>

            <button
              type="button"
              disabled={sendingNotif}
              onClick={handleSendNotification}
              className="touch-press main-cta-btn shine-sweep w-full py-3.5 text-sm sm:text-base font-black cursor-pointer disabled:opacity-50"
            >
              {sendingNotif ? 'جاري الإرسال...' : '🔔 إرسال الإشعار للجميع الآن ←'}
            </button>
          </div>

          {/* Server-side OneSignal Push Notice */}
          <div className="bg-[#0D0102]/70 border border-emerald-500/25 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs sm:text-sm font-black text-emerald-300">
              <span>🛡️ إرسال الإشعارات الفورية محمي عبر السيرفر</span>
              <span className="text-[10px] px-2 py-0.5 rounded-lg bg-emerald-950/60 border border-emerald-500/35">Server API</span>
            </div>
            <p className="text-[11px] text-[#E8D6D6]/75 leading-relaxed">
              تصل الإشعارات لجميع الطلاب داخل الموقع وتطبيق الأندرويد تلقائياً، ولـ OneSignal Web Push يتم استخدام مفاتيح البيئة الآمنة على السيرفر (<span dir="ltr" className="font-mono text-white">ONESIGNAL_APP_ID</span> و <span dir="ltr" className="font-mono text-white">ONESIGNAL_REST_API_KEY</span>) دون تخزين أي مفاتيح سرية في المتصفح.
            </p>
          </div>

          {/* Notification History */}
          <div className="space-y-3">
            <h4 className="text-sm font-black text-white">
              سجل الإشعارات المرسلة ({notifications.length})
            </h4>
            {notifications.length === 0 ? (
              <p className="text-xs text-[#E8D6D6]/60 py-6 text-center bg-[#2A0306]/30 rounded-2xl border border-[#FF4B4B]/15">
                لم يتم إرسال إشعارات بعد.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="bg-[#2A0306]/50 border border-[#FF4B4B]/20 rounded-2xl p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/40 text-[10px] font-black text-white">
                        {n.level === 'urgent' ? 'عاجل' : n.level === 'exam' ? 'امتحان' : 'إعلان'}
                      </span>
                      <span className="font-black text-sm text-white">{n.title}</span>
                    </div>
                    <p className="text-xs text-[#E8D6D6]/85 leading-relaxed">{n.body}</p>
                    <p className="text-[10px] text-[#E8D6D6]/50" dir="ltr">
                      {new Date(n.createdAt).toLocaleString('ar-EG')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteNotification(n.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#FF4B4B] hover:text-white text-xs font-black shrink-0 cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ================= TAB: CALENDAR EVENTS MANAGER ================= */}
      {activeTab === 'calendar' && (
        <div className="space-y-5">
          <div className="bg-[#2A0306]/60 border border-[#FF4B4B]/25 rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-black text-white">
                  {evEditingId ? '✏️ تعديل حدث في الكالندر' : '📅 إضافة حدث جديد للكالندر العام'}
                </h3>
                <p className="text-xs text-[#E8D6D6]/75">
                  كل الأحداث المضافة هنا تظهر تلقائياً في الكالندر أعلى الموقع لجميع الطلاب.
                </p>
              </div>
              {evEditingId && (
                <button
                  type="button"
                  onClick={resetEventForm}
                  className="px-3 py-1 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-xs font-black text-white cursor-pointer"
                >
                  إلغاء التعديل
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">عنوان الحدث</label>
                <input
                  type="text"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  className={inputClass}
                  placeholder="مثال: مراجعة ليلة الامتحان - المحاسبة الإدارية"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">التاريخ</label>
                <input
                  type="date"
                  dir="ltr"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                  الساعة (اختياري)
                </label>
                <input
                  type="time"
                  dir="ltr"
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">نوع الحدث</label>
                <select
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value as CalendarEventCategory)}
                  className={inputClass}
                >
                  <option value="exam">📝 امتحان</option>
                  <option value="revision">📚 مراجعة</option>
                  <option value="live">🔴 بث مباشر</option>
                  <option value="deadline">⏰ موعد مهم</option>
                  <option value="general">📢 حدث عام</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                  المادة (اختياري)
                </label>
                <input
                  type="text"
                  value={evSubjectTitle}
                  onChange={(e) => setEvSubjectTitle(e.target.value)}
                  className={inputClass}
                  placeholder="مثال: مبادئ المحاسبة الإدارية"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                  تفاصيل إضافية (اختياري)
                </label>
                <textarea
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  className={`${inputClass} h-20`}
                  placeholder="اكتب ملاحظات أو مواضيع الحدث للطلاب..."
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                  رابط اختياري (زوم / واتساب / ملف)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={evLink}
                  onChange={(e) => setEvLink(e.target.value)}
                  className={`${inputClass} text-left`}
                  placeholder="https://..."
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveCalendarEvent}
              className="touch-press main-cta-btn shine-sweep w-full py-3.5 text-sm sm:text-base font-black cursor-pointer"
            >
              {evEditingId ? 'حفظ تعديلات الحدث ✅' : '📅 نشر الحدث في الكالندر للجميع ←'}
            </button>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-sm font-black text-white">
              كل الأحداث المضافة ({calendarEvents.length})
            </h4>
            {calendarEvents.length === 0 ? (
              <p className="text-xs text-[#E8D6D6]/60 text-center py-6 bg-[#2A0306]/30 rounded-2xl border border-[#FF4B4B]/15">
                لا توجد أحداث مضافة في الكالندر بعد.
              </p>
            ) : (
              calendarEvents.map((ev) => {
                const meta = CALENDAR_CATEGORY_META[ev.category] || CALENDAR_CATEGORY_META.general;
                const timeAr = formatEventTimeAr(ev.time);
                const isPast = ev.date < getTodayYYYYMMDD();
                return (
                  <div
                    key={ev.id}
                    className={`rounded-2xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isPast
                        ? 'bg-[#0D0102]/60 border-[#FF4B4B]/15 opacity-70'
                        : 'bg-[#2A0306]/55 border-[#FF4B4B]/30'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/40 text-[10px] font-black text-white">
                          {meta.emoji} {meta.label}
                        </span>
                        <span className="text-xs font-bold text-[#E8D6D6]">
                          📆 {formatEventDateAr(ev.date)}
                          {timeAr ? ` • ${timeAr}` : ''}
                        </span>
                        {isPast && (
                          <span className="text-[10px] text-[#E8D6D6]/60 font-bold">(منتهي)</span>
                        )}
                      </div>
                      <h5 className="text-sm sm:text-base font-black text-white">{ev.title}</h5>
                      {ev.subjectTitle && (
                        <p className="text-[11px] text-[#E8D6D6]/80 font-bold">{ev.subjectTitle}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleEditCalendarEvent(ev)}
                        className="px-3 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                      >
                        ✏️ تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCalendarEvent(ev.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
                      >
                        🗑️ حذف
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================= TAB: QUIZ ANSWERS MANAGER ================= */}
      {activeTab === 'quizzes' && (() => {
        const qzBranchSubjects = getSubjectsForGrade(
          siteSettings,
          qzGrade,
          qzGrade === '3' ? qzBranch : null
        );
        const activeQuizObj = quizzes.find((q) => q.id === selectedQuizId) || null;

        return (
          <div className="space-y-5">
            {/* Step 1: Select or Create Quiz Header */}
            <div className="bg-[#2A0306]/60 border border-[#FF4B4B]/25 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    📝 إدارة خانة إجابات الكويزات
                  </h3>
                  <p className="text-xs text-[#E8D6D6]/75">
                    أضف الكويز والسؤال والإجابة النموذجية ليظهر فوراً للطلاب في قسم «إجابات الكويزات».
                  </p>
                </div>
                {selectedQuizId !== 'NEW' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedQuizId('NEW');
                      setQzTitle('');
                      setQzDesc('');
                      setQzExternalUrl('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-xs font-black text-white cursor-pointer"
                  >
                    + كويز جديد
                  </button>
                )}
              </div>

              {/* Pick existing or NEW */}
              {quizzes.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold text-[#E8D6D6] mb-1">
                    تعديل أو إضافة أسئلة إلى كويز موجود / إنشاء كويز جديد
                  </label>
                  <select
                    value={selectedQuizId}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'NEW') {
                        setSelectedQuizId('NEW');
                        setQzTitle('');
                        setQzDesc('');
                        setQzExternalUrl('');
                      } else {
                        const found = quizzes.find((q) => q.id === val);
                        if (found) handleLoadQuizIntoEditor(found);
                      }
                    }}
                    className={inputClass}
                  >
                    <option value="NEW">➕ إنشاء كويز جديد</option>
                    {quizzes.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title} — {q.subjectTitle} ({GRADE_LABELS[q.grade]}
                        {q.branch ? ` / ${GRADE3_BRANCHES[q.branch].badge}` : ''}) [{q.items?.length || 0} سؤال]
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#E8D6D6] mb-1">الصف الدراسي</label>
                  <select
                    value={qzGrade}
                    onChange={(e) => setQzGrade(e.target.value as Grade)}
                    className={inputClass}
                  >
                    <option value="3">الصف الثالث (بنوك / مشروعات)</option>
                    <option value="2">الصف الثاني 25/26</option>
                    <option value="1">الصف الأول</option>
                  </select>
                </div>

                {qzGrade === '3' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#E8D6D6] mb-1">الشعبة (الصف الثالث)</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['BANKS', 'PROJECTS'] as Grade3Branch[]).map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setQzBranch(b)}
                          className={`py-2.5 px-3 rounded-xl text-xs font-black cursor-pointer transition-all ${
                            qzBranch === b
                              ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                              : 'bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6]'
                          }`}
                        >
                          {GRADE3_BRANCHES[b].icon} {GRADE3_BRANCHES[b].title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-[#E8D6D6] mb-1">اسم المادة</label>
                  <input
                    type="text"
                    value={qzSubjectTitle}
                    onChange={(e) => setQzSubjectTitle(e.target.value)}
                    list="quiz-subjects-suggestions"
                    className={inputClass}
                    placeholder="اكتب المادة (مثال: نظم التكاليف أو مبادئ البنوك)"
                  />
                  <datalist id="quiz-subjects-suggestions">
                    {qzBranchSubjects.map((s) => (
                      <option key={s.id} value={s.title} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#E8D6D6] mb-1">عنوان الكويز</label>
                  <input
                    type="text"
                    value={qzTitle}
                    onChange={(e) => setQzTitle(e.target.value)}
                    className={inputClass}
                    placeholder="مثال: Quiz 2 - إجابات الكويز الثاني"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={qzDesc}
                  onChange={(e) => setQzDesc(e.target.value)}
                  className={inputClass}
                  placeholder="ملاحظة أو وصف اختياري للكويز"
                />
                <input
                  type="url"
                  dir="ltr"
                  value={qzExternalUrl}
                  onChange={(e) => setQzExternalUrl(e.target.value)}
                  className={`${inputClass} text-left`}
                  placeholder="رابط بوابة المعهد أو الكويز (اختياري https://...)"
                />
              </div>
            </div>

            {/* Step 2: Add Question & Answer */}
            <div className="bg-[#2A0306]/55 border border-[#FF4B4B]/25 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm sm:text-base font-black text-white">
                  ➕ إضافة السؤال والإجابة {qzTitle ? `إلى "${qzTitle}"` : ''}
                </h4>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQzMode('single')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                      qzMode === 'single'
                        ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                        : 'bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6]'
                    }`}
                  >
                    سؤال واحد
                  </button>
                  <button
                    type="button"
                    onClick={() => setQzMode('bulk')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                      qzMode === 'bulk'
                        ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                        : 'bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6]'
                    }`}
                  >
                    ⚡ لصق عدة أسئلة دفعة واحدة
                  </button>
                </div>
              </div>

              {qzMode === 'single' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#E8D6D6] mb-1">نص السؤال</label>
                    <textarea
                      rows={3}
                      value={qaQuestion}
                      onChange={(e) => setQaQuestion(e.target.value)}
                      className={inputClass}
                      placeholder="اكتب سؤال الكويز هنا..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                      الإجابة الصحيحة / النموذجية
                    </label>
                    <textarea
                      rows={2}
                      value={qaAnswer}
                      onChange={(e) => setQaAnswer(e.target.value)}
                      className={inputClass}
                      placeholder="اكتب الإجابة الصحيحة كما ستظهر للطالب..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                      اختيارات السؤال إن وُجدت (اختياري — كل اختيار في سطر)
                    </label>
                    <textarea
                      rows={2}
                      value={qaOptionsText}
                      onChange={(e) => setQaOptionsText(e.target.value)}
                      className={inputClass}
                      placeholder="اختيار 1&#10;اختيار 2&#10;اختيار 3"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                      شرح أو توضيح الحل (اختياري)
                    </label>
                    <input
                      type="text"
                      value={qaExplanation}
                      onChange={(e) => setQaExplanation(e.target.value)}
                      className={inputClass}
                      placeholder="مثال: لأن التكلفة الثابتة لا تتغير بتغير حجم الإنتاج..."
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleAddSingleQuizEntry}
                    className="touch-press main-cta-btn shine-sweep w-full py-3 text-sm font-black cursor-pointer"
                  >
                    ➕ إضافة السؤال والإجابة وحفظه ←
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-[#E8D6D6]/80 leading-relaxed bg-[#0D0102]/70 border border-[#FF4B4B]/20 rounded-xl p-3">
                    الصق عدة أسئلة وإجاباتها بهذا الشكل:
                    <br />
                    <span className="font-mono text-white text-[11px]">
                      س: نص السؤال الأول
                      <br />
                      ج: الإجابة الصحيحة
                      <br />
                      ش: توضيح اختياري
                      <br />
                      ---
                      <br />
                      س: نص السؤال الثاني
                      <br />
                      ج: الإجابة الصحيحة
                    </span>
                  </p>
                  <textarea
                    rows={7}
                    value={qaBulkText}
                    onChange={(e) => setQaBulkText(e.target.value)}
                    className={inputClass}
                    placeholder="س: ...&#10;ج: ..."
                  />
                  <button
                    type="button"
                    onClick={handleBulkImportQuizEntries}
                    className="touch-press main-cta-btn shine-sweep w-full py-3 text-sm font-black cursor-pointer"
                  >
                    ⚡ استيراد وحفظ كل الأسئلة والإجابات الآن ←
                  </button>
                </div>
              )}
            </div>

            {/* Active Quiz Preview OR All Quizzes List */}
            {activeQuizObj && (
              <div className="bg-[#0D0102]/75 border border-[#FF4B4B]/30 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-black text-white">
                    أسئلة «{activeQuizObj.title}» ({activeQuizObj.items?.length || 0})
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleDeleteWholeQuiz(activeQuizObj.id)}
                    className="px-3 py-1 rounded-xl bg-[#D90D0D]/80 text-white text-xs font-black cursor-pointer"
                  >
                    🗑️ حذف الكويز
                  </button>
                </div>
                {(activeQuizObj.items || []).map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl bg-[#2A0306]/55 border border-[#FF4B4B]/20 flex items-start justify-between gap-2"
                  >
                    <div className="space-y-1 text-xs min-w-0">
                      <div className="font-black text-white">
                        {idx + 1}) {entry.question}
                      </div>
                      <div className="text-emerald-300 font-bold">✅ {entry.answer}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuizEntry(activeQuizObj.id, entry.id)}
                      className="px-2.5 py-1 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] text-[11px] font-black shrink-0 cursor-pointer"
                    >
                      حذف
                    </button>
                  </div>
                ))}
              </div>
            )}

            {quizzes.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="text-sm font-black text-white">
                  كل الكويزات المنشورة للطلاب ({quizzes.length})
                </h4>
                {quizzes.map((q) => (
                  <div
                    key={q.id}
                    className="bg-[#2A0306]/50 border border-[#FF4B4B]/20 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
                        <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/35 text-white">
                          {GRADE_LABELS[q.grade]}
                        </span>
                        {q.branch && (
                          <span className="px-2 py-0.5 rounded-lg bg-[#0D0102] text-[#FF4B4B]">
                            {GRADE3_BRANCHES[q.branch].title}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A]">
                          {q.subjectTitle}
                        </span>
                      </div>
                      <p className="text-sm font-black text-white">{q.title}</p>
                      <p className="text-[11px] text-[#E8D6D6]/70">
                        {q.items?.length || 0} سؤال بإجابته
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadQuizIntoEditor(q)}
                        className="px-3 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                      >
                        تعديل / إضافة أسئلة
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWholeQuiz(q.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] text-xs font-black cursor-pointer"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* ================= TAB: SUBJECTS & RESOURCES (PDF / VIDEO) ================= */}
      {activeTab === 'subjects' && (() => {
        const allScopeSubjects = getSubjectsForGrade(
          siteSettings,
          resGrade,
          resGrade === '3' ? resBranch : null
        );
        const term1Count = allScopeSubjects.filter((s) => (s.term || '1') === '1').length;
        const term2Count = allScopeSubjects.filter((s) => s.term === '2').length;
        const gradeSubjects =
          resTerm === 'ALL'
            ? allScopeSubjects
            : allScopeSubjects.filter((s) => (s.term || '1') === resTerm);
        const gradeObj = siteSettings.gradesSection.items.find((g) => g.grade === resGrade);
        const isGradeOpen = Boolean(gradeObj?.enabled);
        const gradeQuestions = allQuestions[resGrade] || [];

        return (
          <div className="space-y-5">
            {/* Grade Selector + Open/Lock Toggle */}
            <div className="bg-[#2A0306]/60 border border-[#FF4B4B]/25 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {(['1', '2', '3'] as Grade[]).map((g) => {
                    const count = getSubjectsForGrade(siteSettings, g).length;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setResGrade(g);
                          setExpandedSubjId(null);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer transition-all ${
                          resGrade === g
                            ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                            : 'bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6]'
                        }`}
                      >
                        {GRADE_LABELS[g]} ({count} مادة)
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleGradeOpen(resGrade)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black border cursor-pointer ${
                    isGradeOpen
                      ? 'bg-emerald-950/50 border-emerald-500/45 text-emerald-300'
                      : 'bg-[#0D0102] border-[#FF4B4B]/35 text-[#FF4B4B]'
                  }`}
                >
                  {isGradeOpen ? '🔓 الصف مفتوح للطلاب' : '🔒 الصف مغلق (اضغط لفتحه)'}
                </button>
              </div>

              {resGrade === '3' && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#FF4B4B]/20">
                  <span className="text-xs font-black text-[#FF4B4B]">اختر الشعبة:</span>
                  {(['BANKS', 'PROJECTS'] as Grade3Branch[]).map((b) => {
                    const bCount = getSubjectsForGrade(siteSettings, '3', b).length;
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          setResBranch(b);
                          setExpandedSubjId(null);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer transition-all ${
                          resBranch === b
                            ? 'bg-[#D90D0D] text-white shadow-[0_0_16px_rgba(217,13,13,0.45)]'
                            : 'bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6]'
                        }`}
                      >
                        {GRADE3_BRANCHES[b].icon} {GRADE3_BRANCHES[b].title} ({bCount} مادة)
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Academic Term Filter Strip */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#FF4B4B]/20">
                <span className="text-xs font-black text-[#E8D6D6]">تصفية بالترم:</span>
                {(
                  [
                    { id: 'ALL', label: `الكل (${allScopeSubjects.length})` },
                    { id: '1', label: `الترم الأول (${term1Count})` },
                    { id: '2', label: `الترم الثاني (${term2Count})` },
                  ] as { id: AcademicTerm | 'ALL'; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setResTerm(t.id);
                      if (t.id === '1' || t.id === '2') setNewSubjTerm(t.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all ${
                      resTerm === t.id
                        ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                        : 'bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Add New Subject Card */}
            <div className="bg-[#2A0306]/50 border border-[#FF4B4B]/25 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-black text-white">
                  ➕ إضافة مادة جديدة إلى {GRADE_LABELS[resGrade]}
                  {resGrade === '3' ? ` (${GRADE3_BRANCHES[resBranch].title})` : ''}
                </h3>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#E8D6D6]/80">الفصل الدراسي:</span>
                  {(['1', '2'] as AcademicTerm[]).map((termOpt) => (
                    <button
                      key={termOpt}
                      type="button"
                      onClick={() => setNewSubjTerm(termOpt)}
                      className={`px-3 py-1 rounded-xl text-xs font-black cursor-pointer transition-colors border ${
                        newSubjTerm === termOpt
                          ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                          : 'bg-[#0D0102] text-[#E8D6D6] border-[#FF4B4B]/30'
                      }`}
                    >
                      {ACADEMIC_TERMS[termOpt].label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newSubjTitle}
                  onChange={(e) => setNewSubjTitle(e.target.value)}
                  className={inputClass}
                  placeholder="اسم المادة (مثال: مبادئ التسويق)"
                />
                <input
                  type="text"
                  value={newSubjDesc}
                  onChange={(e) => setNewSubjDesc(e.target.value)}
                  className={inputClass}
                  placeholder="وصف مختصر للمادة"
                />
                <input
                  type="text"
                  value={newSubjBadge}
                  onChange={(e) => setNewSubjBadge(e.target.value)}
                  className={inputClass}
                  placeholder="الشارة (مثال: أسئلة + PDF)"
                />
              </div>
              <button
                type="button"
                onClick={handleAddSubjectToGrade}
                className="touch-press main-cta-btn px-6 py-2.5 text-xs sm:text-sm font-black cursor-pointer"
              >
                ➕ إضافة المادة لـ {ACADEMIC_TERMS[newSubjTerm].label}
              </button>
            </div>

            {/* Subjects List + PDF/Video Manager per Subject */}
            {gradeSubjects.length === 0 ? (
              <div className="bg-[#2A0306]/35 border border-[#FF4B4B]/20 rounded-2xl py-10 px-4 text-center space-y-2">
                <p className="text-sm sm:text-base font-black text-white">
                  {resGrade === '3'
                    ? `${GRADE3_BRANCHES[resBranch].title} فارغة حالياً — لم يتم إضافة أي مواد بعد`
                    : `${GRADE_LABELS[resGrade]} فارغ حالياً — لم يتم إضافة أي مواد بعد`}
                </p>
                <p className="text-xs text-[#E8D6D6]/75">
                  أضف أول مادة من الخانة بالأعلى، وبعدها أضف لها الأسئلة وملفات الـ PDF والفيديوهات.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {gradeSubjects.map((subj) => {
                  const qCount = gradeQuestions.filter((q) =>
                    resGrade === '2' && subj.id === 'FINANCIAL_MANAGEMENT'
                      ? q.subject === 'FINANCIAL_MANAGEMENT' || (!q.subject && !q.id.startsWith('g1'))
                      : q.subject === subj.id
                  ).length;
                  const subjRes = studyResources.filter(
                    (r) => r.grade === resGrade && r.subjectId === subj.id
                  );
                  const pdfCount = subjRes.filter((r) => r.kind === 'pdf').length;
                  const vidCount = subjRes.filter((r) => r.kind === 'video').length;
                  const isExpanded = expandedSubjId === subj.id;

                  return (
                    <div
                      key={subj.id}
                      className="bg-[#2A0306]/50 border border-[#FF4B4B]/25 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm sm:text-base font-black text-white">
                              {subj.title}
                            </h4>
                            <span className="px-2 py-0.5 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/25 text-[10px] font-black text-[#E8D6D6]">
                              {subj.badge}
                            </span>
                            <div className="inline-flex items-center rounded-lg bg-[#0D0102] border border-[#FF4B4B]/25 p-0.5">
                              {(['1', '2'] as AcademicTerm[]).map((tKey) => {
                                const isCurrent = (subj.term || '1') === tKey;
                                return (
                                  <button
                                    key={tKey}
                                    type="button"
                                    onClick={() => handleUpdateSubjectTerm(resGrade, subj.id, tKey)}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-black cursor-pointer transition-colors ${
                                      isCurrent
                                        ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                                        : 'text-[#E8D6D6]/70 hover:text-white'
                                    }`}
                                  >
                                    {ACADEMIC_TERMS[tKey].label}
                                  </button>
                                );
                              })}
                            </div>
                            {!subj.enabled && (
                              <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 text-[10px] font-black text-white">
                                مخفية
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#E8D6D6]/80">
                            {qCount} سؤال • {pdfCount} PDF • {vidCount} فيديو
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetGrade(resGrade);
                              if (resGrade === '3') setTargetBranch(subj.branch || resBranch);
                              setTargetSubject(subj.id);
                              setActiveTab('add');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                          >
                            ➕ سؤال
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedSubjId(isExpanded ? null : subj.id)}
                            className="px-3 py-1.5 rounded-xl bg-[#D90D0D]/35 border border-[#FF4B4B]/50 text-white text-xs font-black cursor-pointer"
                          >
                            {isExpanded ? '▲ إغلاق الملفات' : '📄 PDF وفيديوهات'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              editingSubjId === subj.id ? setEditingSubjId(null) : startEditSubject(subj)
                            }
                            className="px-3 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-xs font-bold text-[#E8D6D6] hover:text-white cursor-pointer"
                          >
                            {editingSubjId === subj.id ? 'إغلاق التعديل' : '✏️ تعديل'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSubjectEnabled(resGrade, subj.id)}
                            className="px-3 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-xs font-bold text-[#E8D6D6] cursor-pointer"
                          >
                            {subj.enabled ? 'إخفاء' : 'إظهار'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSubject(resGrade, subj)}
                            className="px-3 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>

                      {editingSubjId === subj.id && (
                        <div className="p-3 rounded-xl bg-[#0D0102]/75 border border-[#FF4B4B]/30 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={editSubjTitle}
                              onChange={(e) => setEditSubjTitle(e.target.value)}
                              className={inputClass}
                              placeholder="اسم المادة"
                            />
                            <input
                              type="text"
                              value={editSubjDesc}
                              onChange={(e) => setEditSubjDesc(e.target.value)}
                              className={inputClass}
                              placeholder="وصف المادة"
                            />
                            <input
                              type="text"
                              value={editSubjBadge}
                              onChange={(e) => setEditSubjBadge(e.target.value)}
                              className={inputClass}
                              placeholder="الشارة"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-[#E8D6D6]">الترم:</span>
                              {(['1', '2'] as AcademicTerm[]).map((tOpt) => (
                                <button
                                  key={tOpt}
                                  type="button"
                                  onClick={() => setEditSubjTerm(tOpt)}
                                  className={`px-3 py-1 rounded-xl text-xs font-black cursor-pointer border ${
                                    editSubjTerm === tOpt
                                      ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                                      : 'bg-[#2A0306] text-[#E8D6D6] border-[#FF4B4B]/30'
                                  }`}
                                >
                                  {ACADEMIC_TERMS[tOpt].label}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSaveEditSubject(resGrade, subj.id)}
                              className="px-4 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                            >
                              حفظ التعديلات
                            </button>
                          </div>
                        </div>
                      )}

                      {isExpanded && (
                        <div className="pt-3 border-t border-[#FF4B4B]/20 space-y-4">
                          {/* Add PDF or Video to this subject */}
                          <div className="bg-[#0D0102]/70 border border-[#FF4B4B]/25 rounded-xl p-3.5 space-y-3">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setResKind('pdf')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                                  resKind === 'pdf'
                                    ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                                    : 'bg-[#2A0306] text-[#E8D6D6]'
                                }`}
                              >
                                📄 إضافة ملف PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => setResKind('video')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                                  resKind === 'video'
                                    ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                                    : 'bg-[#2A0306] text-[#E8D6D6]'
                                }`}
                              >
                                🎬 إضافة فيديو شرح
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                value={resTitle}
                                onChange={(e) => setResTitle(e.target.value)}
                                className={inputClass}
                                placeholder={
                                  resKind === 'pdf'
                                    ? 'عنوان الـ PDF (مثال: ملخص الفصل الأول)'
                                    : 'عنوان الفيديو (مثال: شرح الدرس الأول)'
                                }
                              />
                              <input
                                type="text"
                                value={resDesc}
                                onChange={(e) => setResDesc(e.target.value)}
                                className={inputClass}
                                placeholder="وصف مختصر (اختياري)"
                              />
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setResSourceType('drive')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
                                  resSourceType === 'drive'
                                    ? 'bg-[#D90D0D]/35 border-[#FF4B4B] text-white'
                                    : 'bg-[#2A0306]/50 border-[#FF4B4B]/25 text-[#E8D6D6]'
                                }`}
                              >
                                🔗 رابط Google Drive / يوتيوب
                              </button>
                              <button
                                type="button"
                                onClick={() => setResSourceType('upload')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
                                  resSourceType === 'upload'
                                    ? 'bg-[#D90D0D]/35 border-[#FF4B4B] text-white'
                                    : 'bg-[#2A0306]/50 border-[#FF4B4B]/25 text-[#E8D6D6]'
                                }`}
                              >
                                📤 رفع الملف نفسه من الجهاز
                              </button>
                            </div>

                            {resSourceType === 'drive' ? (
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="url"
                                  dir="ltr"
                                  value={resUrl}
                                  onChange={(e) => setResUrl(e.target.value)}
                                  className={`${inputClass} text-left flex-1`}
                                  placeholder="https://drive.google.com/file/d/.../view"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddDriveResource(resGrade, subj.id)}
                                  className="px-4 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer shrink-0"
                                >
                                  حفظ الرابط ✅
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                <label className="block w-full p-4 rounded-xl border border-dashed border-[#FF4B4B]/50 bg-[#2A0306]/40 text-center cursor-pointer hover:bg-[#2A0306]/70 transition-colors">
                                  <input
                                    type="file"
                                    accept={resKind === 'pdf' ? '.pdf,application/pdf' : 'video/*,.mp4,.webm,.mov'}
                                    disabled={resUploading}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        void handleUploadStudyFileForSubject(resGrade, subj.id, file);
                                        e.target.value = '';
                                      }
                                    }}
                                    className="hidden"
                                  />
                                  <span className="text-xs sm:text-sm font-black text-white">
                                    {resUploading
                                      ? '⏳ جاري رفع الملف وحفظه...'
                                      : `📤 اضغط لاختيار ${
                                          resKind === 'pdf' ? 'ملف PDF' : 'ملف الفيديو'
                                        } من جهازك ورفعه فوراً`}
                                  </span>
                                </label>
                                <p className="text-[11px] text-[#E8D6D6]/70">
                                  ✦ يُنصح للـ PDF والفيديوهات الصغيرة (&le; 3.5MB) بالرفع المباشر، وللفيديوهات الكبيرة برابط Google Drive أو YouTube.
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Attached PDFs & Videos List */}
                          <div className="space-y-2">
                            {subjRes.length === 0 ? (
                              <p className="text-xs text-[#E8D6D6]/60 text-center py-2">
                                لا توجد ملفات PDF أو فيديوهات مضافة لهذه المادة بعد.
                              </p>
                            ) : (
                              subjRes.map((r) => (
                                <div
                                  key={r.id}
                                  className="bg-[#0D0102]/60 border border-[#FF4B4B]/20 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 text-[10px] font-black text-white">
                                        {r.kind === 'pdf' ? '📄 PDF' : '🎬 فيديو'}
                                      </span>
                                      <span className="text-[10px] text-[#E8D6D6]/75 font-bold">
                                        {r.sourceType === 'upload' ? 'مرفوع من الجهاز' : 'رابط خارجي'}
                                      </span>
                                    </div>
                                    <p className="text-xs sm:text-sm font-black text-white truncate mt-1">
                                      {r.title}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteResource(r.id)}
                                    className="px-2.5 py-1 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/30 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer shrink-0"
                                  >
                                    حذف
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* ================= TAB: STUDENT PROFILES (ADMIN ONLY) ================= */}
      {activeTab === 'profiles' && (
        <div className="space-y-4">
          {inspectingProfile ? (
            <StudentProfileView
              profile={inspectingProfile}
              onBack={() => setInspectingProfile(null)}
              isAdminInspect
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#2A0306]/55 border border-[#FF4B4B]/20 rounded-2xl p-3.5">
                <div className="flex-1 min-w-[200px]">
                  <input
                    type="search"
                    value={profileSearch}
                    onChange={(e) => setProfileSearch(e.target.value)}
                    className={inputClass}
                    placeholder="ابحث باسم الطالب أو رقم اللجنة..."
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadProfiles()}
                  disabled={profilesLoading}
                  className="px-4 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer shrink-0"
                >
                  {profilesLoading ? 'جاري التحديث...' : '↻ تحديث البروفايلات'}
                </button>
              </div>

              {profilesLoading && studentProfiles.length === 0 ? (
                <p className="text-center text-xs text-[#E8D6D6]/70 py-10">
                  جاري تحميل بروفايلات الطلاب...
                </p>
              ) : filteredProfiles.length === 0 ? (
                <div className="bg-[#2A0306]/35 border border-[#FF4B4B]/15 rounded-2xl py-10 px-4 text-center space-y-2">
                  <p className="text-sm font-black text-white">لا توجد بروفايلات مسجلة بعد</p>
                  <p className="text-xs text-[#E8D6D6]/70">
                    أي طالب يسجل اسمه ويبدأ يتدرب على المنصة هيظهر بروفايله وإحصائياته هنا تلقائياً (للأدمن فقط).
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredProfiles.map((p) => {
                    const stats = computeProfileStats(p);
                    const mod = moderationMap[p.key];
                    const warnCount = mod?.warnings?.length || 0;
                    return (
                      <div
                        key={p.key}
                        className={`bg-[#2A0306]/50 border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          mod?.isBanned ? 'border-[#D90D0D]/80 bg-[#D90D0D]/15' : 'border-[#FF4B4B]/25'
                        }`}
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm sm:text-base font-black text-white">
                              {p.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/30 text-[11px] font-black text-[#E8D6D6]">
                              لجنة #{p.committee}
                            </span>
                            <span className="text-[11px] text-[#E8D6D6]/65">
                              {p.visits || 1} دخول
                            </span>
                            {mod?.isBanned && (
                              <span className="px-2 py-0.5 rounded-full bg-[#D90D0D] text-white text-[10px] font-black">
                                🚫 محظور
                              </span>
                            )}
                            {!mod?.isBanned && warnCount > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/45 text-amber-300 text-[10px] font-black">
                                ⚠️ {warnCount} تحذير
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                            <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/25 border border-[#FF4B4B]/35 text-white">
                              {stats.totalExams} امتحان
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-[#E8D6D6]">
                              {stats.uniqueSubjectsCount} مادة
                            </span>
                            <span className="text-[#FF4B4B]">{stats.totalWrong} غلط</span>
                            <span className="text-emerald-300">{stats.totalCorrect} صح</span>
                            <span className="text-[#E8D6D6]">
                              ⏱️ {formatDurationAr(stats.totalDurationSeconds)}
                            </span>
                          </div>

                          {stats.subjects.length > 0 && (
                            <p className="text-[11px] text-[#E8D6D6]/75 truncate">
                              المواد: {stats.subjects.map((s) => `${s.subjectTitle} (${s.wrongCount} غلط)`).join(' • ')}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => setInspectingProfile(p)}
                            className="px-3 py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                          >
                            عرض البروفايل ←
                          </button>
                          <button
                            type="button"
                            onClick={() => setModModal({ mode: 'warn', profile: p })}
                            className="px-2.5 py-2 rounded-xl bg-amber-950/70 border border-amber-500/45 text-amber-300 hover:bg-amber-900/70 text-xs font-black cursor-pointer"
                            title="إرسال تحذير بالحظر"
                          >
                            ⚠️ تحذير
                          </button>
                          {mod?.isBanned ? (
                            <button
                              type="button"
                              onClick={() => void handleUnbanProfile(p)}
                              className="px-2.5 py-2 rounded-xl bg-emerald-950/75 border border-emerald-500/45 text-emerald-300 text-xs font-black cursor-pointer"
                            >
                              🔓 فك الحظر
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setModModal({ mode: 'ban', profile: p })}
                              className="px-2.5 py-2 rounded-xl bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-xs font-black cursor-pointer"
                            >
                              🚫 حظر
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteProfile(p)}
                            className="px-2.5 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ================= TAB 2: FULL SITE CMS ================= */}
      {activeTab === 'site' && (
        <div className="space-y-5">
          {/* Top Bar & WhatsApp Popup */}
          <div className="bg-[#2A0306]/50 border border-[#FF4B4B]/25 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-black text-white">
                الشريط العلوي وبوب-أب القناة
              </h3>
              <label className="flex items-center gap-2 text-xs font-bold text-[#E8D6D6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={siteDraft.topBar.enabled}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      topBar: { ...siteDraft.topBar, enabled: e.target.checked },
                    })
                  }
                  className="accent-[#D90D0D] w-4 h-4"
                />
                إظهار الشريط العلوي
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  نص الشريط العلوي
                </label>
                <input
                  type="text"
                  value={siteDraft.topBar.text}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      topBar: { ...siteDraft.topBar, text: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  نص زر الشريط
                </label>
                <input
                  type="text"
                  value={siteDraft.topBar.buttonText}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      topBar: { ...siteDraft.topBar, buttonText: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  رابط القناة الرسمية
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={siteDraft.topBar.link}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      topBar: { ...siteDraft.topBar, link: e.target.value },
                    })
                  }
                  className={`${inputClass} text-left`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  ملاحظة الهيدر (ديسكتوب)
                </label>
                <input
                  type="text"
                  value={siteDraft.header.noticeText}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      header: { ...siteDraft.header, noticeText: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  رابط واتساب الإدارة (SA)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={siteDraft.header.whatsappUrl}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      header: { ...siteDraft.header, whatsappUrl: e.target.value },
                    })
                  }
                  className={`${inputClass} text-left`}
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#FF4B4B]/15 space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold text-[#E8D6D6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={siteDraft.whatsappPopup.enabled}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      whatsappPopup: { ...siteDraft.whatsappPopup, enabled: e.target.checked },
                    })
                  }
                  className="accent-[#D90D0D] w-4 h-4"
                />
                إظهار نافذة الترحيب المنبثقة (القناة)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={siteDraft.whatsappPopup.title}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      whatsappPopup: { ...siteDraft.whatsappPopup, title: e.target.value },
                    })
                  }
                  className={inputClass}
                  placeholder="عنوان النافذة"
                />
                <input
                  type="text"
                  value={siteDraft.whatsappPopup.buttonText}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      whatsappPopup: { ...siteDraft.whatsappPopup, buttonText: e.target.value },
                    })
                  }
                  className={inputClass}
                  placeholder="نص الزر"
                />
              </div>
            </div>
          </div>

          {/* Hero Section */}
          <div className="bg-[#2A0306]/50 border border-[#FF4B4B]/25 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm sm:text-base font-black text-white">
              العناوين الرئيسية (قسم البداية Hero)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  بادج المجتمع
                </label>
                <input
                  type="text"
                  value={siteDraft.hero.badgePrefix}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, hero: { ...siteDraft.hero, badgePrefix: e.target.value } })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  العنوان الفرعي العلوي
                </label>
                <input
                  type="text"
                  value={siteDraft.hero.eyebrow}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, hero: { ...siteDraft.hero, eyebrow: e.target.value } })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  العنوان الرئيسي (الجزء الأول)
                </label>
                <input
                  type="text"
                  value={siteDraft.hero.titleStart}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, hero: { ...siteDraft.hero, titleStart: e.target.value } })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  الكلمة المضيئة تحتها خط أحمر
                </label>
                <input
                  type="text"
                  value={siteDraft.hero.titleHighlight}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      hero: { ...siteDraft.hero, titleHighlight: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">الوصف</label>
                <textarea
                  value={siteDraft.hero.description}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      hero: { ...siteDraft.hero, description: e.target.value },
                    })
                  }
                  className={`${inputClass} h-20`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  نص الزر الرئيسي
                </label>
                <input
                  type="text"
                  value={siteDraft.hero.primaryBtn}
                  onChange={(e) =>
                    setSiteDraft({ ...siteDraft, hero: { ...siteDraft.hero, primaryBtn: e.target.value } })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  نص الزر الثانوي
                </label>
                <input
                  type="text"
                  value={siteDraft.hero.secondaryBtn}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      hero: { ...siteDraft.hero, secondaryBtn: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Grades Control */}
          <div className="bg-[#2A0306]/50 border border-[#FF4B4B]/25 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm sm:text-base font-black text-white">
              التحكم في الصفوف الدراسية (التسمية والفتح/الغلق)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  عنوان قسم الصفوف
                </label>
                <input
                  type="text"
                  value={`${siteDraft.gradesSection.titleStart}`}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      gradesSection: { ...siteDraft.gradesSection, titleStart: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#E8D6D6]/80 mb-1">
                  زر الدخول السفلي
                </label>
                <input
                  type="text"
                  value={siteDraft.gradesSection.ctaButtonText}
                  onChange={(e) =>
                    setSiteDraft({
                      ...siteDraft,
                      gradesSection: { ...siteDraft.gradesSection, ctaButtonText: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              {siteDraft.gradesSection.items.map((g, idx) => (
                <div
                  key={g.grade}
                  className="bg-[#0D0102]/70 border border-[#FF4B4B]/20 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                >
                  <label className="sm:col-span-3 flex items-center gap-2 text-xs font-black text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={g.enabled}
                      onChange={(e) => {
                        const items = [...siteDraft.gradesSection.items];
                        items[idx] = { ...g, enabled: e.target.checked };
                        setSiteDraft({
                          ...siteDraft,
                          gradesSection: { ...siteDraft.gradesSection, items },
                        });
                      }}
                      className="accent-[#D90D0D] w-4 h-4"
                    />
                    <span>{g.enabled ? '✦ مفتوح للطلاب' : '🔒 مغلق'}</span>
                  </label>
                  <input
                    type="text"
                    value={g.title}
                    onChange={(e) => {
                      const items = [...siteDraft.gradesSection.items];
                      items[idx] = { ...g, title: e.target.value };
                      setSiteDraft({
                        ...siteDraft,
                        gradesSection: { ...siteDraft.gradesSection, items },
                      });
                    }}
                    className={`${inputClass} sm:col-span-4`}
                    placeholder="اسم الصف"
                  />
                  <input
                    type="text"
                    value={g.subtitle}
                    onChange={(e) => {
                      const items = [...siteDraft.gradesSection.items];
                      items[idx] = { ...g, subtitle: e.target.value };
                      setSiteDraft({
                        ...siteDraft,
                        gradesSection: { ...siteDraft.gradesSection, items },
                      });
                    }}
                    className={`${inputClass} sm:col-span-5`}
                    placeholder="الوصف"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Subjects Control */}
          <div className="bg-[#2A0306]/50 border border-[#FF4B4B]/25 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm sm:text-base font-black text-white">
              التحكم في المواد الدراسية (الاسم / الوصف / الإظهار)
            </h3>
            <div className="space-y-2.5">
              {siteDraft.subjectsSection.items.map((subj, idx) => (
                <div
                  key={subj.id}
                  className="bg-[#0D0102]/70 border border-[#FF4B4B]/20 rounded-xl p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-black text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={subj.enabled}
                        onChange={(e) => {
                          const items = [...siteDraft.subjectsSection.items];
                          items[idx] = { ...subj, enabled: e.target.checked };
                          setSiteDraft({
                            ...siteDraft,
                            subjectsSection: { ...siteDraft.subjectsSection, items },
                          });
                        }}
                        className="accent-[#D90D0D] w-4 h-4"
                      />
                      <span>{subj.enabled ? 'ظاهرة في الموقع' : 'مخفية'}</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={subj.term === '2' ? '2' : '1'}
                        onChange={(e) => {
                          const items = [...siteDraft.subjectsSection.items];
                          const termVal = (e.target.value === '2' ? '2' : '1') as AcademicTerm;
                          items[idx] = { ...subj, term: termVal };
                          setSiteDraft({
                            ...siteDraft,
                            subjectsSection: { ...siteDraft.subjectsSection, items },
                            gradeSubjects: {
                              ...(siteDraft.gradeSubjects || { '1': [], '2': [], '3': [] }),
                              '2': items.map((s) => ({ ...s, grade: '2' as Grade })),
                            },
                          });
                        }}
                        className="px-2.5 py-1 bg-[#2A0306] border border-[#FF4B4B]/30 rounded-lg text-xs text-white font-bold cursor-pointer"
                        aria-label={`الفصل الدراسي لمادة ${subj.title}`}
                      >
                        <option value="1">الترم الأول</option>
                        <option value="2">الترم الثاني</option>
                      </select>
                      <input
                        type="text"
                        value={subj.badge}
                        onChange={(e) => {
                          const items = [...siteDraft.subjectsSection.items];
                          items[idx] = { ...subj, badge: e.target.value };
                          setSiteDraft({
                            ...siteDraft,
                            subjectsSection: { ...siteDraft.subjectsSection, items },
                          });
                        }}
                        className="px-2.5 py-1 bg-[#2A0306] border border-[#FF4B4B]/30 rounded-lg text-xs text-white w-32"
                        placeholder="الشارة"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={subj.title}
                      onChange={(e) => {
                        const items = [...siteDraft.subjectsSection.items];
                        items[idx] = { ...subj, title: e.target.value };
                        setSiteDraft({
                          ...siteDraft,
                          subjectsSection: { ...siteDraft.subjectsSection, items },
                        });
                      }}
                      className={inputClass}
                      placeholder="اسم المادة"
                    />
                    <input
                      type="text"
                      value={subj.desc}
                      onChange={(e) => {
                        const items = [...siteDraft.subjectsSection.items];
                        items[idx] = { ...subj, desc: e.target.value };
                        setSiteDraft({
                          ...siteDraft,
                          subjectsSection: { ...siteDraft.subjectsSection, items },
                        });
                      }}
                      className={inputClass}
                      placeholder="وصف المادة"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* About & Features */}
          <div className="bg-[#2A0306]/50 border border-[#FF4B4B]/25 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm sm:text-base font-black text-white">قسم عن المنصة والمميزات</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={siteDraft.about.titleStart}
                onChange={(e) =>
                  setSiteDraft({ ...siteDraft, about: { ...siteDraft.about, titleStart: e.target.value } })
                }
                className={inputClass}
                placeholder="عنوان عن المنصة"
              />
              <input
                type="text"
                value={siteDraft.about.titleHighlight}
                onChange={(e) =>
                  setSiteDraft({
                    ...siteDraft,
                    about: { ...siteDraft.about, titleHighlight: e.target.value },
                  })
                }
                className={inputClass}
                placeholder="الكلمة المضيئة (عن المنصة)"
              />
            </div>
            <div className="space-y-2">
              {siteDraft.about.bullets.map((b, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={b}
                  onChange={(e) => {
                    const bullets = [...siteDraft.about.bullets];
                    bullets[idx] = e.target.value;
                    setSiteDraft({ ...siteDraft, about: { ...siteDraft.about, bullets } });
                  }}
                  className={inputClass}
                />
              ))}
            </div>
          </div>

          {/* Save / Reset CTA */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={handleSaveSiteSettings}
              className="touch-press main-cta-btn shine-sweep flex-1 py-3.5 text-sm sm:text-base font-black cursor-pointer"
            >
              حفظ ونشر تعديلات الموقع فوراً ✅
            </button>
            <button
              type="button"
              onClick={handleResetSiteSettings}
              className="px-5 py-3.5 rounded-2xl bg-[#2A0306] border border-[#FF4B4B]/30 text-xs sm:text-sm font-black text-[#E8D6D6] hover:text-white cursor-pointer"
            >
              استعادة الافتراضي
            </button>
          </div>
        </div>
      )}

      {/* ================= TAB 3: ADD / EDIT QUESTION ================= */}
      {activeTab === 'add' && (
        <div className="space-y-4">
          {editingId && (
            <div className="bg-[#D90D0D]/20 border border-[#FF4B4B]/45 p-3 flex justify-between items-center rounded-xl">
              <span className="text-white text-xs sm:text-sm font-black">
                ✏️ وضع تعديل السؤال ({editingId})
              </span>
              <button
                type="button"
                onClick={resetForm}
                className="text-xs bg-[#2A0306] border border-[#FF4B4B]/40 px-3 py-1 rounded-lg text-white font-bold cursor-pointer"
              >
                إلغاء التعديل
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#E8D6D6] mb-1">الصف الدراسي</label>
              <select
                value={targetGrade}
                onChange={(e) => {
                  const nextG = e.target.value as Grade;
                  setTargetGrade(nextG);
                  const firstSubj = getSubjectsForGrade(
                    siteSettings,
                    nextG,
                    nextG === '3' ? targetBranch : null
                  )[0];
                  if (firstSubj) setTargetSubject(firstSubj.id);
                }}
                className={inputClass}
              >
                <option value="1">الصف الأول</option>
                <option value="2">الصف الثاني 25/26</option>
                <option value="3">الصف الثالث</option>
              </select>
              {targetGrade === '3' && (
                <div className="grid grid-cols-2 gap-1.5 mt-2">
                  {(['BANKS', 'PROJECTS'] as Grade3Branch[]).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        setTargetBranch(b);
                        const firstSubj = getSubjectsForGrade(siteSettings, '3', b)[0];
                        if (firstSubj) setTargetSubject(firstSubj.id);
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-black cursor-pointer ${
                        targetBranch === b
                          ? 'bg-[#D90D0D] text-white'
                          : 'bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6]'
                      }`}
                    >
                      {GRADE3_BRANCHES[b].icon} {GRADE3_BRANCHES[b].title}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#E8D6D6] mb-1">المادة</label>
              {getSubjectsForGrade(siteSettings, targetGrade, targetGrade === '3' ? targetBranch : null).length === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setResGrade(targetGrade);
                    if (targetGrade === '3') setResBranch(targetBranch);
                    setActiveTab('subjects');
                  }}
                  className="w-full p-2.5 sm:p-3 rounded-xl bg-[#D90D0D]/25 border border-[#FF4B4B]/50 text-white text-xs font-black cursor-pointer text-right"
                >
                  ⚠️ لا توجد مواد — اضغط لإضافة مادة أولاً
                </button>
              ) : (
                <select
                  value={targetSubject}
                  onChange={(e) => setTargetSubject(e.target.value as Subject)}
                  className={inputClass}
                >
                  {getSubjectsForGrade(
                    siteSettings,
                    targetGrade,
                    targetGrade === '3' ? targetBranch : null
                  ).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#E8D6D6] mb-1">نوع السؤال</label>
              <select
                value={newQType}
                onChange={(e) => setNewQType(e.target.value as QuestionType)}
                className={inputClass}
              >
                <option value="MCQ">اختيار من متعدد (MCQ)</option>
                <option value="TF">صح وخطأ (TF)</option>
                <option value="ESSAY">مقال (ESSAY)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-bold text-[#E8D6D6] mb-1">ميديا (اختياري)</label>
              <select
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as any)}
                className={inputClass}
              >
                <option value="none">بدون ميديا</option>
                <option value="image">صورة</option>
                <option value="video">فيديو</option>
                <option value="audio">صوت</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 bg-[#2A0306]/60 border border-[#FF4B4B]/25 p-3 rounded-xl cursor-pointer mt-4 sm:mt-5">
              <input
                type="checkbox"
                checked={newQImportant}
                onChange={(e) => setNewQImportant(e.target.checked)}
                className="accent-[#D90D0D] w-4 h-4"
              />
              <span className="text-xs sm:text-sm font-black text-white">
                تمييز كسؤال هام ⭐
              </span>
            </label>
          </div>

          {mediaType !== 'none' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                dir="ltr"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                className={`${inputClass} text-left sm:col-span-2`}
                placeholder="رابط مباشر أو Google Drive..."
              />
              <label className="px-3 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-white text-xs font-black text-center cursor-pointer flex items-center justify-center">
                <input
                  type="file"
                  accept={
                    mediaType === 'image'
                      ? 'image/*'
                      : mediaType === 'video'
                        ? 'video/*'
                        : 'audio/*'
                  }
                  disabled={qMediaUploading}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setQMediaUploading(true);
                    try {
                      const up = await uploadStudyFile(f);
                      setMediaUrl(up.url);
                      flashToast('تم رفع ملف الميديا للسؤال ✅');
                    } finally {
                      setQMediaUploading(false);
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />
                {qMediaUploading ? 'جاري الرفع...' : '📤 أو ارفع الملف'}
              </label>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#E8D6D6] mb-1">نص السؤال</label>
            <textarea
              value={newQText}
              onChange={(e) => setNewQText(e.target.value)}
              className={`${inputClass} h-24`}
              placeholder="اكتب نص السؤال هنا..."
            />
          </div>

          {newQType === 'MCQ' && (() => {
            const editingQuestion = editingId
              ? (allQuestions[editingOriginGrade] || []).find((q) => q.id === editingId)
              : undefined;
            return Boolean(editingQuestion?.parts && editingQuestion.parts.length);
          })() && (
            <div className="space-y-2 rounded-xl border border-[#FF4B4B]/30 bg-[#2A0306]/60 p-3">
              <p className="text-xs font-black text-white">
                السؤال ده فيه أكتر من عبارة (I / II …) وكل عبارة ليها اختياراتها وإجابتها — بتتعدل من البنك نفسه، والفورم ده مش بيغيّرها.
              </p>
              {(() => {
                const editingQuestion = (allQuestions[editingOriginGrade] || []).find((q) => q.id === editingId);
                return editingQuestion ? <QuestionPartsReadOnly question={editingQuestion} showKey compact /> : null;
              })()}
            </div>
          )}

          {newQType === 'MCQ' && !(editingId && ((allQuestions[editingOriginGrade] || []).find((q) => q.id === editingId)?.parts || []).length) && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#E8D6D6]">
                الاختيارات (حدّد الدائرة بجانب الإجابة الصحيحة)
              </label>
              {newQOptions.map((opt, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <span className="w-6 text-center font-black text-[#FF4B4B]">{idx + 1}</span>
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...newQOptions];
                      next[idx] = e.target.value;
                      setNewQOptions(next);
                    }}
                    className={`${inputClass} flex-1 ${
                      newQCorrect === idx.toString() ? 'border-emerald-400 bg-emerald-950/20' : ''
                    }`}
                    placeholder={`الاختيار ${idx + 1}`}
                  />
                  <input
                    type="radio"
                    name="correctMcq"
                    checked={newQCorrect === idx.toString()}
                    onChange={() => setNewQCorrect(idx.toString())}
                    className="w-5 h-5 accent-[#D90D0D] cursor-pointer"
                  />
                </div>
              ))}
            </div>
          )}

          {newQType === 'TF' && (
            <div className="flex gap-3">
              <label
                className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border cursor-pointer ${
                  newQCorrect === 'true'
                    ? 'bg-emerald-950/30 border-emerald-400 text-emerald-300'
                    : 'bg-[#0D0102] border-[#FF4B4B]/25 text-white'
                }`}
              >
                <input
                  type="radio"
                  name="tf"
                  checked={newQCorrect === 'true'}
                  onChange={() => setNewQCorrect('true')}
                  className="accent-emerald-400 w-4 h-4"
                />
                <span className="font-black text-sm">صح (True)</span>
              </label>
              <label
                className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border cursor-pointer ${
                  newQCorrect === 'false'
                    ? 'bg-[#D90D0D]/30 border-[#FF4B4B] text-white'
                    : 'bg-[#0D0102] border-[#FF4B4B]/25 text-white'
                }`}
              >
                <input
                  type="radio"
                  name="tf"
                  checked={newQCorrect === 'false'}
                  onChange={() => setNewQCorrect('false')}
                  className="accent-[#FF4B4B] w-4 h-4"
                />
                <span className="font-black text-sm">خطأ (False)</span>
              </label>
            </div>
          )}

          {newQType === 'ESSAY' && (
            <div>
              <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                الإجابة النموذجية
              </label>
              <textarea
                value={newQModelAnswer}
                onChange={(e) => setNewQModelAnswer(e.target.value)}
                className={`${inputClass} h-24`}
                placeholder="اكتب الإجابة النموذجية..."
              />
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={handleSaveQuestion}
              disabled={qSaving}
              className="touch-press main-cta-btn shine-sweep flex-1 py-3.5 text-sm sm:text-base font-black cursor-pointer disabled:opacity-60 disabled:cursor-wait"
            >
              {qSaving
                ? '⏳ جاري الحفظ على السيرفر...'
                : editingId
                  ? 'حفظ التعديلات ✅'
                  : 'حفظ السؤال في البنك ➕'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-5 py-3.5 rounded-2xl bg-[#2A0306] border border-[#FF4B4B]/30 text-white font-bold text-sm cursor-pointer"
              >
                إلغاء
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 4: QUESTIONS BANK LIST ================= */}
      {activeTab === 'list' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 bg-[#2A0306]/55 p-3 rounded-2xl border border-[#FF4B4B]/20">
            <select
              value={filterGrade}
              onChange={(e) => {
                setFilterGrade(e.target.value as Grade);
                setFilterSubject('ALL');
                setSelectedQIds([]);
                setQPage(1);
              }}
              className={inputClass}
            >
              {(Object.keys(GRADE_LABELS) as Grade[]).map((g) => (
                <option key={g} value={g}>
                  {GRADE_LABELS[g]} ({allQuestions[g]?.length || 0})
                </option>
              ))}
            </select>

            <select
              value={filterSubject}
              onChange={(e) => {
                setFilterSubject(e.target.value as Subject | 'ALL');
                setSelectedQIds([]);
                setQPage(1);
              }}
              className={inputClass}
            >
              <option value="ALL">كل المواد</option>
              {getSubjectsForGrade(siteSettings, filterGrade).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>

            <select
              value={filterType}
              onChange={(e) => {
                setFilterType(e.target.value as QuestionType | 'ALL');
                setSelectedQIds([]);
                setQPage(1);
              }}
              className={inputClass}
            >
              <option value="ALL">كل الأنواع</option>
              <option value="MCQ">اختيارات (MCQ)</option>
              <option value="TF">صح وخطأ (TF)</option>
              <option value="ESSAY">مقال (ESSAY)</option>
            </select>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setQPage(1);
              }}
              className={inputClass}
              placeholder="ابحث داخل الأسئلة..."
            />
          </div>

          {/* Bulk Select / Delete Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#2A0306]/45 border border-[#FF4B4B]/25 rounded-2xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#E8D6D6]/85 font-black">
                المطابق: {filteredQuestions.length} سؤال
              </span>
              {filteredQuestions.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const allFilteredIds = filteredQuestions.map((q) => q.id);
                      const allSelected =
                        allFilteredIds.length > 0 &&
                        allFilteredIds.every((id) => selectedQIds.includes(id));
                      if (allSelected) {
                        setSelectedQIds([]);
                      } else {
                        setSelectedQIds(allFilteredIds);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-white hover:bg-[#D90D0D]/40 text-xs font-black cursor-pointer transition-colors"
                  >
                    {filteredQuestions.length > 0 &&
                    filteredQuestions.every((q) => selectedQIds.includes(q.id))
                      ? '☐ إلغاء تحديد الكل'
                      : `☑️ تحديد كل الأسئلة (${filteredQuestions.length})`}
                  </button>

                  {selectedQIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedQIds([])}
                      className="px-3 py-1.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/25 text-[#E8D6D6] text-xs font-bold cursor-pointer"
                    >
                      مسح التحديد
                    </button>
                  )}
                </>
              )}
            </div>

            {selectedQIds.length > 0 && (
              <button
                type="button"
                onClick={handleBulkDeleteSelected}
                className="touch-press px-4 py-2 rounded-xl bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-xs font-black shadow-[0_0_16px_rgba(217,13,13,0.45)] cursor-pointer transition-colors"
              >
                🗑️ حذف المحدد ({selectedQIds.length})
              </button>
            )}
          </div>

          {filteredQuestions.length === 0 ? (
            <p className="text-[#E8D6D6]/60 text-center py-8 text-sm">لا توجد أسئلة مطابقة.</p>
          ) : (
            <div className="space-y-3">
              {visibleQuestions.map((q) => {
                const isSelected = selectedQIds.includes(q.id);
                return (
                <div
                  key={q.id}
                  className={`p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start gap-3 border transition-colors ${
                    isSelected
                      ? 'bg-[#D90D0D]/20 border-[#FF4B4B]/70'
                      : 'bg-[#2A0306]/45 border-[#FF4B4B]/20'
                  }`}
                >
                  <div className="flex items-start gap-3 flex-1 min-w-0 w-full">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleQuestionSelect(q.id)}
                      aria-label={`تحديد السؤال ${q.id}`}
                      className="mt-1.5 w-5 h-5 accent-[#D90D0D] cursor-pointer shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                      <span className="px-2 py-0.5 text-[10px] rounded-lg font-black bg-[#D90D0D]/30 border border-[#FF4B4B]/40 text-white">
                        {q.type}
                      </span>
                      {q.subject && (
                        <span className="px-2 py-0.5 text-[10px] rounded-lg font-bold bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6]">
                          {getSubjectTitle(filterGrade, q.subject)}
                        </span>
                      )}
                      {q.isImportant && (
                        <span className="px-2 py-0.5 text-[10px] rounded-lg font-black bg-[#F4F0F0] text-[#8A0A0A]">
                          ⭐ هام
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-sm sm:text-base text-white leading-relaxed">
                      {q.text}
                    </h4>

                    {q.type === 'MCQ' && q.options && (
                      <ul className="text-xs text-[#E8D6D6]/85 mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {q.options.map((o, i) => (
                          <li
                            key={i}
                            className={`px-2.5 py-1 rounded-lg border ${
                              i.toString() === q.correctAnswer
                                ? 'border-emerald-500/50 bg-emerald-950/25 text-emerald-300 font-black'
                                : 'border-[#FF4B4B]/10 bg-[#0D0102]/40'
                            }`}
                          >
                            {o}
                          </li>
                        ))}
                      </ul>
                    )}

                    {q.type === 'TF' && (
                      <p className="mt-2 text-xs font-bold text-[#E8D6D6]">
                        الإجابة:{' '}
                        <span className={q.correctAnswer === 'true' ? 'text-emerald-300' : 'text-[#FF4B4B]'}>
                          {q.correctAnswer === 'true' ? 'صح ✅' : 'خطأ ❌'}
                        </span>
                      </p>
                    )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col gap-2 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      onClick={() => handleEditClick(q, filterGrade)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                    >
                      ✏️ تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuestion(q.id, filterGrade)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
                    >
                      🗑️ حذف
                    </button>
                  </div>
                </div>
                );
              })}

              {totalQPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#FF4B4B]/20">
                  <button
                    type="button"
                    disabled={safeQPage <= 1}
                    onClick={() => setQPage((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-white disabled:opacity-40 cursor-pointer"
                  >
                    → الصفحة السابقة
                  </button>
                  <span className="text-xs font-black text-[#E8D6D6]">
                    صفحة {safeQPage} من {totalQPages} ({filteredQuestions.length} سؤال)
                  </span>
                  <button
                    type="button"
                    disabled={safeQPage >= totalQPages}
                    onClick={() => setQPage((p) => Math.min(totalQPages, p + 1))}
                    className="px-4 py-2 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-white disabled:opacity-40 cursor-pointer"
                  >
                    الصفحة التالية ←
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 5: EXAM CONFIG ================= */}
      {activeTab === 'config' && (
        <div className="space-y-4 bg-[#2A0306]/45 border border-[#FF4B4B]/20 p-4 sm:p-5 rounded-2xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1 text-[#E8D6D6]">
                عدد أسئلة الاختيار من متعدد الافتراضي
              </label>
              <input
                type="number"
                value={config.mcqCount}
                onChange={(e) => onUpdateConfig({ ...config, mcqCount: +e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-[#E8D6D6]">
                عدد أسئلة الصح والخطأ الافتراضي
              </label>
              <input
                type="number"
                value={config.tfCount}
                onChange={(e) => onUpdateConfig({ ...config, tfCount: +e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-[#E8D6D6]">
                عدد الأسئلة المقالية الافتراضي
              </label>
              <input
                type="number"
                value={config.essayCount}
                onChange={(e) => onUpdateConfig({ ...config, essayCount: +e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-[#E8D6D6]">
                نسبة النجاح (من 100)
              </label>
              <input
                type="number"
                value={config.passingScore}
                onChange={(e) => onUpdateConfig({ ...config, passingScore: +e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 text-[#E8D6D6]">
                مؤقت السؤال الافتراضي (ثانية — 0 لبدون وقت)
              </label>
              <input
                type="number"
                value={config.questionTimer}
                onChange={(e) => onUpdateConfig({ ...config, questionTimer: +e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <p className="text-[11px] text-[#E8D6D6]/75">
            ✦ تُحفظ هذه التغييرات تلقائياً وتُزامَن مع قاعدة البيانات المشتركة.
          </p>
        </div>
      )}

      {/* ================= TAB 9: SECURITY AUDIT LOGS ================= */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#2A0306]/55 border border-[#FF4B4B]/25 rounded-2xl p-4">
            <div>
              <h3 className="text-base sm:text-lg font-black text-white">🛡️ سجل العمليات الإدارية (Audit Log)</h3>
              <p className="text-xs text-[#E8D6D6]/75">
                يتتبع آخر الإجراءات الحساسة في لوحة الإدارة (تسجيل الدخول، تعديل/حذف الأسئلة، الإشعارات، والإعدادات).
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAuditLogs()}
              className="px-3.5 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-xs font-black text-white cursor-pointer"
            >
              🔄 تحديث السجل
            </button>
          </div>

          {auditLoading ? (
            <p className="text-xs text-[#E8D6D6]/70 py-8 text-center">جاري تحميل سجل العمليات...</p>
          ) : auditLogs.length === 0 ? (
            <p className="text-xs text-[#E8D6D6]/60 py-8 text-center bg-[#2A0306]/30 rounded-2xl border border-[#FF4B4B]/15">
              لا توجد عمليات مسجلة بعد.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[55vh] overflow-y-auto custom-scrollbar pr-1">
              {auditLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-[#2A0306]/45 border border-[#FF4B4B]/20 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <span className="inline-block px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/40 text-[10px] font-black text-white">
                      {entry.action}
                    </span>
                    <p className="text-xs sm:text-sm font-bold text-white">{entry.details}</p>
                  </div>
                  <span className="text-[10px] text-[#E8D6D6]/60 font-mono" dir="ltr">
                    {new Date(entry.createdAt).toLocaleString('ar-EG')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {/* ================= TAB: QUESTION REPORTS («السؤال ده غلط؟») ================= */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#2A0306]/55 border border-[#FF4B4B]/25 rounded-2xl p-4">
            <div>
              <h3 className="text-base sm:text-lg font-black text-white">🚩 بلاغات الأسئلة</h3>
              <p className="text-xs text-[#E8D6D6]/75">
                كل بلاغ بيوصل من الطلاب وهو بيمتحن، من زر «السؤال ده غلط؟» تحت السؤال. الاسم واللجنة والملاحظة والوقت
                مسجلين مع كل بلاغ.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReportSort(reportSort === 'newest' ? 'worst' : 'newest')}
                className="px-3.5 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-xs font-black text-white cursor-pointer"
              >
                {reportSort === 'newest' ? '⇅ الترتيب: الأحدث أولاً' : '⇅ الترتيب: الأكثر بلاغاً'}
              </button>
              <button
                type="button"
                onClick={() => void loadQuestionReports()}
                className="px-3.5 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-xs font-black text-white cursor-pointer"
              >
                🔄 تحديث
              </button>
            </div>
          </div>

          {reportsLoading ? (
            <p className="text-xs text-[#E8D6D6]/70 py-8 text-center">جاري تحميل البلاغات...</p>
          ) : reportsError ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-xs font-bold text-[#FF8D8D]">{reportsError}</p>
              <button
                type="button"
                onClick={() => void loadQuestionReports()}
                className="px-4 py-2 rounded-xl bg-[#D90D0D] text-white text-xs font-black cursor-pointer"
              >
                حاول تاني
              </button>
            </div>
          ) : reportGroups.length === 0 ? (
            <p className="text-xs text-[#E8D6D6]/60 py-8 text-center bg-[#2A0306]/30 rounded-2xl border border-[#FF4B4B]/15">
              مفيش بلاغات لحد دلوقتي.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[55vh] overflow-y-auto custom-scrollbar pr-1">
              {reportGroups.map((group) => (
                <div
                  key={group.key}
                  className="bg-[#2A0306]/45 border border-[#FF4B4B]/20 rounded-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/40 text-[10px] font-black text-white">
                          {group.count} بلاغ
                        </span>
                        {group.subjectTitle && (
                          <span className="text-[11px] font-black text-[#E8D6D6]">{group.subjectTitle}</span>
                        )}
                        {group.grade && (
                          <span className="text-[10px] font-bold text-[#E8D6D6]/70">
                            {GRADE_LABELS[group.grade as Grade] || ''}
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-[#E8D6D6]/50" dir="ltr">
                          {group.questionId}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-white leading-relaxed line-clamp-3">
                        {group.questionText}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openReportedQuestion(group)}
                        className="touch-press px-3 py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                      >
                        ✏️ افتح السؤال
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmClearKey === group.key) {
                            setConfirmClearKey(null);
                            void clearReportGroup(group);
                            return;
                          }
                          setConfirmClearKey(group.key);
                        }}
                        className={`touch-press px-2.5 py-2 rounded-xl border text-xs font-black cursor-pointer ${
                          confirmClearKey === group.key
                            ? 'bg-[#D90D0D] border-[#FF4B4B] text-white'
                            : 'bg-[#0D0102] border-[#FF4B4B]/40 text-[#E8D6D6]'
                        }`}
                        title="امسح بلاغات السؤال ده"
                      >
                        {confirmClearKey === group.key ? 'تأكيد المسح؟' : '🗑️'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-[#FF4B4B]/15 pt-2">
                    {group.reports.map((report) => (
                      <div
                        key={`${report.studentId || report.studentName}-${report.updatedAt}`}
                        className="text-[11px] text-[#E8D6D6]/85 flex flex-wrap items-baseline gap-x-2 gap-y-1"
                      >
                        <span className="font-black text-white">{report.studentName}</span>
                        <span className="text-[#E8D6D6]/60">لجنة {report.studentCommittee}</span>
                        <span className="px-1.5 py-0.5 rounded bg-[#0D0102] border border-[#FF4B4B]/25 text-[10px] font-bold">
                          {reportReasonLabel(report.reason)}
                        </span>
                        <span className="text-[10px] text-[#E8D6D6]/55 font-mono" dir="ltr">
                          {new Date(report.updatedAt).toLocaleString('ar-EG')}
                        </span>
                        {report.note && (
                          <span className="w-full text-[#F4E6E6] whitespace-pre-wrap">«{report.note}»</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {modModal && (
        <ModerationActionModal
          mode={modModal.mode}
          studentName={modModal.profile.name}
          committee={modModal.profile.committee}
          busy={modBusy}
          onConfirm={(reason) => void handleConfirmProfileMod(reason)}
          onClose={() => setModModal(null)}
        />
      )}
    </div>
  );
};

export default AdminPanel;
