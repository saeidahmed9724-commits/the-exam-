import { AcademicTerm, Grade, Grade3Branch, SiteSettings, SubjectSettingItem } from '../types';

export const ACADEMIC_TERMS: Record<AcademicTerm, { id: AcademicTerm; label: string }> = {
  '1': { id: '1', label: 'الترم الأول' },
  '2': { id: '2', label: 'الترم الثاني' },
};

export const GRADE3_BRANCHES: Record<
  Grade3Branch,
  { id: Grade3Branch; title: string; subtitle: string; icon: string; badge: string }
> = {
  BANKS: {
    id: 'BANKS',
    title: 'شعبة بنوك',
    subtitle: 'المصارف والبنوك والمؤسسات المالية',
    icon: '🏦',
    badge: 'بنوك',
  },
  PROJECTS: {
    id: 'PROJECTS',
    title: 'شعبة مشروعات',
    subtitle: 'إدارة المشروعات الصناعية والاستثمار',
    icon: '🏭',
    badge: 'مشروعات',
  },
};

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  topBar: {
    enabled: true,
    text: 'تابع التحديثات والامتحانات من القناة الرسمية',
    buttonText: 'انضم الآن',
    link: 'https://chat.whatsapp.com/CQ2Q9tCKEya23tC89UCNEE',
  },
  header: {
    noticeText: 'الرابط مبيتغيرش في كل المواد، كل الامتحانات بنفس الرابط',
    whatsappLabel: 'SA',
    whatsappUrl: 'https://wa.me/+201225854231',
  },
  whatsappPopup: {
    enabled: true,
    title: 'اشترك في قناة التحديثات',
    description:
      'انضم للقناة الرسمية على الواتساب عشان توصلك أحدث الامتحانات والملخصات أول بأول.',
    buttonText: 'انضم للقناة الآن',
    link: 'https://chat.whatsapp.com/CQ2Q9tCKEya23tC89UCNEE',
  },
  hero: {
    badgePrefix: 'مجتمع طلاب الامتحان',
    eyebrow: 'منصة المحاكاة الذكية لطلاب التجارة',
    titleStart: 'اختبر نفسك',
    titleHighlight: 'وقفل الامتحان',
    description:
      'تجربة امتحان حقيقية بأسئلة متجددة ومؤقت ذكي وتصحيح فوري، مصممة خصيصاً عشان تدخل لجنتك بأعلى ثقة.',
    primaryBtn: 'ابدأ الامتحان الآن',
    secondaryBtn: 'كيف تعمل المنصة؟',
  },
  about: {
    eyebrow: 'عن منصة الامتحان',
    titleStart: 'تدريب عملي',
    titleHighlight: 'قبل اللجنة',
    bullets: [
      'مصممة لطلاب التجارة بمختلف الفرق الدراسية عشان تتدرب على شكل أسئلة الامتحان الفعلي خطوة بخطوة.',
      'كل محاولة بتعيد ترتيب الأسئلة والاختيارات عشوائياً عشان تقيس فهمك الحقيقي مش الحفظ.',
      'مراجعة شاملة لأخطائك مع إمكانية إعادة الامتحان على الأسئلة اللي غلطت فيها بس.',
      'ملخصات PDF وشروحات فيديو وحلول تفصيلية لمسائل المحاسبة الإدارية وتحليلات الأعمال.',
    ],
  },
  features: {
    eyebrow: 'مميزات النظام الذكي',
    titleStart: 'كل أدوات',
    titleHighlight: 'التفوق',
    titleEnd: 'في مكان واحد',
    labels: [
      'تصحيح فوري',
      'مؤقت ذكي',
      'أسئلة متجددة',
      'شرح بالخطوات',
      'امتحن أخطاءك',
      'ملخصات PDF',
    ],
  },
  gradesSection: {
    eyebrow: 'جاهز للتحدي؟',
    titleStart: 'اختر',
    titleHighlight: 'صفك الدراسي',
    ctaButtonText: 'ابدأ الامتحان حسب صفك',
    items: [
      { grade: '1', title: 'الصف الأول', subtitle: 'بنك أسئلة الفرقة الأولى', enabled: false },
      { grade: '2', title: 'الصف الثاني 25/26', subtitle: '7 مواد كاملة • PDF • شرح فيديو', enabled: true },
      { grade: '3', title: 'الصف الثالث', subtitle: '5 مواد متاحة • شعبة بنوك ومشروعات', enabled: true },
    ],
  },
  subjectsSection: {
    eyebrowSuffix: 'مواد متاحة',
    titleStart: 'اختر',
    titleHighlight: 'المادة الدراسية',
    items: [
      {
        id: 'PRODUCTION_OPERATIONS',
        title: 'إدارة الإنتاج والعمليات',
        desc: 'العمليات الإنتاجية والجودة وتخطيط الطاقة',
        badge: 'أسئلة + PDF',
        enabled: true,
      },
      {
        id: 'ENGLISH',
        title: 'اللغة الانجليزية',
        desc: 'اختيارات، صح وغلط، ترجمة، وملخص PDF',
        badge: 'ترجمة + PDF',
        enabled: true,
      },
      {
        id: 'FINANCIAL_ACCOUNTING',
        title: 'مبادئ المحاسبة الإدارية',
        desc: 'التعادل والموازنات مع شرح الحل بالخطوات',
        badge: 'حل + فيديو',
        enabled: true,
      },
      {
        id: 'BUSINESS_ANALYTICS',
        title: 'تحليلات الأعمال',
        desc: 'مصفوفة ماكنزي وهوفر وشرح بالفيديو',
        badge: 'فيديو + PDF',
        enabled: true,
      },
      {
        id: 'MIS',
        title: 'نظم المعلومات الإدارية',
        desc: 'بنك أسئلة نظم المعلومات وتطبيقاتها',
        badge: 'بنك أسئلة',
        enabled: true,
      },
      {
        id: 'FINANCIAL_MANAGEMENT',
        title: 'مبادئ الإدارة المالية',
        desc: 'القوائم المالية والتحليل المالي',
        badge: 'بنك أسئلة',
        enabled: true,
      },
      {
        id: 'MICROECONOMICS',
        title: 'اقتصاد جزئي',
        desc: 'الطلب والعرض والمرونة والإنتاج والتكاليف وهياكل السوق',
        badge: '209 سؤال',
        enabled: true,
      },
    ],
  },
  gradeSubjects: {
    '1': [],
    '2': [
      {
        id: 'PRODUCTION_OPERATIONS',
        grade: '2',
        title: 'إدارة الإنتاج والعمليات',
        desc: 'العمليات الإنتاجية والجودة وتخطيط الطاقة',
        badge: 'أسئلة + PDF',
        enabled: true,
      },
      {
        id: 'ENGLISH',
        grade: '2',
        title: 'اللغة الانجليزية',
        desc: 'اختيارات، صح وغلط، ترجمة، وملخص PDF',
        badge: 'ترجمة + PDF',
        enabled: true,
      },
      {
        id: 'FINANCIAL_ACCOUNTING',
        grade: '2',
        title: 'مبادئ المحاسبة الإدارية',
        desc: 'التعادل والموازنات مع شرح الحل بالخطوات',
        badge: 'حل + فيديو',
        enabled: true,
      },
      {
        id: 'BUSINESS_ANALYTICS',
        grade: '2',
        title: 'تحليلات الأعمال',
        desc: 'مصفوفة ماكنزي وهوفر وشرح بالفيديو',
        badge: 'فيديو + PDF',
        enabled: true,
      },
      {
        id: 'MIS',
        grade: '2',
        title: 'نظم المعلومات الإدارية',
        desc: 'بنك أسئلة نظم المعلومات وتطبيقاتها',
        badge: 'بنك أسئلة',
        enabled: true,
      },
      {
        id: 'FINANCIAL_MANAGEMENT',
        grade: '2',
        title: 'مبادئ الإدارة المالية',
        desc: 'القوائم المالية والتحليل المالي',
        badge: 'بنك أسئلة',
        enabled: true,
      },
      {
        id: 'MICROECONOMICS',
        grade: '2',
        title: 'اقتصاد جزئي',
        desc: 'الطلب والعرض والمرونة والإنتاج والتكاليف وهياكل السوق',
        badge: '209 سؤال',
        enabled: true,
      },
    ],
    '3': [
      {
        id: 'RISK_INSURANCE',
        grade: '3',
        branch: 'PROJECTS',
        term: '1',
        title: 'التأمين وإدارة المخاطر',
        desc: 'إدارة المخاطر ومبادئ التأمين وتأمينات الحياة ومسائل الأقساط',
        badge: '135 سؤال',
        enabled: true,
      },
      {
        id: 'INVESTMENT_PRINCIPLES',
        grade: '3',
        branch: 'PROJECTS',
        term: '1',
        title: 'مبادئ الاستثمار',
        desc: 'تقييم الاستثمارات والعائد والمخاطر وتكلفة رأس المال والمحافظ',
        badge: '90 سؤال',
        enabled: true,
      },
      {
        id: 'BUSINESS_ETHICS',
        grade: '3',
        branch: 'PROJECTS',
        term: '1',
        title: 'أخلاقيات الأعمال والحوكمة',
        desc: 'الأخلاق المهنية والمسؤولية الاجتماعية والحوكمة ومكافحة الفساد والمدونة',
        badge: '89 سؤال',
        enabled: true,
      },
      {
        id: 'COST_SYSTEMS',
        grade: '3',
        branch: 'PROJECTS',
        term: '1',
        title: 'نظم التكاليف',
        desc: 'التكاليف المعيارية، العقود والمقاولات، المراحل الإنتاجية، والتكاليف المشتركة',
        badge: '100 سؤال',
        enabled: true,
      },
      {
        id: 'MACROECONOMICS',
        grade: '3',
        branch: 'PROJECTS',
        term: '1',
        title: 'مبادئ اقتصاد كلي',
        desc: 'الطلب الكلي وتوازن الدخل والمضاعف والسياسة المالية والنقدية والتضخم والبطالة',
        badge: '80 سؤال',
        enabled: true,
      },
    ],
  },
};

export function getSubjectsForGrade(
  settings: SiteSettings,
  grade: Grade,
  branch?: Grade3Branch | null,
  term?: AcademicTerm | 'ALL' | null
): SubjectSettingItem[] {
  let list: SubjectSettingItem[] = [];
  if (settings.gradeSubjects && Array.isArray(settings.gradeSubjects[grade])) {
    list = settings.gradeSubjects[grade];
  } else if (grade === '2') {
    list = settings.subjectsSection.items;
  }
  if (grade === '3' && branch) {
    list = list.filter((s) => (s.branch || 'PROJECTS') === branch);
  }
  if (term === '1' || term === '2') {
    list = list.filter((s) => (s.term || '1') === term);
  }
  return list;
}

/** Detect stale placeholder Grade 3 subtitles left over before subjects were added. */
export function isStaleGrade3Subtitle(subtitle?: string): boolean {
  const sub = (subtitle || '').trim();
  return (
    !sub ||
    sub === 'بنك أسئلة الفرقة الثالثة' ||
    /لم\s*تضاف|لم\s*يتم\s*[اإ]ضافة|لا\s*توجد\s*(?:مواد|أسئلة|اسئلة)/.test(sub)
  );
}

/** Build an accurate Grade 3 card subtitle reflecting currently enabled subjects. */
export function buildGrade3Subtitle(subjects: SubjectSettingItem[]): string {
  const enabled = subjects.filter((s) => s.enabled);
  const banks = enabled.filter((s) => (s.branch || 'PROJECTS') === 'BANKS').length;
  const projects = enabled.filter((s) => (s.branch || 'PROJECTS') === 'PROJECTS').length;
  const total = banks + projects;
  if (banks > 0 && projects > 0) {
    return `شعبة بنوك (${banks}) • شعبة مشروعات (${projects})`;
  }
  if (total > 0) {
    const unit = total >= 3 && total <= 10 ? 'مواد' : 'مادة';
    return `${total} ${unit} متاحة • شعبة بنوك ومشروعات`;
  }
  return 'شعبة بنوك • شعبة مشروعات';
}

export function mergeSiteSettings(partial?: Partial<SiteSettings> | null): SiteSettings {
  if (!partial || typeof partial !== 'object') return DEFAULT_SITE_SETTINGS;
  const ensureMicroSubject = (list: SubjectSettingItem[], withGrade2: boolean): SubjectSettingItem[] => {
    if (list.some((s) => s.id === 'MICROECONOMICS')) return list;
    const micro = DEFAULT_SITE_SETTINGS.subjectsSection.items.find((s) => s.id === 'MICROECONOMICS');
    if (!micro) return list;
    return [...list, withGrade2 ? { ...micro, grade: '2' as Grade } : micro];
  };
  const ensureGrade3ProjectsSubjects = (list: SubjectSettingItem[]): SubjectSettingItem[] => {
    const defaults = DEFAULT_SITE_SETTINGS.gradeSubjects?.['3'] || [];
    const normalized = list.map((s) =>
      s.id === 'RISK_INSURANCE' && s.badge === '136 سؤال'
        ? { ...s, badge: '135 سؤال' }
        : s
    );
    const existingIds = new Set(normalized.map((s) => s.id));
    const missing = defaults.filter((s) => !existingIds.has(s.id));
    return missing.length > 0 ? [...normalized, ...missing] : normalized;
  };
  const baseSubjects =
    Array.isArray(partial.subjectsSection?.items) && partial.subjectsSection!.items.length > 0
      ? partial.subjectsSection!.items
      : DEFAULT_SITE_SETTINGS.subjectsSection.items;
  const baseGrade2 =
    Array.isArray(partial.gradeSubjects?.['2']) && partial.gradeSubjects!['2'].length > 0
      ? partial.gradeSubjects!['2']
      : Array.isArray(partial.subjectsSection?.items) && partial.subjectsSection!.items.length > 0
        ? partial.subjectsSection!.items.map((s) => ({ ...s, grade: '2' as Grade }))
        : DEFAULT_SITE_SETTINGS.gradeSubjects!['2'];
  const mergedGrade3 = ensureGrade3ProjectsSubjects(
    Array.isArray(partial.gradeSubjects?.['3']) ? partial.gradeSubjects!['3'] : []
  );
  const hasEnabledGrade3 = mergedGrade3.some((s) => s.enabled);

  return {
    topBar: { ...DEFAULT_SITE_SETTINGS.topBar, ...(partial.topBar || {}) },
    header: { ...DEFAULT_SITE_SETTINGS.header, ...(partial.header || {}) },
    whatsappPopup: { ...DEFAULT_SITE_SETTINGS.whatsappPopup, ...(partial.whatsappPopup || {}) },
    hero: { ...DEFAULT_SITE_SETTINGS.hero, ...(partial.hero || {}) },
    about: {
      ...DEFAULT_SITE_SETTINGS.about,
      ...(partial.about || {}),
      bullets:
        Array.isArray(partial.about?.bullets) && partial.about!.bullets.length > 0
          ? partial.about!.bullets
          : DEFAULT_SITE_SETTINGS.about.bullets,
    },
    features: {
      ...DEFAULT_SITE_SETTINGS.features,
      ...(partial.features || {}),
      labels:
        Array.isArray(partial.features?.labels) && partial.features!.labels.length > 0
          ? partial.features!.labels
          : DEFAULT_SITE_SETTINGS.features.labels,
    },
    gradesSection: {
      ...DEFAULT_SITE_SETTINGS.gradesSection,
      ...(partial.gradesSection || {}),
      items:
        Array.isArray(partial.gradesSection?.items) && partial.gradesSection!.items.length > 0
          ? partial.gradesSection!.items.map((item) =>
              item.grade === '3' &&
              hasEnabledGrade3 &&
              (isStaleGrade3Subtitle(item.subtitle) || !item.enabled)
                ? { ...item, subtitle: buildGrade3Subtitle(mergedGrade3), enabled: true }
                : item
            )
          : DEFAULT_SITE_SETTINGS.gradesSection.items,
    },
    subjectsSection: {
      ...DEFAULT_SITE_SETTINGS.subjectsSection,
      ...(partial.subjectsSection || {}),
      items: ensureMicroSubject(baseSubjects, false),
    },
    gradeSubjects: {
      '1': Array.isArray(partial.gradeSubjects?.['1']) ? partial.gradeSubjects!['1'] : [],
      '2': ensureMicroSubject(baseGrade2, true),
      '3': mergedGrade3,
    },
  };
}
