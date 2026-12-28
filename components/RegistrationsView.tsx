import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ThemeLogo from './ThemeLogo';
import {
  deleteStudent,
  fetchRegistrations,
  RegistrationsPayload,
  RegistrationStudent,
} from '../services/registrationService';
import {
  buildProfileKey,
  computeProfileStats,
  ComputedProfileStats,
  deleteStudentProfileForAdmin,
  fetchAllStudentProfilesForAdmin,
  formatDurationAr,
} from '../services/profileService';
import { fetchChallengeLeaderboard } from '../services/challengeService';
import {
  banStudent,
  fetchAllModerationRecords,
  sendStudentBanWarning,
  unbanStudent,
} from '../services/moderationService';
import { fetchAllGeneralVisitors } from '../services/visitorLogService';
import { fetchSiteRatings, SiteRatingsPayload } from '../services/ratingService';
import { supabaseEnabled } from '../services/supabaseService';
import {
  ChallengeLeaderboardRow,
  ExamMode,
  GeneralVisitorRecord,
  StudentModerationRecord,
  StudentProfileData,
} from '../types';
import AnimatedBackdrop from './AnimatedBackdrop';
import StudentActivityTrail from './StudentActivityTrail';
import ModerationActionModal from './ModerationActionModal';

const REFRESH_MS = 30000;
const PAGE_SIZE = 25;

type FilterPreset = 'all' | 'active24h' | 'top' | 'tested' | 'untested' | 'challengers' | 'moderated';
type SortField = 'last_seen' | 'visits' | 'avg_pct' | 'exams' | 'duration';

interface EnrichedStudent {
  row: RegistrationStudent;
  profileKey: string;
  profile: StudentProfileData | null;
  stats: ComputedProfileStats | null;
  challenge: ChallengeLeaderboardRow | null;
  moderation: StudentModerationRecord | null;
}

const MODE_LABELS: Record<ExamMode, string> = {
  MCQ: 'اختيارات',
  TF: 'صح وخطأ',
  FULL: 'شامل',
  TRANSLATION: 'مقال / ترجمة',
};

function formatRelativeAr(iso: string | null): string {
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

function getActivityTier(iso: string | null): { label: string; dotClass: string; badgeClass: string } {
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

/**
 * Private analytics & registrations dashboard styled in EXAM COMMUNITY's
 * Cinematic Red-on-Black theme with deep per-student exam, subject, time,
 * error, and multiplayer challenge telemetry.
 */
const RegistrationsView: React.FC<{ accessKey?: string }> = ({ accessKey }) => {
  const [busy, setBusy] = useState(Boolean(accessKey));
  const [error, setError] = useState('');
  const [data, setData] = useState<RegistrationsPayload | null>(null);
  const [profilesByKey, setProfilesByKey] = useState<Record<string, StudentProfileData>>({});
  const [challengesByKey, setChallengesByKey] = useState<Record<string, ChallengeLeaderboardRow>>({});
  const [moderationByKey, setModerationByKey] = useState<Record<string, StudentModerationRecord>>({});
  const [generalVisitors, setGeneralVisitors] = useState<GeneralVisitorRecord[]>([]);
  const [siteRatings, setSiteRatings] = useState<SiteRatingsPayload | null>(null);
  const [activeTab, setActiveTab] = useState<'students' | 'visitors'>('students');
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [deletingKey, setDeletingKey] = useState<string>('');
  const [modModal, setModModal] = useState<{
    mode: 'warn' | 'ban';
    student: EnrichedStudent;
  } | null>(null);
  const [modBusy, setModBusy] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const flashModToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast((prev) => (prev === msg ? null : prev)), 3500);
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [filterPreset, setFilterPreset] = useState<FilterPreset>('all');
  const [sortField, setSortField] = useState<SortField>('last_seen');
  const [page, setPage] = useState(1);
  // Committee drill-down: tapping a committee in the distribution panel shows only its students.
  const [committeeFilter, setCommitteeFilter] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [inspectingStudent, setInspectingStudent] = useState<EnrichedStudent | null>(null);
  const [trailKey, setTrailKey] = useState<string>('');

  const mounted = useRef(true);

  const load = useCallback(
    async (showSpinner: boolean) => {
      if (!accessKey) return;
      if (showSpinner) setBusy(true);
      let payload: RegistrationsPayload | null = null;
      if (supabaseEnabled) {
        const res = await fetchRegistrations(accessKey);
        if (!mounted.current) return;
        if (res.error) {
          setBusy(false);
          setError(res.error);
          return;
        }
        payload = res.data ?? null;
      }

      const [profilesList, leaderboard, modMap, visitorsList, ratingsPayload] = await Promise.all([
        fetchAllStudentProfilesForAdmin().catch(() => [] as StudentProfileData[]),
        fetchChallengeLeaderboard().catch(() => [] as ChallengeLeaderboardRow[]),
        fetchAllModerationRecords().catch(() => ({} as Record<string, StudentModerationRecord>)),
        fetchAllGeneralVisitors().catch(() => [] as GeneralVisitorRecord[]),
        fetchSiteRatings(accessKey).then((r) => r.data ?? null).catch(() => null as SiteRatingsPayload | null),
      ]);

      if (!mounted.current) return;

      if (!supabaseEnabled) {
        payload = {
          total_students: profilesList.length,
          total_signins: profilesList.reduce((acc, p) => acc + (p.visits || 1), 0),
          unlinked_results: 0,
          students: [],
        };
      }

      const pMap: Record<string, StudentProfileData> = {};
      profilesList.forEach((p) => {
        if (p?.key) pMap[p.key] = p;
      });

      const cMap: Record<string, ChallengeLeaderboardRow> = {};
      leaderboard.forEach((row) => {
        if (row?.profileKey) cMap[row.profileKey] = row;
      });

      setError('');
      setData(payload);
      setProfilesByKey(pMap);
      setChallengesByKey(cMap);
      setModerationByKey(modMap);
      setGeneralVisitors(visitorsList);
      setSiteRatings(ratingsPayload ?? null);
      setBusy(false);
      setUpdatedAt(
        new Date().toLocaleTimeString('ar-EG', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    },
    [accessKey]
  );

  useEffect(() => {
    mounted.current = true;
    if (!accessKey) {
      setError('الرابط غير مكتمل');
      setBusy(false);
      return;
    }
    void load(true);
    const timer = setInterval(() => {
      if (!document.hidden) void load(false);
    }, REFRESH_MS);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, [accessKey, load]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, filterPreset, sortField]);

  const remove = async (item: EnrichedStudent) => {
    const s = item.row;
    const ok = window.confirm(
      `متأكد إنك عايز تمسح "${s.name}" (لجنة ${s.committee}) وكل نتايجه وبروفايله وخطواته؟`
    );
    if (!ok || !accessKey) return;
    setDeletingKey(item.profileKey);
    const res = await deleteStudent(accessKey, s.name, s.committee, item.profileKey);
    await deleteStudentProfileForAdmin(item.profileKey);
    if (!mounted.current) return;
    setDeletingKey('');
    if (!res.error) {
      const removed = res.removed;
      const parts = removed
        ? [
            removed.students ? 'السجل' : '',
            removed.results ? `${removed.results} نتيجة` : '',
            removed.activity ? `${removed.activity} خطوة` : '',
            removed.profiles ? 'البروفايل' : '',
            removed.visitors ? 'سجل الزيارة' : '',
            removed.challenges ? 'سجل التحدي' : '',
          ].filter(Boolean)
        : [];
      flashModToast(
        parts.length
          ? `اتمسح ${s.name}: ${parts.join(' + ')}`
          : `اتمسح ${s.name} — مفيش بيانات تانية كانت متبقية`
      );
      if (trailKey === item.profileKey) setTrailKey('');
      void load(false);
    }
    if (res.error) {
      setError(res.error);
      return;
    }
    if (inspectingStudent?.profileKey === item.profileKey) {
      setInspectingStudent(null);
    }
    await load(false);
  };

  const fmtDate = (iso: string | null) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
    } catch {
      return iso;
    }
  };

  const pct = (v: number | null | undefined) =>
    v === null || v === undefined ? '—' : `${Math.round(v)}%`;

  // Merge DB registrations with rich synced profiles + challenges
  const enrichedStudents: EnrichedStudent[] = useMemo(() => {
    const base = data?.students ?? [];
    const seenKeys = new Set<string>();
    const list: EnrichedStudent[] = base.map((row) => {
      const pKey = buildProfileKey(row.name, row.committee);
      seenKeys.add(pKey);
      const prof = profilesByKey[pKey] ?? null;
      const stats = prof ? computeProfileStats(prof) : null;
      const challenge = challengesByKey[pKey] ?? null;
      const moderation = moderationByKey[pKey] ?? null;
      return { row, profileKey: pKey, profile: prof, stats, challenge, moderation };
    });

    // Also surface any synced profiles that have attempts even if RPC lag occurs
    (Object.values(profilesByKey) as StudentProfileData[]).forEach((prof) => {
      if (seenKeys.has(prof.key)) return;
      const stats = computeProfileStats(prof);
      const syntheticRow: RegistrationStudent = {
        name: prof.name,
        committee: prof.committee,
        visits: prof.visits || 1,
        first_seen: prof.firstSeen,
        last_seen: prof.lastSeen,
        exams: stats.totalExams,
        avg_pct: stats.totalExams > 0 ? stats.avgScorePct : null,
        best_pct:
          stats.totalExams > 0 && stats.subjects.length > 0
            ? Math.max(...stats.subjects.map((sub) => sub.bestPct))
            : null,
        last_pct: prof.attempts?.[0] ? Math.round(prof.attempts[0].percentage) : null,
        passed: stats.passedExams,
        last_exam_at: prof.attempts?.[0]?.createdAt ?? null,
      };
      list.push({
        row: syntheticRow,
        profileKey: prof.key,
        profile: prof,
        stats,
        challenge: challengesByKey[prof.key] ?? null,
        moderation: moderationByKey[prof.key] ?? null,
      });
    });

    return list;
  }, [data?.students, profilesByKey, challengesByKey, moderationByKey]);

  // How many students sit in each committee (لجنة).
  const committeeStats = useMemo(() => {
    const counts = new Map<string, number>();
    enrichedStudents.forEach((item) => {
      const key = (item.row.committee || '').trim();
      if (!key) return;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([committee, count]) => ({ committee, count }))
      .sort((a, b) => b.count - a.count || a.committee.localeCompare(b.committee));
  }, [enrichedStudents]);

  // Tapping a committee chip drills down into that committee's students (tap again to clear).
  const selectCommittee = (committee: string) => {
    const value = (committee || '').trim();
    if (!value) return;
    setCommitteeFilter((prev) => (prev === value ? null : value));
    setPage(1);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    }
  };

  // Students of the selected committee, newest activity first.
  const committeeStudents = useMemo(() => {
    if (!committeeFilter) return [];
    return enrichedStudents
      .filter((item) => (item.row.committee || '').trim() === committeeFilter)
      .sort((a, b) => new Date(b.row.last_seen).getTime() - new Date(a.row.last_seen).getTime());
  }, [enrichedStudents, committeeFilter]);

  const handleConfirmModeration = async (reason: string) => {
    if (!modModal) return;
    setModBusy(true);
    try {
      const target = modModal.student;
      const updatedRec =
        modModal.mode === 'ban'
          ? await banStudent({
              name: target.row.name,
              committee: target.row.committee,
              reason,
            })
          : await sendStudentBanWarning({
              name: target.row.name,
              committee: target.row.committee,
              reason,
            });
      setModerationByKey((prev) => ({ ...prev, [updatedRec.profileKey]: updatedRec }));
      if (inspectingStudent?.profileKey === updatedRec.profileKey) {
        setInspectingStudent({ ...inspectingStudent, moderation: updatedRec });
      }
      flashModToast(
        modModal.mode === 'ban'
          ? `تم حظر الطالب "${target.row.name}" من الموقع 🚫`
          : `تم إرسال تحذير بالحظر إلى "${target.row.name}" ⚠️`
      );
      setModModal(null);
    } finally {
      setModBusy(false);
    }
  };

  const handleUnban = async (item: EnrichedStudent) => {
    if (!window.confirm(`هل تريد إلغاء حظر "${item.row.name}" (لجنة #${item.row.committee})؟`)) {
      return;
    }
    const updatedRec = await unbanStudent({
      name: item.row.name,
      committee: item.row.committee,
    });
    setModerationByKey((prev) => ({ ...prev, [updatedRec.profileKey]: updatedRec }));
    if (inspectingStudent?.profileKey === updatedRec.profileKey) {
      setInspectingStudent({ ...inspectingStudent, moderation: updatedRec });
    }
    flashModToast(`تم فك الحظر عن "${item.row.name}" بنجاح 🔓`);
  };

  // Global Analytics Summary
  const summary = useMemo(() => {
    const now = Date.now();
    let active24h = 0;
    let totalExamsSolved = 0;
    let totalPassed = 0;
    let totalDuration = 0;
    let avgAccumulator = 0;
    let avgCount = 0;
    let challengers = 0;
    const subjectAgg = new Map<
      string,
      { title: string; gradeTitle: string; attempts: number; pctSum: number }
    >();

    enrichedStudents.forEach(({ row, stats, challenge, profile }) => {
      const lastTs = new Date(row.last_seen).getTime();
      if (!Number.isNaN(lastTs) && now - lastTs <= 24 * 60 * 60 * 1000) {
        active24h += 1;
      }
      const examCnt = Math.max(row.exams || 0, stats?.totalExams || 0);
      totalExamsSolved += examCnt;
      totalPassed += Math.max(row.passed || 0, stats?.passedExams || 0);
      totalDuration += stats?.totalDurationSeconds || 0;
      const effAvg = row.avg_pct ?? (stats && stats.totalExams > 0 ? stats.avgScorePct : null);
      if (effAvg !== null && effAvg !== undefined) {
        avgAccumulator += effAvg;
        avgCount += 1;
      }
      if (challenge && challenge.matches > 0) {
        challengers += 1;
      }
      (profile?.attempts || []).forEach((att) => {
        const sKey = `${att.grade}::${att.subjectTitle}`;
        const prev = subjectAgg.get(sKey);
        if (!prev) {
          subjectAgg.set(sKey, {
            title: att.subjectTitle,
            gradeTitle: att.gradeTitle,
            attempts: 1,
            pctSum: att.percentage || 0,
          });
        } else {
          prev.attempts += 1;
          prev.pctSum += att.percentage || 0;
        }
      });
    });

    const topSubjects = Array.from(subjectAgg.values())
      .sort((a, b) => b.attempts - a.attempts)
      .slice(0, 4);

    const topStudents = [...enrichedStudents]
      .filter((e) => (e.row.exams || e.stats?.totalExams || 0) > 0)
      .sort((a, b) => {
        const av = a.row.avg_pct ?? a.stats?.avgScorePct ?? 0;
        const bv = b.row.avg_pct ?? b.stats?.avgScorePct ?? 0;
        if (bv !== av) return bv - av;
        return (b.row.exams || 0) - (a.row.exams || 0);
      })
      .slice(0, 3);

    return {
      active24h,
      totalExamsSolved,
      passRatePct:
        totalExamsSolved > 0 ? Math.round((totalPassed / totalExamsSolved) * 100) : 0,
      overallAvgPct: avgCount > 0 ? Math.round(avgAccumulator / avgCount) : 0,
      totalDuration,
      challengers,
      topSubjects,
      topStudents,
    };
  }, [enrichedStudents]);

  // Filtered + Sorted Student List
  const mergedVisitorsList = useMemo<GeneralVisitorRecord[]>(() => {
    const byIdentity = new Map<string, GeneralVisitorRecord>();
    const extras: GeneralVisitorRecord[] = [];

    generalVisitors.forEach((v) => {
      const idKey =
        v.studentName && v.studentCommittee
          ? buildProfileKey(v.studentName, v.studentCommittee)
          : '';
      if (idKey) {
        const prev = byIdentity.get(idKey);
        if (!prev || new Date(v.lastSeen).getTime() >= new Date(prev.lastSeen).getTime()) {
          byIdentity.set(idKey, v);
        }
      } else {
        extras.push(v);
      }
    });

    enrichedStudents.forEach(({ row, profileKey, profile }) => {
      const existing = byIdentity.get(profileKey);
      if (existing) {
        byIdentity.set(profileKey, {
          ...existing,
          visits: Math.max(existing.visits || 0, row.visits || 0),
          firstSeen:
            row.first_seen && row.first_seen < existing.firstSeen ? row.first_seen : existing.firstSeen,
          lastSeen:
            row.last_seen && row.last_seen > existing.lastSeen ? row.last_seen : existing.lastSeen,
        });
        return;
      }
      byIdentity.set(profileKey, {
        visitorId: `student_${profileKey}`,
        studentName: row.name,
        studentCommittee: row.committee,
        visits: Math.max(row.visits || 1, profile?.visits || 1),
        firstSeen: row.first_seen || profile?.firstSeen || row.last_seen,
        lastSeen: row.last_seen || profile?.lastSeen || row.first_seen,
        telemetry: profile?.telemetry || {
          deviceLabel: profile?.deviceLabel || 'مسجّل قبل التحديث',
          collectedAt: row.last_seen || row.first_seen || '',
        },
      });
    });

    return [...Array.from(byIdentity.values()), ...extras].sort(
      (a, b) => new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime()
    );
  }, [generalVisitors, enrichedStudents]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();

    const filtered = enrichedStudents.filter(({ row, profile, stats, challenge, moderation }) => {
      if (q) {
        const matchName = row.name.toLowerCase().includes(q);
        const matchComm = row.committee.toLowerCase().includes(q);
        const matchIp = (profile?.telemetry?.ip || '').toLowerCase().includes(q);
        const matchCity = (profile?.telemetry?.city || '').toLowerCase().includes(q);
        const matchDevice = (profile?.deviceLabel || '').toLowerCase().includes(q);
        if (!matchName && !matchComm && !matchIp && !matchCity && !matchDevice) return false;
      }

      if (committeeFilter && (row.committee || '').trim() !== committeeFilter) return false;

      const effExams = Math.max(row.exams || 0, stats?.totalExams || 0);
      const effAvg = row.avg_pct ?? (stats && stats.totalExams > 0 ? stats.avgScorePct : null);

      if (filterPreset === 'active24h') {
        const ts = new Date(row.last_seen).getTime();
        return !Number.isNaN(ts) && now - ts <= 24 * 60 * 60 * 1000;
      }
      if (filterPreset === 'top') {
        return effExams > 0 && effAvg !== null && effAvg >= 80;
      }
      if (filterPreset === 'tested') {
        return effExams > 0;
      }
      if (filterPreset === 'untested') {
        return effExams === 0;
      }
      if (filterPreset === 'challengers') {
        return Boolean(challenge && challenge.matches > 0);
      }
      if (filterPreset === 'moderated') {
        return Boolean(moderation?.isBanned || (moderation?.warnings?.length || 0) > 0);
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortField === 'visits') {
        return (b.row.visits || 0) - (a.row.visits || 0);
      }
      if (sortField === 'avg_pct') {
        const av = a.row.avg_pct ?? a.stats?.avgScorePct ?? -1;
        const bv = b.row.avg_pct ?? b.stats?.avgScorePct ?? -1;
        return bv - av;
      }
      if (sortField === 'exams') {
        const ae = Math.max(a.row.exams || 0, a.stats?.totalExams || 0);
        const be = Math.max(b.row.exams || 0, b.stats?.totalExams || 0);
        return be - ae;
      }
      if (sortField === 'duration') {
        return (b.stats?.totalDurationSeconds || 0) - (a.stats?.totalDurationSeconds || 0);
      }
      return new Date(b.row.last_seen).getTime() - new Date(a.row.last_seen).getTime();
    });

    return filtered;
  }, [enrichedStudents, searchQuery, filterPreset, sortField, committeeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedStudents = filteredStudents.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const exportCsv = () => {
    const header = [
      'الاسم',
      'رقم اللجنة',
      'الجهاز',
      'عنوان IP',
      'المدينة / الدولة',
      'النظام',
      'المتصفح',
      'دقة الشاشة',
      'الشبكة',
      'المصدر',
      'مرات الدخول',
      'عدد الامتحانات',
      'متوسط النسبة %',
      'أفضل نتيجة %',
      'آخر نتيجة %',
      'مرات النجاح',
      'إجمالي وقت الحل',
      'مباريات التحدي',
      'أول دخول',
      'آخر دخول',
    ];
    const rows = filteredStudents.map(({ row, stats, profile, challenge }) => {
      const effExams = Math.max(row.exams || 0, stats?.totalExams || 0);
      const effAvg = row.avg_pct ?? (stats && stats.totalExams > 0 ? stats.avgScorePct : '');
      const t = profile?.telemetry;
      const geo = [t?.city, t?.country].filter(Boolean).join(', ') || '—';
      return [
        `"${(row.name || '').replace(/"/g, '""')}"`,
        `"${(row.committee || '').replace(/"/g, '""')}"`,
        `"${(profile?.deviceLabel || '—').replace(/"/g, '""')}"`,
        `"${(t?.ip || '—').replace(/"/g, '""')}"`,
        `"${geo.replace(/"/g, '""')}"`,
        `"${(t?.os || '—').replace(/"/g, '""')}"`,
        `"${(t?.browser || '—').replace(/"/g, '""')}"`,
        `"${(t?.screen || '—').replace(/"/g, '""')}"`,
        `"${(t?.networkType || '—').replace(/"/g, '""')}"`,
        `"${(t?.referrer || '—').replace(/"/g, '""')}"`,
        row.visits ?? 0,
        effExams,
        effAvg ?? '',
        row.best_pct ?? '',
        row.last_pct ?? '',
        row.passed ?? 0,
        `"${stats ? formatDurationAr(stats.totalDurationSeconds) : '—'}"`,
        challenge?.matches ?? 0,
        `"${row.first_seen || ''}"`,
        `"${row.last_seen || ''}"`,
      ].join(',');
    });
    const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `exam-community-students-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#0D0102] text-[#E8D6D6] relative font-sans" dir="rtl">
      <AnimatedBackdrop theme={typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'} />

      <div className="relative z-10 max-w-6xl mx-auto p-3 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
        {/* Cinematic Top Header */}
        <header className="red-glass-panel holo-border rounded-2xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <ThemeLogo
              variant="icon"
              alt="EXAM COMMUNITY"
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl border border-[#FF4B4B]/45 shadow-[0_0_20px_rgba(217,13,13,0.45)] shrink-0 object-contain"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-white truncate">
                  إحصائيات الطلبة والنشاط
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 text-[10px] sm:text-xs font-black">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  تحديث تلقائي
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#E8D6D6]/75 font-bold mt-0.5">
                لوحة خاصة لتحليل دخول الطلاب والنتائج والمواد والتحديات
                {updatedAt ? ` · آخر تحديث ${updatedAt}` : ''}
                {!supabaseEnabled ? ' · معاينة محلية' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void load(true)}
              className="touch-press px-3.5 py-2 rounded-xl bg-[#2A0306] hover:bg-[#D90D0D] border border-[#FF4B4B]/40 text-white text-xs sm:text-sm font-black cursor-pointer transition-colors"
            >
              🔄 تحديث
            </button>
            {data && (
              <button
                type="button"
                onClick={exportCsv}
                className="touch-press px-3.5 py-2 rounded-xl bg-[#2A0306] hover:bg-[#6E0508] border border-[#FF4B4B]/35 text-[#F4F0F0] text-xs sm:text-sm font-black cursor-pointer transition-colors"
              >
                📥 تصدير Excel/CSV
              </button>
            )}
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                window.location.hash = '';
              }}
              className="touch-press main-cta-btn px-4 py-2 text-xs sm:text-sm font-black"
            >
              الموقع الرئيسي ←
            </a>
          </div>
        </header>

        {/* Loading State */}
        {busy && (
          <div className="red-glass-panel rounded-2xl p-10 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-full border-4 border-[#FF4B4B]/25 border-t-[#FF4B4B] animate-spin" />
            <p className="text-sm font-black text-white">جاري تحميل تحليلات المستخدمين...</p>
          </div>
        )}

        {/* Error State */}
        {!busy && error && (
          <div className="red-glass-panel holo-border rounded-2xl p-6 max-w-md mx-auto text-center space-y-2 border border-[#FF4B4B]/50">
            <span className="text-3xl block">🔒</span>
            <p className="text-[#FF4B4B] font-black text-base">{error}</p>
            <p className="text-xs text-[#E8D6D6]/75">
              تأكد من استخدام رابط الإحصائيات السري الكامل أو تحقق من الاتصال بقاعدة البيانات.
            </p>
          </div>
        )}

        {!busy && data && (
          <>
            {/* Overview KPIs */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="red-glass-panel holo-border rounded-2xl p-4 text-center space-y-1">
                <div className="text-2xl sm:text-3xl font-black text-white">
                  {Math.max(data.total_students || 0, enrichedStudents.length)}
                </div>
                <div className="text-[11px] font-bold text-[#E8D6D6]/80">إجمالي الطلاب</div>
              </div>

              <div className="red-glass-panel holo-border rounded-2xl p-4 text-center space-y-1">
                <div className="text-2xl sm:text-3xl font-black text-[#FF4B4B]">
                  {data.total_signins ?? 0}
                </div>
                <div className="text-[11px] font-bold text-[#E8D6D6]/80">إجمالي مرات الدخول</div>
              </div>

              <div className="red-glass-panel holo-border rounded-2xl p-4 text-center space-y-1">
                <div className="text-2xl sm:text-3xl font-black text-emerald-400">
                  {summary.active24h}
                </div>
                <div className="text-[11px] font-bold text-[#E8D6D6]/80">نشط آخر 24 ساعة</div>
              </div>

              <div className="red-glass-panel holo-border rounded-2xl p-4 text-center space-y-1">
                <div className="text-2xl sm:text-3xl font-black text-white">
                  {summary.totalExamsSolved}
                </div>
                <div className="text-[11px] font-bold text-[#E8D6D6]/80">
                  امتحان محلول {data.unlinked_results ? `(+${data.unlinked_results} عام)` : ''}
                </div>
              </div>

              <div className="red-glass-panel holo-border rounded-2xl p-4 text-center space-y-1">
                <div className="text-2xl sm:text-3xl font-black text-[#FF4B4B]">
                  {summary.overallAvgPct}%
                </div>
                <div className="text-[11px] font-bold text-[#E8D6D6]/80">
                  متوسط الدرجات (نجاح {summary.passRatePct}%)
                </div>
              </div>

              <div className="red-glass-panel holo-border rounded-2xl p-4 text-center space-y-1">
                <div className="text-2xl sm:text-3xl font-black text-amber-300">
                  {summary.challengers}
                </div>
                <div className="text-[11px] font-bold text-[#E8D6D6]/80">شاركو في تحديات</div>
              </div>
            </section>

            {/* Student ratings (one rating per student, sent after an exam) */}
            <section className="red-glass-panel holo-border rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5">
                  <span>⭐</span>
                  <span>تقييم الطلاب للموقع</span>
                </h2>
                <span className="text-[10px] sm:text-xs font-bold text-[#E8D6D6]/70">
                  {siteRatings && siteRatings.total > 0
                    ? `${siteRatings.total} طالب قيّموا الموقع`
                    : 'لسه محدش قيّم'}
                </span>
              </div>

              {!siteRatings || siteRatings.total === 0 ? (
                <p className="text-xs font-bold text-[#E8D6D6]/70">
                  أول ما الطلبة تقيّم بعد الامتحان، التقييمات والآراء هتظهر هنا.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="bg-[#2A0306]/60 border border-[#FF4B4B]/25 rounded-xl p-4 text-center space-y-1">
                      <div className="text-3xl sm:text-4xl font-black text-white">
                        {siteRatings.avg === null ? '—' : siteRatings.avg.toFixed(1)}
                        <span className="text-sm font-bold text-[#E8D6D6]/60"> / 5</span>
                      </div>
                      <div className="text-lg text-[#FF4B4B] tracking-wide" dir="ltr">
                        {'★'.repeat(Math.round(siteRatings.avg ?? 0))}
                        <span className="text-[#E8D6D6]/25">
                          {'★'.repeat(5 - Math.round(siteRatings.avg ?? 0))}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-[#E8D6D6]/75">متوسط التقييم</div>
                    </div>

                    <div className="bg-[#2A0306]/60 border border-[#FF4B4B]/25 rounded-xl p-4 space-y-1.5">
                      {[5, 4, 3, 2, 1].map((starValue) => {
                        const row = siteRatings.distribution.find((d) => Number(d.stars) === starValue);
                        const count = row ? Number(row.count) : 0;
                        const width = siteRatings.total > 0 ? Math.round((count * 100) / siteRatings.total) : 0;
                        return (
                          <div key={starValue} className="flex items-center gap-2">
                            <span className="text-[11px] font-black text-[#E8D6D6] w-8 shrink-0">
                              {starValue} ★
                            </span>
                            <div className="flex-1 h-2.5 bg-[#0D0102] rounded-full overflow-hidden border border-[#FF4B4B]/20">
                              <div
                                className="h-full bg-gradient-to-r from-[#8A0A0A] to-[#FF4B4B] rounded-full"
                                style={{ width: `${width}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-bold text-[#E8D6D6]/70 w-6 text-left shrink-0">
                              {count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 max-h-72 overflow-y-auto custom-scrollbar pl-1">
                    {siteRatings.ratings.filter((r) => (r.comment || '').trim()).length === 0 ? (
                      <p className="text-xs font-bold text-[#E8D6D6]/60">
                        مفيش تعليقات مكتوبة لحد دلوقتي، بس فيه تقييمات بالنجوم.
                      </p>
                    ) : (
                      siteRatings.ratings
                        .filter((r) => (r.comment || '').trim())
                        .map((r, idx) => (
                          <div
                            key={`${r.name}-${r.created_at}-${idx}`}
                            className="bg-[#2A0306]/60 border border-[#FF4B4B]/20 rounded-xl p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-black text-white truncate">
                                {r.name}
                                <span className="text-[#E8D6D6]/60 font-bold"> · لجنة {r.committee}</span>
                              </span>
                              <span className="text-xs text-[#FF4B4B] shrink-0" dir="ltr">
                                {'★'.repeat(Number(r.stars) || 0)}
                              </span>
                            </div>
                            <p className="text-[11px] sm:text-xs text-[#E8D6D6]/85 mt-1 whitespace-pre-wrap break-words">
                              {r.comment}
                            </p>
                            <p className="text-[10px] text-[#E8D6D6]/50 mt-1">{fmtDate(r.created_at)}</p>
                          </div>
                        ))
                    )}
                  </div>
                </>
              )}
            </section>

            {/* Quick Insights: Top Students + Top Practiced Subjects */}
            {(summary.topStudents.length > 0 || summary.topSubjects.length > 0) && (
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {summary.topStudents.length > 0 && (
                  <div className="red-glass-panel rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-black text-white flex items-center gap-1.5">
                        <span>🏆</span>
                        <span>أعلى الطلاب تفاعلاً وأداءً</span>
                      </h2>
                      <span className="text-[10px] text-[#E8D6D6]/60 font-bold">اضغط للتفاصيل</span>
                    </div>
                    <div className="space-y-2">
                      {summary.topStudents.map((item, idx) => (
                        <button
                          key={item.profileKey}
                          type="button"
                          onClick={() => setInspectingStudent(item)}
                          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#2A0306]/70 hover:bg-[#6E0508]/70 border border-[#FF4B4B]/20 text-right cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-sm font-black">
                              {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-black text-white truncate">
                                {item.row.name}
                              </div>
                              <div className="text-[10px] text-[#E8D6D6]/70">
                                لجنة #{item.row.committee} · {Math.max(item.row.exams, item.stats?.totalExams || 0)} امتحان
                              </div>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black shrink-0">
                            {pct(item.row.avg_pct ?? item.stats?.avgScorePct)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {summary.topSubjects.length > 0 && (
                  <div className="red-glass-panel rounded-2xl p-4 space-y-3">
                    <h2 className="text-sm font-black text-white flex items-center gap-1.5">
                      <span>📚</span>
                      <span>أكثر المواد امتحاناً بين الطلاب</span>
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {summary.topSubjects.map((sub) => (
                        <div
                          key={`${sub.gradeTitle}-${sub.title}`}
                          className="p-3 rounded-xl bg-[#2A0306]/65 border border-[#FF4B4B]/20 space-y-1"
                        >
                          <div className="text-xs font-black text-white truncate">{sub.title}</div>
                          <div className="flex items-center justify-between text-[11px] text-[#E8D6D6]/75 font-bold">
                            <span>{sub.attempts} محاولة</span>
                            <span className="text-[#FF4B4B]">
                              متوسط {Math.round(sub.pctSum / sub.attempts)}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* View Switcher: Registered Students vs General Visitors Telemetry Log */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className={`touch-press px-4 py-2 rounded-2xl text-xs sm:text-sm font-black cursor-pointer border transition-all ${
                  activeTab === 'students'
                    ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_0_16px_rgba(255,75,75,0.45)]'
                    : 'bg-[#2A0306]/75 text-[#E8D6D6] border-[#FF4B4B]/30 hover:text-white'
                }`}
              >
                👥 الطلاب المسجلون ({enrichedStudents.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('visitors')}
                className={`touch-press px-4 py-2 rounded-2xl text-xs sm:text-sm font-black cursor-pointer border transition-all ${
                  activeTab === 'visitors'
                    ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_0_16px_rgba(255,75,75,0.45)]'
                    : 'bg-[#2A0306]/75 text-[#E8D6D6] border-[#FF4B4B]/30 hover:text-white'
                }`}
              >
                🌐 سجل زوار الموقع العام ({mergedVisitorsList.length})
              </button>
            </div>

            {activeTab === 'visitors' ? (
              <section className="space-y-3">
                {mergedVisitorsList.length === 0 ? (
                  <div className="red-glass-panel rounded-2xl p-8 text-center text-sm text-[#E8D6D6]/75">
                    لا توجد زيارات مسجلة في السجل العام بعد. يتم تسجيل كل زائر تلقائياً عند فتح الموقع.
                  </div>
                ) : (
                  <div className="red-glass-panel holo-border rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm">
                        <thead className="bg-[#2A0306]/90 text-[#F4F0F0] border-b border-[#FF4B4B]/25">
                          <tr>
                            <th className="p-3 text-right font-black">الزائر / الطالب</th>
                            <th className="p-3 text-right font-black">عنوان IP والموقع</th>
                            <th className="p-3 text-right font-black">الجهاز والنظام</th>
                            <th className="p-3 text-right font-black">المتصفح والشاشة</th>
                            <th className="p-3 text-right font-black">المصدر والشبكة</th>
                            <th className="p-3 text-center font-black">زيارات</th>
                            <th className="p-3 text-right font-black">آخر دخول</th>
                          </tr>
                        </thead>
                        <tbody>
                          {mergedVisitorsList.map((v) => {
                            const t = v.telemetry;
                            const geo =
                              [t.city, t.region, t.country].filter(Boolean).join('، ') ||
                              (t.ip ? 'غير متاح' : 'بانتظار دخول بعد التحديث');
                            return (
                              <tr key={v.visitorId} className="border-t border-[#FF4B4B]/12 hover:bg-[#2A0306]/45">
                                <td className="p-3">
                                  <div className="font-black text-white">
                                    {v.studentName || 'زائر بدون تسجيل اسم'}
                                  </div>
                                  <div className="text-[11px] text-[#E8D6D6]/70">
                                    {v.studentCommittee ? `لجنة #${v.studentCommittee}` : `معرف: ${v.visitorId.slice(0, 8)}`}
                                  </div>
                                </td>
                                <td className="p-3">
                                  <div className="font-mono font-bold text-[#FF4B4B]" dir="ltr">
                                    {t.ip || 'سيُسجَّل عند الدخول'}
                                  </div>
                                  <div className="text-[11px] text-[#E8D6D6]/75">{geo}</div>
                                </td>
                                <td className="p-3">
                                  <div className="font-bold text-white">{t.deviceLabel || '—'}</div>
                                  <div className="text-[11px] text-[#E8D6D6]/75">{t.os || '—'}</div>
                                </td>
                                <td className="p-3">
                                  <div className="font-bold text-white">{t.browser || '—'}</div>
                                  <div className="text-[11px] text-[#E8D6D6]/75">
                                    {t.screen || '—'} {t.language ? `· ${t.language}` : ''}
                                  </div>
                                </td>
                                <td className="p-3">
                                  <div className="text-white font-bold truncate max-w-[160px]">{t.referrer || (t.ip ? 'دخول مباشر' : '—')}</div>
                                  <div className="text-[11px] text-[#E8D6D6]/75">
                                    {t.networkType || '—'} {t.timezone ? `· ${t.timezone}` : ''}
                                  </div>
                                </td>
                                <td className="p-3 text-center font-black text-white">{v.visits}</td>
                                <td className="p-3 text-xs text-[#E8D6D6]/85">
                                  {formatRelativeAr(v.lastSeen)}
                                  <span className="block text-[10px] text-[#E8D6D6]/55">{fmtDate(v.lastSeen)}</span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            ) : (
              <>
            {/* Search + Filter Pills + Sort Controls */}
            <section className="red-glass-panel rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم الطالب أو رقم اللجنة..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-white placeholder:text-[#E8D6D6]/65 text-xs sm:text-sm focus:outline-none focus:border-[#FF4B4B]"
                />
                <select
                  value={sortField}
                  onChange={(e) => setSortField(e.target.value as SortField)}
                  className="px-3.5 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-bold focus:outline-none focus:border-[#FF4B4B]"
                >
                  <option value="last_seen">الترتيب: آخر دخول (الأحدث)</option>
                  <option value="visits">الترتيب: الأكثر دخولاً</option>
                  <option value="avg_pct">الترتيب: الأعلى متوسطاً</option>
                  <option value="exams">الترتيب: الأكثر امتحانات</option>
                  <option value="duration">الترتيب: الأكثر وقتاً في الحل</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {(
                  [
                    { id: 'all', label: `الكل (${enrichedStudents.length})` },
                    { id: 'active24h', label: `🟢 نشط اليوم (${summary.active24h})` },
                    { id: 'tested', label: '📝 امتحنوا' },
                    { id: 'top', label: '⭐ متفوقون (≥80%)' },
                    { id: 'challengers', label: '⚔️ لاعبو التحدي' },
                    { id: 'moderated', label: '🚫 محظورين / محذّرين' },
                    { id: 'untested', label: '⏳ لم يمتحنوا بعد' },
                  ] as { id: FilterPreset; label: string }[]
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilterPreset(pill.id)}
                    className={`touch-press px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black cursor-pointer transition-all ${
                      filterPreset === pill.id
                        ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_14px_rgba(255,75,75,0.4)]'
                        : 'bg-[#2A0306]/80 border border-[#FF4B4B]/25 text-[#E8D6D6] hover:text-white'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Committee distribution */}
            {committeeStats.length > 0 && (
              <section className="red-glass-panel rounded-2xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-black text-white">
                    🏷️ توزيع الطلاب على اللجان
                    <span className="block text-[10px] font-bold text-[#E8D6D6]/60 mt-0.5">
                      دوس على أي لجنة تشوف طلابها
                    </span>
                  </div>
                  <div className="text-[10px] font-bold text-[#E8D6D6]/70">
                    {committeeStats.length} لجنة · {enrichedStudents.length} طالب
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {committeeStats.map((c) => {
                    const isActive = committeeFilter === c.committee;
                    return (
                      <button
                        key={c.committee}
                        type="button"
                        onClick={() => selectCommittee(c.committee)}
                        className={`touch-press px-2.5 py-1 rounded-xl border text-[11px] font-black cursor-pointer transition-all ${
                          isActive
                            ? 'bg-[#F4F0F0] text-[#8A0A0A] border-[#F4F0F0] shadow-[0_0_14px_rgba(255,75,75,0.45)]'
                            : 'bg-[#2A0306] border-[#FF4B4B]/30 text-white hover:border-[#FF4B4B]'
                        }`}
                        title={isActive ? 'شيل الفلتر وارجع لكل الطلاب' : 'اعرض طلاب اللجنة دي'}
                      >
                        {isActive ? '✓ ' : ''}لجنة #{c.committee}
                        <span className={`mx-1 ${isActive ? 'text-[#8A0A0A]' : 'text-[#FF4B4B]'}`}>·</span>
                        <span className={isActive ? 'text-[#8A0A0A]' : 'text-[#E8D6D6]'}>{c.count} طالب</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Committee drill-down: the students of the tapped committee */}
            {committeeFilter && (
              <section
                ref={listRef}
                className="red-glass-panel rounded-2xl p-3.5 sm:p-4 space-y-2.5 border-[#FF4B4B]/70 shadow-[0_0_22px_rgba(255,75,75,0.22)] scroll-mt-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm sm:text-base font-black text-white">
                    🏷️ طلاب لجنة #{committeeFilter}
                    <span className="text-[#E8D6D6]/75 text-xs font-bold">
                      {' '}
                      — {committeeStudents.length} طالب
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCommitteeFilter(null);
                      setPage(1);
                    }}
                    className="touch-press px-3 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-[11px] sm:text-xs font-black cursor-pointer shadow-[0_0_12px_rgba(255,75,75,0.35)]"
                  >
                    ✕ عرض كل الطلاب
                  </button>
                </div>
                {committeeStudents.length === 0 ? (
                  <div className="text-xs font-bold text-[#E8D6D6]/70">مفيش طلاب في اللجنة دي.</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {committeeStudents.map((item) => (
                      <button
                        key={item.profileKey}
                        type="button"
                        onClick={() => setInspectingStudent(item)}
                        className="touch-press px-2.5 py-1 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/25 text-[11px] font-bold text-white hover:border-[#FF4B4B] cursor-pointer"
                        title="افتح تفاصيل الطالب"
                      >
                        {item.row.name}
                        <span className="text-[#E8D6D6]/55 mx-1">·</span>
                        <span className="text-[#FF4B4B]">{Math.max(item.row.exams || 0, item.stats?.totalExams || 0)} امتحان</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Empty Search/List */}
            {filteredStudents.length === 0 ? (
              <div className="red-glass-panel rounded-2xl p-10 text-center text-sm font-bold text-[#E8D6D6]/75">
                {committeeFilter
                  ? `مفيش طلاب في لجنة #${committeeFilter}.`
                  : 'لا يوجد طلاب مطابقون للبحث أو الفلتر الحالي.'}
              </div>
            ) : (
              <>
                {/* Mobile Cards View (< lg) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
                  {paginatedStudents.map((item) => {
                    const { row, profileKey, profile, stats, challenge, moderation } = item;
                    const tier = getActivityTier(row.last_seen);
                    const isDeleting = deletingKey === profileKey;
                    const warnCount = moderation?.warnings?.length || 0;
                    const effExams = Math.max(row.exams || 0, stats?.totalExams || 0);
                    const effAvg = row.avg_pct ?? (stats && stats.totalExams > 0 ? stats.avgScorePct : null);
                    const effBest = row.best_pct ?? (stats?.subjects?.[0] ? Math.max(...stats.subjects.map((x) => x.bestPct)) : null);

                    return (
                      <div
                        key={profileKey}
                        className={`red-glass-panel holo-border rounded-2xl p-4 space-y-3 ${
                          moderation?.isBanned ? 'border-[#D90D0D]/80 bg-[#2A0306]/75' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="text-base font-black text-white truncate">{row.name}</h3>
                              {moderation?.isBanned && (
                                <span className="px-2 py-0.5 rounded-full bg-[#D90D0D] text-white text-[10px] font-black">
                                  🚫 محظور
                                </span>
                              )}
                              {!moderation?.isBanned && warnCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/45 text-amber-300 text-[10px] font-black">
                                  ⚠️ {warnCount} تحذير
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] font-bold">
                              <span className="px-2 py-0.5 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/30 text-white">
                                لجنة #{row.committee}
                              </span>
                              {profile?.deviceLabel && (
                                <span className="text-[#E8D6D6]/75">{profile.deviceLabel}</span>
                              )}
                              {profile?.telemetry?.ip && (
                                <span className="px-1.5 py-0.5 rounded bg-[#0D0102] border border-[#FF4B4B]/20 text-[10px] font-mono text-[#FF4B4B]" dir="ltr">
                                  {profile.telemetry.ip}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-black shrink-0 ${tier.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${tier.dotClass}`} />
                            {formatRelativeAr(row.last_seen)}
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 text-center">
                          <div className="p-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/15">
                            <div className="text-sm font-black text-white">{row.visits}</div>
                            <div className="text-[10px] text-[#E8D6D6]/65">دخول</div>
                          </div>
                          <div className="p-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/15">
                            <div className="text-sm font-black text-white">{effExams}</div>
                            <div className="text-[10px] text-[#E8D6D6]/65">امتحان</div>
                          </div>
                          <div className="p-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/15">
                            <div className="text-sm font-black text-[#FF4B4B]">{pct(effAvg)}</div>
                            <div className="text-[10px] text-[#E8D6D6]/65">متوسط</div>
                          </div>
                          <div className="p-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/15">
                            <div className="text-sm font-black text-emerald-400">{pct(effBest)}</div>
                            <div className="text-[10px] text-[#E8D6D6]/65">أفضل</div>
                          </div>
                        </div>

                        {(stats || challenge) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#E8D6D6]/80 bg-[#2A0306]/40 px-3 py-2 rounded-xl border border-[#FF4B4B]/15">
                            {stats && (
                              <span>
                                ✓ {stats.totalCorrect} · ✕ {stats.totalWrong} · ⏱️{' '}
                                {formatDurationAr(stats.totalDurationSeconds)}
                              </span>
                            )}
                            {challenge && challenge.matches > 0 && (
                              <span className="text-amber-300 font-black">
                                ⚔️ {challenge.wins}/{challenge.matches} فوز
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setInspectingStudent(item)}
                            className="flex-1 min-w-[110px] touch-press py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                          >
                            📊 التفاصيل
                          </button>
                          <button
                            type="button"
                            onClick={() => setModModal({ mode: 'warn', student: item })}
                            className="px-2.5 py-2 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-300 hover:bg-amber-900/60 text-xs font-black cursor-pointer"
                            title="إرسال تحذير بالحظر"
                          >
                            ⚠️ تحذير
                          </button>
                          {moderation?.isBanned ? (
                            <button
                              type="button"
                              onClick={() => void handleUnban(item)}
                              className="px-2.5 py-2 rounded-xl bg-emerald-950/70 border border-emerald-500/45 text-emerald-300 hover:bg-emerald-900/60 text-xs font-black cursor-pointer"
                            >
                              🔓 فك الحظر
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setModModal({ mode: 'ban', student: item })}
                              className="px-2.5 py-2 rounded-xl bg-[#D90D0D]/80 hover:bg-[#D90D0D] text-white text-xs font-black cursor-pointer"
                            >
                              🚫 حظر
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void remove(item)}
                            disabled={isDeleting}
                            className="px-2.5 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer disabled:opacity-50"
                          >
                            {isDeleting ? '...' : '🗑️'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTrailKey((k) => (k === profileKey ? '' : profileKey))}
                            className="px-2.5 py-2 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-[#E8D6D6] hover:text-white text-xs font-black cursor-pointer"
                            title="خطوات الطالب داخل الموقع"
                          >
                            🧭 الخطوات
                          </button>
                        </div>

                        {trailKey === profileKey && accessKey && (
                          <StudentActivityTrail
                            accessKey={accessKey}
                            name={row.name}
                            committee={row.committee}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View (>= lg) */}
                <div className="hidden lg:block red-glass-panel holo-border rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-[#2A0306]/90 text-[#F4F0F0] border-b border-[#FF4B4B]/25">
                        <tr>
                          <th className="p-3.5 text-right font-black">الطالب</th>
                          <th className="p-3.5 text-right font-black">اللجنة</th>
                          <th className="p-3.5 text-center font-black">دخول</th>
                          <th className="p-3.5 text-center font-black">امتحانات</th>
                          <th className="p-3.5 text-center font-black">المتوسط / أفضل</th>
                          <th className="p-3.5 text-center font-black">صح / خطأ · الوقت</th>
                          <th className="p-3.5 text-right font-black">آخر ظهور</th>
                          <th className="p-3.5 text-center font-black">تحكم</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedStudents.map((item) => {
                          const { row, profileKey, profile, stats, challenge, moderation } = item;
                          const tier = getActivityTier(row.last_seen);
                          const isDeleting = deletingKey === profileKey;
                          const warnCount = moderation?.warnings?.length || 0;
                          const effExams = Math.max(row.exams || 0, stats?.totalExams || 0);
                          const effAvg = row.avg_pct ?? (stats && stats.totalExams > 0 ? stats.avgScorePct : null);
                          const effBest = row.best_pct ?? (stats?.subjects?.[0] ? Math.max(...stats.subjects.map((x) => x.bestPct)) : null);

                          return (
                            <React.Fragment key={profileKey}>
                            <tr
                              className={`border-t border-[#FF4B4B]/12 hover:bg-[#2A0306]/45 transition-colors ${
                                moderation?.isBanned ? 'bg-[#D90D0D]/10' : ''
                              }`}
                            >
                              <td className="p-3.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-black text-white">{row.name}</span>
                                  {moderation?.isBanned && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#D90D0D] text-white text-[10px] font-black">
                                      🚫 محظور
                                    </span>
                                  )}
                                  {!moderation?.isBanned && warnCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/45 text-amber-300 text-[10px] font-black">
                                      ⚠️ {warnCount}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[#E8D6D6]/70">
                                  {profile?.deviceLabel && <span>{profile.deviceLabel}</span>}
                                  {profile?.telemetry?.ip && (
                                    <span className="font-mono text-[#FF4B4B]" dir="ltr">
                                      · {profile.telemetry.ip}
                                    </span>
                                  )}
                                  {profile?.telemetry?.city && (
                                    <span>· {profile.telemetry.city}</span>
                                  )}
                                  {challenge && challenge.matches > 0 && (
                                    <span className="text-amber-300 font-bold">
                                      · ⚔️ {challenge.wins}/{challenge.matches}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-3.5">
                                <span className="px-2.5 py-1 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/25 text-xs font-black text-white">
                                  #{row.committee}
                                </span>
                              </td>
                              <td className="p-3.5 text-center font-black text-white">{row.visits}</td>
                              <td className="p-3.5 text-center">
                                <span className="font-black text-white">{effExams}</span>
                                <span className="block text-[10px] text-emerald-400 font-bold">
                                  نجح {Math.max(row.passed || 0, stats?.passedExams || 0)}
                                </span>
                              </td>
                              <td className="p-3.5 text-center">
                                <span className="font-black text-[#FF4B4B]">{pct(effAvg)}</span>
                                <span className="text-[#E8D6D6]/40 mx-1">/</span>
                                <span className="font-bold text-emerald-400">{pct(effBest)}</span>
                              </td>
                              <td className="p-3.5 text-center text-xs">
                                {stats && stats.totalQuestions > 0 ? (
                                  <div className="space-y-0.5">
                                    <div>
                                      <span className="text-emerald-400 font-bold">✓{stats.totalCorrect}</span>{' '}
                                      <span className="text-[#FF4B4B] font-bold">✕{stats.totalWrong}</span>
                                    </div>
                                    <div className="text-[11px] text-[#E8D6D6]/75">
                                      ⏱️ {formatDurationAr(stats.totalDurationSeconds)}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-[#E8D6D6]/45">—</span>
                                )}
                              </td>
                              <td className="p-3.5">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-black ${tier.badgeClass}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${tier.dotClass}`} />
                                  {formatRelativeAr(row.last_seen)}
                                </span>
                                <div className="text-[10px] text-[#E8D6D6]/55 mt-0.5">
                                  {fmtDate(row.last_seen)}
                                </div>
                              </td>
                              <td className="p-3.5">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setInspectingStudent(item)}
                                    className="touch-press px-2.5 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] hover:bg-white text-xs font-black cursor-pointer"
                                  >
                                    تفاصيل
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setTrailKey((k) => (k === profileKey ? '' : profileKey))}
                                    className={`px-2 py-1.5 rounded-xl border text-xs font-black cursor-pointer ${
                                      trailKey === profileKey
                                        ? 'bg-[#FF4B4B] border-[#FF4B4B] text-white'
                                        : 'bg-[#2A0306] border-[#FF4B4B]/35 text-[#E8D6D6] hover:text-white'
                                    }`}
                                    title="خطوات الطالب داخل الموقع"
                                  >
                                    🧭
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setModModal({ mode: 'warn', student: item })}
                                    className="px-2 py-1.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-300 hover:bg-amber-900/60 text-xs font-black cursor-pointer"
                                    title="تحذير بالحظر"
                                  >
                                    ⚠️
                                  </button>
                                  {moderation?.isBanned ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleUnban(item)}
                                      className="px-2 py-1.5 rounded-xl bg-emerald-950/70 border border-emerald-500/45 text-emerald-300 text-xs font-black cursor-pointer"
                                      title="فك الحظر"
                                    >
                                      🔓
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setModModal({ mode: 'ban', student: item })}
                                      className="px-2 py-1.5 rounded-xl bg-[#D90D0D]/80 hover:bg-[#D90D0D] text-white text-xs font-black cursor-pointer"
                                      title="حظر من الموقع"
                                    >
                                      🚫
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void remove(item)}
                                    disabled={isDeleting}
                                    className="px-2 py-1.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer disabled:opacity-50"
                                    title="حذف"
                                  >
                                    {isDeleting ? '...' : '🗑️'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {trailKey === profileKey && accessKey && (
                              <tr className="bg-[#0D0102]/50">
                                <td colSpan={8} className="p-3">
                                  <StudentActivityTrail
                                    accessKey={accessKey}
                                    name={row.name}
                                    committee={row.committee}
                                  />
                                </td>
                              </tr>
                            )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 red-glass-panel rounded-2xl p-3">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="touch-press px-4 py-2 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-white disabled:opacity-40 cursor-pointer"
                    >
                      → السابق
                    </button>
                    <span className="text-xs font-black text-[#E8D6D6]">
                      صفحة {safePage} من {totalPages} ({filteredStudents.length} طالب)
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="touch-press px-4 py-2 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-white disabled:opacity-40 cursor-pointer"
                    >
                      التالي ←
                    </button>
                  </div>
                )}
              </>
            )}
              </>
            )}
          </>
        )}
      </div>

      {/* Deep Student Inspector Modal */}
      {inspectingStudent && (
        <div
          className="fixed inset-0 z-[120] bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
          onClick={() => setInspectingStudent(null)}
        >
          <div
            className="w-full max-w-2xl red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 pb-safe sm:pb-6 max-h-[88dvh] overflow-y-auto custom-scrollbar space-y-5 animate-sheet-up sm:animate-card-3d-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden w-12 h-1.5 rounded-full bg-[#FF4B4B]/45 mx-auto" />

            <div className="flex items-start justify-between gap-3 border-b border-[#FF4B4B]/20 pb-3.5">
              <div className="space-y-1 min-w-0">
                <h2 className="text-lg sm:text-2xl font-black text-white truncate">
                  {inspectingStudent.row.name}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#E8D6D6]/80 font-bold">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/35 text-white">
                    لجنة #{inspectingStudent.row.committee}
                  </span>
                  {inspectingStudent.profile?.deviceLabel && (
                    <span>{inspectingStudent.profile.deviceLabel}</span>
                  )}
                  <span>· أول ظهور: {fmtDate(inspectingStudent.row.first_seen)}</span>
                  <span>· آخر ظهور: {fmtDate(inspectingStudent.row.last_seen)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingStudent(null)}
                className="p-2 rounded-xl bg-[#2A0306] text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            {/* Detailed Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-[#2A0306]/65 border border-[#FF4B4B]/20 text-center">
                <div className="text-xl font-black text-white">{inspectingStudent.row.visits}</div>
                <div className="text-[11px] text-[#E8D6D6]/75">مرات الدخول</div>
              </div>
              <div className="p-3 rounded-xl bg-[#2A0306]/65 border border-[#FF4B4B]/20 text-center">
                <div className="text-xl font-black text-[#FF4B4B]">
                  {pct(
                    inspectingStudent.row.avg_pct ??
                      (inspectingStudent.stats && inspectingStudent.stats.totalExams > 0
                        ? inspectingStudent.stats.avgScorePct
                        : null)
                  )}
                </div>
                <div className="text-[11px] text-[#E8D6D6]/75">
                  متوسط ({Math.max(inspectingStudent.row.exams, inspectingStudent.stats?.totalExams || 0)} امتحان)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#2A0306]/65 border border-[#FF4B4B]/20 text-center">
                <div className="text-xl font-black text-emerald-400">
                  {inspectingStudent.stats?.overallAccuracyPct ?? 0}%
                </div>
                <div className="text-[11px] text-[#E8D6D6]/75">
                  ✓{inspectingStudent.stats?.totalCorrect ?? 0} / ✕
                  {inspectingStudent.stats?.totalWrong ?? 0}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#2A0306]/65 border border-[#FF4B4B]/20 text-center">
                <div className="text-xl font-black text-white">
                  {inspectingStudent.stats
                    ? formatDurationAr(inspectingStudent.stats.totalDurationSeconds)
                    : '—'}
                </div>
                <div className="text-[11px] text-[#E8D6D6]/75">إجمالي وقت الحل</div>
              </div>
            </div>

            {/* Detailed Network & Device Telemetry (Always shown for both old & new students) */}
            <div className="p-3.5 rounded-2xl bg-[#2A0306]/65 border border-[#FF4B4B]/25 space-y-2.5 text-xs">
              <div className="font-black text-white flex flex-wrap items-center justify-between gap-2">
                <span>🌐 بيانات الاتصال والجهاز</span>
                {inspectingStudent.profile?.telemetry?.ip ? (
                  <span className="px-2 py-0.5 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/35 font-mono text-[#FF4B4B]" dir="ltr">
                    {inspectingStudent.profile.telemetry.ip}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-lg bg-[#0D0102] border border-white/10 text-[10px] text-[#E8D6D6]/75">
                    سيُسجَّل الـ IP تلقائياً عند أول دخول جديد
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="p-2 rounded-xl bg-[#0D0102]/60">
                  <span className="text-[#E8D6D6]/60 block">الجهاز المسجل</span>
                  <span className="font-bold text-white">
                    {inspectingStudent.profile?.telemetry?.deviceLabel ||
                      inspectingStudent.profile?.deviceLabel ||
                      'مسجل قبل التحديث'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-[#0D0102]/60">
                  <span className="text-[#E8D6D6]/60 block">الموقع التقريبي</span>
                  <span className="font-bold text-white">
                    {[
                      inspectingStudent.profile?.telemetry?.city,
                      inspectingStudent.profile?.telemetry?.region,
                      inspectingStudent.profile?.telemetry?.country,
                    ]
                      .filter(Boolean)
                      .join('، ') || 'بانتظار دخول جديد'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-[#0D0102]/60">
                  <span className="text-[#E8D6D6]/60 block">النظام والمتصفح</span>
                  <span className="font-bold text-white">
                    {inspectingStudent.profile?.telemetry?.os || '—'} ·{' '}
                    {inspectingStudent.profile?.telemetry?.browser || '—'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-[#0D0102]/60">
                  <span className="text-[#E8D6D6]/60 block">الشاشة والشبكة</span>
                  <span className="font-bold text-white">
                    {inspectingStudent.profile?.telemetry?.screen || '—'}
                    {inspectingStudent.profile?.telemetry?.networkType
                      ? ` · ${inspectingStudent.profile.telemetry.networkType}`
                      : ''}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-[#0D0102]/60">
                  <span className="text-[#E8D6D6]/60 block">اللغة والتوقيت</span>
                  <span className="font-bold text-white">
                    {inspectingStudent.profile?.telemetry?.language || '—'} ·{' '}
                    {inspectingStudent.profile?.telemetry?.timezone || '—'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-[#0D0102]/60">
                  <span className="text-[#E8D6D6]/60 block">مصدر الدخول</span>
                  <span className="font-bold text-white">
                    {inspectingStudent.profile?.telemetry?.referrer || '—'}
                  </span>
                </div>
              </div>
              {inspectingStudent.profile?.ipHistory && inspectingStudent.profile.ipHistory.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] text-[#E8D6D6]/75">
                  <span>عناوين IP سابقة:</span>
                  {inspectingStudent.profile.ipHistory.map((ip) => (
                    <span key={ip} className="px-2 py-0.5 rounded bg-[#0D0102] border border-white/10 font-mono" dir="ltr">
                      {ip}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Challenge Summary if any */}
            {inspectingStudent.challenge && inspectingStudent.challenge.matches > 0 && (
              <div className="p-3.5 rounded-2xl bg-[#2A0306]/70 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-black text-amber-300">⚔️ إحصائيات التحديات المباشرة</span>
                <div className="flex flex-wrap gap-3 font-bold text-white">
                  <span>مباريات: {inspectingStudent.challenge.matches}</span>
                  <span>فوز: {inspectingStudent.challenge.wins}</span>
                  <span>نسبة الفوز: {inspectingStudent.challenge.winRate}%</span>
                  <span>سلسلة الفوز: {inspectingStudent.challenge.currentStreak}</span>
                </div>
              </div>
            )}

            {/* Subjects Breakdown */}
            {inspectingStudent.stats && inspectingStudent.stats.subjects.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-sm font-black text-white">
                  📚 أداء المواد ({inspectingStudent.stats.subjects.length} مادة)
                </h3>
                <div className="space-y-2">
                  {inspectingStudent.stats.subjects.map((sub) => (
                    <div
                      key={sub.subjectKey}
                      className="p-3 rounded-xl bg-[#0D0102]/75 border border-[#FF4B4B]/20 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs sm:text-sm font-black text-white">
                          {sub.subjectTitle}
                        </div>
                        <div className="text-[11px] text-[#E8D6D6]/70">
                          {sub.gradeTitle} · {sub.examsCount} امتحان · ⏱️{' '}
                          {formatDurationAr(sub.durationSeconds)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-black">
                        <span className="text-emerald-400">✓{sub.correctCount}</span>
                        <span className="text-[#FF4B4B]">✕{sub.wrongCount}</span>
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A]">
                          أفضل {sub.bestPct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Attempts Timeline */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-black text-white">🕒 سجل المحاولات التفصيلي</h3>
              {!inspectingStudent.profile || inspectingStudent.profile.attempts.length === 0 ? (
                <p className="text-xs text-[#E8D6D6]/65 py-4 text-center bg-[#2A0306]/30 rounded-xl border border-[#FF4B4B]/15">
                  لا توجد محاولات مفصّلة مزامَنة لهذا الطالب حتى الآن.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                  {inspectingStudent.profile.attempts.slice(0, 20).map((att) => (
                    <div
                      key={att.id}
                      className="p-3 rounded-xl bg-[#2A0306]/45 border border-[#FF4B4B]/20 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-black text-white">
                          {att.subjectTitle}{' '}
                          <span className="text-[10px] text-[#FF4B4B]">
                            ({att.mode ? MODE_LABELS[att.mode] || att.mode : 'امتحان'})
                          </span>
                        </div>
                        <div className="text-[10px] text-[#E8D6D6]/70">
                          {fmtDate(att.createdAt)} · ⏱️ {formatDurationAr(att.durationSeconds)} · ✓
                          {att.correctCount} / ✕{att.wrongCount}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-black ${
                          att.isPassed
                            ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300'
                            : 'bg-[#0D0102] border border-[#FF4B4B]/40 text-[#FF4B4B]'
                        }`}
                      >
                        {Math.round(att.percentage)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Steps taken inside the site (activity trail) */}
            {accessKey && (
              <StudentActivityTrail
                accessKey={accessKey}
                name={inspectingStudent.row.name}
                committee={inspectingStudent.row.committee}
              />
            )}

            {/* Ban & Warnings History for Selected Student */}
            {(inspectingStudent.moderation?.isBanned ||
              (inspectingStudent.moderation?.warnings?.length || 0) > 0) && (
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#2A0306]/70 border border-[#FF4B4B]/40">
                <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                  <span>🛡️</span>
                  <span>سجل التحذيرات والحظر لهذا الطالب</span>
                </h3>
                {inspectingStudent.moderation?.isBanned && (
                  <div className="p-3 rounded-xl bg-[#D90D0D]/25 border border-[#FF4B4B]/60 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black text-white">🚫 الطالب محظور حالياً من الموقع</span>
                      {inspectingStudent.moderation.bannedAt && (
                        <span className="text-[10px] text-[#E8D6D6]/75">
                          {fmtDate(inspectingStudent.moderation.bannedAt)}
                        </span>
                      )}
                    </div>
                    {inspectingStudent.moderation.banReason && (
                      <p className="text-xs text-[#F4F0F0] font-bold">
                        السبب: {inspectingStudent.moderation.banReason}
                      </p>
                    )}
                  </div>
                )}
                {(inspectingStudent.moderation?.warnings || []).map((w) => (
                  <div
                    key={w.id}
                    className="p-2.5 rounded-xl bg-[#0D0102]/70 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-amber-200">⚠️ {w.reason}</div>
                      <div className="text-[10px] text-[#E8D6D6]/60">{fmtDate(w.createdAt)}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 ${
                        w.acknowledgedAt
                          ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300'
                          : 'bg-amber-950/60 border border-amber-500/35 text-amber-300'
                      }`}
                    >
                      {w.acknowledgedAt ? 'قرأه الطالب ✅' : 'بانتظار القراءة ⏳'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#FF4B4B]/20">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModModal({ mode: 'warn', student: inspectingStudent })}
                  className="px-3.5 py-2 rounded-xl bg-amber-950/70 border border-amber-500/45 text-amber-200 hover:bg-amber-900/70 text-xs font-black cursor-pointer"
                >
                  ⚠️ إرسال تحذير بالحظر
                </button>
                {inspectingStudent.moderation?.isBanned ? (
                  <button
                    type="button"
                    onClick={() => void handleUnban(inspectingStudent)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-950/75 border border-emerald-500/50 text-emerald-300 text-xs font-black cursor-pointer"
                  >
                    🔓 فك الحظر
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setModModal({ mode: 'ban', student: inspectingStudent })}
                    className="px-3.5 py-2 rounded-xl bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-xs font-black cursor-pointer"
                  >
                    🚫 حظر من الموقع
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void remove(inspectingStudent)}
                  disabled={deletingKey === inspectingStudent.profileKey}
                  className="px-3 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  {deletingKey === inspectingStudent.profileKey ? '...' : '🗑️ حذف'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setInspectingStudent(null)}
                className="touch-press main-cta-btn px-5 py-2 text-xs font-black"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {actionToast && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-[170] animate-sheet-up">
          <div className="red-glass-panel holo-border rounded-2xl px-4 py-3 text-xs sm:text-sm font-black text-white shadow-[0_10px_30px_rgba(217,13,13,0.5)]">
            {actionToast}
          </div>
        </div>
      )}

      {modModal && (
        <ModerationActionModal
          mode={modModal.mode}
          studentName={modModal.student.row.name}
          committee={modModal.student.row.committee}
          busy={modBusy}
          onConfirm={(reason) => void handleConfirmModeration(reason)}
          onClose={() => setModModal(null)}
        />
      )}
    </div>
  );
};

export default RegistrationsView;
