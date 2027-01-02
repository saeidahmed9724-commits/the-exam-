import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChallengeDifficulty,
  ChallengeHistoryEntry,
  ChallengeInvitation,
  ChallengeLeaderboardRow,
  ChallengeRoom,
  ExamAttemptRecord,
  Grade,
  Question,
  SiteSettings,
  Subject,
} from '../types';
import { StudentIdentity, isGuestIdentity } from '../services/registrationService';
import {
  searchStudentsByName,
  isRealCommittee,
  type StudentSearchHit,
} from '../services/studentSearchService';
import { shareResultImage } from '../utils/shareResultImage';
import { friendsApi } from '../services/friendsApi';
import { loadSeat, sweepDeadRooms } from '../services/roomApi';
import type { FriendCardRow, FriendRequestRow } from '../services/friendsApi';

/** What the lobby needs to draw a friend row; filled from the server list. */
type FriendEntry = { name: string; committee: string; profileKey: string; addedAt: number };
type FriendRequest = { id: string; fromName: string; fromCommittee: string; fromProfileKey: string; createdAt: string };
import { CopyCheckButton, StreakIgnitionFlame } from './MotionPrimitives';
import { validateCommittee, validateName } from '../services/studentValidation';
import { buildProfileKey, formatDurationAr, profileKeyOf, recordExamAttemptToProfile } from '../services/profileService';
import { getSubjectsForGrade } from '../services/siteSettings';
import {
  CHALLENGE_JOIN_ERRORS,
  buildUserDisplayOptions,
  challengePlayerId,
  clearActiveChallengeSession,
  fetchChallengeRoom,
  normalizeRoomCode,
  roomAction,
  probeServerConnection,
  type ChallengeJoinErrorCode,
  computeChallengeStandings,
  computeMyChallengeMetrics,
  createChallengeRoom,
  fetchJoinRequests,
  fetchJoinStatus,
  dismissChallengeInvitation,
  fetchChallengeLeaderboard,
  fetchMyChallengeInvitations,
  getSyncedNowMs,
  gradeAndSubmitChallengeAttempt,
  joinChallengeRoom,
  kickChallengeParticipant,
  leaveChallengeRoom,
  loadActiveChallengeSession,
  loadLocalChallengeHistory,
  recordChallengeResultForPlayer,
  saveActiveChallengeSession,
  sendChallengeInvitation,
  startChallengeCountdown,
  subscribeToChallengeRoom,
  syncServerClockOffset,
  setParticipantReady,
  toggleParticipantReady,
  triggerChallengeRematch,
  updateParticipantProgress,
  getChallengeQuestionClock,
  publishParticipantAnswers,
  getPlayerPaper,
  pickChallengeQuestions,
} from '../services/challengeService';
import ConfettiBurst from './ConfettiBurst';
import Glossy3DObject from './Glossy3DObject';

interface ChallengeHubProps {
  identity: StudentIdentity;
  allQuestions: Record<Grade, Question[]>;
  siteSettings: SiteSettings;
  initialJoinCode?: string | null;
  onExit: () => void;
  onProfileAttemptAdded?: () => void;
}

const GRADE_LABELS: Record<Grade, string> = {
  '1': 'الصف الأول',
  '2': 'الصف الثاني 25/26',
  '3': 'الصف الثالث',
};

/** Who can walk into the room, in the room's own words. */
const PRIVACY_BADGE: Record<string, string> = {
  open: '🔓 غرفة مفتوحة لأي حد معاه الكود',
  friends: '👥 غرفة للأصدقاء بس',
  approval: '✋ الدخول بموافقة صاحب الغرفة',
  invite: '🔒 غرفة بالدعوات بس',
};

const DIFF_LABELS: Record<ChallengeDifficulty, string> = {
  easy: 'سهل',
  medium: 'متوازن',
  hard: 'صعب',
};

function formatClockMMSS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const ChallengeHub: React.FC<ChallengeHubProps> = ({
  identity,
  allQuestions,
  siteSettings,
  initialJoinCode,
  onExit,
  onProfileAttemptAdded,
}) => {
  const myKey = useMemo(
    () => profileKeyOf(identity),
    [identity.name, identity.committee]
  );

  /** Guests have no real committee number (1..26), so nothing is shown for them. */
  const commLabel = (committee: string) =>
    isRealCommittee(committee) ? `#${committee}` : '';
  const iAmGuest = isGuestIdentity(identity);

  // Hub state
  const [hubTab, setHubTab] = useState<'arena' | 'stats'>('arena');
  const [joinCodeInput, setJoinCodeInput] = useState(initialJoinCode || '');
  const [room, setRoom] = useState<ChallengeRoom | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoToast, setInfoToast] = useState<string | null>(null);
  /** A join failure with a code, so each case gets its own message + button. */
  /** Waiting for the host of an approval-only room to let this player in. */
  const [pendingJoin, setPendingJoin] = useState<{ code: string; requestId?: string } | null>(null);
  /** Join requests waiting for this host's answer. */
  const [joinRequests, setJoinRequests] = useState<
    { id: string; roomCode: string; fromName: string; fromFriendId?: string }[]
  >([]);
  const [joinError, setJoinError] = useState<{
    code: ChallengeJoinErrorCode;
    detail?: string;
  } | null>(null);
  /** A room he is still inside from an earlier visit (app closed mid-lobby). */
  const [resumeRoom, setResumeRoom] = useState<ChallengeRoom | null>(null);
  const [connectionLost, setConnectionLost] = useState(false);
  /** A confirmed room switch: the player is seated somewhere else. */
  const [otherRoom, setOtherRoom] = useState<{
    code: string;
    subjectTitle: string;
    status: string;
    targetCode: string;
  } | null>(null);
  /** Room preview shown before a join is confirmed. */
  const [joinPreview, setJoinPreview] = useState<ChallengeRoom | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitePicked, setInvitePicked] = useState<string[]>([]);
  const [inviteBusy, setInviteBusy] = useState(false);
  const connectionWasLostRef = useRef(false);
  const [busy, setBusy] = useState(false);

  // Create room form state
  const availableGradesForBank = useMemo(() => {
    const grades: Grade[] = ['2', '1', '3'];
    return grades.filter((g) => (allQuestions[g]?.length || 0) >= 2);
  }, [allQuestions]);

  const [createGrade, setCreateGrade] = useState<Grade>(
    () => availableGradesForBank[0] || '2'
  );
  const createSubjectsList = useMemo(
    () => getSubjectsForGrade(siteSettings, createGrade).filter((s) => s.enabled),
    [siteSettings, createGrade]
  );
  const [createSubject, setCreateSubject] = useState<Subject | 'ALL'>('ALL');
  const [createLessonFilter, setCreateLessonFilter] = useState<'ALL' | 'IMPORTANT'>('ALL');
  const [createDifficulty, setCreateDifficulty] = useState<ChallengeDifficulty>('medium');
  const [createCount, setCreateCount] = useState<number>(10);
  // How many questions this grade + subject can actually serve: the ceiling for
  // the question count the host types. Same filters the room uses to build the pool.
  const challengePoolSize = useMemo(() => {
    try {
      return pickChallengeQuestions({
        allQuestions,
        grade: createGrade,
        subjectId: createSubject,
        lessonFilter: createLessonFilter,
        difficulty: createDifficulty,
        count: 100000,
      }).length;
    } catch {
      return 0;
    }
  }, [allQuestions, createGrade, createSubject, createLessonFilter, createDifficulty]);
  const challengeCountMax = Math.max(2, challengePoolSize || 30);
  const [createDurationMin, setCreateDurationMin] = useState<number>(5);

  // Invite form inside Lobby
  const [inviteName, setInviteName] = useState('');
  const [inviteComm, setInviteComm] = useState('');
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [onlineKeys, setOnlineKeys] = useState<string[]>([]);
  const [friendName, setFriendName] = useState('');
  const [friendComm, setFriendComm] = useState('');
  const [searchResults, setSearchResults] = useState<StudentSearchHit[] | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [showCommitteeFallback, setShowCommitteeFallback] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);

  // Invitations inbox & History & Leaderboard
  const [invitations, setInvitations] = useState<ChallengeInvitation[]>([]);
  const [history, setHistory] = useState<ChallengeHistoryEntry[]>(() =>
    loadLocalChallengeHistory(myKey)
  );
  const [leaderboard, setLeaderboard] = useState<ChallengeLeaderboardRow[]>([]);

  // Active Match UI state
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentQIdx, setCurrentQIdx] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => getSyncedNowMs());
  const [showReview, setShowReview] = useState(false);

  const subRef = useRef<{ notifyPeers: (ev?: string, p?: any) => void; unsubscribe: () => void } | null>(
    null
  );
  const autoSubmittedRoundRef = useRef<string | null>(null);
  const recordedRoundRef = useRef<string | null>(null);

  const showToast = (msg: string) => {
    setInfoToast(msg);
    setTimeout(() => setInfoToast((prev) => (prev === msg ? null : prev)), 3000);
  };

  // Initial sync: server clock, invites, leaderboard, and active match recovery on refresh
  useEffect(() => {
    void syncServerClockOffset();
    void fetchMyChallengeInvitations(myKey).then(setInvitations);
    void fetchChallengeLeaderboard().then(setLeaderboard);

    if (initialJoinCode && /^\d{6}$/.test(initialJoinCode.trim())) {
      void handleJoinByCode(initialJoinCode.trim());
      return;
    }

    // Forgotten room: he closed the app inside a room. A match in progress
    // takes him straight back; a lobby shows a «عندك غرفة شغالة — ارجع» banner
    // instead of dropping him at the start.
    const savedSession = loadActiveChallengeSession();
    if (savedSession && savedSession.profileKey === myKey) {
      setAnswers(savedSession.answers || {});
      void fetchChallengeRoom(savedSession.code).then((found) => {
        if (!found || found.status === 'CLOSED' || found.status === 'FINISHED') {
          clearActiveChallengeSession();
          setResumeRoom(null);
          return;
        }
        if (!found.participants.some((p) => p.profileKey === myKey)) {
          clearActiveChallengeSession();
          setResumeRoom(null);
          return;
        }
        if (found.status === 'PLAYING' || found.status === 'COUNTDOWN') {
          void handleJoinByCode(found.code);
          return;
        }
        setResumeRoom(found);
      });
    }
  }, []);

  // Invites are refreshed in the hub and inside a room alike: an invite that
  // arrives while you are sitting in another room has to show up there.
  useEffect(() => {
    const load = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void fetchMyChallengeInvitations(myKey).then(setInvitations);
    };
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [room?.code, myKey]);

  // The asker waits here: approved -> walk in, refused -> say so.
  useEffect(() => {
    if (!pendingJoin) return;
    let active = true;
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const status = await fetchJoinStatus(pendingJoin.code, myKey);
        if (!active) return;
        if (status === 'approved') {
          setPendingJoin(null);
          void handleJoinByCode(pendingJoin.code, true);
        } else if (status === 'refused') {
          setPendingJoin(null);
          setJoinError({ code: 'refused' });
        }
      } finally {
        busy = false;
      }
    };
    const t = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void check();
    }, 4000);
    void check();
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [pendingJoin?.code, myKey]);

  // The host sees who is knocking on an approval-only room.
  useEffect(() => {
    if (!room || room.hostKey !== myKey) {
      setJoinRequests([]);
      return;
    }
    let active = true;
    const load = async () => {
      const rows = await fetchJoinRequests(myKey);
      if (!active) return;
      setJoinRequests(
        rows
          .filter((r) => r.roomCode === room.code)
          .map((r) => ({
            id: r.id,
            roomCode: r.roomCode,
            fromName: r.fromName,
            fromFriendId: r.fromFriendId,
          }))
      );
    };
    void load();
    const t = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void load();
    }, 4000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [room?.code, room?.hostKey, myKey]);

  // A hidden tab has its timers throttled, so coming back to the screen asks the
  // room for a fresh snapshot at once instead of waiting for the next tick.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') subRef.current?.notifyPeers('visible');
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // The countdown is a clock, not an event: the moment its start time passes the
  // screen moves itself to the match, so a missed update can never freeze it on
  // «استعد! يبدأ التحدي الآن...».
  useEffect(() => {
    if (!room || room.status !== 'COUNTDOWN' || !room.startedAtMs) return;
    if (nowMs < room.startedAtMs) return;
    setRoom((prev) =>
      prev && prev.status === 'COUNTDOWN' ? { ...prev, status: 'PLAYING' } : prev
    );
  }, [nowMs, room?.status, room?.startedAtMs]);

  // Live ticker during COUNTDOWN / PLAYING
  useEffect(() => {
    if (!room || (room.status !== 'COUNTDOWN' && room.status !== 'PLAYING')) return;
    const t = setInterval(() => {
      setNowMs(getSyncedNowMs());
    }, 250);
    return () => clearInterval(t);
  }, [room?.status]);

  // Subscribe to Realtime updates whenever inside a room
  useEffect(() => {
    if (!room?.code) return;
    subRef.current?.unsubscribe();
    const roomCode = room.code;
    const sub = subscribeToChallengeRoom({
      code: room.code,
      myParticipant: {
        profileKey: myKey,
        name: identity.name,
        committee: identity.committee,
      },
      onConnectionState: ({ online }) => {
        if (!online) {
          connectionWasLostRef.current = true;
          setConnectionLost(true);
          return;
        }
        if (connectionWasLostRef.current) {
          connectionWasLostRef.current = false;
          setConnectionLost(false);
          showToast('رجعت أونلاين ✅ — كمّل من نفس السؤال');
          // Take the seat back and restore the paper at the current question.
          void joinChallengeRoom({ code: roomCode, identity }).then((res) => {
            if (res.room) setRoom(res.room);
          });
        }
      },
      onRoomUpdate: (nextRoom) => {
        setRoom((prev) => {
          // Reset local answers only if a fresh Rematch round started
          if (prev && nextRoom.round > prev.round) {
            setAnswers({});
            setCurrentQIdx(0);
            setShowReview(false);
            autoSubmittedRoundRef.current = null;
            saveActiveChallengeSession({
              code: nextRoom.code,
              round: nextRoom.round,
              profileKey: myKey,
              answers: {},
              updatedAt: getSyncedNowMs(),
            });
          }
          if (!prev || prev.code !== nextRoom.code) return nextRoom;
          // Ignore a snapshot that is older than what we already hold for
          // ourselves: a concurrent write from another player used to flip the
          // local player back to Waiting right after they tapped «مستعد».
          const prevMe = prev.participants.find((p) => p.profileKey === myKey);
          const nextMe = nextRoom.participants.find((p) => p.profileKey === myKey);
          if (
            prevMe &&
            nextMe &&
            nextRoom.status === 'LOBBY' &&
            prevMe.phase === 'READY' &&
            nextMe.phase !== 'READY'
          ) {
            void reassertMyReady(nextRoom.code);
            return {
              ...nextRoom,
              participants: nextRoom.participants.map((p) =>
                p.profileKey === myKey ? { ...p, phase: 'READY' } : p
              ),
            };
          }
          if (
            prevMe &&
            nextMe &&
            (nextMe.lastHeartbeatMs || 0) < (prevMe.lastHeartbeatMs || 0)
          ) {
            return {
              ...nextRoom,
              participants: nextRoom.participants.map((p) =>
                p.profileKey === myKey
                  ? { ...p, phase: prevMe.phase, lastHeartbeatMs: prevMe.lastHeartbeatMs }
                  : p
              ),
            };
          }
          return nextRoom;
        });
      },
    });
    subRef.current = sub;
    return () => {
      sub.unsubscribe();
      subRef.current = null;
    };
  }, [room?.code, myKey, identity.name, identity.committee]);

  // Dropped connection watch. The room poll falls back to the local copy when
  // the server is unreachable, so the network has to be probed on its own: the
  // banner goes up within a few seconds and the room is rejoined by itself.
  useEffect(() => {
    if (!room?.code) return;
    let cancelled = false;
    const roomCode = room.code;

    const markLost = () => {
      connectionWasLostRef.current = true;
      setConnectionLost(true);
    };
    const markBack = () => {
      if (!connectionWasLostRef.current) return;
      connectionWasLostRef.current = false;
      setConnectionLost(false);
      showToast('رجعت أونلاين ✅ — كمّل من نفس السؤال');
      void joinChallengeRoom({ code: roomCode, identity }).then((res) => {
        if (res.room) setRoom(res.room);
      });
    };
    const check = async () => {
      const online = await probeServerConnection();
      if (cancelled) return;
      if (online) markBack();
      else markLost();
    };

    const onOffline = () => markLost();
    const onOnline = () => void check();
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    const timer = window.setInterval(() => void check(), 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [room?.code, myKey, identity.name, identity.committee]);

  // A room that closed under us (everyone left) goes back to the hub with a
  // clear reason instead of a half-dead room screen.
  useEffect(() => {
    if (!room || room.status !== 'CLOSED') return;
    clearActiveChallengeSession();
    setRoom(null);
    setAnswers({});
    setResumeRoom(null);
    setJoinError({ code: 'closed' });
  }, [room?.status]);

  // Handle Kicked check
  useEffect(() => {
    if (!room) return;
    if (room.kickedKeys.includes(myKey)) {
      clearActiveChallengeSession();
      setRoom(null);
      setErrorMsg('تم استبعادك من الغرفة بواسطة الهوست.');
    }
  }, [room, myKey]);

  // Auto-submit when server-synced deadline expires
  useEffect(() => {
    if (!room || room.status !== 'PLAYING' || !room.endsAtMs) return;
    const myParticipant = room.participants.find((p) => p.profileKey === myKey);
    if (!myParticipant || myParticipant.phase !== 'PLAYING') return;

    const roundToken = `${room.code}:${room.round}`;
    // Read the synced clock fresh: a throttled/backgrounded tab can leave the
    // `nowMs` state behind, and the round then never auto-submits.
    if (getSyncedNowMs() >= room.endsAtMs && autoSubmittedRoundRef.current !== roundToken) {
      autoSubmittedRoundRef.current = roundToken;
      void handleSubmitMatch(true);
    }
  }, [nowMs, room, myKey]);

  // Record results into Challenge History, Leaderboard & Student Profile once room FINISHED
  useEffect(() => {
    if (!room || room.status !== 'FINISHED') return;
    const roundKey = `${room.code}_r${room.round}`;
    if (recordedRoundRef.current === roundKey) return;
    recordedRoundRef.current = roundKey;

    clearActiveChallengeSession();
    void recordChallengeResultForPlayer(room, myKey).then((nextHist) => {
      setHistory(nextHist);
      void fetchChallengeLeaderboard().then(setLeaderboard);
    });

    const me = room.participants.find((p) => p.profileKey === myKey);
    if (me && me.phase !== 'WITHDRAWN') {
      const totalQ = room.questionCount;
      const correctCount = me.score ?? 0;
      const maxScore = me.maxScore ?? totalQ;
      const wrongCount = Math.max(0, totalQ - correctCount);
      const pct = maxScore > 0 ? Math.round((correctCount / maxScore) * 100) : 0;
      const attempt: ExamAttemptRecord = {
        id: `chg_${room.code}_r${room.round}`,
        grade: room.grade,
        gradeTitle: room.gradeTitle,
        subject: room.subjectId === 'ALL' ? null : room.subjectId,
        subjectTitle: `تحدي: ${room.subjectTitle}`,
        mode: 'FULL',
        totalQuestions: totalQ,
        correctCount,
        wrongCount,
        totalScore: correctCount,
        maxScore,
        percentage: pct,
        isPassed: pct >= 50,
        durationSeconds: me.durationSeconds ?? room.durationSeconds,
        createdAt: new Date().toISOString(),
      };
      void recordExamAttemptToProfile(identity, attempt).then(() => {
        onProfileAttemptAdded?.();
      });
    }
  }, [room?.status, room?.code, room?.round, myKey]);

  // A room nobody is sitting in is closed by the server, not left hanging.
  useEffect(() => {
    void sweepDeadRooms();
    const t = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void sweepDeadRooms();
    }, 60000);
    return () => clearInterval(t);
  }, []);

  // Friends live on the server (so they follow the student between devices);
  // presence comes from the same Realtime socket.
  useEffect(() => {
    let active = true;
    const meFriend = { name: identity.name, committee: identity.committee, profileKey: myKey };
    const load = () => {
      void friendsApi.list(meFriend).then((res) => {
        if (!active || !res) return;
        setFriends(
          res.friends.map((f: FriendCardRow) => ({
            name: f.name,
            committee: f.committee,
            profileKey: f.profileKey,
            addedAt: f.lastSeenMs,
          }))
        );
        setFriendRequests(
          res.incoming.map((r: FriendRequestRow) => ({
            id: r.id,
            fromName: r.name,
            fromCommittee: r.committee,
            fromProfileKey: r.profileKey,
            createdAt: new Date(r.createdMs).toISOString(),
          }))
        );
        setOnlineKeys(
          res.friends.filter((f: FriendCardRow) => f.presence !== 'offline' && f.presence !== 'hidden').map((f: FriendCardRow) => f.profileKey)
        );
      });
    };
    load();
    // The challenge screen is the one that must stay light: a friends refresh
    // every half minute is enough here, and never while the tab is hidden.
    const t = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      load();
    }, 30000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [myKey]);

  // Presence now comes from the friends API: the room a player is sitting in is
  // part of their server row, so the list above is the only source.
  useEffect(() => {
    if (!identity?.name) return;
    const beat = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void friendsApi.presence({ name: identity.name, committee: identity.committee, profileKey: myKey }, room ? 'lobby' : 'online', room?.code || '');
    };
    beat();
    const t = setInterval(beat, 30000);
    return () => clearInterval(t);
  }, [myKey, identity?.name, room?.code]);

  const meIdent = { name: identity.name, committee: identity.committee, profileKey: myKey };

  const handleAddFriend = async () => {
    const targetKey = buildProfileKey(friendName, friendComm);
    const res = await friendsApi.request(meIdent, targetKey);
    const result = !res ? 'error' : res.ok ? res.status : res.error || 'error';
    if (result === 'sent') {
      setFriendName('');
      setFriendComm('');
      showToast('اتبعت طلب الصداقة — هيبقى صاحبك أول ما يوافق 📨');
    } else if (result === 'already_friends') {
      showToast('ده صاحبك خلاص ✅');
    } else if (result === 'already_asked') {
      showToast('انت بعتله طلب خلاص — مستني موافقته');
    } else if (result === 'self') {
      showToast('ده انت 😅');
    } else {
      showToast('مش عارف أبعت الطلب دلوقتي — جرّب تاني');
    }
  };

  const handleSearchFriends = async () => {
    const problem = validateName(friendName);
    if (problem) {
      showToast('اكتب اسم صاحبك بالكامل عشان أقدر أدور عليه');
      return;
    }
    setSearchBusy(true);
    try {
      const hits = await searchStudentsByName(friendName, { excludeProfileKey: myKey });
      setSearchResults(hits);
      if (hits.length === 0) {
        setShowCommitteeFallback(true);
        showToast('مفيش طالب بالاسم ده — جرّب الاسم بالكامل أو اكتب رقم لجنته');
      }
    } finally {
      setSearchBusy(false);
    }
  };

  const handleAddFoundStudent = async (hit: StudentSearchHit) => {
    const hitRes = await friendsApi.request(meIdent, buildProfileKey(hit.name, hit.committee));
    const result = !hitRes ? 'error' : hitRes.ok ? hitRes.status : hitRes.error || 'error';
    if (result === 'sent') {
      setSearchResults(null);
      setFriendName('');
      showToast(`اتبعت طلب صداقة لـ ${hit.name} — هيبقى صاحبك أول ما يوافق 📨`);
    } else if (result === 'already_friends') {
      showToast('ده صاحبك خلاص ✅');
    } else if (result === 'already_asked') {
      showToast('انت بعتله طلب خلاص — مستني موافقته');
    } else if (result === 'self') {
      showToast('ده انت 😅');
    } else {
      showToast('مش عارف أبعت الطلب دلوقتي — جرّب تاني');
    }
  };

  const handleAcceptFriend = async (req: FriendRequest) => {
    await friendsApi.respond(meIdent, req.id, true);
    setFriendRequests((prev) => prev.filter((r) => r.id !== req.id));
    const fresh = await friendsApi.list(meIdent);
    if (fresh) {
      setFriends(fresh.friends.map((f: FriendCardRow) => ({ name: f.name, committee: f.committee, profileKey: f.profileKey, addedAt: f.lastSeenMs })));
    }
    showToast(`${req.fromName} بقى صاحبك ✅`);
  };

  const handleDeclineFriend = async (req: FriendRequest) => {
    await friendsApi.respond(meIdent, req.id, false);
    setFriendRequests((prev) => prev.filter((r) => r.id !== req.id));
    showToast('اترفض الطلب');
  };

  const handleInviteFriend = async (friend: FriendEntry) => {
    setBusy(true);
    try {
      let activeRoom = room;
      if (!activeRoom) {
        // No room yet: open one with the settings picked on this screen, so a
        // friend can be invited straight from the challenge page.
        const gradeTitle =
          siteSettings.gradesSection.items.find((g) => g.grade === createGrade)?.title ||
          GRADE_LABELS[createGrade];
        const subjectTitle =
          createSubject === 'ALL'
            ? 'كل مواد الصف'
            : createSubjectsList.find((s) => s.id === createSubject)?.title || String(createSubject);
        const created = await createChallengeRoom({
          hostIdentity: identity,
          maxPlayers: 4,
          grade: createGrade,
          gradeTitle,
          subjectId: createSubject,
          subjectTitle,
          lessonFilter: createLessonFilter,
          difficulty: createDifficulty,
          questionCount: createCount,
          durationMinutes: createDurationMin,
          allQuestions,
        });
        if (created.error || !created.room) {
          setErrorMsg(created.error || 'مش قادر أفتح غرفة دلوقتي — جرّب تاني');
          return;
        }
        activeRoom = created.room;
        setAnswers({});
        setCurrentQIdx(0);
        setShowReview(false);
        setRoom(created.room);
      }
      await sendChallengeInvitation({
        targetName: friend.name,
        targetCommittee: friend.committee,
        fromName: identity.name,
        fromCommittee: identity.committee,
        roomCode: activeRoom.code,
        subjectTitle: activeRoom.subjectTitle,
        gradeTitle: activeRoom.gradeTitle,
      });
      // An invitation is also a friendship nudge: they get a request to accept.
      void friendsApi.request(meIdent, friend.profileKey);
      showToast(`غرفة ${activeRoom.code} اتفتحت واتبعتت دعوة لـ ${friend.name} 📨`);
    } finally {
      setBusy(false);
    }
  };

  // ---------- Handlers ----------
  const handleCreateRoom = async () => {
    setErrorMsg(null);
    if (resumeRoom) {
      const leaveIt = window.confirm(
        `عندك غرفة شغالة (${resumeRoom.code}) — لو عملت غرفة جديدة هتقفلها. تحب تكمل؟`
      );
      if (!leaveIt) return;
      await leaveChallengeRoom(resumeRoom.code, myKey);
      setResumeRoom(null);
    }
    setBusy(true);
    try {
      const gradeTitle =
        siteSettings.gradesSection.items.find((g) => g.grade === createGrade)?.title ||
        GRADE_LABELS[createGrade];
      const subjectTitle =
        createSubject === 'ALL'
          ? 'كل مواد الصف'
          : createSubjectsList.find((s) => s.id === createSubject)?.title || String(createSubject);

      const res = await createChallengeRoom({
        hostIdentity: identity,
        maxPlayers: 4,
        grade: createGrade,
        gradeTitle,
        subjectId: createSubject,
        subjectTitle,
        lessonFilter: createLessonFilter,
        difficulty: createDifficulty,
        questionCount: createCount,
        durationMinutes: createDurationMin,
        allQuestions,
      });

      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.room) {
        setAnswers({});
        setCurrentQIdx(0);
        setShowReview(false);
        setRoom(res.room);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (overrideCode?: string, forceJoin = false) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const target = overrideCode || joinCodeInput;
      const res = await joinChallengeRoom({
        code: target,
        identity,
        force: Boolean(forceJoin),
      });
      if (res.error && res.otherRoom) {
        setErrorMsg(null);
        setJoinError(null);
        setOtherRoom({ ...res.otherRoom, targetCode: normalizeRoomCode(target) });
      } else if (res.errorCode === 'pending_approval') {
        // The room asks the host first: hold the player here and watch for the answer.
        setErrorMsg(null);
        setJoinError(null);
        setPendingJoin({ code: normalizeRoomCode(target), requestId: res.requestId });
      } else if (res.error) {
        setErrorMsg(null);
        setPendingJoin(null);
        setJoinError({ code: res.errorCode ?? 'network', detail: res.error });
        // Inside a room the inline error panel is not on this screen, so the
        // reason is said out loud instead of leaving the tap looking ignored.
        if (room) {
          const known = CHALLENGE_JOIN_ERRORS[res.errorCode ?? 'network'];
          showToast(known ? `${known.title} — ${known.body}` : res.error);
        }
      } else if (res.room) {
        setOtherRoom(null);
        setJoinPreview(null);
        setJoinError(null);
        setPendingJoin(null);
        setResumeRoom(null);
        const saved = loadActiveChallengeSession();
        if (saved && saved.code === res.room.code && saved.round === res.room.round) {
          setAnswers(saved.answers || {});
        } else {
          setAnswers({});
        }
        setCurrentQIdx(0);
        setShowReview(false);
        setRoom(res.room);
        subRef.current?.notifyPeers('joined');
      }
    } finally {
      setBusy(false);
    }
  };

  /** Show who is in the room and what it is before the player commits. */
  const handlePreviewRoom = async () => {
    const code = normalizeRoomCode(joinCodeInput);
    if (!code) {
      setJoinError({ code: 'invalid_code' });
      return;
    }
    setBusy(true);
    try {
      const found = await fetchChallengeRoom(code);
      if (!found) {
        setJoinError({ code: 'not_found' });
        return;
      }
      setJoinError(null);
      setJoinPreview(found);
    } finally {
      setBusy(false);
    }
  };

  // Another player's lobby write carries a whole-room snapshot that can predate
  // ours and wipe our READY. Re-assert it whenever the server hands us back a
  // room that says we are not ready any more.
  const reassertReadyRef = useRef(false);
  const reassertMyReady = async (code: string) => {
    if (reassertReadyRef.current) return;
    reassertReadyRef.current = true;
    try {
      const fixed = await setParticipantReady(code, myKey, true);
      if (fixed) setRoom(fixed);
    } finally {
      setTimeout(() => {
        reassertReadyRef.current = false;
      }, 1500);
    }
  };

  const handleToggleReady = async () => {
    if (!room) return;
    const meNow = room.participants.find((p) => p.profileKey === myKey);
    const target = meNow?.phase !== 'READY';
    setBusy(true);
    try {
      const updated = await setParticipantReady(room.code, myKey, target);
      if (updated) {
        setRoom(updated);
        subRef.current?.notifyPeers('ready_changed');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleKick = async (targetKey: string) => {
    if (!room) return;
    const updated = await kickChallengeParticipant(room.code, myKey, targetKey);
    if (updated) {
      setRoom(updated);
      subRef.current?.notifyPeers('kicked');
    }
  };

  const handleStartMatch = async () => {
    if (!room) return;
    setErrorMsg(null);
    let res = await startChallengeCountdown(room.code, myKey);
    if (res.error && res.error.includes('مستعد')) {
      // A stale lobby write can hide someone's READY from the server. Our own
      // ready write re-publishes every READY we can see, so repair then retry.
      const repaired = await setParticipantReady(room.code, myKey, true);
      if (repaired) setRoom(repaired);
      res = await startChallengeCountdown(room.code, myKey);
    }
    if (res.error) {
      setErrorMsg(res.error);
    } else if (res.room) {
      setRoom(res.room);
      subRef.current?.notifyPeers('started');
    }
  };

  const handleSelectAnswer = (qId: string, canonicalVal: string) => {
    if (!room || room.status !== 'PLAYING') return;
    // One answer per question: the correction is shown straight away, so the
    // pick locks the moment it is made.
    if (answers[qId]) return;
    const nextAnswers = { ...answers, [qId]: canonicalVal };
    setAnswers(nextAnswers);
    saveActiveChallengeSession({
      code: room.code,
      round: room.round,
      profileKey: myKey,
      answers: nextAnswers,
      updatedAt: getSyncedNowMs(),
    });
    const answeredCount = Object.keys(nextAnswers).filter((k) => Boolean(nextAnswers[k])).length;
    void publishParticipantAnswers(room.code, myKey, nextAnswers).then((updated) => {
      if (updated) setRoom(updated);
      subRef.current?.notifyPeers('progress');
    });

    // Answering moves this player straight to the next question — no waiting for
    // anyone else and no next/submit buttons. A short beat lets them see the
    // correction before the paper moves on.
    const paper = getPlayerPaper(room, myKey);
    const answeredIdx = paper.findIndex((q) => q.id === qId);
    if (answeredIdx >= 0 && answeredIdx >= paper.length - 1) {
      window.setTimeout(() => {
        void handleSubmitMatch(true);
      }, 900);
    } else {
      const targetIdx = Math.min(paper.length - 1, Math.max(currentQIdx, answeredIdx + 1));
      window.setTimeout(() => setCurrentQIdx(targetIdx), 700);
    }
  };

  const handleSubmitMatch = async (isTimeout = false) => {
    if (!room) return;
    if (!isTimeout) {
      const answeredCount = Object.keys(answers).filter((k) => Boolean(answers[k])).length;
      if (
        answeredCount < room.questionCount &&
        !confirm(
          `أجبت على ${answeredCount} من ${room.questionCount} سؤال فقط. هل تريد تسليم إجاباتك الآن؟`
        )
      ) {
        return;
      }
    }
    setBusy(true);
    try {
      const updated = await gradeAndSubmitChallengeAttempt({
        code: room.code,
        profileKey: myKey,
        answers,
        withdrawn: false,
      });
      if (updated) {
        setRoom(updated);
        subRef.current?.notifyPeers('submitted');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveOrWithdraw = async () => {
    if (!room) {
      onExit();
      return;
    }
    if (
      (room.status === 'PLAYING' || room.status === 'COUNTDOWN') &&
      !confirm('لو خرجت الآن أثناء الامتحان هيتم تسجيلك كمنسحب. متأكد؟')
    ) {
      return;
    }
    await leaveChallengeRoom(room.code, myKey);
    subRef.current?.notifyPeers('left');
    clearActiveChallengeSession();
    setRoom(null);
    setAnswers({});
    setShowReview(false);
  };

  const handleShareResult = async (
    players: number,
    myRank: number,
    myScore: number,
    myMax: number,
    placeLabel?: string
  ) => {
    if (!room) return;
    const firstName = (identity.name || '').trim().split(' ')[0] || 'طالب';
    const outcome = await shareResultImage({
      firstName,
      score: myScore,
      total: myMax,
      rank: myRank,
      players,
      placeLabel,
      subjectTitle: room.subjectTitle,
    });
    if (outcome === 'downloaded') showToast('الصورة اتحملت على جهازك — ابعتها لصحابك');
    else if (outcome === 'text') showToast('الصورة مش متاحة على المتصفح ده، فنسخنا النتيجة كنص');
  };

  const answerJoinRequest = async (id: string, accept: boolean) => {
    setJoinRequests((prev) => prev.filter((r) => r.id !== id));
    await friendsApi.joinRequestRespond(meIdent, id, accept);
    if (accept) subRef.current?.notifyPeers('joined');
  };

  const handleRematch = async () => {
    if (!room) return;
    setErrorMsg(null);
    const res = await triggerChallengeRematch(room.code, myKey, allQuestions);
    if (res.error) {
      setErrorMsg(res.error);
    } else if (res.room) {
      setAnswers({});
      setCurrentQIdx(0);
      setShowReview(false);
      autoSubmittedRoundRef.current = null;
      recordedRoundRef.current = null;
      setRoom(res.room);
      subRef.current?.notifyPeers('rematch');
    }
  };

  // Room privacy: who can walk in. Read from the server row, written through
  // the room engine so the rule is enforced there, not in the browser.
  // '' until the server answers: the header must not claim a rule the room
  // does not have, so an unknown setting shows a plain room badge.
  const [roomPrivacy, setRoomPrivacy] = useState<string>('');
  const iAmHost = !!room && room.hostKey === myKey;
  useEffect(() => {
    if (!room) return;
    let alive = true;
    void friendsApi.roomInfo(meIdent, room.code).then((res) => {
      if (alive && res?.ok) setRoomPrivacy(res.room.privacy || 'open');
    });
    return () => {
      alive = false;
    };
  }, [room?.code]);

  const setPrivacy = async (value: string) => {
    if (!room) return;
    setRoomPrivacy(value);
    await roomAction('update_settings', room.code, myKey, { settings: { privacy: value } });
  };

  const handleInvitePicked = async () => {
    if (!room || invitePicked.length === 0) return;
    setInviteBusy(true);
    try {
      const targets = friends
        .filter((f) => invitePicked.includes(f.profileKey))
        .map((f) => ({ id: f.profileKey, name: f.name, committee: f.committee }));
      const seat = loadSeat(room.code);
      const inv = await friendsApi.invite(meIdent, room.code, seat?.session || '', targets);
      const res = inv?.ok ? { room: undefined as any, error: undefined as string | undefined } : { room: undefined as any, error: inv?.error || 'error' };
      if (res.room) setRoom(res.room);
      if (res.error) {
        showToast(res.error === 'full' ? 'الغرفة كاملة — مفيش مكان لحد جديد' : 'مش قادر أبعت الدعوات دلوقتي');
      } else {
        showToast(
          targets.length === 1
            ? `اتبعتت دعوة لـ ${targets[0].name} 📨`
            : `اتبعتت ${targets.length} دعوات 📨`
        );
        setInviteOpen(false);
        setInvitePicked([]);
      }
    } finally {
      setInviteBusy(false);
    }
  };

  const handleSendInvite = async () => {
    if (!room) return;
    const nameProblem = validateName(inviteName);
    const committeeProblem = validateCommittee(inviteComm);
    if (nameProblem || committeeProblem) {
      alert(nameProblem || committeeProblem);
      return;
    }
    setSendingInvite(true);
    try {
      await sendChallengeInvitation({
        targetName: inviteName.trim(),
        targetCommittee: inviteComm.trim(),
        fromName: identity.name,
        fromCommittee: identity.committee,
        roomCode: room.code,
        subjectTitle: room.subjectTitle,
        gradeTitle: room.gradeTitle,
      });
      setInviteName('');
      setInviteComm('');
      showToast('تم إرسال دعوة التحدي للطالب بنجاح 📨');
    } finally {
      setSendingInvite(false);
    }
  };

  const myStats = useMemo(() => computeMyChallengeMetrics(history, myKey), [history, myKey]);

  const inputClass =
    'w-full p-2.5 sm:p-3 bg-[#0D0102] border border-[#FF4B4B]/30 text-white rounded-xl focus:outline-none focus:border-[#FF4B4B] placeholder:text-[#E8D6D6]/65 text-sm';

  const friendsPanel = (
        <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-black text-white">👥 أصحابي</h4>
            <span className="text-[11px] font-bold text-[#E8D6D6]/70">
              {onlineKeys.filter((k) => friends.some((f) => f.profileKey === k)).length} أونلاين
            </span>
          </div>

          {friendRequests.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[#FF4B4B]/40 bg-[#D90D0D]/15 p-2.5">
              <p className="text-[11px] font-black text-white">📨 طلبات صداقة مستنية موافقتك</p>
              {friendRequests.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0D0102]/70 p-2"
                >
                  <span className="text-xs font-black text-white">
                    {r.fromName}{' '}
                    {commLabel(r.fromCommittee) && (
                      <span className="text-[#E8D6D6]/60">{commLabel(r.fromCommittee)}</span>
                    )}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleAcceptFriend(r)}
                      className="touch-press px-3 py-1.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black cursor-pointer"
                    >
                      قبول ✅
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeclineFriend(r)}
                      className="touch-press px-2.5 py-1.5 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/25 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
                    >
                      رفض
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={friendName}
              onChange={(e) => {
                setFriendName(e.target.value);
                setSearchResults(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSearchFriends();
              }}
              placeholder="اكتب اسم صاحبك وأنا أدور عليه"
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => void handleSearchFriends()}
              disabled={searchBusy || Boolean(validateName(friendName))}
              className="touch-press px-4 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer disabled:opacity-40 shrink-0"
            >
              {searchBusy ? 'بدور…' : 'دوّر 🔍'}
            </button>
          </div>

          {searchResults && searchResults.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[#FF4B4B]/35 bg-[#0D0102]/70 p-2.5">
              <p className="text-[11px] font-black text-white">لقيت {searchResults.length} طالب — اختار صاحبك:</p>
              {searchResults.map((hit) => (
                <div
                  key={hit.profileKey}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#2A0306]/60 p-2"
                >
                  <span className="text-xs font-black text-white">
                    {hit.name}{' '}
                    {commLabel(hit.committee) && (
                      <span className="text-[#E8D6D6]/60">{commLabel(hit.committee)}</span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleAddFoundStudent(hit)}
                    className="touch-press px-3 py-1.5 rounded-lg bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-[11px] font-black cursor-pointer"
                  >
                    ابعت طلب صداقة ＋
                  </button>
                </div>
              ))}
            </div>
          )}

          {searchResults && searchResults.length === 0 && (
            <p className="text-[11px] font-bold text-[#FF8D8D]">
              مفيش طالب بالاسم ده. جرّب تكتب الاسم بالكامل زي ما سجّل بيه، أو اكتب رقم لجنته تحت.
            </p>
          )}

          {(showCommitteeFallback || (searchResults && searchResults.length === 0)) && (
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={friendComm}
                onChange={(e) => setFriendComm(e.target.value)}
                placeholder="رقم اللجنة (لو عارفه)"
                inputMode="numeric"
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => void handleAddFriend()}
                disabled={Boolean(validateName(friendName)) || Boolean(validateCommittee(friendComm))}
                className="touch-press px-4 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/40 text-white text-xs font-black cursor-pointer disabled:opacity-40 shrink-0"
              >
                ابعت بالاسم واللجنة ＋
              </button>
            </div>
          )}

          {!showCommitteeFallback && !searchResults && (
            <button
              type="button"
              onClick={() => setShowCommitteeFallback(true)}
              className="text-[11px] font-bold text-[#E8D6D6]/60 hover:text-white cursor-pointer"
            >
              مش لاقيه بالاسم؟ اكتب رقم لجنته
            </button>
          )}

          {iAmGuest && (
            <p className="text-[11px] font-bold text-[#FFB3B3] bg-[#2A0306]/70 border border-[#FF4B4B]/30 rounded-xl p-2.5">
              انت داخل التحدي كضيف بالاسم بس. عشان تضيف أصحاب محتاج رقم لجنتك — تقدر تدخله من هنا:{' '}
              <button
                type="button"
                onClick={() => setShowCommitteeFallback(true)}
                className="underline font-black cursor-pointer"
              >
                رقم اللجنة
              </button>
            </p>
          )}

          {friends.length === 0 ? (
            <p className="text-[11px] font-bold text-[#E8D6D6]/60">
              اكتب اسم صاحبك وأنا أدور عليه، وابعتله طلب صداقة. أول ما يوافق، يبقى في لستتك على أي جهاز وتدعوه بضغطة من غير كود.
            </p>
          ) : (
            <div className="space-y-2">
              {friends.map((f) => {
                const online = onlineKeys.includes(f.profileKey);
                return (
                  <div
                    key={f.profileKey}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FF4B4B]/25 bg-[#0D0102]/70 p-2.5"
                  >
                    <span className="text-xs font-black text-white">
                      {online ? '🟢' : '⚪'} {f.name}{' '}
                      {commLabel(f.committee) && (
                        <span className="text-[#E8D6D6]/60">{commLabel(f.committee)}</span>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleInviteFriend(f)}
                        className="touch-press px-3 py-1.5 rounded-lg bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-[11px] font-black cursor-pointer"
                      >
                        دعوة ⚔️
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await friendsApi.remove(meIdent, f.profileKey);
                          const fresh = await friendsApi.list(meIdent);
                          if (fresh) setFriends(fresh.friends.map((x: FriendCardRow) => ({ name: x.name, committee: x.committee, profileKey: x.profileKey, addedAt: x.lastSeenMs })));
                        }}
                        className="touch-press px-2.5 py-1.5 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/25 text-[#E8D6D6] text-[11px] font-black cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
  );


  // Dropped connection: said out loud, and the room pulls itself back together
  // (same question, same answers) as soon as the network returns.
  const connectionBanner = connectionLost ? (
    <div className="fixed bottom-4 left-0 right-0 z-[130] flex justify-center px-3 pointer-events-none">
      <div className="rounded-xl bg-[#2A0306] border border-[#FF4B4B]/70 px-4 py-2.5 text-center shadow-[0_8px_30px_rgba(0,0,0,0.75)]">
        <p className="text-xs font-black text-white">📴 انقطع الاتصال — برجعك…</p>
        <p className="text-[11px] font-bold text-[#E8D6D6]/80">
          إجاباتك محفوظة، وهترجع لنفس السؤال أول ما النت يرجع.
        </p>
      </div>
    </div>
  ) : null;

  // Overlays that must be reachable from every view: switching rooms, inviting friends.
  const roomOverlays = (
    <>
        {/* One active room: switching is a decision the player makes. */}
        {otherRoom && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-[#0D0102]/85 backdrop-blur-sm" />
            <div className="red-glass-panel holo-border rounded-2xl p-5 w-full max-w-md space-y-4 relative text-right">
              <h3 className="text-base font-black text-white">انت في غرفة تانية</h3>
              <p className="text-xs font-bold text-[#E8D6D6]/85">
                أنت موجود حاليًا في غرفة{' '}
                <span className="font-mono font-black text-white">{otherRoom.code}</span>
                {otherRoom.subjectTitle ? ` (${otherRoom.subjectTitle})` : ''} — هل تريد مغادرتها
                والانضمام إلى الغرفة الجديدة؟
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = otherRoom.targetCode;
                    setOtherRoom(null);
                    void handleJoinByCode(target, true);
                  }}
                  className="touch-press main-cta-btn shine-sweep px-4 py-2.5 text-xs font-black cursor-pointer"
                >
                  الانتقال للغرفة الجديدة ←
                </button>
                <button
                  type="button"
                  onClick={() => setOtherRoom(null)}
                  className="touch-press px-4 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/30 text-[#E8D6D6] text-xs font-black cursor-pointer"
                >
                  البقاء في الغرفة الحالية
                </button>
              </div>
            </div>
          </div>
        )}
  
        {/* Invite friends: connected first, pick several, send once. */}
        {inviteOpen && room && (
          <div className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              className="absolute inset-0 bg-[#0D0102]/88 backdrop-blur-sm"
              onClick={() => setInviteOpen(false)}
            />
            <div className="red-glass-panel holo-border rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 w-full max-w-md space-y-3 relative text-right max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-black text-white">👥 دعوة أصدقاء للغرفة</h3>
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  aria-label="إغلاق"
                  className="px-2 py-1 rounded-lg bg-[#0D0102] border border-[#FF4B4B]/35 text-[#FF4B4B] text-xs font-black cursor-pointer"
                >
                  ✕
                </button>
              </div>
              {friends.length === 0 ? (
                <p className="text-xs font-bold text-[#E8D6D6]/70">
                  لسه مفيش أصحاب في لستتك. ضيفهم من كارت «أصحابي» وابعتلهم الدعوة بعدها.
                </p>
              ) : (
                <div className="space-y-2">
                  {[...friends]
                    .sort(
                      (a, b) =>
                        Number(onlineKeys.includes(b.profileKey)) -
                        Number(onlineKeys.includes(a.profileKey))
                    )
                    .map((f) => {
                      const online = onlineKeys.includes(f.profileKey);
                      const picked = invitePicked.includes(f.profileKey);
                      return (
                        <button
                          key={f.profileKey}
                          type="button"
                          onClick={() =>
                            setInvitePicked((prev) =>
                              prev.includes(f.profileKey)
                                ? prev.filter((k) => k !== f.profileKey)
                                : [...prev, f.profileKey]
                            )
                          }
                          className={`w-full flex items-center justify-between gap-2 rounded-xl border p-2.5 cursor-pointer ${
                            picked
                              ? 'bg-[#D90D0D]/25 border-[#FF4B4B]/70'
                              : 'bg-[#0D0102]/70 border-[#FF4B4B]/25'
                          }`}
                        >
                          <span className="text-xs font-black text-white">
                            {online ? '🟢' : '⚪'} {f.name}{' '}
                            {commLabel(f.committee) && (
                              <span className="text-[#E8D6D6]/60">{commLabel(f.committee)}</span>
                            )}
                          </span>
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center text-[11px] font-black ${
                              picked
                                ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                                : 'border-[#FF4B4B]/40 text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}
              <button
                type="button"
                disabled={invitePicked.length === 0 || inviteBusy}
                onClick={() => void handleInvitePicked()}
                className="touch-press main-cta-btn shine-sweep w-full py-3 text-sm font-black cursor-pointer disabled:opacity-40"
              >
                {inviteBusy
                  ? 'ببعت…'
                  : invitePicked.length > 0
                    ? `ابعت الدعوات (${invitePicked.length}) 📨`
                    : 'اختار صديق واحد على الأقل'}
              </button>
            </div>
          </div>
        )}
    </>
  );

  // ==================== VIEW 1: CHALLENGE RESULTS & PODIUM ====================
  if (room && room.status === 'FINISHED') {
    const standings = computeChallengeStandings(room);
    const me = standings.find((s) => s.profileKey === myKey);
    const iWon = me?.rank === 1 && me.phase !== 'WITHDRAWN';
    const isHost = room.hostKey === myKey;

    // Joint places: two players level on score + time share the rank, and the
    // badge reads «الأول مكرر» / «الثاني مكرر» (same medal, marked as repeated).
    const ordinalOf = (n: number) =>
      ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'][n - 1] ?? `#${n}`;
    const placeOf = (s: {
      phase: string;
      rank: number;
      displayPosition: number;
      tieCount: number;
    }) => {
      if (s.phase === 'WITHDRAWN') return { badge: '🚫 منسحب', plain: 'منسحب' };
      const medal = ['🥇', '🥈', '🥉'][s.rank - 1] ?? `#${s.rank}`;
      const ord = ordinalOf(s.displayPosition);
      const joint = s.tieCount > 1;
      return {
        badge: `${medal} ${ord}${joint ? ' مكرر' : ''}`,
        plain: `${ord}${joint ? ' مكرر' : ''}`,
      };
    };
    const playersCount = standings.filter((s) => s.phase !== 'WITHDRAWN').length;
    const myPlace = me ? placeOf(me) : { badge: '', plain: '' };
    const myTied = Boolean(me && me.tieCount > 1 && me.phase !== 'WITHDRAWN');
    const sharePlaceText = me
      ? myTied
        ? `تعادل — ${myPlace.plain} من ${playersCount}`
        : `المركز ${me.rank} من ${playersCount}`
      : '';

    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-5 py-3 px-1 sm:px-2 pb-safe text-right">
        {iWon && <ConfettiBurst active={true} />}

        <div className="relative red-glass-panel holo-border rounded-2xl p-5 sm:p-8 text-center space-y-4 overflow-hidden animate-pop-spring">
          <div className="pointer-events-none hidden sm:block absolute -top-6 -left-6 w-28 h-28 animate-float-slow opacity-80">
            <Glossy3DObject type="trophy" className="w-full h-full rotate-6" />
          </div>

          <span className="inline-block px-3.5 py-1 rounded-2xl bg-[#D90D0D]/30 border border-[#FF4B4B]/50 text-xs font-black text-white">
            غرفة #{room.code} • الجولة {room.round}
          </span>
          <h1 className="text-2xl sm:text-4xl font-black text-white">
            {iWon
              ? myTied
                ? '🏆 تعادل! أنت من الأوائل'
                : '🏆 مبروك! أنت بطل التحدي!'
              : myTied
                ? '🏁 انتهى التحدي — تعادل في المركز'
                : '🏁 انتهى التحدي — الترتيب النهائي'}
          </h1>
          <p className="text-xs sm:text-sm text-[#E8D6D6]">
            {room.subjectTitle} • {room.gradeTitle}
          </p>

          {/* Standings Table / Cards */}
          <div className="space-y-2.5 text-right max-w-2xl mx-auto pt-2">
            {standings.map((s) => {
              const medal = placeOf(s).badge;
              const isMe = s.profileKey === myKey;

              return (
                <div
                  key={s.profileKey}
                  className={`rounded-2xl p-3.5 sm:p-4 border flex flex-wrap items-center justify-between gap-2 ${
                    s.rank === 1 && s.phase !== 'WITHDRAWN'
                      ? 'bg-[#D90D0D]/25 border-[#FF4B4B]/70 shadow-[0_0_24px_rgba(217,13,13,0.35)]'
                      : isMe
                        ? 'bg-[#2A0306]/85 border-[#FF4B4B]/45'
                        : 'bg-[#2A0306]/45 border-[#FF4B4B]/20'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="px-2.5 py-1 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black shrink-0">
                      {medal}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-black text-white truncate">
                        {s.name} {isMe ? '(أنت)' : ''} {s.isHost ? '👑' : ''}
                      </p>
                      <p className="text-[11px] text-[#E8D6D6]/75 font-bold">لجنة #{s.committee}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2.5 py-1 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/25 text-xs font-black text-white">
                      ⏱️ {formatClockMMSS(s.durationSeconds ?? 0)}
                    </span>
                    <span className="text-base sm:text-lg font-black text-white">
                      {s.score ?? 0}/{s.maxScore ?? room.questionCount}
                      <span className="text-xs text-[#E8D6D6]/75 mr-1">({s.percentage}%)</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {errorMsg && (
            <p className="text-xs font-black text-[#FF4B4B] bg-[#2A0306] p-2.5 rounded-xl">
              {errorMsg}
            </p>
          )}

          {/* Post-Match Actions */}
          <div className="flex flex-wrap justify-center gap-3 pt-3">
            {isHost ? (
              <button
                type="button"
                onClick={handleRematch}
                className="touch-press main-cta-btn shine-sweep px-6 py-3 text-sm font-black cursor-pointer"
              >
                🔄 تحدي جديد بنفس الغرفة (Rematch)
              </button>
            ) : (
              <span className="px-4 py-2.5 rounded-xl bg-[#2A0306]/70 border border-[#FF4B4B]/25 text-xs font-bold text-[#E8D6D6]">
                بانتظار الهوست لو هيبدأ Rematch...
              </span>
            )}

            <button
              type="button"
              onClick={() =>
                void handleShareResult(
                  playersCount,
                  me?.rank ?? 1,
                  me?.score ?? 0,
                  me?.maxScore ?? room.questionCount,
                  sharePlaceText
                )
              }
              className="touch-press px-5 py-3 rounded-2xl bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-xs sm:text-sm font-black cursor-pointer"
            >
              📸 شارك نتيجتك كصورة
            </button>

            <button
              type="button"
              onClick={() => setShowReview((v) => !v)}
              className="touch-press px-5 py-3 rounded-2xl bg-[#2A0306] border border-[#FF4B4B]/40 text-white text-xs sm:text-sm font-black cursor-pointer"
            >
              {showReview ? 'إخفاء مراجعة الإجابات ▲' : '📖 مراجعة الإجابات الصحيحة ▼'}
            </button>

            <button
              type="button"
              onClick={() => {
                clearActiveChallengeSession();
                setRoom(null);
              }}
              className="touch-press px-5 py-3 rounded-2xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#E8D6D6] hover:text-white text-xs sm:text-sm font-black cursor-pointer"
            >
              خروج للساحة ←
            </button>
          </div>
        </div>

        {/* Who played whom + the mistakes they had in common */}
        {(() => {
          const players = room.participants.filter((p) => p.phase !== 'WITHDRAWN');
          const answerLabel = (q: Question, val?: string) => {
            if (!val) return 'متروك';
            if (q.type === 'TF') return val === 'true' ? 'صح' : 'غلط';
            if (q.type === 'MCQ') return q.options?.[Number(val)] ?? val;
            return val;
          };
          // Papers differ per player, so the comparison runs over every question
          // anyone actually had, and only counts the players who had it.
          const papers = new Map(players.map((p) => [p.profileKey, getPlayerPaper(room, p.profileKey)]));
          const seen: Question[] = [];
          const seenIds = new Set<string>();
          papers.forEach((paper) => {
            paper.forEach((q) => {
              if (!seenIds.has(q.id)) {
                seenIds.add(q.id);
                seen.push(q);
              }
            });
          });
          const rows = seen.map((q, idx) => {
            const entries = players
              .filter((p) => (papers.get(p.profileKey) || []).some((x) => x.id === q.id))
              .map((p) => ({
                name: p.name,
                value: p.answers?.[q.id],
                right: (p.answers?.[q.id] || '').trim() === (q.correctAnswer || '').trim(),
              }));
            const wrong = entries.filter((e) => !e.right).length;
            return { q, idx, entries, wrong, allWrong: entries.length >= 2 && wrong === entries.length };
          });
          const shared = rows.filter((r) => r.wrong >= 2);
          const allWrong = rows.filter((r) => r.allWrong);

          return (
            <div className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-3">
              <h3 className="text-base sm:text-lg font-black text-white">مين لعب مع مين</h3>
              <p className="text-xs sm:text-sm font-bold text-[#E8D6D6]">
                {players.map((p) => p.name).join(' ضد ')}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                {players.map((p) => {
                  const myRows = (papers.get(p.profileKey) || []);
                  const right = myRows.filter(
                    (q) => (p.answers?.[q.id] || '').trim() === (q.correctAnswer || '').trim()
                  ).length;
                  return (
                    <div key={p.profileKey} className="rounded-xl border border-[#FF4B4B]/25 bg-[#0D0102]/70 p-2.5 text-xs">
                      <p className="font-black text-white truncate">{p.name}</p>
                      <p className="font-bold text-[#E8D6D6]/85">صح {right} من {myRows.length}</p>
                      <p className="font-bold text-[#E8D6D6]/60">
                        غلط/متروك {myRows.length - right}
                      </p>
                    </div>
                  );
                })}
              </div>

              <h4 className="text-sm font-black text-[#FF8D8D] pt-1">أخطاء مشتركة</h4>
              {shared.length === 0 ? (
                <p className="text-xs font-bold text-[#E8D6D6]/70">مفيش سؤال غلطوا فيه اتنين أو أكتر.</p>
              ) : (
                <div className="space-y-2">
                  {shared.map((r) => (
                    <div key={r.q.id} className="rounded-xl border border-[#FF4B4B]/30 bg-[#2A0306]/50 p-3 space-y-1.5">
                      <p className="text-xs font-black text-[#FF4B4B]">
                        سؤال {r.idx + 1}
                        {r.allWrong ? ' — غلطوا فيه كلكم' : ` — غلطوا فيه ${r.wrong}`}
                      </p>
                      <p className="text-sm font-bold text-white leading-relaxed">{r.q.text}</p>
                      <div className="space-y-1">
                        {r.entries.map((e) => (
                          <p key={e.name} className={`text-[11px] font-bold ${e.right ? 'text-emerald-300' : 'text-[#FFB4B4]'}`}>
                            {e.name}: {answerLabel(r.q, e.value)}
                          </p>
                        ))}
                        <p className="text-[11px] font-black text-emerald-300">
                          الصح: {answerLabel(r.q, r.q.correctAnswer)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {allWrong.length > 0 && (
                <p className="text-[11px] font-bold text-[#E8D6D6]/70">
                  {allWrong.length} سؤال غلطوا فيه كل اللاعبين — غالباً صياغة السؤال أو المفتاح محتاج مراجعة.
                </p>
              )}
            </div>
          );
        })()}

        {/* Review Answers (Only unlocked after match ends!) */}
        {showReview && (
          <div className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-3">
            <h3 className="text-base sm:text-lg font-black text-white">
              الإجابات الصحيحة وإجاباتك
            </h3>
            {getPlayerPaper(room, myKey).map((q, idx) => {
              const myAns = answers[q.id];
              const isCorrect =
                Boolean(myAns) && myAns.trim() === (q.correctAnswer || '').trim();
              return (
                <div
                  key={q.id}
                  className="bg-[#2A0306]/50 border border-[#FF4B4B]/20 rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#FF4B4B]">سؤال {idx + 1}</span>
                    <span
                      className={`text-xs font-black ${
                        isCorrect ? 'text-emerald-300' : 'text-[#FF4B4B]'
                      }`}
                    >
                      {isCorrect ? '✓ إجابة صحيحة' : '✕ إجابة خاطئة / متروكة'}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-white">{q.text}</p>
                  {q.type === 'MCQ' && q.options && (
                    <p className="text-xs text-emerald-300 font-bold">
                      الإجابة الصحيحة: {q.options[parseInt(q.correctAnswer, 10)] || q.correctAnswer}
                    </p>
                  )}
                  {q.type === 'TF' && (
                    <p className="text-xs text-emerald-300 font-bold">
                      الإجابة الصحيحة: {q.correctAnswer === 'true' ? 'صح ✓' : 'خطأ ✕'}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW 2: UNIFIED 5-SECOND COUNTDOWN ====================
  if (room && room.status === 'COUNTDOWN') {
    const remainingSec = Math.max(
      1,
      Math.ceil(((room.startedAtMs || nowMs) - nowMs) / 1000)
    );
    return (
      <div className="w-full max-w-xl mx-auto py-10 px-3 text-center">
        {connectionBanner}
        <div className="red-glass-panel holo-border rounded-2xl p-8 sm:p-12 space-y-5 animate-pop-spring">
          <p className="text-sm font-bold text-[#E8D6D6]">استعد! يبدأ التحدي الآن...</p>
          <div className="text-7xl sm:text-8xl font-black text-white drop-shadow-[0_0_35px_rgba(255,75,75,0.85)] animate-pulse">
            {remainingSec}
          </div>
          <p className="text-xs text-[#E8D6D6]/80">
            {room.subjectTitle} • {room.questionCount} سؤال • {Math.round(room.durationSeconds / 60)} دقيقة
          </p>
        </div>
      </div>
    );
  }

  // ==================== VIEW 3: LIVE MULTIPLAYER MATCH ====================
  if (room && room.status === 'PLAYING') {
    const me = room.participants.find((p) => p.profileKey === myKey);
    const myPaper = getPlayerPaper(room, myKey);
    const totalQ = myPaper.length;
    const clock = getChallengeQuestionClock(room, nowMs);
    const qIdx = Math.min(Math.max(currentQIdx, clock.index), Math.max(0, totalQ - 1));
    const currentQ = myPaper[qIdx];
    const remainingSeconds = Math.ceil(clock.remainingMs / 1000);
    const isUrgent = remainingSeconds <= 10;
    const answeredCount = Object.keys(answers).filter((k) => Boolean(answers[k])).length;
    const myPick = currentQ ? answers[currentQ.id] : undefined;
    const correctLabel = currentQ
      ? currentQ.type === 'TF'
        ? currentQ.correctAnswer === 'true'
          ? 'صح'
          : 'غلط'
        : currentQ.options?.[Number(currentQ.correctAnswer)] ?? String(currentQ.correctAnswer)
      : '';
    const pickedLabel = currentQ
      ? currentQ.type === 'TF'
        ? myPick === 'true'
          ? 'صح'
          : myPick === 'false'
            ? 'غلط'
            : ''
        : myPick !== undefined
          ? currentQ.options?.[Number(myPick)] ?? myPick
          : ''
      : '';
    const pickedRight = Boolean(myPick) && myPick === currentQ?.correctAnswer;
    const meParticipant = room.participants.find((p) => p.profileKey === myKey);
    const iFinishedPaper = meParticipant?.phase === 'FINISHED';

    // Answered every question: no submit button, so show the waiting card instead
    // of the paper until the rest of the room finishes.
    if (iFinishedPaper) {
      return (
        <div className="w-full max-w-xl mx-auto py-10 px-3 text-center">
          <div className="red-glass-panel holo-border rounded-2xl p-8 space-y-4 animate-pop-spring">
            <div className="text-5xl">🏁</div>
            <p className="text-lg font-black text-white">خلصت كل الأسئلة!</p>
            <p className="text-xs font-bold text-[#E8D6D6]/85">
              إجاباتك اتسلمت — مستنيين باقي اللاعبين يخلصوا عشان تظهر النتيجة.
            </p>
            <p className="text-sm font-black text-white">
              أجبت {answeredCount} من {totalQ}
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-4 py-2 px-1 sm:px-2 pb-safe text-right">
        {connectionBanner}
        {/* Live Competitors Status & Server-Synced Timer */}
        <div className="red-glass-panel holo-border rounded-2xl p-3.5 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-xs font-black text-white">
                غرفة #{room.code}
              </span>
              <span className="text-xs sm:text-sm font-black text-[#E8D6D6] truncate max-w-[180px] sm:max-w-none">
                {room.subjectTitle}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`px-3.5 py-1.5 rounded-xl font-mono text-sm sm:text-base font-black border ${
                  isUrgent
                    ? 'bg-[#D90D0D] border-white/40 text-white animate-pulse'
                    : 'bg-[#0D0102] border-[#FF4B4B]/40 text-white'
                }`}
              >
                ⏱️ {formatClockMMSS(remainingSeconds)}
              </span>
              <button
                type="button"
                onClick={handleLeaveOrWithdraw}
                className="px-3 py-1.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/30 text-xs font-black text-[#FF4B4B] hover:text-white cursor-pointer"
              >
                انسحاب
              </button>
            </div>
          </div>

          {/* Competitors Progress Bars (NO scores or answers leaked!) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {room.participants.map((p) => {
              const pCount =
                p.profileKey === myKey ? answeredCount : Math.min(p.answeredCount, totalQ);
              const pct = totalQ > 0 ? Math.round((pCount / totalQ) * 100) : 0;
              const phaseBadge =
                p.phase === 'FINISHED'
                  ? '🏁 انتهى'
                  : p.phase === 'WITHDRAWN'
                    ? '🚫 منسحب'
                    : '🟣 يحل';

              return (
                <div
                  key={p.profileKey}
                  className={`rounded-xl p-2.5 border text-xs space-y-1.5 ${
                    p.profileKey === myKey
                      ? 'bg-[#D90D0D]/20 border-[#FF4B4B]/60'
                      : 'bg-[#0D0102]/70 border-[#FF4B4B]/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-black text-white truncate">
                      {p.isOnline ? '🟢' : '🔴'} {p.name}
                    </span>
                    <span className="text-[10px] font-bold text-[#E8D6D6] shrink-0">
                      {phaseBadge}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#2A0306] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#D90D0D] to-[#FF4B4B] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-[#E8D6D6]/80 font-bold">
                    أجاب {pCount} / {totalQ}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Early Finisher Waiting Screen */}
        {me && (me.phase === 'FINISHED' || me.phase === 'WITHDRAWN') ? (
          <div className="red-glass-panel holo-border rounded-2xl p-7 sm:p-10 text-center space-y-4">
            <div className="text-4xl">🏁</div>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              تم تسجيل إجاباتك في {formatClockMMSS(me.durationSeconds ?? 0)}!
            </h2>
            <p className="text-xs sm:text-sm text-[#E8D6D6]/85 max-w-md mx-auto">
              بانتظار انتهاء باقي المنافسين أو انتهاء الوقت لإعلان الترتيب النهائي وكشف الإجابات الصحيحة لضمان نزاهة التحدي.
            </p>
          </div>
        ) : (
          currentQ && (
            <div className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-5">
              {/* Question Navigator Pills */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FF4B4B]/20 pb-3">
                <span className="text-xs sm:text-sm font-black text-white">
                  سؤال {qIdx + 1} من {totalQ}
                </span>
                <span className="text-[11px] font-bold text-[#E8D6D6]/75">
                  السؤال بيتغير لوحده لكل اللاعبين — {remainingSeconds} ثانية
                </span>
              </div>

              {/* Question Body */}
              <h3 className="text-base sm:text-xl font-black text-white leading-relaxed">
                {currentQ.text}
              </h3>

              {/* Randomized Options Per User */}
              {currentQ.type === 'MCQ' && currentQ.options && (
                <div className="space-y-2.5">
                  {buildUserDisplayOptions(currentQ, myKey, room.code, room.round).map(
                    (opt, dispIdx) => {
                      const valStr = String(opt.originalIndex);
                      const isPicked = answers[currentQ.id] === valStr;
                      return (
                        <button
                          key={dispIdx}
                          type="button"
                          onClick={() => handleSelectAnswer(currentQ.id, valStr)}
                          className={`touch-press w-full text-right p-3.5 sm:p-4 rounded-2xl border font-bold text-sm sm:text-base flex items-center gap-3 cursor-pointer transition-all ${
                            isPicked
                              ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_0_20px_rgba(255,75,75,0.45)]'
                              : 'bg-[#2A0306]/60 hover:bg-[#6E0508]/50 border-[#FF4B4B]/25 text-white'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                              isPicked
                                ? 'bg-[#8A0A0A] text-white'
                                : 'bg-[#0D0102] text-[#FF4B4B]'
                            }`}
                          >
                            {dispIdx + 1}
                          </span>
                          <span className="flex-1">{opt.label}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              )}

              {currentQ.type === 'TF' && (
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { val: 'true', label: 'صح ✓' },
                    { val: 'false', label: 'خطأ ✕' },
                  ].map((opt) => {
                    const isPicked = answers[currentQ.id] === opt.val;
                    return (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => handleSelectAnswer(currentQ.id, opt.val)}
                        className={`touch-press p-4 rounded-2xl border font-black text-base cursor-pointer transition-all ${
                          isPicked
                            ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white shadow-[0_0_20px_rgba(255,75,75,0.45)]'
                            : 'bg-[#2A0306]/60 border-[#FF4B4B]/25 text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {currentQ.type === 'ESSAY' && (
                <textarea
                  value={answers[currentQ.id] || ''}
                  onChange={(e) => handleSelectAnswer(currentQ.id, e.target.value)}
                  className={`${inputClass} h-28`}
                  placeholder="اكتب إجابتك هنا..."
                />
              )}

              {/* Instant correction for this question */}
              {myPick !== undefined && (
                <div
                  className={`rounded-2xl border p-3.5 space-y-1 ${
                    pickedRight
                      ? 'border-emerald-400/55 bg-emerald-950/45'
                      : 'border-[#FF4B4B]/55 bg-[#3D060B]'
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  <p className={`text-sm font-black ${pickedRight ? 'text-emerald-300' : 'text-[#FF8D8D]'}`}>
                    {pickedRight ? 'إجابتك صح ✓' : 'إجابتك غلط ✕'}
                  </p>
                  <p className="text-xs font-bold text-[#F4E6E6]">إجابتك: {pickedLabel || '—'}</p>
                  {!pickedRight && (
                    <p className="text-xs font-bold text-white">الإجابة الصح: {correctLabel}</p>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-[#FF4B4B]/15">
                <p className="text-[11px] font-bold text-[#E8D6D6]/70 text-center">
                  بمجرد ما تجاوب بتنتقل للسؤال اللي بعده على طول — مش مستني حد، والوقت بيمشي لوحده.
                </p>
              </div>
            </div>
          )
        )}
      </div>
    );
  }

  // ==================== VIEW 4: ROOM LOBBY (WAITING / READY / KICK / INVITE) ====================
  if (room && room.status === 'LOBBY') {
    const isHost = room.hostKey === myKey;
    const me = room.participants.find((p) => p.profileKey === myKey);
    const allReady =
      room.participants.length >= 2 && room.participants.every((p) => p.phase === 'READY');
    const readyCount = room.participants.filter((p) => p.phase === 'READY').length;
    const notReadyNames = room.participants
      .filter((p) => p.phase !== 'READY')
      .map((p) => p.name)
      .join(' و ');
    const inviteUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?challenge=${room.code}`
        : `https://the-exam-six.vercel.app/?challenge=${room.code}`;

    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-5 py-2 px-1 sm:px-2 pb-safe text-right">
        {connectionBanner}
        {roomOverlays}
        {/* An invite can arrive while you are sitting in another room: show it here
            so accepting it is possible without leaving the screen first. */}
        {invitations.length > 0 && (
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-950/25 p-3 space-y-2">
            <p className="text-[11px] font-black text-emerald-300">
              📨 عندك {invitations.length} دعوة تحدي — لو قبلت هتسيب الغرفة دي وتدخل الغرفة التانية.
            </p>
            {invitations.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-white">
                  {inv.fromName} · {inv.subjectTitle} · <span className="font-mono">{inv.roomCode}</span>
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void dismissChallengeInvitation(myKey, inv.id).then(setInvitations);
                      // «اقبل وبدّل الغرفة» already means yes: take the invite
                      // and switch rooms in one step, from this screen too.
                      void handleJoinByCode(inv.roomCode, true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] text-[11px] font-black cursor-pointer"
                  >
                    اقبل وبدّل الغرفة ←
                  </button>
                  <button
                    type="button"
                    onClick={() => void dismissChallengeInvitation(myKey, inv.id).then(setInvitations)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0D0102] text-[#E8D6D6] text-[11px] font-bold cursor-pointer"
                  >
                    تجاهل
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {infoToast && (
          <div className="px-4 py-3 rounded-xl bg-[#D90D0D]/30 border border-[#FF4B4B]/60 text-white text-xs font-black">
            {infoToast}
          </div>
        )}

        {/* Room Code & Share Card */}
        <div className="red-glass-panel holo-border rounded-2xl p-5 sm:p-7 space-y-5 animate-pop-spring">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="px-2.5 py-0.5 rounded-xl bg-[#D90D0D]/30 border border-[#FF4B4B]/50 text-[11px] font-black text-white">
                {PRIVACY_BADGE[roomPrivacy] || '⚔️ غرفة تحدي'} • الجولة {room.round}
              </span>
              <h2 className="text-xl sm:text-3xl font-black text-white mt-2">
                {room.subjectTitle}
              </h2>
              <p className="text-xs text-[#E8D6D6]/85 font-bold mt-1">
                {room.gradeTitle} • {room.questionCount} سؤال • {Math.round(room.durationSeconds / 60)} دقيقة • صعوبة:{' '}
                {DIFF_LABELS[room.difficulty]}
              </p>
            </div>

            <div className="bg-[#0D0102] border border-[#FF4B4B]/50 rounded-2xl px-5 py-3 text-center shadow-[0_0_24px_rgba(217,13,13,0.4)]">
              <span className="text-[10px] font-bold text-[#E8D6D6]/75 block">كود الغرفة</span>
              <span className="text-2xl sm:text-3xl font-black tracking-[0.22em] text-white font-mono">
                {room.code}
              </span>
            </div>
          </div>

          {/* The link is the main invite: it opens the room and joins straight away. */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <CopyCheckButton
                text={inviteUrl}
                label="🔗 ابعت رابط الدعوة"
                copiedLabel="تم نسخ الرابط"
                icon={
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                  </svg>
                }
                onCopied={() => showToast('تم نسخ رابط الدعوة المباشر 🔗')}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
              />
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `تحداني في امتحان ${room.subjectTitle} على EXAM COMMUNITY! افتح الرابط وادخل الغرفة على طول:\n${inviteUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-white text-xs font-black"
              >
                💬 واتساب
              </a>
            </div>
            <p className="text-[11px] font-bold text-[#E8D6D6]/70">
              اللي يفتح الرابط بيدخل الغرفة باسمه على طول — من غير كود ومن غير تسجيل.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#FF4B4B]/20">
            <span className="text-[11px] font-bold text-[#E8D6D6]/65">أو ابعت الكود:</span>
            <CopyCheckButton
              text={room.code}
              label="نسخ الكود"
              copiedLabel="تم النسخ"
              icon={
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                </svg>
              }
              onCopied={() => showToast('تم نسخ كود الغرفة 📋')}
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/35 text-white text-[11px] font-black cursor-pointer"
            />
          </div>
        </div>

        {/* Participants Grid */}
        <div className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base sm:text-lg font-black text-white">
              المشاركون في الغرفة ({room.participants.length})
            </h3>
            <span
              className={`text-xs font-black ${allReady ? 'text-emerald-300' : 'text-[#E8D6D6]/80'}`}
            >
              {allReady ? '✦ الكل جاهز — ابدأ التحدي!' : `${readyCount} من ${room.participants.length} جاهز`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {room.participants.map((p) => {
              const isMe = p.profileKey === myKey;
              return (
                <div
                  key={p.profileKey}
                  className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                    p.phase === 'READY'
                      ? 'bg-[#D90D0D]/20 border-[#FF4B4B]/60'
                      : 'bg-[#2A0306]/55 border-[#FF4B4B]/25'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center font-black text-sm shrink-0">
                      {p.name.slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-white truncate">
                        {p.name} {isMe ? '(أنت)' : ''} {p.isHost ? '👑 Host' : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        <span>{p.isOnline ? '🟢 متصل' : '🔴 مش متصل'}</span>
                        <span
                          className={
                            p.phase === 'READY' ? 'text-emerald-300' : 'text-amber-300'
                          }
                        >
                          {p.phase === 'READY' ? '✅ جاهز' : '⏳ بيستنى'}
                        </span>
                        {commLabel(p.committee) && (
                          <span className="text-[#E8D6D6]/70">{commLabel(p.committee)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isHost && !p.isHost && (
                    <button
                      type="button"
                      onClick={() => void handleKick(p.profileKey)}
                      className="px-2.5 py-1 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/40 text-[#FF4B4B] hover:text-white text-xs font-black cursor-pointer shrink-0"
                    >
                      طرد ✕
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {room.participants.length < room.maxPlayers && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Array.from({ length: room.maxPlayers - room.participants.length }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className="rounded-2xl p-3.5 border border-dashed border-[#FF4B4B]/30 bg-[#0D0102]/40 flex items-center gap-3"
                >
                  <div className="w-10 h-10 rounded-xl border border-dashed border-[#FF4B4B]/35 flex items-center justify-center text-[#FF4B4B]/70 font-black">
                    ＋
                  </div>
                  <div>
                    <p className="text-xs font-black text-[#E8D6D6]/70">مكان فاضي</p>
                    <p className="text-[10px] font-bold text-[#E8D6D6]/50">
                      ابعت رابط الدعوة أو دعوة صديق
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {errorMsg && (
            <p className="text-xs font-black text-[#FF4B4B] bg-[#2A0306] p-3 rounded-xl">
              {errorMsg}
            </p>
          )}

          {isHost && joinRequests.length > 0 && (
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/30 p-2.5 space-y-2">
              <p className="text-[11px] font-black text-emerald-300">
                طلبات دخول مستنية موافقتك ({joinRequests.length})
              </p>
              {joinRequests.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-white truncate">{r.fromName}</p>
                    {r.fromFriendId && (
                      <p className="text-[10px] font-bold text-[#E8D6D6]/60">{r.fromFriendId}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void answerJoinRequest(r.id, true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-emerald-950 text-[11px] font-black cursor-pointer"
                    >
                      موافقة
                    </button>
                    <button
                      type="button"
                      onClick={() => void answerJoinRequest(r.id, false)}
                      className="px-3 py-1.5 rounded-lg bg-[#2A0306] border border-[#FF4B4B]/40 text-[#FFB4B4] text-[11px] font-black cursor-pointer"
                    >
                      رفض
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isHost && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#0D0102]/60 border border-[#FF4B4B]/25 p-2.5">
              <span className="text-[11px] font-black text-[#E8D6D6]/70">مين يدخل الغرفة:</span>
              {[
                ['open', 'أي حد معاه الكود'],
                ['friends', 'الأصدقاء بس'],
                ['approval', 'بموافقتي'],
                ['invite', 'بالدعوات بس'],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => void setPrivacy(value)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black cursor-pointer ${
                    roomPrivacy === value
                      ? 'bg-[#F4F0F0] text-[#8A0A0A]'
                      : 'bg-[#0D0102] border border-[#FF4B4B]/25 text-[#E8D6D6]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Lobby Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#FF4B4B]/20">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleReady}
                className={`touch-press px-5 py-3 rounded-2xl text-xs sm:text-sm font-black cursor-pointer transition-all ${
                  me?.phase === 'READY'
                    ? 'bg-emerald-950/60 border border-emerald-400 text-emerald-300'
                    : 'bg-[#F4F0F0] text-[#8A0A0A] shadow-[0_0_16px_rgba(255,75,75,0.4)]'
                }`}
              >
                {me?.phase === 'READY' ? '🔵 مستعد للامتحان (إلغاء)' : '🔵 أعلن استعدادي الآن'}
              </button>

              {isHost && (
                <button
                  type="button"
                  disabled={!allReady}
                  onClick={handleStartMatch}
                  className="touch-press main-cta-btn shine-sweep px-6 py-3 text-xs sm:text-sm font-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  ⚔️ بدء التحدي للجميع ←
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setInvitePicked([]);
                setInviteOpen(true);
              }}
              className="touch-press px-4 py-2.5 rounded-xl bg-[#D90D0D] hover:bg-[#FF4B4B] text-white text-xs font-black cursor-pointer"
            >
              👥 دعوة الأصدقاء
            </button>

            <button
              type="button"
              onClick={handleLeaveOrWithdraw}
              className="px-4 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-xs font-black text-[#FF4B4B] hover:text-white cursor-pointer"
            >
              مغادرة الغرفة
            </button>
          </div>

          {isHost && !allReady && (
            <p className="text-[11px] font-bold text-[#E8D6D6]/70">
              {room.participants.length < 2
                ? 'محتاج لاعب تاني على الأقل — ابعت رابط الدعوة اللي فوق.'
                : `مستني ${notReadyNames} يضغطوا «أنا جاهز».`}
            </p>
          )}
        </div>

        {friendsPanel}

        {/* Send Direct Notification Invitation */}
        <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
          <h4 className="text-sm font-black text-white">📨 دعوة طالب مباشر بإشعار</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              className={inputClass}
              placeholder="اسم الطالب المدعو"
            />
            <input
              type="text"
              inputMode="numeric"
              value={inviteComm}
              onChange={(e) => setInviteComm(e.target.value)}
              className={inputClass}
              placeholder="رقم لجنته"
            />
            <button
              type="button"
              disabled={sendingInvite}
              onClick={handleSendInvite}
              className="px-4 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
            >
              {sendingInvite ? 'جاري الإرسال...' : 'إرسال دعوة التحدي 📨'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== VIEW 5: CHALLENGE HUB (CREATE / JOIN / STATS / LEADERBOARD) ====================
  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5 py-2 px-1 sm:px-2 pb-safe text-right">
      {roomOverlays}
      {/* Top Bar */}
      <div className="red-glass-panel holo-border rounded-2xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-[#F4F0F0] text-[#8A0A0A] flex items-center justify-center text-xl font-black shadow-[0_0_20px_rgba(255,75,75,0.4)]">
            ⚔️
          </span>
          <div>
            <h1 className="text-lg sm:text-2xl font-black text-white">ساحة تحدي الأصدقاء</h1>
            <p className="text-xs text-[#E8D6D6]/80 font-bold">
              نافس أصدقاءك في نفس الامتحان مباشرة حسب المشاركين في الغرفة
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onExit}
          className="touch-press px-4 py-2 rounded-2xl bg-[#2A0306] hover:bg-[#D90D0D] border border-[#FF4B4B]/35 text-white text-xs sm:text-sm font-black cursor-pointer"
        >
          ← الرئيسية
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setHubTab('arena')}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black cursor-pointer ${
            hubTab === 'arena'
              ? 'bg-[#F4F0F0] text-[#8A0A0A]'
              : 'bg-[#2A0306]/80 border border-[#FF4B4B]/25 text-[#E8D6D6]'
          }`}
        >
          🏟️ إنشاء / انضمام لغرفة
        </button>
        <button
          type="button"
          onClick={() => {
            setHubTab('stats');
            void fetchChallengeLeaderboard().then(setLeaderboard);
          }}
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black cursor-pointer ${
            hubTab === 'stats'
              ? 'bg-[#F4F0F0] text-[#8A0A0A]'
              : 'bg-[#2A0306]/80 border border-[#FF4B4B]/25 text-[#E8D6D6]'
          }`}
        >
          🏆 المتصدرين والسجل والإحصائيات
        </button>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-xl bg-[#D90D0D]/25 border border-[#FF4B4B]/60 text-white text-xs sm:text-sm font-black">
          {errorMsg}
        </div>
      )}

      {/* Room preview: who is inside and what the room is, before joining. */}
      {joinPreview && (
        <div className="red-glass-panel holo-border rounded-2xl p-4 sm:p-5 space-y-3 border border-[#FF4B4B]/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-white">
              غرفة <span className="font-mono">{joinPreview.code}</span> — {joinPreview.subjectTitle}
            </h3>
            <span className="text-[11px] font-black text-[#E8D6D6]/75">
              {joinPreview.gradeTitle} • {joinPreview.questionCount} سؤال
            </span>
          </div>
          <p className="text-xs font-bold text-[#E8D6D6]/85">
            صاحب الغرفة:{' '}
            {joinPreview.participants.find((p) => p.profileKey === joinPreview.hostKey)?.name || '—'}{' '}
            • {joinPreview.participants.length}/{joinPreview.maxPlayers} لاعب •{' '}
            {joinPreview.participants
              .filter((p) => p.profileKey !== joinPreview.hostKey)
              .map((p) => p.name)
              .join('، ') || 'لسه لوحده'}
          </p>
          {joinPreview.status !== 'LOBBY' && (
            <p className="text-[11px] font-black text-[#FF8D8D]">
              {joinPreview.status === 'CLOSED'
                ? 'الغرفة دي اتقفلت — مينفعش تنضم دلوقتي.'
                : 'الغرفة دي بدأت التحدي بالفعل — مينفعش تنضم دلوقتي.'}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleJoinByCode(joinPreview.code)}
              className="touch-press main-cta-btn shine-sweep px-5 py-2.5 text-xs font-black cursor-pointer"
            >
              دخول الغرفة ←
            </button>
            <button
              type="button"
              onClick={() => setJoinPreview(null)}
              className="touch-press px-4 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/30 text-[#E8D6D6] text-xs font-black cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}


      {pendingJoin && (
        <div className="red-glass-panel holo-border rounded-2xl p-4 sm:p-5 space-y-2 border border-emerald-400/40">
          <h3 className="text-sm sm:text-base font-black text-white">
            {CHALLENGE_JOIN_ERRORS.pending_approval.title}
          </h3>
          <p className="text-xs font-bold text-[#E8D6D6]/85">
            {CHALLENGE_JOIN_ERRORS.pending_approval.body}
          </p>
          <p className="text-[11px] font-bold text-[#E8D6D6]/60">كود الغرفة: {pendingJoin.code}</p>
          <button
            type="button"
            onClick={() => setPendingJoin(null)}
            className="px-4 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
          >
            إلغاء الطلب
          </button>
        </div>
      )}

      {joinError && (
        <div className="red-glass-panel holo-border rounded-2xl p-4 sm:p-5 space-y-3 border border-[#FF4B4B]/50">
          <div className="flex items-start gap-3">
            <span className="text-2xl shrink-0">
              {joinError.code === 'full'
                ? '👥'
                : joinError.code === 'started'
                  ? '⏱️'
                  : joinError.code === 'closed'
                    ? '🔒'
                    : joinError.code === 'network'
                      ? '📴'
                      : joinError.code === 'kicked'
                        ? '🚫'
                        : '🔍'}
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-white">
                {CHALLENGE_JOIN_ERRORS[joinError.code].title}
              </h3>
              <p className="text-xs font-bold text-[#E8D6D6]/85 mt-1">
                {CHALLENGE_JOIN_ERRORS[joinError.code].body}
              </p>
              {joinError.detail && joinError.detail !== CHALLENGE_JOIN_ERRORS[joinError.code].body && (
                <p className="text-[11px] font-bold text-[#E8D6D6]/55 mt-1">{joinError.detail}</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(joinError.code === 'not_found' ||
              joinError.code === 'invalid_code' ||
              joinError.code === 'rate_limited' ||
              joinError.code === 'network') && (
              <button
                type="button"
                onClick={() => setJoinError(null)}
                className="touch-press px-4 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
              >
                جرّب كود تاني
              </button>
            )}
            {(joinError.code === 'closed' ||
              joinError.code === 'started' ||
              joinError.code === 'full') && (
              <button
                type="button"
                onClick={() => {
                  setJoinError(null);
                  setHubTab('arena');
                  document
                    .getElementById('create-room-card')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="touch-press px-4 py-2.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
              >
                اعمل غرفة جديدة ←
              </button>
            )}
            <button
              type="button"
              onClick={() => setJoinError(null)}
              className="touch-press px-3.5 py-2.5 rounded-xl bg-[#2A0306] border border-[#FF4B4B]/30 text-[#E8D6D6] text-xs font-black cursor-pointer"
            >
              تمام
            </button>
          </div>
        </div>
      )}

      {hubTab === 'arena' ? (
        <div className="space-y-5">
          {resumeRoom && (
            <div className="red-glass-panel holo-border rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-white">⏳ عندك غرفة شغالة — ارجع</h3>
                <span className="px-2 py-0.5 rounded-lg bg-[#D90D0D]/30 border border-[#FF4B4B]/50 text-[11px] font-black text-white font-mono">
                  {resumeRoom.code}
                </span>
              </div>
              <p className="text-xs font-bold text-[#E8D6D6]/85">
                {resumeRoom.subjectTitle} • {resumeRoom.participants.length}/{resumeRoom.maxPlayers}{' '}
                لاعب •{' '}
                {resumeRoom.status === 'LOBBY'
                  ? 'في انتظار البدء'
                  : resumeRoom.status === 'PLAYING' || resumeRoom.status === 'COUNTDOWN'
                    ? 'التحدي شغال'
                    : 'خلصت'}
              </p>
              <p className="text-[11px] font-bold text-[#E8D6D6]/70">
                صاحب الغرفة:{' '}
                {resumeRoom.participants.find((p) => p.profileKey === resumeRoom.hostKey)?.name || '—'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRoom(resumeRoom);
                    setResumeRoom(null);
                  }}
                  className="touch-press main-cta-btn shine-sweep px-5 py-2.5 text-xs font-black cursor-pointer"
                >
                  ارجع للغرفة ←
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = resumeRoom;
                    setResumeRoom(null);
                    void leaveChallengeRoom(target.code, myKey);
                    showToast('قفلت الغرفة');
                  }}
                  className="touch-press px-4 py-2.5 rounded-xl bg-[#0D0102] border border-[#FF4B4B]/30 text-[#FF4B4B] text-xs font-black cursor-pointer"
                >
                  اقفلها
                </button>
              </div>
            </div>
          )}
          {/* Pending Invitations Inbox */}
          {invitations.length > 0 && (
            <div className="red-glass-panel holo-border rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-black text-white">
                📨 دعوات تحدي موجهة لك
                <span className="mr-2 px-2 py-0.5 rounded-lg bg-[#D90D0D] text-[11px] font-black text-white">
                  {invitations.length}
                </span>
              </h3>
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="bg-[#2A0306]/70 border border-[#FF4B4B]/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="text-xs space-y-0.5">
                    <p className="font-black text-white">
                      دعوة من {inv.fromName} {commLabel(inv.fromCommittee)}
                    </p>
                    <p className="text-[#E8D6D6]/85">
                      {inv.subjectTitle} • كود: <span className="font-mono font-black">{inv.roomCode}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void dismissChallengeInvitation(myKey, inv.id).then(setInvitations);
                        void handleJoinByCode(inv.roomCode);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-[#F4F0F0] text-[#8A0A0A] text-xs font-black cursor-pointer"
                    >
                      قبول ودخول ←
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void dismissChallengeInvitation(myKey, inv.id).then(setInvitations)
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-[#0D0102] text-[#E8D6D6] text-xs font-bold cursor-pointer"
                    >
                      تجاهل
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {friendsPanel}

          {/* Join By 6-Digit Code Card */}
          <div className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-3">
            <h2 className="text-base sm:text-lg font-black text-white">
              🔑 الانضمام لغرفة تحدي بكود
            </h2>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={`${inputClass} text-center font-mono text-lg tracking-[0.25em] sm:w-56`}
                placeholder="000000"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePreviewRoom()}
                className="touch-press main-cta-btn shine-sweep flex-1 py-3 text-sm font-black cursor-pointer"
              >
                شوف الغرفة وانضم ←
              </button>
            </div>
          </div>

          {/* Create Challenge Room Card */}
          <div id="create-room-card" className="red-glass-panel rounded-2xl p-4 sm:p-6 space-y-4">
            <h2 className="text-base sm:text-lg font-black text-white">
              👑 إنشاء غرفة تحدي جديدة (Host)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">الصف الدراسي</label>
                <select
                  value={createGrade}
                  onChange={(e) => {
                    setCreateGrade(e.target.value as Grade);
                    setCreateSubject('ALL');
                  }}
                  className={inputClass}
                >
                  {(['1', '2', '3'] as Grade[]).map((g) => (
                    <option key={g} value={g}>
                      {GRADE_LABELS[g]} ({allQuestions[g]?.length || 0} سؤال)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">المادة</label>
                <select
                  value={createSubject}
                  onChange={(e) => setCreateSubject(e.target.value as Subject | 'ALL')}
                  className={inputClass}
                >
                  <option value="ALL">كل مواد الصف</option>
                  {createSubjectsList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">الدروس / التركيز</label>
                <select
                  value={createLessonFilter}
                  onChange={(e) => setCreateLessonFilter(e.target.value as 'ALL' | 'IMPORTANT')}
                  className={inputClass}
                >
                  <option value="ALL">كل الدروس وبنك الأسئلة</option>
                  <option value="IMPORTANT">الأسئلة الهامة فقط ⭐</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E8D6D6] mb-1">مستوى الصعوبة</label>
                <select
                  value={createDifficulty}
                  onChange={(e) => setCreateDifficulty(e.target.value as ChallengeDifficulty)}
                  className={inputClass}
                >
                  <option value="easy">سهل</option>
                  <option value="medium">متوازن</option>
                  <option value="hard">صعب (تحدي)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#E8D6D6] mb-1">
                    الأسئلة{challengePoolSize > 0 ? ` (لحد ${challengePoolSize})` : ''}
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={2}
                    max={challengeCountMax}
                    value={createCount}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9]/g, '');
                      setCreateCount(raw === '' ? 0 : Math.min(challengeCountMax, Math.max(0, +raw)));
                    }}
                    onBlur={() => {
                      setCreateCount((prev) => Math.min(challengeCountMax, Math.max(2, prev || 2)));
                    }}
                    className={inputClass}
                  />
                  <div className="mt-1 flex flex-wrap gap-1">
                    {[5, 10, 15, 20, 30].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCreateCount(Math.min(challengeCountMax, c))}
                        className={`touch-press px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                          createCount === Math.min(challengeCountMax, c)
                            ? 'bg-[#F4F0F0] text-[#8A0A0A] border-white'
                            : 'bg-[#0D0102] text-[#E8D6D6] border-[#FF4B4B]/25'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#E8D6D6] mb-1">المدة</label>
                  <select
                    value={createDurationMin}
                    onChange={(e) => setCreateDurationMin(+e.target.value)}
                    className={inputClass}
                  >
                    {[2, 5, 10, 15, 20].map((m) => (
                      <option key={m} value={m}>
                        {m} د
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleCreateRoom}
              className="touch-press main-cta-btn shine-sweep w-full py-3.5 text-sm sm:text-base font-black cursor-pointer"
            >
              {busy ? 'جاري إنشاء الغرفة...' : '⚔️ إنشاء غرفة التحدي وتوليد الكود ←'}
            </button>
          </div>
        </div>
      ) : (
        /* ==================== STATS, H2H, LEADERBOARD & HISTORY ==================== */
        <div className="space-y-5">
          {/* My Challenge Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="red-glass-panel rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-bold text-[#E8D6D6]/75">نسبة الفوز (Win Rate)</span>
              <div className="text-2xl font-black text-white">{myStats.winRate}%</div>
              <span className="text-[11px] font-bold text-emerald-300">
                فزت في {myStats.wins} من {myStats.matches}
              </span>
            </div>
            <div className="red-glass-panel rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-bold text-[#E8D6D6]/75">سلسلة الفوز (Streak)</span>
              <div className="flex items-center gap-2">
                <div className="text-2xl font-black text-[#FF4B4B]">🔥 {myStats.currentStreak}</div>
                <StreakIgnitionFlame streak={myStats.currentStreak} label="فوز" />
              </div>
              <span className="text-[11px] font-bold text-[#E8D6D6]/80">
                أفضل سلسلة: {myStats.bestStreak}
              </span>
            </div>
            <div className="red-glass-panel rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-bold text-[#E8D6D6]/75">معدل الدرجات</span>
              <div className="text-2xl font-black text-white">{myStats.avgPct}%</div>
              <span className="text-[11px] font-bold text-[#E8D6D6]/80">في كل التحديات</span>
            </div>
            <div className="red-glass-panel rounded-2xl p-4 space-y-1">
              <span className="text-[11px] font-bold text-[#E8D6D6]/75">المواجهات المباشرة</span>
              <div className="text-2xl font-black text-white">{myStats.headToHead.length}</div>
              <span className="text-[11px] font-bold text-[#E8D6D6]/80">منافس واجهته</span>
            </div>
          </div>

          {/* Head to Head */}
          {myStats.headToHead.length > 0 && (
            <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm sm:text-base font-black text-white">
                ⚔️ سجل المواجهات المباشرة (Head-to-Head)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {myStats.headToHead.map((h) => (
                  <div
                    key={h.opponentKey}
                    className="bg-[#2A0306]/55 border border-[#FF4B4B]/25 rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-black text-white">{h.opponentName}</p>
                      <p className="text-[11px] text-[#E8D6D6]/70">
                        لجنة #{h.opponentCommittee} • {h.matches} مواجهة
                      </p>
                    </div>
                    <div className="text-xs font-black">
                      <span className="text-emerald-300">فزت {h.myWins}</span>
                      {' • '}
                      <span className="text-[#FF4B4B]">خسرت {h.theirWins}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Global Challenge Leaderboard */}
          <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm sm:text-base font-black text-white">
              🏆 جدول المتصدرين في التحديات (Leaderboard)
            </h3>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-[#E8D6D6]/65 py-4 text-center">
                لم تُسجل تحديات مكتملة في لوحة الصدارة بعد.
              </p>
            ) : (
              <div className="space-y-2">
                {leaderboard.slice(0, 15).map((row, idx) => (
                  <div
                    key={row.profileKey}
                    className="bg-[#2A0306]/45 border border-[#FF4B4B]/20 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-black text-white w-7">
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                      </span>
                      <span className="font-black text-white truncate">{row.name}</span>
                      <span className="text-[11px] text-[#E8D6D6]/70">#{row.committee}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-black shrink-0">
                      <span className="text-emerald-300">{row.wins} فوز</span>
                      <span className="text-[#E8D6D6]">{row.winRate}%</span>
                      <span className="text-[#FF4B4B]">🔥 {row.bestStreak}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Challenge History */}
          <div className="red-glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm sm:text-base font-black text-white">
              📜 سجل تحدياتك السابقة ({history.length})
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-[#E8D6D6]/65 py-4 text-center">
                لم تخض أي تحدي مع الأصدقاء بعد.
              </p>
            ) : (
              <div className="space-y-2.5">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="bg-[#2A0306]/45 border border-[#FF4B4B]/20 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-lg bg-[#F4F0F0] text-[#8A0A0A] font-black">
                          المركز #{h.myRank}
                        </span>
                        <span className="font-black text-white text-sm">{h.subjectTitle}</span>
                      </div>
                      <p className="text-[#E8D6D6]/75">
                        غرفة #{h.roomCode} • {h.totalPlayers} مشاركين • ⏱️{' '}
                        {formatDurationAr(h.myDurationSeconds)}
                      </p>
                    </div>
                    <div className="text-left font-black text-white text-sm">
                      {h.myScore}/{h.maxScore}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ChallengeHub;
