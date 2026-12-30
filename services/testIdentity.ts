/**
 * Test-account guard.
 *
 * Saeed tests the site himself with names like «تجربة» / «اختبار كمبيوتر» /
 * «test». Those sessions must still open and work normally, but they must never
 * reach the login log: no students row, no exam result, no activity line, no
 * synced profile blob and no visitor-log entry. Every write path checks
 * isTestName() first and simply skips the write.
 */

const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;

/** Same normalisation the name validator uses, so «تجربة» and «تجربه» match. */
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

/**
 * A name that is one of these words, or starts with one, is a test account
 * («تجربة», «تجربة 2», «اختبار كمبيوتر», «test», «Test Student», «testing123»).
 */
const TEST_WORDS = [
  'تجربه',
  'اختبار',
  'تست',
  'تيست',
  'تجريبي',
  'فحص',
  'ديمو',
  'test',
  'testing',
  'tester',
  'trial',
  'demo',
  'dummy',
  'fake',
];

export function isTestName(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const name = normalize(String(raw));
  if (!name) return false;
  const compact = name.replace(/[\s\-_.]+/g, ' ').trim();
  if (!compact) return false;
  return TEST_WORDS.some((word) => compact === word || compact.startsWith(word));
}
