import React, { useEffect, useRef, useState } from 'react';
import { AcademicTerm, Grade, Grade3Branch, Subject, SiteSettings } from '../types';
import { ACADEMIC_TERMS, DEFAULT_SITE_SETTINGS, getSubjectsForGrade, GRADE3_BRANCHES } from '../services/siteSettings';
import TiltCard from './TiltCard';
import Glossy3DObject from './Glossy3DObject';

interface SubjectSelectionProps {
  grade: Grade;
  branch?: Grade3Branch | null;
  onSelectBranch?: (branch: Grade3Branch | null) => void;
  onSelect: (subject: Subject) => void;
  onBack: () => void;
  /** Opens the grade picker. The grade is asked once, so this is the way back. */
  onChangeGrade?: () => void;
  subjectCounts?: Record<string, number>;
  siteSettings?: SiteSettings;
  gradeTitle?: string;
}

const DEFAULT_CUSTOM_ICON = (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
    <path d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z" />
  </svg>
);

const SUBJECT_CARDS: {
  id: Subject;
  title: string;
  desc: string;
  badge: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'PRODUCTION_OPERATIONS',
    title: 'إدارة الإنتاج والعمليات',
    desc: 'العمليات الإنتاجية والجودة وتخطيط الطاقة',
    badge: 'أسئلة + PDF',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M19.14 12.94a7.49 7.49 0 000-1.88l2.03-1.58a.5.5 0 00.12-.64l-1.92-3.32a.5.5 0 00-.6-.22l-2.39.96a7.28 7.28 0 00-1.63-.94l-.36-2.54a.49.49 0 00-.49-.42h-3.84a.49.49 0 00-.49.42l-.36 2.54c-.58.23-1.13.55-1.63.94l-2.39-.96a.5.5 0 00-.6.22L2.71 8.84a.5.5 0 00.12.64l2.03 1.58a7.49 7.49 0 000 1.88l-2.03 1.58a.5.5 0 00-.12.64l1.92 3.32a.5.5 0 00.6.22l2.39-.96c.5.39 1.05.71 1.63.94l.36 2.54a.49.49 0 00.49.42h3.84a.49.49 0 00.49-.42l.36-2.54c.58-.23 1.13-.55 1.63-.94l2.39.96a.5.5 0 00.6-.22l1.92-3.32a.5.5 0 00-.12-.64l-2.03-1.58zM12 15.5a3.5 3.5 0 110-7 3.5 3.5 0 010 7z" />
      </svg>
    ),
  },
  {
    id: 'ENGLISH',
    title: 'اللغة الانجليزية',
    desc: 'اختيارات، صح وغلط، ترجمة، وملخص PDF',
    badge: 'ترجمة + PDF',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M12.87 15.07l-2.54-2.51.03-.03A17.52 17.52 0 0014.07 6H17V4h-7V2H8v2H1v2h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z" />
      </svg>
    ),
  },
  {
    id: 'FINANCIAL_ACCOUNTING',
    title: 'مبادئ المحاسبة الإدارية',
    desc: 'التعادل والموازنات مع شرح الحل بالخطوات',
    badge: 'حل + فيديو',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
      </svg>
    ),
  },
  {
    id: 'BUSINESS_ANALYTICS',
    title: 'تحليلات الأعمال',
    desc: 'مصفوفة ماكنزي وهوفر وشرح بالفيديو',
    badge: 'فيديو + PDF',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z" />
      </svg>
    ),
  },
  {
    id: 'MIS',
    title: 'نظم المعلومات الإدارية',
    desc: 'بنك أسئلة نظم المعلومات وتطبيقاتها',
    badge: 'بنك أسئلة',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M21 2H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h7l-2 3v1h8v-1l-2-3h7c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 12H3V4h18v10z" />
      </svg>
    ),
  },
  {
    id: 'FINANCIAL_MANAGEMENT',
    title: 'مبادئ الإدارة المالية',
    desc: 'القوائم المالية والتحليل المالي',
    badge: 'بنك أسئلة',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1.41 16.09V20h-2.67v-1.93c-1.71-.36-3.16-1.46-3.27-3.4h1.96c.1 1.05.82 1.87 2.65 1.87 1.96 0 2.4-.98 2.4-1.59 0-.83-.44-1.61-2.67-2.14-2.48-.6-4.18-1.62-4.18-3.67 0-1.72 1.39-2.84 3.11-3.21V4h2.67v1.95c1.86.45 2.79 1.86 2.85 3.39H14.3c-.05-1.11-.64-1.87-2.22-1.87-1.5 0-2.4.68-2.4 1.64 0 .84.65 1.39 2.67 1.91s4.18 1.39 4.18 3.91c-.01 1.83-1.38 2.83-3.12 3.16z" />
      </svg>
    ),
  },
  {
    id: 'MICROECONOMICS',
    title: 'اقتصاد جزئي',
    desc: 'الطلب والعرض والمرونة والإنتاج والتكاليف وهياكل السوق',
    badge: '209 سؤال',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z" />
      </svg>
    ),
  },
  {
    id: 'RISK_INSURANCE',
    title: 'التأمين وإدارة المخاطر',
    desc: 'إدارة المخاطر ومبادئ التأمين وتأمينات الحياة ومسائل الأقساط',
    badge: '136 سؤال',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-1 14l-3.5-3.5 1.41-1.41L11 12.17l4.59-4.58L17 9l-6 6z" />
      </svg>
    ),
  },
  {
    id: 'INVESTMENT_PRINCIPLES',
    title: 'مبادئ الاستثمار',
    desc: 'تقييم الاستثمارات والعائد والمخاطر وتكلفة رأس المال والمحافظ',
    badge: '90 سؤال',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6h-6z" />
      </svg>
    ),
  },
  {
    id: 'BUSINESS_ETHICS',
    title: 'أخلاقيات الأعمال والحوكمة',
    desc: 'الأخلاق المهنية والمسؤولية الاجتماعية والحوكمة ومكافحة الفساد والمدونة',
    badge: '89 سؤال',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm0 4a2.5 2.5 0 110 5 2.5 2.5 0 010-5zm0 11c-2.67 0-5-1.34-5-2.75 0-1.67 3.33-2.5 5-2.5s5 .83 5 2.5c0 1.41-2.33 2.75-5 2.75z" />
      </svg>
    ),
  },
  {
    id: 'COST_SYSTEMS',
    title: 'نظم التكاليف',
    desc: 'التكاليف المعيارية، العقود والمقاولات، المراحل الإنتاجية، والتكاليف المشتركة',
    badge: '100 سؤال',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-5h2v5zm4 0h-2V7h2v10zm4 0h-2v-7h2v7z" />
      </svg>
    ),
  },
  {
    id: 'MACROECONOMICS',
    title: 'مبادئ اقتصاد كلي',
    desc: 'الطلب الكلي وتوازن الدخل والمضاعف والسياسة المالية والنقدية والتضخم والبطالة',
    badge: '80 سؤال',
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 sm:w-7 sm:h-7">
        <path d="M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z" />
      </svg>
    ),
  },
];

const SubjectSelection: React.FC<SubjectSelectionProps> = ({
  grade,
  branch = null,
  onSelectBranch,
  onSelect,
  onBack,
  onChangeGrade,
  subjectCounts = {},
  siteSettings = DEFAULT_SITE_SETTINGS,
  gradeTitle,
}) => {
  const { subjectsSection, gradesSection } = siteSettings;
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tabDir, setTabDir] = useState<'left' | 'right'>('left');
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; dir: 'forward' | 'backward' } | null>(null);

  const resolvedGradeTitle =
    gradeTitle ||
    gradesSection.items.find((g) => g.grade === grade)?.title ||
    `الصف ${grade}`;

  // Grade 3 two branches step: show Banks vs Projects picker first when branch is not selected
  if (grade === '3' && !branch) {
    const banksCount = getSubjectsForGrade(siteSettings, '3', 'BANKS').filter((s) => s.enabled).length;
    const projectsCount = getSubjectsForGrade(siteSettings, '3', 'PROJECTS').filter((s) => s.enabled).length;
    const branches: { key: Grade3Branch; count: number }[] = [
      { key: 'BANKS', count: banksCount },
      { key: 'PROJECTS', count: projectsCount },
    ];

    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-6 sm:gap-8 py-2 sm:py-4 px-1 sm:px-2 pb-safe">
        <div className="relative red-glass-panel holo-border rounded-2xl p-4 sm:p-7 overflow-hidden animate-pop-spring">
          <div
            className="pointer-events-none absolute -top-20 -right-20 w-60 h-60 rounded-full blur-[80px] opacity-50"
            style={{ background: 'radial-gradient(circle, #D90D0D 0%, transparent 72%)' }}
          />
          <div className="pointer-events-none absolute -top-6 -left-6 sm:-bottom-5 sm:-left-5 sm:top-auto w-20 h-20 sm:w-28 sm:h-28 animate-float-slow opacity-70 sm:opacity-90">
            <Glossy3DObject type="folder" blurred className="w-full h-full rotate-6" />
          </div>

          <div className="relative z-10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBack}
              className="touch-press px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-[#2A0306]/90 hover:bg-[#6E0508]/70 border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <span>→</span>
              <span>الرئيسية</span>
            </button>

            <div className="text-center flex-1 space-y-0.5 sm:space-y-1">
              <p className="text-xs sm:text-sm font-medium text-[#E8D6D6]">
                {resolvedGradeTitle} • اختر تخصصك
              </p>
              <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight">
                شُعب <span className="red-glow-underline">الصف الثالث</span>
              </h2>
            </div>

            <div className="hidden sm:block w-24" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
          {branches.map(({ key, count }, idx) => {
            const meta = GRADE3_BRANCHES[key];
            return (
              <TiltCard
                key={key}
                onClick={() => onSelectBranch?.(key)}
                maxTilt={8}
                style={{ animationDelay: `${60 + idx * 80}ms` }}
                className="animate-pop-spring touch-press glass-card holo-border glass-card-hover shine-sweep rounded-2xl p-6 sm:p-8 text-right flex flex-col justify-between min-h-[190px] sm:min-h-[220px] cursor-pointer group overflow-hidden"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center text-3xl sm:text-4xl shadow-[0_8px_24px_rgba(217,13,13,0.4)] group-hover:scale-110 transition-transform duration-300 shrink-0">
                    {meta.icon}
                  </div>
                  <span className="px-3 py-1 rounded-2xl text-[11px] font-black bg-[#D90D0D]/30 border border-[#FF4B4B]/55 text-white">
                    {count > 0 ? `${count} مادة متاحة` : 'جاهز لإضافة المواد'}
                  </span>
                </div>

                <div className="my-4 space-y-1.5">
                  <h3 className="text-xl sm:text-2xl font-black text-white">{meta.title}</h3>
                  <p className="text-xs sm:text-sm text-[#E8D6D6]/85 font-medium">{meta.subtitle}</p>
                </div>

                <div className="pt-3 border-t border-[#FF4B4B]/20 flex items-center justify-between">
                  <span className="text-xs sm:text-sm font-black text-[#FF4B4B] group-hover:text-white transition-colors">
                    دخول مواد الشعبة
                  </span>
                  <span className="w-9 h-9 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center text-sm font-black group-hover:-translate-x-1 transition-transform">
                    ←
                  </span>
                </div>
              </TiltCard>
            );
          })}
        </div>
      </div>
    );
  }

  const configuredSubjects = getSubjectsForGrade(siteSettings, grade, grade === '3' ? branch : null).filter(
    (s) => s.enabled
  );
  const term1Subjects = configuredSubjects.filter((s) => (s.term || '1') === '1');
  const term2Subjects = configuredSubjects.filter((s) => s.term === '2');

  const [selectedTerm, setSelectedTerm] = useState<AcademicTerm | 'ALL'>('1');

  useEffect(() => {
    if (term1Subjects.length === 0 && term2Subjects.length > 0) {
      setSelectedTerm('2');
    } else {
      setSelectedTerm('1');
    }
  }, [grade, branch, term1Subjects.length, term2Subjects.length]);

  const termFilteredSubjects =
    selectedTerm === 'ALL'
      ? configuredSubjects
      : selectedTerm === '2'
        ? term2Subjects
        : term1Subjects;

  const activeBranchTitle = grade === '3' && branch ? GRADE3_BRANCHES[branch].title : null;
  const resolvedSubjects = termFilteredSubjects.map((item) => {
    const builtIn = SUBJECT_CARDS.find((c) => c.id === item.id);
    const termKey: AcademicTerm = item.term === '2' ? '2' : '1';
    return {
      id: item.id,
      title: item.title,
      desc: item.desc,
      badge: item.badge || 'بنك أسئلة',
      termLabel: ACADEMIC_TERMS[termKey].label,
      icon: builtIn?.icon || DEFAULT_CUSTOM_ICON,
    };
  });

  const termTabs: { id: AcademicTerm | 'ALL'; label: string; count: number }[] = [
    { id: '1', label: 'الترم الأول', count: term1Subjects.length },
    { id: '2', label: 'الترم الثاني', count: term2Subjects.length },
    { id: 'ALL', label: 'كل المواد', count: configuredSubjects.length },
  ];

  useEffect(() => {
    const measure = () => {
      const parent = tabListRef.current;
      const btn = tabRefs.current[selectedTerm];
      if (!parent || !btn) return;
      // The sliding pill only makes sense while the tabs sit on one row. Once
      // they wrap (a narrow phone), an absolutely placed pill stretches over
      // both rows and covers the labels, so the active tab paints itself.
      const rows = new Set(
        termTabs
          .map((t) => tabRefs.current[t.id])
          .filter(Boolean)
          .map((el) => (el as HTMLButtonElement).offsetTop)
      );
      if (rows.size > 1) {
        setPillStyle(null);
        return;
      }
      // Measure from the real boxes: offsetLeft is unreliable in RTL and left
      // the pill hanging over the tab next door.
      const parentRect = parent.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const border = parseFloat(window.getComputedStyle(parent).borderLeftWidth || '0') || 0;
      const left = btnRect.left - parentRect.left - border;
      setPillStyle((prev) => ({
        left,
        width: btnRect.width,
        dir: prev && left < prev.left ? 'forward' : 'backward',
      }));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [selectedTerm, configuredSubjects.length]);

  const handleTermChange = (nextTerm: AcademicTerm | 'ALL') => {
    const order = ['1', '2', 'ALL'];
    const prevIdx = order.indexOf(selectedTerm);
    const nextIdx = order.indexOf(nextTerm);
    setTabDir(nextIdx >= prevIdx ? 'left' : 'right');
    setSelectedTerm(nextTerm);
  };

  return (
    <div className="w-full max-w-4xl lg:max-w-6xl xl:max-w-7xl mx-auto flex flex-col gap-6 sm:gap-8 lg:gap-10 py-2 sm:py-4 lg:py-6 px-1 sm:px-2 lg:px-6 pb-safe">
      {/* Header Section with Glossy 3D Folder */}
      <div className="relative red-glass-panel holo-border rounded-2xl p-4 sm:p-7 overflow-hidden animate-pop-spring">
        <div
          className="theme-ambient-glow pointer-events-none absolute -top-20 -right-20 w-60 h-60 rounded-full blur-[80px] opacity-50"
          style={{ background: 'radial-gradient(circle, #D90D0D 0%, transparent 72%)' }}
        />
        <div className="pointer-events-none absolute -top-6 -left-6 sm:-bottom-5 sm:-left-5 sm:top-auto w-20 h-20 sm:w-28 sm:h-28 animate-float-slow opacity-70 sm:opacity-90">
          <Glossy3DObject type="folder" blurred className="w-full h-full rotate-6" />
        </div>

        <div className="relative z-10 flex items-center justify-between gap-3">


          <div className="text-center flex-1 space-y-0.5 sm:space-y-1">
            <p className="text-xs sm:text-sm font-medium text-[#E8D6D6]">
              {resolvedGradeTitle}
              {activeBranchTitle ? ` · ${activeBranchTitle}` : ''} • {resolvedSubjects.length} {subjectsSection.eyebrowSuffix}
            </p>
            <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight">
              {subjectsSection.titleStart}{' '}
              <span className="red-glow-underline">{subjectsSection.titleHighlight}</span>
            </h2>
            {onChangeGrade && (
              <button
                type="button"
                onClick={onChangeGrade}
                className="touch-press mt-1 inline-flex items-center gap-1 text-[11px] sm:text-xs font-black text-[#E8D6D6]/70 hover:text-white underline decoration-dotted underline-offset-4 cursor-pointer"
              >
                تغيير الصف
              </button>
            )}
          </div>

          <div className="hidden sm:block w-24" />
        </div>
      </div>

      {/* Term 1 / Term 2 Segmented Selector with Tap Pill Guide */}
      {configuredSubjects.length > 0 && (
        <div className="flex justify-center">
          <div
            ref={tabListRef}
            className="relative inline-flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 rounded-full bg-[#160305]/95 border border-white/[0.1]"
            role="tablist"
            aria-label="تصفية المواد حسب الفصل الدراسي"
          >
            {pillStyle && (
              <span
                aria-hidden="true"
                data-dir={pillStyle.dir}
                style={{ left: `${pillStyle.left}px`, width: `${pillStyle.width}px` }}
                className="tap-pill-guide pointer-events-none absolute top-1.5 bottom-1.5 rounded-full bg-[#F4F0F0] shadow-[0_8px_22px_rgba(217,13,13,0.3)]"
              />
            )}
            {termTabs.map((t) => {
              const active = selectedTerm === t.id;
              return (
                <button
                  key={t.id}
                  ref={(el) => {
                    tabRefs.current[t.id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleTermChange(t.id)}
                  className={`relative z-10 touch-press min-h-[38px] px-2.5 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-sm font-black inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4B4B] ${
                    active
                      ? `text-[#8A0A0A] ${pillStyle ? '' : 'bg-[#F4F0F0] shadow-[0_8px_22px_rgba(217,13,13,0.3)]'}`
                      : 'text-[#E8D6D6] hover:text-white'
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] leading-none tabular-nums ${
                      active ? 'bg-[#8A0A0A]/15 text-[#8A0A0A]' : 'bg-white/[0.08] text-[#D9C2C2]'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty State OR 2-Column Mobile / 3-Column Desktop Subject Grid */}
      {configuredSubjects.length === 0 ? (
        <div className="red-glass-panel rounded-2xl p-8 sm:p-12 text-center space-y-4">
          <p className="text-lg sm:text-2xl font-black text-white">
            {activeBranchTitle
              ? `لم يتم إضافة مواد لـ ${activeBranchTitle} بعد`
              : 'لم يتم إضافة مواد لهذا الصف بعد'}
          </p>
          <p className="text-xs sm:text-sm text-[#E8D6D6]/80 max-w-md mx-auto">
            سيتم عرض المواد والأسئلة والملفات هنا فور إضافتها من لوحة الإدارة.
          </p>
          <button
            type="button"
            onClick={() => {
              if (grade === '3' && branch && onSelectBranch) onSelectBranch(null);
              else onBack();
            }}
            className="touch-press main-cta-btn px-7 py-3 text-sm font-black cursor-pointer"
          >
            {grade === '3' && branch ? '← العودة لاختيار الشعبة' : '← العودة لاختيار الصف'}
          </button>
        </div>
      ) : resolvedSubjects.length === 0 ? (
        <div className="red-glass-panel rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <p className="text-base sm:text-xl font-black text-white">
            لا توجد مواد مضافة في {selectedTerm === '2' ? 'الترم الثاني' : 'الترم الأول'} حالياً
          </p>
          <p className="text-xs sm:text-sm text-[#E8D6D6]/80 max-w-md mx-auto">
            يمكنك التبديل للترم الآخر أو استعراض كل المواد المتاحة لهذا الصف.
          </p>
          <button
            type="button"
            onClick={() => setSelectedTerm(selectedTerm === '2' ? '1' : 'ALL')}
            className="touch-press main-cta-btn px-6 py-2.5 text-xs sm:text-sm font-black cursor-pointer"
          >
            {selectedTerm === '2' && term1Subjects.length > 0
              ? 'عرض مواد الترم الأول ←'
              : 'عرض كل المواد ←'}
          </button>
        </div>
      ) : (
      <div
        key={selectedTerm}
        className={`grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5 ${
          tabDir === 'left' ? 'animate-tab-left' : 'animate-tab-right'
        }`}
        data-kbnav="grid"
      >
        {resolvedSubjects.map((subj, idx) => {
          const count = subjectCounts[subj.id];
          return (
            <TiltCard
              key={subj.id}
              onClick={() => onSelect(subj.id)}
              maxTilt={8}
              style={{ animationDelay: `${Math.min(idx, 10) * 45}ms` }}
              className="cascade-item touch-press glass-card glass-card-hover shine-sweep rounded-2xl p-4 sm:p-6 text-right flex flex-col justify-between min-h-[164px] sm:min-h-[210px] cursor-pointer group overflow-hidden"
            >
              {/* Top Row: Off-white rounded square icon tile + badge */}
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center shadow-[0_8px_20px_rgba(217,13,13,0.35)] group-hover:scale-110 transition-transform duration-300 shrink-0">
                  {subj.icon}
                </div>

                <div className="flex flex-col items-end gap-1">
                  <span className="px-2 py-0.5 rounded-2xl text-[9px] sm:text-[10px] font-black bg-[#2A0306]/90 border border-[#FF4B4B]/35 text-[#E8D6D6] whitespace-nowrap">
                    {subj.badge}
                  </span>
                  {selectedTerm === 'ALL' && (
                    <span className="px-2 py-0.5 rounded-2xl text-[9px] font-black bg-white/[0.08] text-[#E8D6D6] whitespace-nowrap">
                      {subj.termLabel}
                    </span>
                  )}
                  {typeof count === 'number' && count > 0 && (
                    <span className="text-[10px] sm:text-[11px] font-black text-white">
                      {count} سؤال
                    </span>
                  )}
                </div>
              </div>

              {/* Middle Title */}
              <div className="relative z-10 my-3 sm:my-4 space-y-1">
                <h3 className="text-sm sm:text-lg font-black text-white leading-snug">
                  {subj.title}
                </h3>
                <p className="hidden sm:block text-xs text-[#E8D6D6]/80 leading-relaxed line-clamp-2">
                  {subj.desc}
                </p>
              </div>

              {/* Bottom CTA */}
              <div className="relative z-10 pt-2.5 border-t border-[#FF4B4B]/20 flex items-center justify-between">
                <span className="text-[11px] sm:text-xs font-black text-[#FF4B4B] group-hover:text-white transition-colors">
                  دخول المادة
                </span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center text-xs sm:text-sm font-black group-hover:-translate-x-1 transition-transform">
                  ←
                </span>
              </div>
            </TiltCard>
          );
        })}
      </div>
      )}
    </div>
  );
};

export default SubjectSelection;
