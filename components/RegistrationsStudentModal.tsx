import React, { useEffect, useState } from 'react';
import {
  fetchStudentFriends,
  fetchStudentIdentityHistory,
  IdentityChangeRecord,
  StudentFriendsPayload,
} from '../services/registrationService';
import { fetchStudentDevices, DeviceSessionRow, DeviceFlags } from '../services/deviceSessionService';
import { formatDurationAr } from '../services/profileService';
import { getActiveMistakes, getMasteredMistakesCount } from '../services/adaptiveMistakesService';
import StudentActivityTrail from './StudentActivityTrail';
import {
  EnrichedStudent,
  fmtDate,
  IconBan,
  IconClose,
  IconTrash,
  IconUnlock,
  IconWarning,
  MODE_LABELS,
  pct,
} from './registrationsShared';
import {
  describeBlockAr,
  formatIdentityFixRemaining,
  getActiveIdentityFix,
  getStudentBlockKind,
  isStudentBlocked,
} from '../services/moderationService';
import { branchBadgeClass, branchLabel } from '../utils/branchLabels';

export type StudentModalTab = 'overview' | 'identity' | 'history' | 'mistakes' | 'telemetry' | 'friends' | 'devices';

interface Props {
  student: EnrichedStudent;
  initialTab?: StudentModalTab;
  accessKey?: string;
  deleting: boolean;
  onWarn: (student: EnrichedStudent) => void;
  onBan: (student: EnrichedStudent) => void;
  onUnban: (student: EnrichedStudent) => void;
  onLiftIdentityBlock?: (student: EnrichedStudent) => void;
  onDelete: (student: EnrichedStudent) => void;
  onClose: () => void;
}

/**
 * Tabbed student inspection modal using progressive disclosure so admins
 * can review performance, activity trail, and telemetry without endless scrolling.
 */
const RegistrationsStudentModal: React.FC<Props> = ({
  student,
  initialTab = 'overview',
  accessKey,
  deleting,
  onWarn,
  onBan,
  onUnban,
  onLiftIdentityBlock,
  onDelete,
  onClose,
}) => {
  const [tab, setTab] = useState<StudentModalTab>(initialTab);
  // Friends are only fetched when this profile asks for them, so the list of
  // 200+ students stays fast.
  const [friendsData, setFriendsData] = useState<StudentFriendsPayload | null>(null);
  const [friendsError, setFriendsError] = useState<string | null>(null);
  const [friendsBusy, setFriendsBusy] = useState(false);
  const [deviceRows, setDeviceRows] = useState<DeviceSessionRow[] | null>(null);
  const [deviceFlags, setDeviceFlags] = useState<DeviceFlags | null>(null);
  const [devicesBusy, setDevicesBusy] = useState(false);
  const [identityHistory, setIdentityHistory] = useState<IdentityChangeRecord[]>([]);
  const [identityHistoryLoading, setIdentityHistoryLoading] = useState(false);
  const [identityHistoryError, setIdentityHistoryError] = useState('');

  useEffect(() => {
    if (tab !== 'friends' || !accessKey || !student.profileKey) return;
    let alive = true;
    setFriendsBusy(true);
    setFriendsError(null);
    void fetchStudentFriends(accessKey, student.profileKey).then((res) => {
      if (!alive) return;
      if (res.error || !res.data) setFriendsError(res.error || 'مش قادر أجيب الأصدقاء');
      else setFriendsData(res.data);
      setFriendsBusy(false);
    });
    return () => {
      alive = false;
    };
  }, [tab, accessKey, student.profileKey]);

  // Device sessions are read only when this tab is opened.
  useEffect(() => {
    if (tab !== 'devices' || !accessKey) return;
    let alive = true;
    setDevicesBusy(true);
    void fetchStudentDevices(
      accessKey,
      student.row.id ? String(student.row.id) : null,
      student.profileKey
    ).then((res) => {
      if (!alive) return;
      setDeviceRows(res?.sessions ?? []);
      setDeviceFlags(res?.flags ?? null);
      setDevicesBusy(false);
    });
    return () => {
      alive = false;
    };
  }, [tab, accessKey, student.row.id, student.profileKey]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, student.profileKey]);

  useEffect(() => {
    if (!accessKey) return;
    let cancelled = false;
    setIdentityHistoryLoading(true);
    void fetchStudentIdentityHistory(accessKey, student.row.name, student.row.committee).then((result) => {
      if (cancelled) return;
      setIdentityHistory(result.changes ?? []);
      setIdentityHistoryError(result.error ?? '');
      setIdentityHistoryLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [accessKey, student.profileKey, student.row.name, student.row.committee]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const { row, profile, stats, challenge, moderation } = student;
  const effExams = Math.max(row.exams || 0, stats?.totalExams || 0);
  const effAvg = row.avg_pct ?? (stats && stats.totalExams > 0 ? stats.avgScorePct : null);
  const warnCount = moderation?.warnings?.length || 0;
  const blocked = isStudentBlocked(moderation);
  const blockKind = getStudentBlockKind(moderation);
  const activeFix = getActiveIdentityFix(moderation);
  const isDirectBan = Boolean(moderation?.isBanned);
  const isTwoDayExpired = !isDirectBan && blockKind === 'identity_fix_expired';

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#0D0102]/90 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-modal-title"
    >
      <div
        className="w-full max-w-2xl red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-sheet-up sm:animate-card-3d-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="p-4 sm:p-5 border-b border-[#FF4B4B]/20 space-y-3 shrink-0">
          <div className="sm:hidden w-12 h-1.5 rounded-full bg-[#FF4B4B]/45 mx-auto" />

          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="student-modal-title"
                  className="text-lg sm:text-xl font-black text-white truncate"
                >
                  {row.name}
                </h2>
                <span className="px-2.5 py-0.5 rounded-lg bg-[#0D0102]/75 border border-[#FF4B4B]/30 text-xs font-black text-white">
                  لجنة #{row.committee}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-lg border text-xs font-black ${branchBadgeClass(
                    profile?.branch
                  )}`}
                >
                  شعبة {branchLabel(profile?.branch)}
                </span>
                {moderation?.isBanned && (
                  <span className="px-2 py-0.5 rounded-full bg-[#D90D0D] text-white text-[10px] font-black">
                    محظور
                  </span>
                )}
                {!moderation?.isBanned && blocked && (
                  <span
                    className="px-2 py-0.5 rounded-full bg-[#D90D0D] text-white text-[10px] font-black"
                    title={describeBlockAr(getStudentBlockKind(moderation))}
                  >
                    {describeBlockAr(getStudentBlockKind(moderation))}
                  </span>
                )}
                {!blocked && activeFix && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/45 text-amber-300 text-[10px] font-black">
                    تصحيح بيانات · {formatIdentityFixRemaining(activeFix)}
                  </span>
                )}
                {!blocked && !activeFix && warnCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-950/80 border border-amber-500/45 text-amber-300 text-[10px] font-black">
                    {warnCount} تحذير
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#E8D6D6]/75 font-bold">
                <span>أول دخول: {fmtDate(row.first_seen)}</span>
                <span>·</span>
                <span>آخر ظهور: {fmtDate(row.last_seen)}</span>
              </div>
              {identityHistory.length > 0 && (
                <p className="text-[11px] font-black text-amber-300">
                  غيّر اسمه من «{identityHistory[0].old_name}» إلى «{identityHistory[0].new_name}» — {fmtDate(identityHistory[0].created_at)}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة الطالب"
              className="p-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/30 text-[#FF4B4B] hover:text-white cursor-pointer shrink-0"
            >
              <IconClose className="size-4" />
            </button>
          </div>

          {/* Modal Sub-Tabs */}
          <div className="flex items-center gap-1.5 bg-[#0D0102]/65 p-1 rounded-xl border border-[#FF4B4B]/20">
            {(
              [
                { id: 'overview', label: 'نظرة عامة' },
                { id: 'identity', label: 'تعديلات البيانات' },
                { id: 'history', label: 'المحاولات والخطوات' },
                { id: 'mistakes', label: 'الأخطاء المتكررة' },
                { id: 'friends', label: 'الأصدقاء' },
                { id: 'devices', label: 'معلومات الجهاز' },
                { id: 'telemetry', label: 'الجهاز والشبكة' },
              ] as { id: StudentModalTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-black cursor-pointer transition-colors ${
                  tab === t.id
                    ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                    : 'text-[#E8D6D6]/85 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto custom-scrollbar space-y-4 flex-1">
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-center">
                  <div className="text-xl font-black text-white tabular-nums">{row.visits}</div>
                  <div className="text-[11px] text-[#E8D6D6]/75">مرات الدخول</div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-center">
                  <div className="text-xl font-black text-[#FF4B4B] tabular-nums">
                    {pct(effAvg)}
                  </div>
                  <div className="text-[11px] text-[#E8D6D6]/75">متوسط ({effExams} امتحان)</div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-center">
                  <div className="text-xl font-black text-emerald-400 tabular-nums">
                    {stats?.overallAccuracyPct ?? 0}%
                  </div>
                  <div className="text-[11px] text-[#E8D6D6]/75">
                    ✓ {stats?.totalCorrect ?? 0} / ✕ {stats?.totalWrong ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-center">
                  <div className="text-xl font-black text-white tabular-nums">
                    {stats ? formatDurationAr(stats.totalDurationSeconds) : '—'}
                  </div>
                  <div className="text-[11px] text-[#E8D6D6]/75">إجمالي وقت الحل</div>
                </div>
              </div>

              {challenge && challenge.matches > 0 && (
                <div className="p-3.5 rounded-xl bg-[#0D0102]/70 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-black text-amber-300">إحصائيات التحديات المباشرة</span>
                  <div className="flex flex-wrap gap-3 font-bold text-white tabular-nums">
                    <span>مباريات: {challenge.matches}</span>
                    <span>فوز: {challenge.wins}</span>
                    <span>نسبة الفوز: {challenge.winRate}%</span>
                    <span>سلسلة: {challenge.currentStreak}</span>
                  </div>
                </div>
              )}

              {stats && stats.subjects.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs sm:text-sm font-black text-white">
                    أداء المواد ({stats.subjects.length})
                  </h3>
                  <div className="space-y-2">
                    {stats.subjects.map((sub) => (
                      <div
                        key={sub.subjectKey}
                        className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs sm:text-sm font-black text-white">
                            {sub.subjectTitle}
                          </div>
                          <div className="text-[11px] text-[#E8D6D6]/70">
                            {sub.gradeTitle} · {sub.examsCount} امتحان ·{' '}
                            {formatDurationAr(sub.durationSeconds)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-black tabular-nums">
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

              {(moderation?.isBanned || warnCount > 0) && (
                <div className="space-y-2 p-3.5 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/35">
                  <h3 className="text-xs sm:text-sm font-black text-white">سجل التحذيرات والحظر</h3>
                  {moderation?.isBanned && (
                    <div className="p-3 rounded-xl bg-[#D90D0D]/20 border border-[#FF4B4B]/50 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black text-white">
                          الطالب محظور حالياً من الموقع
                        </span>
                        {moderation.bannedAt && (
                          <span className="text-[10px] text-[#E8D6D6]/75">
                            {fmtDate(moderation.bannedAt)}
                          </span>
                        )}
                      </div>
                      {moderation.banReason && (
                        <p className="text-xs text-[#F4F0F0] font-bold">
                          السبب: {moderation.banReason}
                        </p>
                      )}
                    </div>
                  )}
                  {(moderation?.warnings || []).map((w) => (
                    <div
                      key={w.id}
                      className="p-2.5 rounded-xl bg-[#2A0306]/50 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-bold text-amber-200">{w.reason}</div>
                        <div className="text-[10px] text-[#E8D6D6]/60">{fmtDate(w.createdAt)}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 ${
                          w.acknowledgedAt
                            ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300'
                            : 'bg-amber-950/60 border border-amber-500/35 text-amber-300'
                        }`}
                      >
                        {w.acknowledgedAt ? 'قرأه الطالب' : 'بانتظار القراءة'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'identity' && (
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-black text-white">سجل تعديلات بيانات الطالب</h3>
                <p className="text-[10px] text-[#E8D6D6]/60 mt-1">التغييرات المسجلة للاسم واللجنة، الأحدث أولاً.</p>
              </div>
              {identityHistoryLoading ? (
                <p className="text-xs text-[#E8D6D6]/70 py-5 text-center">جاري تحميل السجل...</p>
              ) : identityHistoryError ? (
                <p role="status" className="text-xs text-amber-200 py-4 text-center">{identityHistoryError}</p>
              ) : identityHistory.length === 0 ? (
                <p className="text-xs text-[#E8D6D6]/65 py-5 text-center bg-[#0D0102]/55 rounded-xl border border-[#FF4B4B]/15">
                  لا توجد تعديلات بيانات مسجلة لهذا الطالب.
                </p>
              ) : (
                <div className="space-y-2">
                  {identityHistory.map((change) => (
                    <article key={change.id} className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 space-y-1">
                      <div className="text-[10px] text-[#E8D6D6]/70">{fmtDate(change.created_at)}</div>
                      <div className="text-xs font-black text-white">
                        غيّر اسمه من «{change.old_name}» · لجنة #{change.old_committee} إلى «{change.new_name}» · لجنة #{change.new_committee}
                      </div>
                    </article>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-[#E8D6D6]/50">السجل يوضح التغيير ووقته، لكنه لا يثبت هوية الشخص الذي أجراه.</p>
            </section>
          )}

          {tab === 'history' && (
            <>
              <div className="space-y-2">
                <h3 className="text-xs sm:text-sm font-black text-white">سجل المحاولات التفصيلي</h3>
                {!profile || profile.attempts.length === 0 ? (
                  <p className="text-xs text-[#E8D6D6]/65 py-4 text-center bg-[#0D0102]/55 rounded-xl border border-[#FF4B4B]/15">
                    لا توجد محاولات مفصّلة مزامَنة لهذا الطالب حتى الآن.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1">
                    {profile.attempts.slice(0, 20).map((att) => (
                      <div
                        key={att.id}
                        className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-black text-white">
                            {att.subjectTitle}{' '}
                            <span className="text-[10px] text-[#FF4B4B]">
                              ({att.mode ? MODE_LABELS[att.mode] || att.mode : 'امتحان'})
                            </span>
                          </div>
                          <div className="text-[10px] text-[#E8D6D6]/70">
                            {fmtDate(att.createdAt)} · {formatDurationAr(att.durationSeconds)} · ✓
                            {att.correctCount} / ✕{att.wrongCount}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-black tabular-nums ${
                            att.isPassed
                              ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300'
                              : 'bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FF4B4B]'
                          }`}
                        >
                          {Math.round(att.percentage)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {accessKey && (
                <StudentActivityTrail
                  accessKey={accessKey}
                  name={row.name}
                  committee={row.committee}
                />
              )}
            </>
          )}

          {tab === 'mistakes' && (() => {
            const adaptive = profile?.adaptiveMistakes;
            const allItems = Object.values(adaptive?.items || {}).sort((a, b) => {
              if (a.mastered !== b.mastered) return a.mastered ? 1 : -1;
              return b.wrongCount - a.wrongCount;
            });
            const activeCount = getActiveMistakes(adaptive).length;
            const masteredCount = getMasteredMistakesCount(adaptive);

            return (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5 text-center">
                  <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25">
                    <div className="text-xl font-black text-[#FF4B4B] tabular-nums">{activeCount}</div>
                    <div className="text-[11px] text-[#E8D6D6]/75 font-bold">أسئلة باقية عليه</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-emerald-500/25">
                    <div className="text-xl font-black text-emerald-400 tabular-nums">{masteredCount}</div>
                    <div className="text-[11px] text-[#E8D6D6]/75 font-bold">قفلها (صح مرتين ورا بعض)</div>
                  </div>
                </div>

                {allItems.length === 0 ? (
                  <div className="p-5 rounded-xl bg-[#0D0102]/55 border border-[#FF4B4B]/15 text-center text-xs text-[#E8D6D6]/70">
                    لم تُسجل أخطاء متكررة لهذا الطالب بعد.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto custom-scrollbar pr-0.5">
                    {allItems.map((m) => (
                      <div
                        key={m.questionId}
                        className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-black">
                          <span className="text-[#E8D6D6]/80">
                            {m.subjectTitle || (m.subject ? String(m.subject) : `الصف ${m.grade}`)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-[#2A0306] text-[#FF8D8D]">
                              غلط {m.wrongCount}×
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full ${
                                m.mastered
                                  ? 'bg-emerald-950/70 text-emerald-300'
                                  : 'bg-amber-950/70 text-amber-300'
                              }`}
                            >
                              {m.mastered ? 'مقفول ✓' : `صح ${m.consecutiveCorrect}/2`}
                            </span>
                          </div>
                        </div>
                        <p className="text-xs font-bold text-white leading-relaxed">{m.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {tab === 'friends' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-center">
                  <div className="text-xl font-black text-white tabular-nums">{friendsData?.friends.length ?? 0}</div>
                  <div className="text-[11px] text-[#E8D6D6]/75">أصدقاء</div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-center">
                  <div className="text-xl font-black text-[#FF4B4B] tabular-nums">{friendsData?.incoming.length ?? 0}</div>
                  <div className="text-[11px] text-[#E8D6D6]/75">طلبات واردة</div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-center">
                  <div className="text-xl font-black text-[#FFD6D6] tabular-nums">{friendsData?.outgoing.length ?? 0}</div>
                  <div className="text-[11px] text-[#E8D6D6]/75">طلبات مبعوتة</div>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 text-center">
                  <div className="text-xl font-black text-[#E8D6D6] tabular-nums">
                    {(friendsData?.blocked.length ?? 0) + (friendsData?.blockedBy.length ?? 0)}
                  </div>
                  <div className="text-[11px] text-[#E8D6D6]/75">حظر</div>
                </div>
              </div>

              <div className="px-3 py-2 rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/20 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#E8D6D6]/70">معرف الصديق (Friend ID)</span>
                <span className="text-xs font-black text-white font-mono">{friendsData?.user?.friendId || '—'}</span>
              </div>

              {friendsBusy && <p className="text-xs font-bold text-[#E8D6D6]/70 p-2">بيحمّل الأصدقاء…</p>}
              {friendsError && (
                <p className="text-xs font-black text-[#FFB3B3] bg-[#2A0306] border border-[#FF4B4B]/40 rounded-xl p-2.5">
                  {friendsError}
                </p>
              )}

              {!friendsBusy && !friendsError && (
                <>
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-black text-[#E8D6D6]/70">أصدقاء ({friendsData?.friends.length ?? 0})</p>
                    {(friendsData?.friends.length ?? 0) === 0 && (
                      <p className="text-[11px] font-bold text-[#E8D6D6]/50">مفيش أصدقاء لسه.</p>
                    )}
                    {friendsData?.friends.map((f) => (
                      <div key={f.profileKey} className="flex items-center justify-between gap-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 px-3 py-2">
                        <span className="min-w-0">
                          <span className="block text-xs font-black text-white truncate">
                            {f.name} {f.favorite && <span className="text-[10px]">⭐</span>}
                          </span>
                          <span className="block text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{f.friendId}</span>
                        </span>
                        <span className="text-[10px] font-bold text-[#E8D6D6]/45 shrink-0">
                          {f.sinceMs ? fmtDate(new Date(f.sinceMs).toISOString()) : ''}
                        </span>
                      </div>
                    ))}
                  </div>

                  {(friendsData?.incoming.length ?? 0) > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-black text-[#E8D6D6]/70">طلبات واردة (مستنية رد الطالب)</p>
                      {friendsData?.incoming.map((r) => (
                        <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#2A0306]/70 border border-[#FF4B4B]/30 px-3 py-2">
                          <span className="min-w-0">
                            <span className="block text-xs font-black text-white truncate">{r.name}</span>
                            <span className="block text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{r.friendId}</span>
                          </span>
                          <span className="text-[10px] font-black text-[#FFB3B3] shrink-0">⏳ معلّق</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {(friendsData?.outgoing.length ?? 0) > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-black text-[#E8D6D6]/70">طلبات مبعوتة (مستنية رد الطرف التاني)</p>
                      {friendsData?.outgoing.map((r) => (
                        <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 px-3 py-2">
                          <span className="min-w-0">
                            <span className="block text-xs font-black text-white truncate">{r.name}</span>
                            <span className="block text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{r.friendId}</span>
                          </span>
                          <span className="text-[10px] font-black text-[#E8D6D6]/60 shrink-0">⏳ معلّق</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {((friendsData?.blocked.length ?? 0) + (friendsData?.blockedBy.length ?? 0)) > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-black text-[#E8D6D6]/70">حظر</p>
                      {friendsData?.blocked.map((b) => (
                        <div key={'b' + b.profileKey} className="flex items-center justify-between gap-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 px-3 py-2">
                          <span className="min-w-0">
                            <span className="block text-xs font-black text-white truncate">{b.name}</span>
                            <span className="block text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{b.friendId}</span>
                          </span>
                          <span className="text-[10px] font-black text-[#FFB3B3] shrink-0">حظره</span>
                        </div>
                      ))}
                      {friendsData?.blockedBy.map((b) => (
                        <div key={'bb' + b.profileKey} className="flex items-center justify-between gap-2 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 px-3 py-2">
                          <span className="min-w-0">
                            <span className="block text-xs font-black text-white truncate">{b.name}</span>
                            <span className="block text-[10px] font-bold text-[#E8D6D6]/55 font-mono">{b.friendId}</span>
                          </span>
                          <span className="text-[10px] font-black text-[#FFB3B3] shrink-0">حاظره</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'devices' && (
            <div className="space-y-3 text-xs">
              {deviceFlags && (
                <div className="flex flex-wrap gap-2">
                  {[
                    ['متصفح جديد', deviceFlags.newBrowser],
                    ['جلسات متزامنة', deviceFlags.concurrentSessions],
                    ['نفس الامتحان من جلستين', deviceFlags.sameExamTwoSessions],
                    ['تغيير الجلسة وسط الامتحان', deviceFlags.sessionChangedMidExam],
                  ].map(([label, on]) => (
                    <span
                      key={String(label)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black border ${
                        on
                          ? 'bg-[#2A0306] border-[#FF4B4B]/60 text-[#FFB4B4]'
                          : 'bg-[#0D0102]/60 border-[#FF4B4B]/15 text-[#E8D6D6]/45'
                      }`}
                    >
                      {on ? '⚠ ' : ''}
                      {label}
                    </span>
                  ))}
                </div>
              )}

              {devicesBusy && (
                <p className="text-xs font-bold text-[#E8D6D6]/70 p-2">بيحمّل بيانات الأجهزة…</p>
              )}

              {!deviceRows && !devicesBusy && (
                <p className="text-xs font-bold text-[#E8D6D6]/70 p-3 rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/20">
                  افتح التاب تاني لو البيانات مظهرتش — القراءة محتاجة مفتاح لوحة الإدارة.
                </p>
              )}

              {deviceRows && deviceRows.length === 0 && !devicesBusy && (
                <p className="text-xs font-bold text-[#E8D6D6]/70 p-3 rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/20">
                  مفيش أجهزة مسجلة للطالب ده لحد الآن — هتتسجل تلقائيًا من أول فتحة جاية.
                </p>
              )}

              {(deviceRows || []).map((d) => {
                const exact = Boolean(d.modelExact);
                const candidates = Array.isArray(d.modelCandidates) ? d.modelCandidates : [];
                const methodLabel =
                  d.detectionMethod === 'ua-ch'
                    ? 'من المتصفح (Client Hints) — دقيق'
                    : d.detectionMethod === 'ua'
                      ? 'من المتصفح (User-Agent) — دقيق'
                      : d.detectionMethod === 'estimated'
                        ? 'تقديري من أبعاد الشاشة'
                        : 'غير معروف';
                return (
                  <div
                    key={d.browserId}
                    className="p-3.5 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/20 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="min-w-0">
                        <p className="font-black text-white text-sm">
                          {d.manufacturer || 'جهاز'} · {d.os}
                          {d.osVersion && !d.os.includes(d.osVersion) ? ` ${d.osVersion}` : ''}
                        </p>
                        <p className="text-[11px] font-bold text-[#E8D6D6]/65 mt-0.5">
                          {d.browser}
                          {d.browserVersion ? ` ${d.browserVersion}` : ''}
                          {d.deviceType ? ` · ${d.deviceType}` : ''}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                          exact
                            ? 'bg-emerald-950/60 border-emerald-400/60 text-emerald-300'
                            : 'bg-amber-950/50 border-amber-400/60 text-amber-200'
                        }`}
                      >
                        {exact ? 'موديل مؤكد' : candidates.length ? 'موديل تقديري' : 'موديل غير معروف'}
                      </span>
                    </div>

                    <div className="rounded-lg bg-[#2A0306]/40 border border-[#FF4B4B]/15 p-2.5 space-y-1">
                      <p className="text-[11px] font-bold text-[#E8D6D6]/70">الموديل</p>
                      {exact ? (
                        <p className="font-black text-white">{d.modelExact}</p>
                      ) : candidates.length ? (
                        <p className="font-black text-amber-200">
                          الموديلات المحتملة: {candidates.join(' / ')}
                        </p>
                      ) : (
                        <p className="font-bold text-[#E8D6D6]/60">المتصفح مش بيوفر الموديل</p>
                      )}
                      <p className="text-[10px] font-bold text-[#E8D6D6]/55">طريقة التحديد: {methodLabel}</p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                      <div>
                        <span className="text-[#E8D6D6]/55 block">الشاشة</span>
                        <span className="font-bold text-white" dir="ltr">
                          {d.screenW || '—'}×{d.screenH || '—'} @{d.dpr ?? '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#E8D6D6]/55 block">عدد الجلسات</span>
                        <span className="font-bold text-white tabular-nums">{d.sessionCount}</span>
                      </div>
                      <div>
                        <span className="text-[#E8D6D6]/55 block">امتحانات من المتصفح ده</span>
                        <span className="font-bold text-white tabular-nums">{d.examCount}</span>
                      </div>
                      <div>
                        <span className="text-[#E8D6D6]/55 block">أول زيارة</span>
                        <span className="font-bold text-white">
                          {d.firstSeen ? new Date(d.firstSeen).toLocaleString('ar-EG') : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#E8D6D6]/55 block">آخر نشاط</span>
                        <span className="font-bold text-white">
                          {d.lastSeen ? new Date(d.lastSeen).toLocaleString('ar-EG') : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#E8D6D6]/55 block">IP (أول / آخر)</span>
                        <span className="font-bold text-white" dir="ltr">
                          {d.ipFirst || '—'} / {d.ipLast || '—'}
                        </span>
                      </div>
                    </div>

                    <p className="text-[10px] font-mono text-[#E8D6D6]/45 break-all" dir="ltr">
                      {d.browserId}
                    </p>
                  </div>
                );
              })}

              {deviceRows && deviceRows.length > 1 && (
                <p className="text-[11px] font-bold text-[#E8D6D6]/60">
                  سجل الأجهزة السابقة: {deviceRows.length - 1} متصفح/جهاز قبل الحالي.
                </p>
              )}
            </div>
          )}

          {tab === 'telemetry' && (
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#0D0102]/70 border border-[#FF4B4B]/25 flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-white">عنوان IP الحالي</span>
                {profile?.telemetry?.ip ? (
                  <span
                    className="px-2.5 py-1 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/35 font-mono text-[#FF4B4B] font-bold"
                    dir="ltr"
                  >
                    {profile.telemetry.ip}
                  </span>
                ) : (
                  <span className="text-[11px] text-[#E8D6D6]/75">
                    سيُسجَّل تلقائياً عند أول دخول جديد
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                <div className="p-3 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15">
                  <span className="text-[#E8D6D6]/60 block mb-0.5">الجهاز المسجل</span>
                  <span className="font-bold text-white">
                    {profile?.deviceLabel || profile?.telemetry?.deviceLabel || 'مسجل قبل التحديث'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15">
                  <span className="text-[#E8D6D6]/60 block mb-0.5">الموقع التقريبي</span>
                  <span className="font-bold text-white">
                    {[
                      profile?.telemetry?.city,
                      profile?.telemetry?.region,
                      profile?.telemetry?.country,
                    ]
                      .filter(Boolean)
                      .join('، ') || 'بانتظار دخول جديد'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15">
                  <span className="text-[#E8D6D6]/60 block mb-0.5">النظام والمتصفح</span>
                  <span className="font-bold text-white">
                    {profile?.telemetry?.os || '—'} · {profile?.telemetry?.browser || '—'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15">
                  <span className="text-[#E8D6D6]/60 block mb-0.5">الشاشة والشبكة</span>
                  <span className="font-bold text-white">
                    {profile?.telemetry?.screen || '—'}
                    {profile?.telemetry?.networkType ? ` · ${profile.telemetry.networkType}` : ''}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15">
                  <span className="text-[#E8D6D6]/60 block mb-0.5">اللغة والتوقيت</span>
                  <span className="font-bold text-white">
                    {profile?.telemetry?.language || '—'} · {profile?.telemetry?.timezone || '—'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15">
                  <span className="text-[#E8D6D6]/60 block mb-0.5">مصدر الدخول</span>
                  <span className="font-bold text-white">
                    {profile?.telemetry?.referrer || '—'}
                  </span>
                </div>
              </div>

              {profile?.ipHistory && profile.ipHistory.length > 1 && (
                <div className="p-3 rounded-xl bg-[#0D0102]/65 border border-[#FF4B4B]/15 space-y-2">
                  <span className="text-[11px] font-bold text-[#E8D6D6]/75 block">
                    عناوين IP سابقة
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.ipHistory.map((ip) => (
                      <span
                        key={ip}
                        className="px-2 py-0.5 rounded bg-[#2A0306] border border-[#FF4B4B]/20 font-mono text-[11px] text-white"
                        dir="ltr"
                      >
                        {ip}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="p-4 sm:px-5 border-t border-[#FF4B4B]/20 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onWarn(student)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-950/70 border border-amber-500/45 text-amber-200 hover:bg-amber-900/70 text-xs font-black cursor-pointer"
            >
              <IconWarning className="size-3.5" />
              تحذير
            </button>
            {activeFix && onLiftIdentityBlock && (
              <button
                type="button"
                onClick={() => onLiftIdentityBlock(student)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 hover:bg-emerald-900/80 text-xs font-black cursor-pointer"
              >
                <IconUnlock className="size-3.5" />
                {isTwoDayExpired ? 'رفع حظر اليومين' : 'إلغاء مهلة اليومين'}
              </button>
            )}
            {isDirectBan ? (
              <button
                type="button"
                onClick={() => onUnban(student)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-950/75 border border-emerald-500/50 text-emerald-300 text-xs font-black cursor-pointer"
              >
                <IconUnlock className="size-3.5" />
                فك الحظر
              </button>
            ) : !blocked ? (
              <button
                type="button"
                onClick={() => onBan(student)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-xs font-black cursor-pointer"
              >
                <IconBan className="size-3.5" />
                حظر
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onDelete(student)}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer disabled:opacity-50"
            >
              <IconTrash className="size-3.5" />
              {deleting ? 'جاري الحذف...' : 'حذف'}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="touch-press main-cta-btn px-5 py-2 text-xs font-black"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};

export default RegistrationsStudentModal;
