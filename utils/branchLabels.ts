import type { StudentBranchChoice } from '../services/registrationService';

/** A شعبة key plus «مش محدد» for a student who never picked one. */
export type BranchKey = StudentBranchChoice | 'NONE';

export type BranchFilterValue = BranchKey | 'ALL';

export const BRANCH_ORDER: BranchKey[] = ['BANKS', 'PROJECTS', 'OTHER', 'NONE'];

export const BRANCH_LABELS: Record<BranchKey, string> = {
  BANKS: 'بنوك',
  PROJECTS: 'مشروعات',
  OTHER: 'صف آخر',
  NONE: 'مش محدد',
};

/** Short badge styling per شعبة, shared by the registrations console and the admin panel. */
export const BRANCH_BADGE_CLASS: Record<BranchKey, string> = {
  BANKS: 'bg-sky-950/70 border-sky-500/40 text-sky-200',
  PROJECTS: 'bg-violet-950/70 border-violet-500/40 text-violet-200',
  OTHER: 'bg-zinc-900/70 border-zinc-600/45 text-zinc-300',
  NONE: 'bg-[#0D0102]/70 border-[#FF4B4B]/25 text-[#E8D6D6]/70',
};

/** Anything the site did not store as one of the three real choices counts as «مش محدد». */
export function normalizeBranch(branch?: string | null): BranchKey {
  return branch === 'BANKS' || branch === 'PROJECTS' || branch === 'OTHER' ? branch : 'NONE';
}

export function branchLabel(branch?: string | null): string {
  return BRANCH_LABELS[normalizeBranch(branch)];
}

export function branchBadgeClass(branch?: string | null): string {
  return BRANCH_BADGE_CLASS[normalizeBranch(branch)];
}

/** Extra words a search box should match for each شعبة (Arabic label + the English key). */
export function branchSearchTerms(branch?: string | null): string {
  const key = normalizeBranch(branch);
  const english =
    key === 'BANKS'
      ? 'banks bank'
      : key === 'PROJECTS'
      ? 'projects project'
      : key === 'OTHER'
      ? 'other'
      : 'none unset';
  return `${BRANCH_LABELS[key]} ${english}`.toLowerCase();
}

export function matchesBranchFilter(branch: string | null | undefined, filter: BranchFilterValue): boolean {
  return filter === 'ALL' || normalizeBranch(branch) === filter;
}

/**
 * The شعبة the site can show for one student: the track they picked on the entry
 * screen, and for students who entered before that was stored, the third-year
 * subjects they actually opened. Committees are shared by both tracks, so nothing
 * is inferred from the committee number.
 */
export function resolveStudentBranch(
  profile:
    | { branch?: string | null; attempts?: { grade?: string | number; subject?: string }[] }
    | null
    | undefined,
  branchBySubject: Map<string, 'BANKS' | 'PROJECTS'>
): BranchKey {
  const chosen = normalizeBranch(profile?.branch);
  if (chosen !== 'NONE') return chosen;
  const subjects = new Set<string>();
  (profile?.attempts ?? []).forEach((a) => {
    if (String(a.grade) === '3' && a.subject) subjects.add(String(a.subject));
  });
  let sawBanks = false;
  let sawProjects = false;
  subjects.forEach((sub) => {
    const b = branchBySubject.get(sub);
    if (b === 'BANKS') sawBanks = true;
    if (b === 'PROJECTS') sawProjects = true;
  });
  if (sawBanks && !sawProjects) return 'BANKS';
  if (sawProjects && !sawBanks) return 'PROJECTS';
  return 'NONE';
}
