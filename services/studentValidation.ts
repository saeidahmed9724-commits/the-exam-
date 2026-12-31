/** Validation for the student sign-in form: letters-only name, committee 1..26. */

const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(AR_DIACRITICS, '')
    .replace(/\u0640/g, '') // tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/\s+/g, ' ')
    .trim();
}

// Strong insults and profanity only: everyday words that could be a name stay allowed.
const BLOCKED_WORDS = new Set([
  'كلب', 'كلبه', 'ابن الكلب', 'بنت الكلب', 'حمار', 'حماره', 'جحش', 'خنزير', 'خنزيره',
  'حقير', 'حقيره', 'غبي', 'غبيه', 'تافه', 'تافهه', 'وسخ', 'وسخه', 'قذر', 'قذره',
  'حيوان', 'بهيم', 'بهيمه', 'شرموط', 'شرموطه', 'عرص', 'خول', 'لوطي', 'متناك',
  'نيك', 'سافل', 'سافله', 'وقح', 'وقحه', 'ملعون', 'ملعونه', 'زباله', 'طيز', 'زب',
  'كس', 'قحبه', 'يلعن', 'لعنه', 'خرا', 'خرئ', 'عاهر', 'عاهره', 'داعر', 'داعره',
  'fuck', 'fucking', 'fucker', 'motherfucker', 'shit', 'bitch', 'asshole', 'bastard',
  'dick', 'cunt', 'whore', 'slut', 'pussy', 'nigger', 'nigga', 'retard', 'whore',
  'porn', 'sex', 'kissmyass', 'sucker',
  'احا', 'احه', 'لبوه', 'عبيط', 'عبيطه', 'هبله', 'هبل', 'متخلف', 'متخلفه', 'زفت',
  'بتاع', 'شرموطه', 'قذر', 'خره', 'طبله', 'بعبع',
]);

const BLOCKED_PHRASES = ['ابن الكلب', 'بنت الكلب', 'يلعن ابوك', 'كسمك', 'كس امك'];

function hasProfanity(name: string): boolean {
  const normalized = normalize(name);
  if (BLOCKED_PHRASES.some((phrase) => normalized.includes(phrase))) return true;
  return normalized
    .split(/[\s\-_.,]+/)
    .filter(Boolean)
    .some((token) => {
      const bare = token.replace(/^ال/, '');
      return BLOCKED_WORDS.has(token) || BLOCKED_WORDS.has(bare);
    });
}

const LETTERS_ONLY = /^[\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+)*$/u;
// ASCII digits plus Arabic-Indic and Persian-Indic digits, which Arabic keyboards type.
const DIGITS_ONLY = /^[0-9\u0660-\u0669\u06F0-\u06F9]+$/;

/** Committee numbers run from 1 to 26 (the institute's committee count, Dec 31 2026). */
export const COMMITTEE_MIN = 1;
export const COMMITTEE_MAX = 26;
export const COMMITTEE_RANGE_AR = `من ${COMMITTEE_MIN} لـ ${COMMITTEE_MAX}`;

/** Turns ٠١٢٣ / ۰۱۲۳ into 0123 so the stored number is always plain digits. */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** Returns an Arabic error message, or null when the name is acceptable. */
export function validateName(raw: string): string | null {
  const name = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!name) return 'اكتب اسمك الأول';
  if (/\d/.test(name)) return 'الاسم لازم حروف بس — من غير أرقام';
  if (!LETTERS_ONLY.test(name)) return 'الاسم لازم حروف عربي أو إنجليزي بس — من غير رموز';
  if (name.length < 3) return 'اكتب اسمك كامل';
  if (name.length > 120) return 'الاسم طويل أوي';
  if (hasProfanity(name)) return 'الاسم ده مش مسموح — اكتب اسمك الحقيقي';
  return null;
}

/** The committee as a number, or null when it is not digits at all. */
export function committeeNumber(raw: string): number | null {
  const value = normalizeDigits(String(raw ?? '').trim());
  if (!value || !DIGITS_ONLY.test(value) || value.length > 10) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/** True only for a committee the site accepts: digits from 1 to 26. */
export function isValidCommittee(raw: string): boolean {
  const num = committeeNumber(raw);
  return num !== null && Number.isInteger(num) && num >= COMMITTEE_MIN && num <= COMMITTEE_MAX;
}

/** Returns an Arabic error message, or null when the committee number is acceptable. */
export function validateCommittee(raw: string): string | null {
  const value = normalizeDigits(String(raw ?? '').trim());
  if (!value) return 'اكتب رقم اللجنة الأول';
  if (!DIGITS_ONLY.test(value)) return 'رقم اللجنة لازم أرقام بس — من غير حروف أو رموز';
  if (value.length > 10) return 'رقم اللجنة طويل أوي';
  if (!isValidCommittee(value)) return `رقم اللجنة لازم يكون ${COMMITTEE_RANGE_AR}`;
  return null;
}

/** A complete identity the site accepts: a real name plus a committee from 1 to 26. */
export function validateStudentIdentity(name: string, committee: string): string | null {
  return validateName(name) ?? validateCommittee(committee);
}
