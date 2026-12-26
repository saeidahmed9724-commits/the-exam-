/**
 * Detects MCQ option lists whose meaning depends on their original positional order
 * (e.g. "أ و ب معًا", "ب و ج صحيحتان", "كل ما سبق", "لا شيء مما ذكر", "Both A & B").
 * Such questions must NEVER have their options shuffled.
 */
export function hasOrderDependentOptions(options?: string[]): boolean {
  if (!Array.isArray(options) || options.length < 2) return false;

  return options.some((raw) => {
    const t = String(raw || '')
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .trim()
      .toLowerCase();
    if (!t) return false;

    if (
      /(?:^|[\s(])(معا|كل ما سبق|جميع ما سبق|كل مما سبق|جميع مما سبق|جميع الاجابات صحيحة|لا\s*توجد\s*(?:ا|إ)جابة\s*صحيحة|لا\s*شيء مما سبق|لا\s*شئ مما سبق|لاشئ مما سبق|لا ينطبق اي مما سبق|لا ينطبق أي مما سبق|اي مما سبق|أي مما سبق|ليس مما سبق|ليس مما ذكر|لا شيء مما ذكر|لا شئ مما ذكر|كل ما ذكر|جميع ما ذكر|غير مما سبق|كل السابق|صحيحتان|صحيحتين|صحيحان|الاول والثاني|الأول والثاني|الاول و الثاني|الأول و الثاني|الأولى والثانية|الاولى والثانية|الاجابتين|الإجابتين|الاختيارين|كلاهما|all of the above|none of the above)(?=$|[\s.،؛:)])/.test(
        t
      )
    ) {
      return true;
    }

    if (
      /(?:^|[\s(])([أابجده])\s*(?:و|،|\+|&)\s*\(?([أابجده])\)?(?=$|[\s.،؛:)])/.test(t) ||
      /\(\s*[أابجده]\s*\)\s*(?:و|،|\+|&)\s*\(\s*[أابجده]\s*\)/.test(t) ||
      /كلا?\s*(?:من|الخيارين)\s*\(?[a-dأابجده]\)?/i.test(t) ||
      /\bboth\s*\(?[a-d]\)?\s*(?:and|&)\s*\(?[a-d]\)?\b/i.test(t) ||
      /(?:^|[\s(])([a-d])\s*(?:and|و|&|\+)\s*\(?([a-d])\)?(?=$|[\s.,;:)])/i.test(t)
    ) {
      return true;
    }

    return false;
  });
}
