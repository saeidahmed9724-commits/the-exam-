import { Question } from '../types';

/**
 * «أساعدك؟» — the in-exam helper.
 *
 * It is not a solution: it gives the student the words and the few questions
 * that settle this kind of answer, in Saeid's own wording. Three guides live
 * behind the one button:
 *   1. نوع الدفعة   — معجلة/مؤجلة، مؤقتة/مدى الحياة، فورية/عادية
 *   2. نوع العقد    — وفاة/حياة and their sub-types
 *   3. قاموس الكلمات — the phrase in the question → the term it maps to
 *
 * A question gets the guides that fit what it asks, and it gets them by itself:
 * detection reads the question and its statements, so new questions of the same
 * shape are covered without anyone attaching a helper by hand.
 */

export interface HelperBranch {
  /** The phrase from the question / the situation, e.g. «هيبدأ على طول». */
  when: string;
  /** What it maps to, e.g. «معجلة». */
  result: string;
}

export interface HelperStep {
  question: string;
  branches: HelperBranch[];
}

export interface HelperGuide {
  id: string;
  title: string;
  intro?: string;
  lead?: string;
  /** Numbered reasoning steps. */
  steps?: HelperStep[];
  /** A lookup list: the phrase in the question → the term it means. */
  rows?: HelperBranch[];
  note?: string;
}

export interface QuestionHelperMatch {
  /** The statement the helper answers, exactly as it appears on the card. */
  statement: string;
  /** Guides to show, in order. */
  guides: HelperGuide[];
}

const PAYMENT_GUIDE: HelperGuide = {
  id: 'life-payment-type',
  title: 'نوع الدفعة',
  intro: 'تخيل إنك رحت لشركة تأمين واتفقت معاهم إنهم يدوك 2000 جنيه كل سنة طول ما انت عايش.',
  lead: 'عشان تحل السؤال، اسأل نفسك 3 أسئلة بس.',
  steps: [
    {
      question: 'هتستنى كام سنة عشان العقد يبدأ؟',
      branches: [
        { when: 'لو العقد هيبدأ على طول', result: 'معجلة' },
        { when: 'لو هيبدأ بعد 5 سنين مثلاً يعني هتستنى', result: 'مؤجلة' },
      ],
    },
    {
      question: 'هتفضل تاخد الفلوس لحد إمتى؟',
      branches: [
        { when: 'لو لمدة 10 سنين مثلاً', result: 'مؤقتة' },
        { when: 'لو لحد ما تموت', result: 'مدى الحياة' },
      ],
    },
    {
      question: 'هتاخد الفلوس إمتى في السنة؟',
      branches: [
        { when: 'أول السنة', result: 'فورية' },
        { when: 'آخر السنة', result: 'عادية' },
      ],
    },
  ],
  rows: [
    { when: 'مفيش فترة انتظار', result: 'معجلة' },
    { when: 'طالما على قيد الحياة', result: 'مدى الحياة' },
    { when: 'يستحق أول مبلغ عند التعاقد', result: 'فورية' },
  ],
  note: 'الاختيار في الامتحان بيجمع التلاتة مع بعض بالترتيب، زي: معجلة – مدى الحياة – فورية. جاوب على التلاتة من المعطيات وبعدين اختار. وخد بالك إن «عند التعاقد» معناها إنه هيقبض أول مبلغ في نفس يوم التعاقد.',
};

const CONTRACT_GUIDE: HelperGuide = {
  id: 'life-contract-type',
  title: 'نوع العقد',
  intro: 'بص على المعطيات: الفلوس بتوصل لمين، وامتى.',
  steps: [
    {
      question: 'لو الكلام عن وفاته',
      branches: [
        { when: 'عند وفاته في أي وقت', result: 'وفاة مدى الحياة' },
        { when: 'عند وفاته خلال مدة معينة', result: 'وفاة مؤقت' },
      ],
    },
    {
      question: 'ولو هو اللي بياخد',
      branches: [
        { when: 'إذا ظل على قيد الحياة لسن معين', result: 'حياة وقفية بحتة' },
        { when: 'يحصل على مبلغ كل سنة طالما عايش', result: 'حياة دفعات سنوية' },
      ],
    },
  ],
};

const KEYWORD_GUIDE: HelperGuide = {
  id: 'life-contract-words',
  title: 'قاموس الكلمات',
  intro: 'دوّر على الكلمة اللي في السؤال، وشوف بتقابله إيه.',
  rows: [
    { when: 'عند الوفاة', result: 'وفاة' },
    { when: 'عند البقاء على قيد الحياة', result: 'حياة' },
    { when: 'في أي وقت دون تحديد نهاية', result: 'مدى الحياة' },
    { when: 'خلال مدة معينة', result: 'مؤقت' },
    { when: 'بعد مرور مدة معينة', result: 'مؤجل' },
    { when: 'بعد مرور مدة معينة وفي أي وقت بعدها', result: 'مؤجل مدى الحياة' },
    { when: 'بعد مرور مدة معينة ولمدة محددة بعدها', result: 'مؤجل مؤقت' },
    { when: 'عند الوصول لسن معين بشرط البقاء على قيد الحياة', result: 'وقفية بحتة' },
    { when: 'عند الوفاة خلال المدة أو البقاء حيًا حتى نهايتها', result: 'تأمين مختلط' },
  ],
};

/** Unify the Arabic spellings so one pattern matches every copy of the question. */
function normalizeArabic(input: string): string {
  return (input || '')
    .replace(/\u0640/g, '')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

const PAYMENT_PATTERN = /نوع\s*الدفع|تقسيم\s*الدفعات|انواع\s*الدفعات/;
const CONTRACT_PATTERN = /نوع\s*العقد|انواع\s*العقود/;
const INSURANCE_PATTERN = /risk|تامين/;

/**
 * Which helper (if any) belongs on this question. Looks at the question text
 * and at every statement of a multi-statement question, so part I of a case
 * gets the same helper as a standalone question.
 */
export function findQuestionHelper(question: Question | null | undefined): QuestionHelperMatch | null {
  if (!question) return null;

  const statements = question.parts?.length
    ? question.parts.map((part) => part.text || '')
    : [question.text || ''];

  const cardText = normalizeArabic(
    [question.subject || '', question.context || '', question.text || '', ...statements].join(' ')
  );
  if (!INSURANCE_PATTERN.test(cardText)) return null;

  for (const statement of statements) {
    if (PAYMENT_PATTERN.test(normalizeArabic(statement))) {
      return { statement, guides: [PAYMENT_GUIDE, KEYWORD_GUIDE] };
    }
  }

  for (const statement of statements) {
    if (CONTRACT_PATTERN.test(normalizeArabic(statement))) {
      return { statement, guides: [CONTRACT_GUIDE, KEYWORD_GUIDE, PAYMENT_GUIDE] };
    }
  }

  return null;
}
