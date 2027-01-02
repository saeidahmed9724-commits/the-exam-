import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ThemeLogo from './ThemeLogo';
import { getSavedAdminToken, loginAdminServer } from '../services/adminAuthService';
import {
  deleteStudent,
  fetchIdentityChanges,
  fetchRegistrations,
  IdentityChangeRecord,
  RegistrationsPayload,
  RegistrationStudent,
} from '../services/registrationService';
import {
  buildProfileKey,
  computeProfileStats,
  deleteStudentProfileForAdmin,
  fetchAllStudentProfilesForAdmin,
  formatDurationAr,
} from '../services/profileService';
import { fetchChallengeLeaderboard } from '../services/challengeService';
import {
  banStudent,
  describeBlockAr,
  fetchAllModerationRecords,
  formatIdentityFixRemaining,
  getActiveIdentityFix,
  getStudentBlockKind,
  isStudentBlocked,
  sendIdentityFixWarning,
  sendStudentBanWarning,
  resolveIdentityFix,
  unbanStudent,
} from '../services/moderationService';
import {
  BRANCH_LABELS,
  BRANCH_ORDER,
  BranchFilterValue,
  BranchKey,
  branchBadgeClass,
  branchLabel,
  branchSearchTerms,
  matchesBranchFilter,
  normalizeBranch,
  resolveStudentBranch,
} from '../utils/branchLabels';
import { fetchAllGeneralVisitors } from '../services/visitorLogService';
import { fetchSiteRatings, SiteRatingsPayload } from '../services/ratingService';
import { supabaseEnabled } from '../services/supabaseService';
import {
  ChallengeLeaderboardRow,
  GeneralVisitorRecord,
  SiteSettings,
  StudentModerationRecord,
  StudentProfileData,
} from '../types';
import { DEFAULT_SITE_SETTINGS } from '../services/siteSettings';
import AnimatedBackdrop from './AnimatedBackdrop';
import { StackedToastItem, ToastStack } from './MotionPrimitives';
import ModerationActionModal from './ModerationActionModal';
import RegistrationsAnalyticsTab from './RegistrationsAnalyticsTab';
import RegistrationsRatingsTab from './RegistrationsRatingsTab';
import RegistrationsReportsTab from './RegistrationsReportsTab';
import RegistrationsVisitorsTab from './RegistrationsVisitorsTab';
import RegistrationsSocialTab from './RegistrationsSocialTab';
import RegistrationsIdentityChangesPanel from './RegistrationsIdentityChangesPanel';
import RegistrationsStudentModal, { StudentModalTab } from './RegistrationsStudentModal';
import {
  CommitteeStat,
  EnrichedStudent,
  fmtDate,
  formatRelativeAr,
  getActivityTier,
  IconArrowLeft,
  IconBan,
  IconChart,
  IconClose,
  IconDownload,
  IconEye,
  IconGlobe,
  IconMoreHorizontal,
  IconRefresh,
  IconSearch,
  IconStar,
  IconTrail,
  IconTrash,
  IconUnlock,
  IconUsers,
  IconWarning,
  pct,
  RegistrationsSummary,
} from './registrationsShared';

const REFRESH_MS = 30000;
const PAGE_SIZE = 25;

type MainTab = 'students' | 'analytics' | 'ratings' | 'visitors' | 'reports' | 'friends' | 'challenges';
type FilterPreset =
  | 'all'
  | 'active24h'
  | 'top'
  | 'tested'
  | 'untested'
  | 'challengers'
  | 'moderated'
  | 'twoDayLocked';
type SortField = 'last_seen' | 'visits' | 'avg_pct' | 'exams' | 'duration';

/**
 * Organized executive analytics & student management console
 * (#registrations/<key>) with progressive disclosure across 3 workspaces.
 */
const RegistrationsView: React.FC<{ accessKey?: string; siteSettings?: SiteSettings }> = ({
  accessKey,
  siteSettings,
}) => {
  const [busy, setBusy] = useState(Boolean(accessKey));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<RegistrationsPayload | null>(null);
  const [profilesByKey, setProfilesByKey] = useState<Record<string, StudentProfileData>>({});
  const [challengesByKey, setChallengesByKey] = useState<Record<string, ChallengeLeaderboardRow>>({});
  const [moderationByKey, setModerationByKey] = useState<Record<string, StudentModerationRecord>>({});
  const [generalVisitors, setGeneralVisitors] = useState<GeneralVisitorRecord[]>([]);
  const [siteRatings, setSiteRatings] = useState<SiteRatingsPayload | null>(null);
  const [identityChanges, setIdentityChanges] = useState<IdentityChangeRecord[]>([]);
  const [identityChangesError, setIdentityChangesError] = useState('');
  const [identityChangesLoading, setIdentityChangesLoading] = useState(false);
  const [mainTab, setMainTab] = useState<MainTab>('students');
  const [mainTabDir, setMainTabDir] = useState<'left' | 'right'>('left');
  const [toastStack, setToastStack] = useState<StackedToastItem[]>([]);
  // How many question reports are still open («لسه»), for the tab badge.
  const [openReportsCount, setOpenReportsCount] = useState<number>(0);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [deletingKey, setDeletingKey] = useState<string>('');
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [modModal, setModModal] = useState<{
    mode: 'warn' | 'ban' | 'identity_fix';
    student: EnrichedStudent;
  } | null>(null);
  const [modBusy, setModBusy] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterPreset, setFilterPreset] = useState<FilterPreset>('all');
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);
  const [sortField, setSortField] = useState<SortField>('last_seen');
  const [page, setPage] = useState(1);
  const [committeeFilter, setCommitteeFilter] = useState<string | null>(null);
  // شعبة filter: بنوك / مشروعات / صف آخر / مش محدد.
  const [branchFilter, setBranchFilter] = useState<BranchFilterValue>('ALL');

  const [inspectState, setInspectState] = useState<{
    student: EnrichedStudent;
    tab: StudentModalTab;
  } | null>(null);

  const mounted = useRef(true);

  const flashModToast = (msg: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToastStack((prev) => [...prev.slice(-2), { id, message: msg }]);
    setActionToast(msg);
    setTimeout(() => {
      setToastStack((prev) => prev.filter((t) => t.id !== id));
      setActionToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const load = useCallback(
    async (showSpinner: boolean) => {
      if (!accessKey) return;
      if (showSpinner) setBusy(true);
      else setRefreshing(true);
      setIdentityChangesLoading(true);

      let payload: RegistrationsPayload | null = null;
      if (supabaseEnabled) {
        const res = await fetchRegistrations(accessKey);
        if (!mounted.current) return;
        if (res.error) {
          setBusy(false);
          setRefreshing(false);
          setError(res.error);
          return;
        }
        payload = res.data ?? null;
      }

      const [profilesList, leaderboard, modMap, visitorsList, ratingsPayload, changesResult] = await Promise.all([
        fetchAllStudentProfilesForAdmin().catch(() => [] as StudentProfileData[]),
        fetchChallengeLeaderboard().catch(() => [] as ChallengeLeaderboardRow[]),
        fetchAllModerationRecords().catch(() => ({} as Record<string, StudentModerationRecord>)),
        fetchAllGeneralVisitors().catch(() => [] as GeneralVisitorRecord[]),
        fetchSiteRatings(accessKey)
          .then((r) => r.data ?? null)
          .catch(() => null as SiteRatingsPayload | null),
        fetchIdentityChanges(accessKey).catch(() => ({
          changes: [] as IdentityChangeRecord[],
          error: 'تعذر تحميل سجل تعديلات البيانات',
        })),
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
      setIdentityChanges(changesResult.changes ?? []);
      setIdentityChangesError(changesResult.error ?? '');
      setIdentityChangesLoading(false);
      setBusy(false);
      setRefreshing(false);
      setUpdatedAt(
        new Date().toLocaleTimeString('ar-EG', {
          hour: '2-digit',
          minute: '2-digit',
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
  }, [searchQuery, filterPreset, sortField, committeeFilter]);

  useEffect(() => {
    if (!openMenuKey) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-row-menu]')) return;
      setOpenMenuKey(null);
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuKey(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [openMenuKey]);

  const openInspector = (student: EnrichedStudent, tab: StudentModalTab = 'overview') => {
    setOpenMenuKey(null);
    setInspectState({ student, tab });
  };

  const remove = async (item: EnrichedStudent) => {
    setOpenMenuKey(null);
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
    if (res.error) {
      setError(res.error);
      return;
    }
    const removed = res.removed;
    const parts = removed
      ? [
          removed.students ? 'السجل' : '',
          removed.results ? `${removed.results} نتيجة` : '',
          removed.activity ? `${removed.activity} خطوة` : '',
          removed.profiles ? 'البروفايل' : '',
          removed.visitors ? 'سجل الزيارة' : '',
          removed.challenges ? 'سجل التحدي' : '',
          removed.identity_changes ? `${removed.identity_changes} تعديل بيانات` : '',
        ].filter(Boolean)
      : [];
    flashModToast(
      res.historyCleanupFailed
        ? `اتمسح ${s.name}، لكن تعذر حذف سجل تعديلات البيانات`
        : parts.length
          ? `اتمسح ${s.name}: ${parts.join(' + ')}`
          : `اتمسح ${s.name} — مفيش بيانات تانية كانت متبقية`
    );
    if (inspectState?.student.profileKey === item.profileKey) {
      setInspectState(null);
    }
    await load(false);
  };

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

  /**
   * Track (شعبة) statistic for the third year: بنوك vs مشروعات.
   * The source is what the site itself recorded per student — the track they picked
   * on the entry screen (saved in their profile) and, for students who entered
   * before that was stored, the third-year subjects they actually opened. Nothing
   * is inferred from the committee number: committees are shared by both tracks.
   */
  const branchBySubject = useMemo(() => {
    const map = new Map<string, 'BANKS' | 'PROJECTS'>();
    const subjectList =
      siteSettings?.gradeSubjects?.['3'] ?? DEFAULT_SITE_SETTINGS.gradeSubjects?.['3'] ?? [];
    subjectList.forEach((s) => {
      if (s && s.branch) map.set(String(s.id), s.branch);
    });
    return map;
  }, [siteSettings]);

  /** The شعبة shown next to every student: what they picked, else the track they used. */
  const resolvedBranchByKey = useMemo(() => {
    const map: Record<string, BranchKey> = {};
    enrichedStudents.forEach((item) => {
      map[item.profileKey] = resolveStudentBranch(item.profile, branchBySubject);
    });
    return map;
  }, [enrichedStudents, branchBySubject]);

  const trackStats = useMemo(() => {
    let banks = 0;
    let projects = 0;
    let other = 0;
    let unset = 0;
    let picked = 0;
    let fromUsage = 0;

    enrichedStudents.forEach((item) => {
      const resolved = resolvedBranchByKey[item.profileKey] ?? 'NONE';
      const chosen = normalizeBranch(item.profile?.branch);
      if (resolved === 'BANKS') {
        banks += 1;
        if (chosen !== 'BANKS') fromUsage += 1;
        else picked += 1;
        return;
      }
      if (resolved === 'PROJECTS') {
        projects += 1;
        if (chosen !== 'PROJECTS') fromUsage += 1;
        else picked += 1;
        return;
      }
      if (resolved === 'OTHER') {
        other += 1;
        picked += 1;
        return;
      }
      unset += 1;
    });

    return { banks, projects, other, unset, picked, fromUsage };
  }, [enrichedStudents, resolvedBranchByKey]);

  const committeeStats: CommitteeStat[] = useMemo(() => {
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

  // Moderation rows (student_moderation::) are admin-write-only in the database, so from the
  // private registrations link alone the save fails silently. Ask for the admin passcode once,
  // then run the action for real.
  const [authPrompt, setAuthPrompt] = useState<boolean>(false);
  const [authPass, setAuthPass] = useState<string>('');
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authErr, setAuthErr] = useState<string>('');
  const [pendingAction, setPendingAction] = useState<null | (() => Promise<void>)>(null);

  const runWithAdminAuth = (action: () => Promise<void>) => {
    if (getSavedAdminToken()) {
      void action();
      return;
    }
    setPendingAction(() => action);
    setAuthPass('');
    setAuthErr('');
    setAuthPrompt(true);
  };

  const submitAdminPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    const pass = authPass.trim();
    if (!pass) {
      setAuthErr('اكتب كلمة سر الإدارة');
      return;
    }
    setAuthBusy(true);
    setAuthErr('');
    const res = await loginAdminServer(pass);
    setAuthBusy(false);
    if (!res.ok) {
      setAuthErr(res.error || 'كلمة المرور خاطئة');
      return;
    }
    const action = pendingAction;
    setPendingAction(null);
    setAuthPrompt(false);
    setAuthPass('');
    if (action) await action();
  };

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
          : modModal.mode === 'identity_fix'
          ? await sendIdentityFixWarning({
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
      if (inspectState?.student.profileKey === updatedRec.profileKey) {
        setInspectState({
          ...inspectState,
          student: { ...inspectState.student, moderation: updatedRec },
        });
      }
      flashModToast(
        modModal.mode === 'ban'
          ? `تم حظر الطالب "${target.row.name}" من الموقع`
          : modModal.mode === 'identity_fix'
          ? `تم إرسال تحذير تصحيح البيانات إلى "${target.row.name}" — المهلة يومين`
          : `تم إرسال تحذير بالحظر إلى "${target.row.name}"`
      );
      setModModal(null);
    } catch (e) {
      flashModToast(
        e instanceof Error && e.message ? `الإجراء لم يتم حفظه: ${e.message}` : 'الإجراء لم يتم حفظه على السيرفر'
      );
    } finally {
      setModBusy(false);
    }
  };

  const runUnban = async (item: EnrichedStudent) => {
    setOpenMenuKey(null);
    if (!window.confirm(`هل تريد إلغاء حظر "${item.row.name}" (لجنة #${item.row.committee})؟`)) {
      return;
    }
    try {
      const updatedRec = await unbanStudent({
        name: item.row.name,
        committee: item.row.committee,
      });
      setModerationByKey((prev) => ({ ...prev, [updatedRec.profileKey]: updatedRec }));
      if (inspectState?.student.profileKey === updatedRec.profileKey) {
        setInspectState({
          ...inspectState,
          student: { ...inspectState.student, moderation: updatedRec },
        });
      }
      flashModToast(`تم فك الحظر عن "${item.row.name}" بنجاح`);
    } catch (e) {
      flashModToast(
        e instanceof Error && e.message
          ? `فك الحظر لم يتم حفظه: ${e.message}`
          : 'فك الحظر لم يتم حفظه على السيرفر — جرّب تاني'
      );
    }
  };

  const handleUnban = (item: EnrichedStudent) => {
    runWithAdminAuth(async () => {
      await runUnban(item);
    });
  };

  const runLiftIdentityBlock = async (item: EnrichedStudent) => {
    setOpenMenuKey(null);
    const expired = getStudentBlockKind(item.moderation) === 'identity_fix_expired';
    const confirmText = expired
      ? `هل تريد رفع حظر اليومين عن "${item.row.name}" (لجنة #${item.row.committee})؟`
      : `هل تريد إلغاء مهلة تصحيح البيانات (اليومين) عن "${item.row.name}" (لجنة #${item.row.committee})؟`;
    if (!window.confirm(confirmText)) {
      return;
    }
    try {
      const updatedRec = await resolveIdentityFix(item.profileKey);
      if (!updatedRec) {
        flashModToast('لم يتم العثور على سجل تحذير مفتوح لهذا الطالب');
        return;
      }
      setModerationByKey((prev) => ({ ...prev, [updatedRec.profileKey]: updatedRec }));
      if (inspectState?.student.profileKey === updatedRec.profileKey) {
        setInspectState({
          ...inspectState,
          student: { ...inspectState.student, moderation: updatedRec },
        });
      }
      flashModToast(
        expired
          ? `تم رفع حظر اليومين عن "${item.row.name}" بنجاح`
          : `تم إلغاء مهلة اليومين عن "${item.row.name}" بنجاح`
      );
    } catch (e) {
      flashModToast(
        e instanceof Error && e.message
          ? `رفع حظر اليومين لم يتم حفظه: ${e.message}`
          : 'رفع حظر اليومين لم يتم حفظه على السيرفر — جرّب تاني'
      );
    }
  };

  const handleLiftIdentityBlock = (item: EnrichedStudent) => {
    runWithAdminAuth(async () => {
      await runLiftIdentityBlock(item);
    });
  };

  const summary: RegistrationsSummary = useMemo(() => {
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
      .slice(0, 6);

    const topStudents = [...enrichedStudents]
      .filter((e) => (e.row.exams || e.stats?.totalExams || 0) > 0)
      .sort((a, b) => {
        const av = a.row.avg_pct ?? a.stats?.avgScorePct ?? 0;
        const bv = b.row.avg_pct ?? b.stats?.avgScorePct ?? 0;
        if (bv !== av) return bv - av;
        return (b.row.exams || 0) - (a.row.exams || 0);
      })
      .slice(0, 5);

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

    const filtered = enrichedStudents.filter(({ row, profileKey, profile, stats, challenge, moderation }) => {
      if (q) {
        const matchName = row.name.toLowerCase().includes(q);
        const matchComm = row.committee.toLowerCase().includes(q);
        const matchIp = (profile?.telemetry?.ip || '').toLowerCase().includes(q);
        const matchCity = (profile?.telemetry?.city || '').toLowerCase().includes(q);
        const matchDevice = (profile?.deviceLabel || '').toLowerCase().includes(q);
        const matchBranch = branchSearchTerms(resolvedBranchByKey[profileKey]).includes(q);
        if (!matchName && !matchComm && !matchIp && !matchCity && !matchDevice && !matchBranch) {
          return false;
        }
      }

      if (committeeFilter && (row.committee || '').trim() !== committeeFilter) return false;
      if (!matchesBranchFilter(resolvedBranchByKey[profileKey], branchFilter)) return false;

      const effExams = Math.max(row.exams || 0, stats?.totalExams || 0);
      const effAvg = row.avg_pct ?? (stats && stats.totalExams > 0 ? stats.avgScorePct : null);

      if (filterPreset === 'active24h') {
        const ts = new Date(row.last_seen).getTime();
        return !Number.isNaN(ts) && now - ts <= 24 * 60 * 60 * 1000;
      }
      if (filterPreset === 'top') return effExams > 0 && effAvg !== null && effAvg >= 80;
      if (filterPreset === 'tested') return effExams > 0;
      if (filterPreset === 'untested') return effExams === 0;
      if (filterPreset === 'challengers') return Boolean(challenge && challenge.matches > 0);
      if (filterPreset === 'moderated') {
        return Boolean(isStudentBlocked(moderation) || (moderation?.warnings?.length || 0) > 0);
      }
      if (filterPreset === 'twoDayLocked') {
        return Boolean(getActiveIdentityFix(moderation));
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortField === 'visits') return (b.row.visits || 0) - (a.row.visits || 0);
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
  }, [
    enrichedStudents,
    searchQuery,
    filterPreset,
    sortField,
    committeeFilter,
    branchFilter,
    resolvedBranchByKey,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedStudents = filteredStudents.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const hasActiveFilters = Boolean(
    searchQuery.trim() || committeeFilter || branchFilter !== 'ALL' || filterPreset !== 'all'
  );

  const clearFilters = () => {
    setSearchQuery('');
    setCommitteeFilter(null);
    setBranchFilter('ALL');
    setFilterPreset('all');
    setPage(1);
  };

  /** How many students sit in each شعبة, for the filter chips and the summary line. */
  const branchCounts = useMemo(() => {
    const counts: Record<string, number> = { BANKS: 0, PROJECTS: 0, OTHER: 0, NONE: 0 };
    enrichedStudents.forEach(({ profileKey }) => {
      counts[resolvedBranchByKey[profileKey] ?? 'NONE'] += 1;
    });
    return counts;
  }, [enrichedStudents, resolvedBranchByKey]);

  const exportCsv = () => {
    const header = [
      'الاسم',
      'رقم اللجنة',
      'الشعبة',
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
    const rows = filteredStudents.map(({ row, profileKey, stats, profile, challenge }) => {
      const effExams = Math.max(row.exams || 0, stats?.totalExams || 0);
      const effAvg = row.avg_pct ?? (stats && stats.totalExams > 0 ? stats.avgScorePct : '');
      const t = profile?.telemetry;
      const geo = [t?.city, t?.country].filter(Boolean).join(', ') || '—';
      return [
        `"${(row.name || '').replace(/"/g, '""')}"`,
        `"${(row.committee || '').replace(/"/g, '""')}"`,
        `"${branchLabel(resolvedBranchByKey[profileKey])}"`,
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

  const handleSelectCommitteeFromAnalytics = (committee: string) => {
    setCommitteeFilter((prev) => (prev === committee ? null : committee));
    setMainTab('students');
    setPage(1);
  };

  const totalStudentsCount = Math.max(data?.total_students || 0, enrichedStudents.length);

  return (
    <div className="min-h-screen bg-[#0D0102] text-[#E8D6D6] relative font-sans" dir="rtl">
      <AnimatedBackdrop
        theme={
          typeof document !== 'undefined' &&
          document.documentElement.getAttribute('data-theme') === 'light'
            ? 'light'
            : 'dark'
        }
      />

      <div className="relative z-10 max-w-[1400px] mx-auto p-3 sm:p-5 lg:p-6 space-y-4">
        {/* Top Command Bar (uses role="banner" so light-mode header override does not clash with .red-glass-panel) */}
        <div
          role="banner"
          className="red-glass-panel rounded-2xl p-3.5 sm:p-5 space-y-3.5 border border-white/10 shadow-xl"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ThemeLogo
                variant="icon"
                alt="EXAM COMMUNITY"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-white/15 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-xl font-black text-white truncate tracking-tight">
                    مركز إدارة التسجيلات والطلاب
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-500/35 text-emerald-300 text-[10px] font-black">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    مباشر{updatedAt ? ` · ${updatedAt}` : ''}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-[#E8D6D6]/70 font-bold mt-0.5 truncate">
                  متابعة الطلاب، اللجان، الأداء، وسجل الزوار من لوحة موحدة
                  {!supabaseEnabled ? ' · معاينة محلية' : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void load(false)}
                disabled={refreshing}
                className="touch-press inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/12 text-white text-xs font-black cursor-pointer transition-colors disabled:opacity-60"
              >
                <IconRefresh className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                تحديث
              </button>
              {data && (
                <button
                  type="button"
                  onClick={exportCsv}
                  className="touch-press inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/12 text-[#F4F0F0] text-xs font-black cursor-pointer transition-colors"
                >
                  <IconDownload className="size-3.5" />
                  تصدير CSV
                </button>
              )}
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  window.location.hash = '';
                }}
                className="touch-press main-cta-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-black"
              >
                الموقع الرئيسي
                <IconArrowLeft className="size-3.5" />
              </a>
            </div>
          </div>

          {/* Primary Navigation Pill Rail */}
          {!busy && data && (
            <nav
              aria-label="أقسام لوحة الإدارة"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 rounded-xl bg-[#0D0102]/55 border border-white/10"
            >
              {(
                [
                  {
                    id: 'students',
                    label: 'الطلاب',
                    count: enrichedStudents.length,
                    icon: <IconUsers className="size-4" />,
                  },
                  {
                    id: 'analytics',
                    label: 'التحليلات واللجان',
                    count: committeeStats.length,
                    icon: <IconChart className="size-4" />,
                  },
                  {
                    id: 'ratings',
                    label: 'التقييمات',
                    count: siteRatings?.total ?? 0,
                    icon: <IconStar className="size-4" />,
                  },
                  {
                    id: 'visitors',
                    label: 'سجل الزوار',
                    count: mergedVisitorsList.length,
                    icon: <IconGlobe className="size-4" />,
                  },
                  {
                    id: 'reports',
                    label: 'البلاغات',
                    count: openReportsCount,
                    icon: <IconWarning className="size-4" />,
                  },
                  {
                    id: 'friends',
                    label: 'نشاط الأصدقاء',
                    icon: <IconUsers className="size-4" />,
                  },
                  {
                    id: 'challenges',
                    label: 'نشاط التحدي',
                    icon: <IconChart className="size-4" />,
                  },
                ] as { id: MainTab; label: string; count?: number; icon: React.ReactNode }[]
              ).map((tab, idx, arr) => {
                const isActive = mainTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      const prevIdx = arr.findIndex((t) => t.id === mainTab);
                      setMainTabDir(idx >= prevIdx ? 'left' : 'right');
                      setMainTab(tab.id);
                      setOpenMenuKey(null);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`touch-press shrink-0 sm:flex-1 flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-black cursor-pointer transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-[#F4F0F0] text-[#8A0A0A] shadow-sm'
                        : 'text-[#E8D6D6]/80 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {typeof tab.count === 'number' && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                          isActive
                            ? 'bg-[#8A0A0A]/12 text-[#8A0A0A]'
                            : 'bg-white/8 text-[#E8D6D6]/80'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* Track (شعبة) slim interactive bar */}
        {!busy && data && (
          <section
            aria-label="إحصائية الشعب"
            className="red-glass-panel rounded-2xl px-4 py-3 border border-white/10 space-y-2.5"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="text-xs font-black text-white">توزيع الشعب</span>
                <span className="px-2 py-0.5 rounded-full bg-white/8 text-[10px] font-black text-[#E8D6D6]/85 tabular-nums">
                  {totalStudentsCount} طالب
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: 'BANKS' as BranchFilterValue,
                      label: '🏦 بنوك',
                      count: trackStats.banks,
                      baseCls: 'border-amber-500/30 bg-amber-950/25 text-amber-200 hover:border-amber-400',
                      activeCls: 'border-amber-300 bg-amber-500/25 text-white ring-1 ring-amber-400/50',
                    },
                    {
                      id: 'PROJECTS' as BranchFilterValue,
                      label: '🏭 مشروعات',
                      count: trackStats.projects,
                      baseCls: 'border-sky-500/30 bg-sky-950/25 text-sky-200 hover:border-sky-400',
                      activeCls: 'border-sky-300 bg-sky-500/25 text-white ring-1 ring-sky-400/50',
                    },
                    {
                      id: 'OTHER_GRADE' as BranchFilterValue,
                      label: '📚 صف آخر',
                      count: trackStats.other,
                      baseCls: 'border-white/12 bg-white/[0.03] text-[#E8D6D6]/85 hover:border-white/25',
                      activeCls: 'border-[#FF4B4B] bg-[#D90D0D]/25 text-white ring-1 ring-[#FF4B4B]/50',
                    },
                    {
                      id: 'NONE' as BranchFilterValue,
                      label: '❔ لسه محددش',
                      count: trackStats.unset,
                      baseCls: 'border-dashed border-white/15 bg-transparent text-[#E8D6D6]/70 hover:border-white/30',
                      activeCls: 'border-[#FF4B4B] bg-[#D90D0D]/20 text-white ring-1 ring-[#FF4B4B]/45',
                    },
                  ]
                ).map((card) => {
                  const isSelected = branchFilter === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        setBranchFilter((prev) => (prev === card.id ? 'ALL' : card.id));
                        setMainTab('students');
                        setPage(1);
                      }}
                      className={`touch-press inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-black transition-all cursor-pointer ${
                        isSelected ? card.activeCls : card.baseCls
                      }`}
                    >
                      <span>{card.label}</span>
                      <span className="tabular-nums opacity-95">{card.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className="h-1.5 w-full rounded-full overflow-hidden bg-white/[0.06] flex"
              dir="ltr"
            >
              {(() => {
                const total = Math.max(1, totalStudentsCount);
                const parts = [
                  { n: trackStats.banks, cls: 'bg-amber-400' },
                  { n: trackStats.projects, cls: 'bg-sky-400' },
                  { n: trackStats.other, cls: 'bg-[#E8D6D6]/45' },
                  { n: trackStats.unset, cls: 'bg-[#FF4B4B]/40' },
                ];
                return parts.map((p, i) => (
                  <span
                    key={i}
                    className={p.cls}
                    style={{ width: `${(p.n / total) * 100}%` }}
                  />
                ));
              })()}
            </div>
          </section>
        )}

        {/* Loading State */}
        {busy && (
          <div className="red-glass-panel rounded-2xl p-10 text-center space-y-3">
            <div className="w-9 h-9 mx-auto rounded-full border-4 border-[#FF4B4B]/25 border-t-[#FF4B4B] animate-spin" />
            <p className="text-sm font-black text-white">جاري تحميل بيانات الإدارة...</p>
          </div>
        )}

        {/* Error State */}
        {!busy && error && (
          <div className="red-glass-panel rounded-2xl p-6 max-w-md mx-auto text-center space-y-2 border border-[#FF4B4B]/50">
            <p className="text-[#FF4B4B] font-black text-base">{error}</p>
            <p className="text-xs text-[#E8D6D6]/75">
              تأكد من استخدام رابط الإدارة الكامل أو تحقق من الاتصال بقاعدة البيانات.
            </p>
          </div>
        )}

        {!busy && data && (
          <div key={mainTab} className={mainTabDir === 'left' ? 'animate-tab-left' : 'animate-tab-right'}>
            {mainTab === 'analytics' && (
              <RegistrationsAnalyticsTab
                summary={summary}
                totalStudents={totalStudentsCount}
                totalSignins={data.total_signins ?? 0}
                unlinkedResults={data.unlinked_results ?? 0}
                committeeStats={committeeStats}
                profilesByKey={profilesByKey}
                activeCommittee={committeeFilter}
                onSelectCommittee={handleSelectCommitteeFromAnalytics}
                onInspectStudent={(student) => openInspector(student, 'overview')}
              />
            )}

            {mainTab === 'ratings' && (
              <RegistrationsRatingsTab siteRatings={siteRatings} />
            )}

            {mainTab === 'visitors' && (
              <RegistrationsVisitorsTab visitors={mergedVisitorsList} />
            )}

            {mainTab === 'friends' && (
              <RegistrationsSocialTab accessKey={accessKey} mode="friends" />
            )}

            {mainTab === 'challenges' && (
              <RegistrationsSocialTab accessKey={accessKey} mode="challenges" />
            )}

            {/* «بلاغات الأسئلة» lives here now: the private link's key authorises it. */}
            <div className={mainTab === 'reports' ? '' : 'hidden'}>
              <RegistrationsReportsTab
                accessKey={accessKey}
                onOpenCountChange={setOpenReportsCount}
              />
            </div>

            {mainTab === 'students' && (
              <div className="space-y-4">
                <RegistrationsIdentityChangesPanel
                  changes={identityChanges}
                  loading={identityChangesLoading}
                  error={identityChangesError}
                />
                {/* Concise 4-KPI Summary Strip */}
                <section
                  aria-label="ملخص سريع"
                  className="grid grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <div className="red-glass-panel rounded-2xl p-3.5 sm:p-4 border border-white/10 flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#E8D6D6]/75">إجمالي الطلاب</span>
                      <span className="w-7 h-7 rounded-lg bg-white/6 flex items-center justify-center text-[#E8D6D6]">
                        <IconUsers className="size-3.5" />
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                        {totalStudentsCount}
                      </span>
                      <span className="text-[10.5px] font-bold text-[#E8D6D6]/65 tabular-nums">
                        {data.total_signins ?? 0} دخول
                      </span>
                    </div>
                  </div>

                  <div className="red-glass-panel rounded-2xl p-3.5 sm:p-4 border border-white/10 flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#E8D6D6]/75">نشط اليوم</span>
                      <span className="w-7 h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-2xl sm:text-3xl font-black text-emerald-400 tabular-nums">
                        {summary.active24h}
                      </span>
                      <span className="text-[10.5px] font-bold text-[#E8D6D6]/65">آخر 24 ساعة</span>
                    </div>
                  </div>

                  <div className="red-glass-panel rounded-2xl p-3.5 sm:p-4 border border-white/10 flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#E8D6D6]/75">متوسط الدرجات</span>
                      <span className="w-7 h-7 rounded-lg bg-[#FF4B4B]/15 flex items-center justify-center text-[#FF4B4B]">
                        <IconChart className="size-3.5" />
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-2xl sm:text-3xl font-black text-[#FF4B4B] tabular-nums">
                        {summary.overallAvgPct}%
                      </span>
                      <span className="text-[10.5px] font-bold text-[#E8D6D6]/65 tabular-nums">
                        نجاح {summary.passRatePct}%
                      </span>
                    </div>
                  </div>

                  <div className="red-glass-panel rounded-2xl p-3.5 sm:p-4 border border-white/10 flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#E8D6D6]/75">امتحانات محلولة</span>
                      <span className="w-7 h-7 rounded-lg bg-amber-500/15 flex items-center justify-center text-amber-300">
                        <IconStar className="size-3.5" />
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                        {summary.totalExamsSolved}
                      </span>
                      <span className="text-[10.5px] font-bold text-amber-300 tabular-nums">
                        {summary.challengers} في التحدي
                      </span>
                    </div>
                  </div>
                </section>

                {/* Unified Search, Committee, Sort & Status Filter Bar */}
                <section className="red-glass-panel rounded-2xl p-3.5 sm:p-4 border border-white/10 space-y-3">
                  <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                    <div className="relative flex-1">
                      <IconSearch className="size-4 text-[#E8D6D6]/55 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="ابحث بالاسم، رقم اللجنة، IP، المدينة أو الجهاز..."
                        className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-[#0D0102]/70 border border-white/12 text-white placeholder:text-[#E8D6D6]/50 text-xs sm:text-sm focus:outline-none focus:border-[#FF4B4B]/70"
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:flex items-center gap-2">
                      <select
                        aria-label="تصفية حسب اللجنة"
                        value={committeeFilter ?? ''}
                        onChange={(e) => setCommitteeFilter(e.target.value || null)}
                        className="px-3 py-2.5 rounded-xl bg-[#0D0102]/70 border border-white/12 text-white text-xs font-bold focus:outline-none focus:border-[#FF4B4B]/70"
                      >
                        <option value="">كل اللجان ({committeeStats.length})</option>
                        {committeeStats.map((c) => (
                          <option key={c.committee} value={c.committee}>
                            لجنة #{c.committee} ({c.count})
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="ترتيب الطلاب"
                        value={sortField}
                        onChange={(e) => setSortField(e.target.value as SortField)}
                        className="px-3 py-2.5 rounded-xl bg-[#0D0102]/70 border border-white/12 text-white text-xs font-bold focus:outline-none focus:border-[#FF4B4B]/70"
                      >
                        <option value="last_seen">الترتيب: آخر ظهور</option>
                        <option value="visits">الترتيب: الأكثر دخولاً</option>
                        <option value="avg_pct">الترتيب: الأعلى متوسطاً</option>
                        <option value="exams">الترتيب: الأكثر امتحانات</option>
                        <option value="duration">الترتيب: الأكثر وقتاً</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => setFiltersOpenMobile((v) => !v)}
                        className="col-span-2 sm:hidden inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/12 text-xs font-black text-white cursor-pointer"
                      >
                        <span>{filtersOpenMobile ? 'إخفاء الفلاتر' : 'فلاتر الحالة والشعبة'}</span>
                        {hasActiveFilters && (
                          <span className="w-2 h-2 rounded-full bg-[#FF4B4B]" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Clean Segmented Filter Strip (always visible sm+, collapsible on mobile) */}
                  <div className={`${filtersOpenMobile ? 'block' : 'hidden'} sm:block space-y-2.5 pt-2.5 border-t border-white/8`}>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      <span className="text-[11px] font-black text-[#E8D6D6]/60 shrink-0 ml-1">الحالة:</span>
                      {(
                        [
                          { id: 'all', label: `الكل (${enrichedStudents.length})` },
                          { id: 'active24h', label: `نشط اليوم (${summary.active24h})` },
                          { id: 'tested', label: 'امتحنوا' },
                          { id: 'top', label: 'متفوقون ≥80%' },
                          { id: 'challengers', label: 'التحديات' },
                          { id: 'moderated', label: 'تحذيرات وحظر' },
                          {
                            id: 'twoDayLocked',
                            label: `حظر/مهلة يومين (${
                              enrichedStudents.filter((s) => Boolean(getActiveIdentityFix(s.moderation)))
                                .length
                            })`,
                          },
                          { id: 'untested', label: 'لم يمتحنوا' },
                        ] as { id: FilterPreset; label: string }[]
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setFilterPreset(pill.id)}
                          className={`touch-press shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition-colors whitespace-nowrap ${
                            filterPreset === pill.id
                              ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                              : 'bg-white/[0.04] border border-white/10 text-[#E8D6D6]/85 hover:text-white hover:bg-white/[0.08]'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        <span className="text-[11px] font-black text-[#E8D6D6]/60 shrink-0 ml-1">الشعبة:</span>
                        {(
                          [
                            { id: 'ALL', label: 'الكل' },
                            ...BRANCH_ORDER.map((id) => ({
                              id,
                              label: `${BRANCH_LABELS[id]} (${branchCounts[id] || 0})`,
                            })),
                          ] as { id: BranchFilterValue; label: string }[]
                        ).map((chip) => (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() => {
                              setBranchFilter(chip.id);
                              setPage(1);
                            }}
                            className={`touch-press shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-black cursor-pointer transition-colors border whitespace-nowrap ${
                              branchFilter === chip.id
                                ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                                : 'bg-white/[0.03] border-white/10 text-[#E8D6D6]/80 hover:text-white'
                            }`}
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] font-bold text-[#E8D6D6]/75 shrink-0">
                        <span className="tabular-nums">
                          النتائج: {filteredStudents.length} من {enrichedStudents.length}
                        </span>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={clearFilters}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D90D0D]/20 border border-[#FF4B4B]/40 text-[#FF8D8D] hover:text-white text-[11px] font-black cursor-pointer"
                          >
                            <IconClose className="size-3" />
                            مسح الفلاتر
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Students List / Empty State */}
                {filteredStudents.length === 0 ? (
                  <div className="red-glass-panel rounded-2xl p-10 text-center space-y-3">
                    <p className="text-sm font-bold text-[#E8D6D6]/80">
                      {committeeFilter
                        ? `لا يوجد طلاب مطابقون داخل لجنة #${committeeFilter}.`
                        : 'لا يوجد طلاب مطابقون للبحث أو الفلتر الحالي.'}
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="px-4 py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                      >
                        عرض جميع الطلاب
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards (< lg) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
                      {paginatedStudents.map((item) => {
                        const { row, profileKey, profile, stats, moderation } = item;
                        const tier = getActivityTier(row.last_seen);
                        const isDeleting = deletingKey === profileKey;
                        const warnCount = moderation?.warnings?.length || 0;
                        const blocked = isStudentBlocked(moderation);
                        const blockKind = getStudentBlockKind(moderation);
                        const activeFix = getActiveIdentityFix(moderation);
                        const isDirectBan = Boolean(moderation?.isBanned);
                        const isTwoDayExpired = !isDirectBan && blockKind === 'identity_fix_expired';
                        const effExams = Math.max(row.exams || 0, stats?.totalExams || 0);
                        const effAvg =
                          row.avg_pct ?? (stats && stats.totalExams > 0 ? stats.avgScorePct : null);
                        const menuOpen = openMenuKey === profileKey;

                        return (
                          <div
                            key={profileKey}
                            className={`red-glass-panel rounded-2xl p-4 space-y-3 ${
                              blocked ? 'border-[#D90D0D]/80' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openInspector(item, 'overview')}
                                    className="text-sm sm:text-base font-black text-white hover:underline text-right truncate cursor-pointer"
                                  >
                                    {row.name}
                                  </button>
                                  {isDirectBan && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#D90D0D] text-white text-[10px] font-black">
                                      محظور
                                    </span>
                                  )}
                                  {isTwoDayExpired && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-950/90 border border-rose-500/55 text-rose-200 text-[10px] font-black">
                                      حظر يومين (انتهت المهلة)
                                    </span>
                                  )}
                                  {!blocked && activeFix && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/45 text-amber-300 text-[10px] font-black">
                                      مهلة يومين · {formatIdentityFixRemaining(activeFix)}
                                    </span>
                                  )}
                                  {!blocked && !activeFix && warnCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/45 text-amber-300 text-[10px] font-black">
                                      {warnCount} تحذير
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#E8D6D6]/75">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCommitteeFilter((c) =>
                                        c === row.committee ? null : row.committee
                                      )
                                    }
                                    className="px-2 py-0.5 rounded-md bg-[#0D0102]/75 border border-[#FF4B4B]/25 text-white font-bold cursor-pointer"
                                  >
                                    لجنة #{row.committee}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBranchFilter(resolvedBranchByKey[profileKey] ?? 'NONE');
                                      setPage(1);
                                    }}
                                    title="تصفية طلاب هذه الشعبة"
                                    className={`px-2 py-0.5 rounded-md border font-bold cursor-pointer ${branchBadgeClass(
                                      resolvedBranchByKey[profileKey]
                                    )}`}
                                  >
                                    {branchLabel(resolvedBranchByKey[profileKey])}
                                  </button>
                                  {profile?.deviceLabel && (
                                    <span className="truncate max-w-[140px]">
                                      {profile.deviceLabel}
                                    </span>
                                  )}
                                  {profile?.telemetry?.ip && (
                                    <span
                                      className="font-mono text-[10px] text-[#FF4B4B]"
                                      dir="ltr"
                                    >
                                      {profile.telemetry.ip}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-black shrink-0 ${tier.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${tier.dotClass}`} />
                                {formatRelativeAr(row.last_seen)}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 text-center">
                              <div className="p-2 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15">
                                <div className="text-sm font-black text-white tabular-nums">
                                  {row.visits}
                                </div>
                                <div className="text-[10px] text-[#E8D6D6]/65">دخول</div>
                              </div>
                              <div className="p-2 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15">
                                <div className="text-sm font-black text-white tabular-nums">
                                  {effExams}
                                </div>
                                <div className="text-[10px] text-[#E8D6D6]/65">امتحان</div>
                              </div>
                              <div className="p-2 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15">
                                <div className="text-sm font-black text-[#FF4B4B] tabular-nums">
                                  {pct(effAvg)}
                                </div>
                                <div className="text-[10px] text-[#E8D6D6]/65">المتوسط</div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-0.5" data-row-menu>
                              <button
                                type="button"
                                onClick={() => openInspector(item, 'overview')}
                                className="flex-1 touch-press inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                              >
                                <IconEye className="size-3.5" />
                                عرض الملف
                              </button>
                              {activeFix && (
                                <button
                                  type="button"
                                  onClick={() => void handleLiftIdentityBlock(item)}
                                  className="touch-press inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-950/85 border border-emerald-500/50 text-emerald-200 text-xs font-black cursor-pointer"
                                >
                                  <IconUnlock className="size-3.5" />
                                  {isTwoDayExpired ? 'رفع حظر اليومين' : 'إلغاء اليومين'}
                                </button>
                              )}
                              {isDirectBan && (
                                <button
                                  type="button"
                                  onClick={() => void handleUnban(item)}
                                  className="touch-press inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-950/85 border border-emerald-500/50 text-emerald-200 text-xs font-black cursor-pointer"
                                >
                                  <IconUnlock className="size-3.5" />
                                  فك الحظر
                                </button>
                              )}
                              <div className="relative">
                                <button
                                  type="button"
                                  aria-label={`إجراءات ${row.name}`}
                                  aria-expanded={menuOpen}
                                  aria-haspopup="menu"
                                  onClick={() =>
                                    setOpenMenuKey((k) => (k === profileKey ? null : profileKey))
                                  }
                                  className="touch-press px-3 py-2 rounded-xl bg-[#0D0102]/75 border border-[#FF4B4B]/30 text-white text-xs font-black cursor-pointer"
                                >
                                  <IconMoreHorizontal className="size-4" />
                                </button>
                                {menuOpen && (
                                  <div
                                    role="menu"
                                    style={{ transformOrigin: 'bottom left' }}
                                    className="origin-menu absolute left-0 bottom-full mb-1.5 w-44 rounded-xl bg-[#160305] border border-[#FF4B4B]/40 shadow-2xl p-1.5 z-40 space-y-1 text-xs"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => openInspector(item, 'history')}
                                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-white hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                    >
                                      <IconTrail className="size-3.5 text-[#FF4B4B]" />
                                      خطوات الطالب
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuKey(null);
                                        setModModal({ mode: 'warn', student: item });
                                      }}
                                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-amber-300 hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                    >
                                      <IconWarning className="size-3.5" />
                                      إرسال تحذير
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuKey(null);
                                        setModModal({ mode: 'identity_fix', student: item });
                                      }}
                                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-amber-200 hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                    >
                                      <IconWarning className="size-3.5" />
                                      تصحيح بيانات (يومين)
                                    </button>
                                    {activeFix && (
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => void handleLiftIdentityBlock(item)}
                                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-emerald-300 hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                      >
                                        <IconUnlock className="size-3.5" />
                                        {isTwoDayExpired ? 'رفع حظر اليومين' : 'إلغاء مهلة اليومين'}
                                      </button>
                                    )}
                                    {isDirectBan ? (
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => void handleUnban(item)}
                                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-emerald-300 hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                      >
                                        <IconUnlock className="size-3.5" />
                                        فك الحظر
                                      </button>
                                    ) : !blocked ? (
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenMenuKey(null);
                                          setModModal({ mode: 'ban', student: item });
                                        }}
                                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[#FF4B4B] hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                      >
                                        <IconBan className="size-3.5" />
                                        حظر من الموقع
                                      </button>
                                    ) : null}
                                    <div className="border-t border-[#FF4B4B]/20 my-1" />
                                    <button
                                      type="button"
                                      role="menuitem"
                                      disabled={isDeleting}
                                      onClick={() => void remove(item)}
                                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-red-400 hover:bg-red-950/60 font-bold text-right cursor-pointer disabled:opacity-50"
                                    >
                                      <IconTrash className="size-3.5" />
                                      {isDeleting ? 'جاري الحذف...' : 'حذف السجل'}
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table (>= lg): clean executive layout with visual score bars */}
                    <div className="hidden lg:block red-glass-panel rounded-2xl border border-white/10 overflow-visible">
                      <div className="overflow-x-auto overflow-y-visible rounded-2xl">
                        <table className="w-full text-sm">
                          <thead className="bg-white/[0.03] text-[#E8D6D6]/85 border-b border-white/10 text-xs">
                            <tr>
                              <th className="p-3.5 text-right font-black">الطالب</th>
                              <th className="p-3.5 text-right font-black">اللجنة</th>
                              <th className="p-3.5 text-right font-black">الشعبة</th>
                              <th className="p-3.5 text-center font-black">النشاط</th>
                              <th className="p-3.5 text-center font-black">الأداء</th>
                              <th className="p-3.5 text-right font-black">آخر ظهور</th>
                              <th className="p-3.5 text-center font-black">إجراءات</th>
                            </tr>
                          </thead>
                          <tbody>
                            {paginatedStudents.map((item, idx) => {
                              const { row, profileKey, profile, stats, challenge, moderation } =
                                item;
                              const tier = getActivityTier(row.last_seen);
                              const isDeleting = deletingKey === profileKey;
                              const warnCount = moderation?.warnings?.length || 0;
                              const blocked = isStudentBlocked(moderation);
                              const blockKind = getStudentBlockKind(moderation);
                              const activeFix = getActiveIdentityFix(moderation);
                              const isDirectBan = Boolean(moderation?.isBanned);
                              const isTwoDayExpired =
                                !isDirectBan && blockKind === 'identity_fix_expired';
                              const effExams = Math.max(row.exams || 0, stats?.totalExams || 0);
                              const effAvg =
                                row.avg_pct ??
                                (stats && stats.totalExams > 0 ? stats.avgScorePct : null);
                              const effBest =
                                row.best_pct ??
                                (stats?.subjects?.[0]
                                  ? Math.max(...stats.subjects.map((x) => x.bestPct))
                                  : null);
                              const menuOpen = openMenuKey === profileKey;
                              const openUpward =
                                paginatedStudents.length > 3 && idx >= paginatedStudents.length - 2;

                              return (
                                <tr
                                  key={profileKey}
                                  className={`border-t border-white/8 hover:bg-white/[0.03] transition-colors ${
                                    blocked ? 'bg-[#D90D0D]/10' : ''
                                  }`}
                                >
                                  <td className="p-3.5">
                                    <div className="flex items-start gap-3">
                                      <span
                                        aria-hidden="true"
                                        className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-xs font-black border ${
                                          resolvedBranchByKey[profileKey] === 'BANKS'
                                            ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                            : resolvedBranchByKey[profileKey] === 'PROJECTS'
                                            ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                                            : 'bg-white/6 border-white/12 text-[#E8D6D6]'
                                        }`}
                                      >
                                        {(row.name || '؟').trim().slice(0, 2)}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => openInspector(item, 'overview')}
                                            className="font-black text-white hover:underline text-right cursor-pointer"
                                          >
                                            {row.name}
                                          </button>
                                      {isDirectBan && (
                                        <span className="px-2 py-0.5 rounded-full bg-[#D90D0D] text-white text-[10px] font-black">
                                          محظور
                                        </span>
                                      )}
                                      {isTwoDayExpired && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-950/90 border border-rose-500/55 text-rose-200 text-[10px] font-black">
                                          حظر يومين (انتهت المهلة)
                                        </span>
                                      )}
                                      {!blocked && activeFix && (
                                        <span className="px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/45 text-amber-300 text-[10px] font-black">
                                          مهلة يومين · {formatIdentityFixRemaining(activeFix)}
                                        </span>
                                      )}
                                      {!blocked && !activeFix && warnCount > 0 && (
                                        <span className="px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/45 text-amber-300 text-[10px] font-black">
                                          {warnCount} تحذير
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[#E8D6D6]/65">
                                      {profile?.deviceLabel && <span>{profile.deviceLabel}</span>}
                                      {profile?.telemetry?.ip && (
                                        <span className="font-mono text-[#FF8D8D]" dir="ltr">
                                          · {profile.telemetry.ip}
                                        </span>
                                      )}
                                      {profile?.telemetry?.city && (
                                        <span>· {profile.telemetry.city}</span>
                                      )}
                                      {challenge && challenge.matches > 0 && (
                                        <span className="text-amber-300 font-bold">
                                          · تحدي {challenge.wins}/{challenge.matches}
                                        </span>
                                      )}
                                    </div>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="p-3.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCommitteeFilter((c) =>
                                          c === row.committee ? null : row.committee
                                        )
                                      }
                                      title="تصفية طلاب هذه اللجنة"
                                      className={`px-2.5 py-1 rounded-lg border text-xs font-black cursor-pointer transition-colors ${
                                        committeeFilter === row.committee
                                          ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                                          : 'bg-[#0D0102]/70 border-[#FF4B4B]/25 text-white hover:border-[#FF4B4B]'
                                      }`}
                                    >
                                      #{row.committee}
                                    </button>
                                  </td>

                                  <td className="p-3.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setBranchFilter(resolvedBranchByKey[profileKey] ?? 'NONE');
                                        setPage(1);
                                      }}
                                      title="تصفية طلاب هذه الشعبة"
                                      className={`px-2.5 py-1 rounded-lg border text-xs font-black cursor-pointer transition-colors ${branchBadgeClass(
                                        resolvedBranchByKey[profileKey]
                                      )}`}
                                    >
                                      {branchLabel(resolvedBranchByKey[profileKey])}
                                    </button>
                                  </td>

                                  <td className="p-3.5 text-center tabular-nums">
                                    <div className="font-black text-white">
                                      {row.visits} دخول · {effExams} امتحان
                                    </div>
                                    <div className="text-[11px] text-emerald-400 font-bold">
                                      نجح {Math.max(row.passed || 0, stats?.passedExams || 0)}
                                      {stats && stats.totalDurationSeconds > 0
                                        ? ` · ${formatDurationAr(stats.totalDurationSeconds)}`
                                        : ''}
                                    </div>
                                  </td>

                                  <td className="p-3.5 text-center tabular-nums">
                                    <div className="flex items-center justify-center gap-1.5">
                                      <span className="font-black text-[#FF4B4B]">{pct(effAvg)}</span>
                                      <span className="text-[#E8D6D6]/35">/</span>
                                      <span className="font-bold text-emerald-400">
                                        {pct(effBest)}
                                      </span>
                                    </div>
                                    {effAvg !== null && effAvg !== undefined && (
                                      <div className="w-20 mx-auto mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden" dir="ltr">
                                        <div
                                          className={`h-full rounded-full ${
                                            effAvg >= 80
                                              ? 'bg-emerald-400'
                                              : effAvg >= 50
                                              ? 'bg-amber-400'
                                              : 'bg-[#FF4B4B]'
                                          }`}
                                          style={{ width: `${Math.min(100, Math.max(0, Math.round(effAvg)))}%` }}
                                        />
                                      </div>
                                    )}
                                    {stats && stats.totalQuestions > 0 && (
                                      <div className="text-[10.5px] text-[#E8D6D6]/70 mt-0.5">
                                        ✓{stats.totalCorrect} · ✕{stats.totalWrong}
                                      </div>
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
                                    <div
                                      className="flex items-center justify-center gap-1.5"
                                      data-row-menu
                                    >
                                      <button
                                        type="button"
                                        onClick={() => openInspector(item, 'overview')}
                                        className="touch-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] hover:bg-white text-xs font-black cursor-pointer"
                                      >
                                        <IconEye className="size-3.5" />
                                        عرض
                                      </button>
                                      {activeFix && (
                                        <button
                                          type="button"
                                          onClick={() => void handleLiftIdentityBlock(item)}
                                          title={
                                            isTwoDayExpired
                                              ? 'رفع حظر اليومين عن الطالب'
                                              : 'إلغاء مهلة اليومين قبل انتهائها'
                                          }
                                          className="touch-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-950/85 border border-emerald-500/50 text-emerald-200 hover:bg-emerald-900/80 text-[11px] font-black cursor-pointer whitespace-nowrap"
                                        >
                                          <IconUnlock className="size-3.5" />
                                          {isTwoDayExpired ? 'رفع حظر اليومين' : 'إلغاء اليومين'}
                                        </button>
                                      )}
                                      {isDirectBan && (
                                        <button
                                          type="button"
                                          onClick={() => void handleUnban(item)}
                                          title="فك الحظر عن الطالب"
                                          className="touch-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-950/85 border border-emerald-500/50 text-emerald-200 hover:bg-emerald-900/80 text-[11px] font-black cursor-pointer whitespace-nowrap"
                                        >
                                          <IconUnlock className="size-3.5" />
                                          فك الحظر
                                        </button>
                                      )}

                                      <div className="relative">
                                        <button
                                          type="button"
                                          aria-label={`المزيد من الإجراءات للطالب ${row.name}`}
                                          aria-expanded={menuOpen}
                                          aria-haspopup="menu"
                                          onClick={() =>
                                            setOpenMenuKey((k) =>
                                              k === profileKey ? null : profileKey
                                            )
                                          }
                                          className={`px-2 py-1.5 rounded-xl border text-xs font-black cursor-pointer transition-colors ${
                                            menuOpen
                                              ? 'bg-[#FF4B4B] border-[#FF4B4B] text-white'
                                              : 'bg-[#0D0102]/70 border-[#FF4B4B]/30 text-[#E8D6D6] hover:text-white'
                                          }`}
                                        >
                                          <IconMoreHorizontal className="size-4" />
                                        </button>

                                        {menuOpen && (
                                          <div
                                            role="menu"
                                            style={{ transformOrigin: openUpward ? 'bottom left' : 'top left' }}
                                            className={`origin-menu absolute left-0 ${
                                              openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                                            } w-44 rounded-xl bg-[#160305] border border-[#FF4B4B]/40 shadow-2xl p-1.5 z-40 space-y-1 text-xs`}
                                          >
                                            <button
                                              type="button"
                                              role="menuitem"
                                              onClick={() => openInspector(item, 'history')}
                                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-white hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                            >
                                              <IconTrail className="size-3.5 text-[#FF4B4B]" />
                                              خطوات الطالب
                                            </button>
                                            <button
                                              type="button"
                                              role="menuitem"
                                              onClick={() => {
                                                setOpenMenuKey(null);
                                                setModModal({ mode: 'warn', student: item });
                                              }}
                                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-amber-300 hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                            >
                                              <IconWarning className="size-3.5" />
                                              إرسال تحذير
                                            </button>
                                            <button
                                              type="button"
                                              role="menuitem"
                                              onClick={() => {
                                                setOpenMenuKey(null);
                                                setModModal({ mode: 'identity_fix', student: item });
                                              }}
                                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-amber-200 hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                            >
                                              <IconWarning className="size-3.5" />
                                              تصحيح بيانات (يومين)
                                            </button>
                                            {activeFix && (
                                              <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => void handleLiftIdentityBlock(item)}
                                                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-emerald-300 hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                              >
                                                <IconUnlock className="size-3.5" />
                                                {isTwoDayExpired ? 'رفع حظر اليومين' : 'إلغاء مهلة اليومين'}
                                              </button>
                                            )}
                                            {isDirectBan ? (
                                              <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => void handleUnban(item)}
                                                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-emerald-300 hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                              >
                                                <IconUnlock className="size-3.5" />
                                                فك الحظر
                                              </button>
                                            ) : !blocked ? (
                                              <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => {
                                                  setOpenMenuKey(null);
                                                  setModModal({ mode: 'ban', student: item });
                                                }}
                                                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[#FF4B4B] hover:bg-[#2A0306] font-bold text-right cursor-pointer"
                                              >
                                                <IconBan className="size-3.5" />
                                                حظر من الموقع
                                              </button>
                                            ) : null}
                                            <div className="border-t border-[#FF4B4B]/20 my-1" />
                                            <button
                                              type="button"
                                              role="menuitem"
                                              disabled={isDeleting}
                                              onClick={() => void remove(item)}
                                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-red-400 hover:bg-red-950/60 font-bold text-right cursor-pointer disabled:opacity-50"
                                            >
                                              <IconTrash className="size-3.5" />
                                              {isDeleting ? 'جاري الحذف...' : 'حذف السجل'}
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                </tr>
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
                          className="touch-press px-4 py-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/30 text-xs font-black text-white disabled:opacity-40 cursor-pointer"
                        >
                          السابق
                        </button>
                        <span className="text-xs font-black text-[#E8D6D6] tabular-nums">
                          صفحة {safePage} من {totalPages} ({filteredStudents.length} طالب)
                        </span>
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          className="touch-press px-4 py-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/30 text-xs font-black text-white disabled:opacity-40 cursor-pointer"
                        >
                          التالي
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {inspectState && (
        <RegistrationsStudentModal
          student={inspectState.student}
          initialTab={inspectState.tab}
          accessKey={accessKey}
          deleting={deletingKey === inspectState.student.profileKey}
          onWarn={(student) => setModModal({ mode: 'warn', student })}
          onBan={(student) => setModModal({ mode: 'ban', student })}
          onUnban={(student) => void handleUnban(student)}
          onLiftIdentityBlock={(student) => void handleLiftIdentityBlock(student)}
          onDelete={(student) => void remove(student)}
          onClose={() => setInspectState(null)}
        />
      )}

      <ToastStack
        items={toastStack}
        onDismiss={(id) => setToastStack((prev) => prev.filter((t) => t.id !== id))}
      />

      {authPrompt && (
        <div
          className="fixed inset-0 z-[175] bg-[#0D0102]/92 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in text-right"
          dir="rtl"
        >
          <form
            onSubmit={(e) => void submitAdminPasscode(e)}
            className="w-full max-w-sm red-glass-panel holo-border rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-black text-white">تأكيد هوية الإدارة</h3>
              <p className="text-xs text-[#E8D6D6]/85 leading-relaxed">
                التحذير والحظر بيتحفظوا بحساب الإدارة. اكتب كلمة سر الإدارة عشان العملية تتحفظ
                فعلاً.
              </p>
            </div>
            <input
              type="password"
              value={authPass}
              autoFocus
              onChange={(e) => {
                setAuthPass(e.target.value);
                if (authErr) setAuthErr('');
              }}
              placeholder="كلمة سر الإدارة"
              className="w-full bg-[#2A0306]/75 border border-[#FF4B4B]/35 rounded-xl px-3 py-3 text-white placeholder-[#E8D6D6]/50 focus:outline-none focus:border-[#FF4B4B]"
            />
            {authErr && <p className="text-xs font-bold text-[#FF4B4B]">{authErr}</p>}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={authBusy}
                className="flex-1 main-cta-btn px-4 py-3 text-xs sm:text-sm font-black cursor-pointer disabled:opacity-50"
              >
                {authBusy ? 'جاري التحقق...' : 'تأكيد ←'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthPrompt(false);
                  setPendingAction(null);
                  setAuthPass('');
                }}
                className="px-4 py-3 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/30 text-xs font-black text-[#E8D6D6] hover:text-white cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {modModal && (
        <ModerationActionModal
          mode={modModal.mode}
          studentName={modModal.student.row.name}
          committee={modModal.student.row.committee}
          busy={modBusy}
          onConfirm={(reason) => runWithAdminAuth(() => handleConfirmModeration(reason))}
          onClose={() => setModModal(null)}
        />
      )}
    </div>
  );
};

export default RegistrationsView;
