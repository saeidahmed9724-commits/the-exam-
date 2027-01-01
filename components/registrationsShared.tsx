import React from 'react';
import { ComputedProfileStats } from '../services/profileService';
import { RegistrationStudent } from '../services/registrationService';
import {
  ChallengeLeaderboardRow,
  ExamMode,
  StudentModerationRecord,
  StudentProfileData,
} from '../types';

export interface EnrichedStudent {
  row: RegistrationStudent;
  profileKey: string;
  profile: StudentProfileData | null;
  stats: ComputedProfileStats | null;
  challenge: ChallengeLeaderboardRow | null;
  moderation: StudentModerationRecord | null;
}

export interface CommitteeStat {
  committee: string;
  count: number;
}

export interface RegistrationsSummary {
  active24h: number;
  totalExamsSolved: number;
  passRatePct: number;
  overallAvgPct: number;
  totalDuration: number;
  challengers: number;
  topSubjects: { title: string; gradeTitle: string; attempts: number; pctSum: number }[];
  topStudents: EnrichedStudent[];
}

export const MODE_LABELS: Record<ExamMode, string> = {
  MCQ: 'اختيارات',
  TF: 'صح وخطأ',
  FULL: 'شامل',
  TRANSLATION: 'مقال / ترجمة',
};

export function formatRelativeAr(iso: string | null): string {
  if (!iso) return '—';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'الآن';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `منذ ${mins} د`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `منذ ${hrs} س`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `منذ ${days} يوم`;
  return `منذ ${Math.floor(days / 30)} شهر`;
}

export function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

export function pct(v: number | null | undefined): string {
  return v === null || v === undefined ? '—' : `${Math.round(v)}%`;
}

export function getActivityTier(iso: string | null): {
  label: string;
  dotClass: string;
  badgeClass: string;
} {
  if (!iso) {
    return {
      label: 'غير محدد',
      dotClass: 'bg-zinc-500',
      badgeClass: 'bg-zinc-900/60 border-zinc-700/50 text-zinc-300',
    };
  }
  const ageHrs = (Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60);
  if (ageHrs <= 24) {
    return {
      label: 'نشط اليوم',
      dotClass: 'bg-emerald-400 animate-pulse',
      badgeClass: 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300',
    };
  }
  if (ageHrs <= 24 * 7) {
    return {
      label: 'هذا الأسبوع',
      dotClass: 'bg-amber-400',
      badgeClass: 'bg-amber-950/50 border-amber-500/35 text-amber-300',
    };
  }
  return {
    label: 'قديم',
    dotClass: 'bg-[#FF4B4B]/60',
    badgeClass: 'bg-[#2A0306]/70 border-[#FF4B4B]/25 text-[#E8D6D6]/75',
  };
}

interface IconProps {
  className?: string;
}

const SvgBase: React.FC<IconProps & { children: React.ReactNode }> = ({
  className = 'size-4 shrink-0',
  children,
}) => (
  <svg
    className={className}
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const IconRefresh: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <polyline points="21 3 21 9 15 9" />
  </SvgBase>
);

export const IconDownload: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </SvgBase>
);

export const IconArrowLeft: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </SvgBase>
);

export const IconUsers: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </SvgBase>
);

export const IconChart: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <line x1="18" y1="20" x2="18" y2="10" />
    <line x1="12" y1="20" x2="12" y2="4" />
    <line x1="6" y1="20" x2="6" y2="14" />
  </SvgBase>
);

export const IconGlobe: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </SvgBase>
);

export const IconSearch: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </SvgBase>
);

export const IconMoreHorizontal: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="19" cy="12" r="1.2" fill="currentColor" />
    <circle cx="5" cy="12" r="1.2" fill="currentColor" />
  </SvgBase>
);

export const IconClose: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </SvgBase>
);

export const IconTrail: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </SvgBase>
);

export const IconWarning: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </SvgBase>
);

export const IconBan: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <circle cx="12" cy="12" r="10" />
    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
  </SvgBase>
);

export const IconUnlock: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 9.9-1" />
  </SvgBase>
);

export const IconTrash: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </SvgBase>
);

export const IconEye: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </SvgBase>
);

export const IconStar: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </SvgBase>
);

export const IconPencil: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
  </SvgBase>
);

export const IconCheck: React.FC<IconProps> = ({ className }) => (
  <SvgBase className={className}>
    <polyline points="20 6 9 17 4 12" />
  </SvgBase>
);
