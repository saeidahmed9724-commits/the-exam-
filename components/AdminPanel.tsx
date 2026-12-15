import React, { useEffect, useMemo, useState } from 'react';
import {
  AppNotification,
  ExamConfig,
  Grade,
  NotificationLevel,
  Question,
  QuestionType,
  SiteSettings,
  StudentProfileData,
  Subject,
} from '../types';
import { DEFAULT_SITE_SETTINGS } from '../services/siteSettings';
import {
  broadcastNotification,
  deleteNotificationFromHistory,
  loadOneSignalAdminConfig,
  saveOneSignalAdminConfig,
  triggerDeviceNotification,
} from '../services/notificationService';
import {
  computeProfileStats,
  deleteStudentProfileForAdmin,
  fetchAllStudentProfilesForAdmin,
  formatDurationAr,
} from '../services/profileService';
import StudentProfileView from './StudentProfileView';

interface AdminPanelProps {
  allQuestions: Record<Grade, Question[]>;
  onUpdateAllQuestions: (next: Record<Grade, Question[]>) => void;
  config: ExamConfig;
  onUpdateConfig: (cfg: ExamConfig) => void;
  siteSettings: SiteSettings;
  onUpdateSiteSettings: (next: SiteSettings) => void;
  notifications: AppNotification[];
  onNotificationsChange: (next: AppNotification[]) => void;
  onClose: () => void;
}

type AdminTab = 'notifications' | 'profiles' | 'site' | 'add' | 'list' | 'config';

const SUBJECT_LABELS: Record<Subject, string> = {
  PRODUCTION_OPERATIONS: 'إدارة الإنتاج والعمليات',
  ENGLISH: 'اللغة الانجليزية',
  FINANCIAL_ACCOUNTING: 'مبادئ المحاسبة الإدارية',
  BUSINESS_ANALYTICS: 'تحليلات الأعمال',
  MIS: 'نظم المعلومات الإدارية',
  FINANCIAL_MANAGEMENT: 'مبادئ الإدارة المالية',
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

  const [showOneSignal, setShowOneSignal] = useState(false);
  const initialOs = useMemo(() => loadOneSignalAdminConfig(), []);
  const [osAppId, setOsAppId] = useState(initialOs.appId);
  const [osRestKey, setOsRestKey] = useState(initialOs.restApiKey);

  const handleSendNotification = async () => {
    if (!notifTitle.trim() || !notifBody.trim()) {
      alert('اكتب عنوان الإشعار ونص الرسالة أولاً');
      return;
    }
    setSendingNotif(true);
    try {
      const { notification, oneSignalSent, oneSignalError } = await broadcastNotification({
        title: notifTitle,
        body: notifBody,
        level: notifLevel,
        link: notifLink,
      });
      onNotificationsChange([notification, ...notifications].slice(0, 25));
      triggerDeviceNotification(notification);
      setNotifTitle('');
      setNotifBody('');
      setNotifLink('');
      if (oneSignalError) {
        flashToast(`تم الحفظ والإرسال في الموقع/الأبليكيشن (تنبيه OneSignal: ${oneSignalError})`);
      } else if (oneSignalSent) {
        flashToast('تم إرسال الإشعار للموقع والأبليكيشن + OneSignal بنجاح ✅');
      } else {
        flashToast('تم إرسال الإشعار لجميع المستخدمين والأبليكيشن بنجاح ✅');
      }
    } finally {
      setSendingNotif(false);
    }
  };

  const handleDeleteNotification = async (id: string) => {
    const updated = await deleteNotificationFromHistory(id);
    onNotificationsChange(updated);
    flashToast('تم حذف الإشعار');
  };

  const handleSaveOneSignal = () => {
    saveOneSignalAdminConfig({ appId: osAppId, restApiKey: osRestKey });
    flashToast('تم حفظ إعدادات OneSignal في متصفحك ✅');
  };

  // ======================== 2) SITE CMS STATE ========================
  const [siteDraft, setSiteDraft] = useState<SiteSettings>(siteSettings);

  const handleSaveSiteSettings = () => {
    onUpdateSiteSettings(siteDraft);
    flashToast('تم حفظ ونشر تعديلات الموقع والعناوين بنجاح ✅');
  };

  const handleResetSiteSettings = () => {
    if (confirm('هل تريد استعادة جميع النصوص والعناوين الافتراضية للموقع؟')) {
      setSiteDraft(DEFAULT_SITE_SETTINGS);
      onUpdateSiteSettings(DEFAULT_SITE_SETTINGS);
      flashToast('تمت استعادة النصوص الافتراضية ✅');
    }
  };

  // ======================== 3) QUESTIONS CRUD STATE ========================
  const [targetGrade, setTargetGrade] = useState<Grade>('2');
  const [targetSubject, setTargetSubject] = useState<Subject>('FINANCIAL_ACCOUNTING');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingOriginGrade, setEditingOriginGrade] = useState<Grade>('2');

  const [newQText, setNewQText] = useState('');
  const [newQType, setNewQType] = useState<QuestionType>('MCQ');
  const [newQOptions, setNewQOptions] = useState<string[]>(['', '', '', '']);
  const [newQCorrect, setNewQCorrect] = useState('');
  const [newQModelAnswer, setNewQModelAnswer] = useState('');
  const [newQImportant, setNewQImportant] = useState(false);
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video' | 'audio'>('none');
  const [mediaUrl, setMediaUrl] = useState('');

  // List filter state
  const [filterGrade, setFilterGrade] = useState<Grade>('2');
  const [filterSubject, setFilterSubject] = useState<Subject | 'ALL'>('ALL');
  const [filterType, setFilterType] = useState<QuestionType | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllFiltered, setShowAllFiltered] = useState(false);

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

  const handleSaveQuestion = () => {
    if (!newQText.trim()) return alert('اكتب نص السؤال');

    const questionData: Question = {
      id: editingId ? editingId : `custom_${Date.now()}`,
      text: newQText.trim(),
      type: newQType,
      subject: targetGrade === '2' ? targetSubject : undefined,
      correctAnswer: newQCorrect,
      options: newQType === 'MCQ' ? newQOptions : undefined,
      modelAnswer: newQType === 'ESSAY' ? newQModelAnswer : undefined,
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
      onUpdateAllQuestions(nextAll);
      flashToast('تم تعديل السؤال وحفظه بنجاح ✅');
    } else {
      nextAll[targetGrade] = [questionData, ...nextAll[targetGrade]];
      onUpdateAllQuestions(nextAll);
      flashToast('تمت إضافة السؤال في البنك بنجاح ✅');
    }

    resetForm();
  };

  const handleEditClick = (q: Question, grade: Grade) => {
    setEditingId(q.id);
    setEditingOriginGrade(grade);
    setTargetGrade(grade);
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

  const handleDeleteQuestion = (id: string, grade: Grade) => {
    if (!confirm('هل أنت متأكد من حذف هذا السؤال؟')) return;
    const nextAll: Record<Grade, Question[]> = {
      ...allQuestions,
      [grade]: (allQuestions[grade] || []).filter((q) => q.id !== id),
    };
    onUpdateAllQuestions(nextAll);
    setSelectedQIds((prev) => prev.filter((x) => x !== id));
    if (editingId === id) resetForm();
    flashToast('تم حذف السؤال بنجاح 🗑️');
  };

  // ======================== BULK SELECTION FOR QUESTIONS ========================
  const [selectedQIds, setSelectedQIds] = useState<string[]>([]);

  const toggleQuestionSelect = (id: string) => {
    setSelectedQIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkDeleteSelected = () => {
    if (selectedQIds.length === 0) return;
    const count = selectedQIds.length;
    if (!confirm(`هل أنت متأكد من حذف ${count} سؤال دفعة واحدة؟ لا يمكن التراجع!`)) return;
    const idSet = new Set(selectedQIds);
    const nextAll: Record<Grade, Question[]> = {
      ...allQuestions,
      [filterGrade]: (allQuestions[filterGrade] || []).filter((q) => !idSet.has(q.id)),
    };
    onUpdateAllQuestions(nextAll);
    if (editingId && idSet.has(editingId)) resetForm();
    setSelectedQIds([]);
    flashToast(`تم حذف ${count} سؤال دفعة واحدة 🗑️`);
  };

  // ======================== STUDENT PROFILES (ADMIN ONLY) ========================
  const [studentProfiles, setStudentProfiles] = useState<StudentProfileData[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profileSearch, setProfileSearch] = useState('');
  const [inspectingProfile, setInspectingProfile] = useState<StudentProfileData | null>(null);

  const loadProfiles = async () => {
    setProfilesLoading(true);
    try {
      const list = await fetchAllStudentProfilesForAdmin();
      setStudentProfiles(list);
    } finally {
      setProfilesLoading(false);
    }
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
      if (filterGrade === '2' && filterSubject !== 'ALL') {
        const effSubject = q.subject || 'FINANCIAL_MANAGEMENT';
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

  const visibleQuestions = showAllFiltered ? filteredQuestions : filteredQuestions.slice(0, 40);

  const inputClass =
    'w-full p-2.5 sm:p-3 bg-[#0D0102] border border-[#FF4B4B]/30 text-white rounded-xl focus:outline-none focus:border-[#FF4B4B] placeholder:text-[#E8D6D6]/35 text-sm';

  return (
    <div className="w-full max-w-4xl mx-auto red-glass-panel holo-border rounded-2xl p-4 sm:p-6 overflow-y-auto max-h-[86dvh] text-right dir-rtl">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-5 border-b border-[#FF4B4B]/20 pb-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo-icon.png"
            alt="EXAM COMMUNITY"
            className="w-10 h-10 rounded-xl border border-[#FF4B4B]/40 shadow-[0_0_16px_rgba(217,13,13,0.45)]"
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
            { id: 'profiles', label: `👥 بروفايلات الطلاب${studentProfiles.length ? ` (${studentProfiles.length})` : ''}` },
            { id: 'site', label: '🎨 تحكم الموقع والعناوين' },
            { id: 'add', label: editingId ? '✏️ تعديل سؤال' : '➕ إضافة سؤال' },
            { id: 'list', label: `🗂️ الأسئلة (${totalQuestionsCount})` },
            { id: 'config', label: '⚙️ إعدادات الامتحان' },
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

          {/* Optional OneSignal Extra Instant Push */}
          <div className="bg-[#0D0102]/70 border border-[#FF4B4B]/20 rounded-2xl p-4 space-y-3">
            <button
              type="button"
              onClick={() => setShowOneSignal((v) => !v)}
              className="w-full flex items-center justify-between text-xs sm:text-sm font-bold text-[#E8D6D6] cursor-pointer"
            >
              <span>⚡ ربط إضافي بـ OneSignal (اختياري لإشعارات الويب Push)</span>
              <span>{showOneSignal ? '▲' : '▼'}</span>
            </button>
            {showOneSignal && (
              <div className="space-y-3 pt-2 border-t border-[#FF4B4B]/15">
                <p className="text-[11px] text-[#E8D6D6]/75 leading-relaxed">
                  يُحفظ هذا الإعداد محلياً على متصفحك فقط ولا يُنشر للزوار. لو سبته فاضي، الإشعارات شغالة بالفعل عبر الموقع والأبليكيشن مباشرة.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    dir="ltr"
                    value={osAppId}
                    onChange={(e) => setOsAppId(e.target.value)}
                    className={`${inputClass} text-left`}
                    placeholder="OneSignal App ID"
                  />
                  <input
                    type="password"
                    dir="ltr"
                    value={osRestKey}
                    onChange={(e) => setOsRestKey(e.target.value)}
                    className={`${inputClass} text-left`}
                    placeholder="OneSignal REST API Key"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSaveOneSignal}
                  className="px-4 py-2 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-xs font-black text-white cursor-pointer"
                >
                  حفظ بيانات OneSignal
                </button>
              </div>
            )}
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
                    return (
                      <div
                        key={p.key}
                        className="bg-[#2A0306]/50 border border-[#FF4B4B]/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => setInspectingProfile(p)}
                            className="px-3.5 py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                          >
                            عرض البروفايل ←
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProfile(p)}
                            className="px-3 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer"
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
                onChange={(e) => setTargetGrade(e.target.value as Grade)}
                className={inputClass}
              >
                <option value="1">الصف الأول</option>
                <option value="2">الصف الثاني 25/26</option>
                <option value="3">الصف الثالث</option>
              </select>
            </div>

            {targetGrade === '2' && (
              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">المادة</label>
                <select
                  value={targetSubject}
                  onChange={(e) => setTargetSubject(e.target.value as Subject)}
                  className={inputClass}
                >
                  {(Object.keys(SUBJECT_LABELS) as Subject[]).map((s) => (
                    <option key={s} value={s}>
                      {SUBJECT_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
            )}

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
            <input
              type="text"
              dir="ltr"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              className={`${inputClass} text-left`}
              placeholder="https://example.com/media"
            />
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

          {newQType === 'MCQ' && (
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
              className="touch-press main-cta-btn shine-sweep flex-1 py-3.5 text-sm sm:text-base font-black cursor-pointer"
            >
              {editingId ? 'حفظ التعديلات ✅' : 'حفظ السؤال في البنك ➕'}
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
                setSelectedQIds([]);
                setShowAllFiltered(false);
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
                setShowAllFiltered(false);
              }}
              disabled={filterGrade !== '2'}
              className={inputClass}
            >
              <option value="ALL">كل المواد</option>
              {(Object.keys(SUBJECT_LABELS) as Subject[]).map((s) => (
                <option key={s} value={s}>
                  {SUBJECT_LABELS[s]}
                </option>
              ))}
            </select>

            <select
              value={filterType}
              onChange={(e) => {
                setFilterType(e.target.value as QuestionType | 'ALL');
                setSelectedQIds([]);
                setShowAllFiltered(false);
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
                setShowAllFiltered(false);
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
                          {SUBJECT_LABELS[q.subject] || q.subject}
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

              {!showAllFiltered && filteredQuestions.length > 40 && (
                <button
                  type="button"
                  onClick={() => setShowAllFiltered(true)}
                  className="w-full py-3 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/30 text-white text-xs font-black cursor-pointer"
                >
                  عرض كل الأسئلة ({filteredQuestions.length})
                </button>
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
    </div>
  );
};

export default AdminPanel;
