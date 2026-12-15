-- ============================================================================
-- EXAM COMMUNITY — Security, RLS, Performance Indexes & 4-Player Challenge SQL
-- Run once in Supabase Dashboard -> SQL Editor (idempotent / safe re-run)
-- Note: Keeps compatibility with existing tables while locking down access.
-- ============================================================================

-- 1) Admin Role Helper & User Roles Table (Supabase Auth integration)
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('student', 'admin')) DEFAULT 'student',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  );
$$;

DROP POLICY IF EXISTS "Users read own role" ON public.user_roles;
CREATE POLICY "Users read own role"
  ON public.user_roles FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

-- 2) Split Questions (public text/options) & Correct Answers (server/admin only)
CREATE TABLE IF NOT EXISTS public.question_bank (
  id TEXT PRIMARY KEY,
  grade TEXT NOT NULL CHECK (grade IN ('1', '2', '3')),
  subject TEXT NOT NULL,
  q_type TEXT NOT NULL CHECK (q_type IN ('MCQ', 'TF', 'ESSAY')),
  question_text TEXT NOT NULL,
  options JSONB,
  context_text TEXT,
  media JSONB,
  is_important BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.question_answers (
  question_id TEXT PRIMARY KEY REFERENCES public.question_bank(id) ON DELETE CASCADE,
  correct_answer TEXT NOT NULL,
  model_answer TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.question_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_answers ENABLE ROW LEVEL SECURITY;

-- Public/students can read questions (without correct_answer!); only admins can write
DROP POLICY IF EXISTS "Public read question_bank" ON public.question_bank;
CREATE POLICY "Public read question_bank"
  ON public.question_bank FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Admins manage question_bank" ON public.question_bank;
CREATE POLICY "Admins manage question_bank"
  ON public.question_bank FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Correct answers strictly restricted to admins (graded via SECURITY DEFINER RPC below)
DROP POLICY IF EXISTS "Admins manage question_answers" ON public.question_answers;
CREATE POLICY "Admins manage question_answers"
  ON public.question_answers FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_question_bank_grade_subject
  ON public.question_bank (grade, subject, q_type);

-- Server-side grading RPC for objective questions
CREATE OR REPLACE FUNCTION public.grade_objective_answers(
  p_answers JSONB -- array of { "questionId": "...", "answer": "..." }
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_qid TEXT;
  v_ans TEXT;
  v_correct TEXT;
  v_score INT := 0;
  v_total INT := 0;
  v_details JSONB := '[]'::JSONB;
BEGIN
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_answers, '[]'::JSONB))
  LOOP
    v_qid := v_item->>'questionId';
    v_ans := COALESCE(TRIM(v_item->>'answer'), '');
    SELECT correct_answer INTO v_correct FROM public.question_answers WHERE question_id = v_qid;
    IF v_correct IS NOT NULL THEN
      v_total := v_total + 1;
      IF v_ans = TRIM(v_correct) THEN
        v_score := v_score + 1;
      END IF;
      v_details := v_details || jsonb_build_object(
        'questionId', v_qid,
        'isCorrect', (v_ans = TRIM(v_correct)),
        'correctAnswer', v_correct
      );
    END IF;
  END LOOP;
  RETURN jsonb_build_object('score', v_score, 'total', v_total, 'details', v_details);
END;
$$;

-- 3) Admin Audit Logs Table
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read audit_logs" ON public.admin_audit_logs;
CREATE POLICY "Admins read audit_logs"
  ON public.admin_audit_logs FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins insert audit_logs" ON public.admin_audit_logs;
CREATE POLICY "Admins insert audit_logs"
  ON public.admin_audit_logs FOR INSERT
  WITH CHECK (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.admin_audit_logs (created_at DESC);

-- 4) Student Profiles & Results Isolation (owner + admin only)
CREATE TABLE IF NOT EXISTS public.student_profiles (
  profile_key TEXT PRIMARY KEY,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  committee TEXT NOT NULL CHECK (char_length(committee) BETWEEN 1 AND 40),
  visit_count INT NOT NULL DEFAULT 1,
  attempts JSONB NOT NULL DEFAULT '[]'::JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students read own profile or admin" ON public.student_profiles;
CREATE POLICY "Students read own profile or admin"
  ON public.student_profiles FOR SELECT
  USING (auth.uid() = auth_user_id OR public.is_admin());

DROP POLICY IF EXISTS "Students upsert own profile" ON public.student_profiles;
CREATE POLICY "Students upsert own profile"
  ON public.student_profiles FOR ALL
  USING (auth.uid() = auth_user_id OR public.is_admin())
  WITH CHECK (auth.uid() = auth_user_id OR public.is_admin());

CREATE INDEX IF NOT EXISTS idx_student_profiles_auth_uid
  ON public.student_profiles (auth_user_id);

-- Idempotent solo exam submissions (prevents duplicate submissions on retry)
CREATE TABLE IF NOT EXISTS public.exam_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT UNIQUE NOT NULL,
  student_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  grade TEXT NOT NULL,
  subject TEXT,
  score NUMERIC NOT NULL,
  max_score NUMERIC NOT NULL,
  percentage NUMERIC NOT NULL CHECK (percentage >= 0 AND percentage <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.exam_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Own exam_submissions only" ON public.exam_submissions;
CREATE POLICY "Own exam_submissions only"
  ON public.exam_submissions FOR ALL
  USING (auth.uid() = student_user_id OR public.is_admin())
  WITH CHECK (auth.uid() = student_user_id OR public.is_admin());

-- 5) Multiplayer 4-Player Challenge Rooms & Atomic Concurrency Lock
CREATE TABLE IF NOT EXISTS public.challenge_rooms (
  code TEXT PRIMARY KEY CHECK (code ~ '^\d{6}$'),
  host_profile_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('LOBBY', 'COUNTDOWN', 'PLAYING', 'FINISHED', 'CLOSED')) DEFAULT 'LOBBY',
  max_players INT NOT NULL CHECK (max_players BETWEEN 2 AND 4) DEFAULT 4,
  grade TEXT NOT NULL,
  subject TEXT,
  difficulty TEXT NOT NULL DEFAULT 'medium',
  question_ids JSONB NOT NULL DEFAULT '[]'::JSONB,
  duration_seconds INT NOT NULL CHECK (duration_seconds BETWEEN 60 AND 7200),
  started_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '2 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.challenge_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL REFERENCES public.challenge_rooms(code) ON DELETE CASCADE,
  profile_key TEXT NOT NULL,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  committee TEXT NOT NULL,
  is_host BOOLEAN NOT NULL DEFAULT FALSE,
  phase TEXT NOT NULL CHECK (phase IN ('WAITING', 'READY', 'PLAYING', 'FINISHED', 'WITHDRAWN')) DEFAULT 'WAITING',
  answered_count INT NOT NULL DEFAULT 0,
  score INT,
  max_score INT,
  duration_seconds INT,
  finished_at TIMESTAMPTZ,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_code, profile_key) -- prevents duplicate user joins
);

CREATE TABLE IF NOT EXISTS public.challenge_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL REFERENCES public.challenge_rooms(code) ON DELETE CASCADE,
  profile_key TEXT NOT NULL,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  answers JSONB NOT NULL DEFAULT '{}'::JSONB,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_code, profile_key) -- idempotent answer sheet & prevents multiple submissions
);

ALTER TABLE public.challenge_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_answers ENABLE ROW LEVEL SECURITY;

-- Participants can only see rooms they joined; never see other players' answers!
DROP POLICY IF EXISTS "Participants read joined rooms" ON public.challenge_rooms;
CREATE POLICY "Participants read joined rooms"
  ON public.challenge_rooms FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.challenge_participants cp
      WHERE cp.room_code = challenge_rooms.code AND cp.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Read room participants if member" ON public.challenge_participants;
CREATE POLICY "Read room participants if member"
  ON public.challenge_participants FOR SELECT
  USING (
    public.is_admin()
    OR auth_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.challenge_participants cp2
      WHERE cp2.room_code = challenge_participants.room_code AND cp2.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Own challenge answers only" ON public.challenge_answers;
CREATE POLICY "Own challenge answers only"
  ON public.challenge_answers FOR ALL
  USING (auth.uid() = auth_user_id OR public.is_admin())
  WITH CHECK (auth.uid() = auth_user_id OR public.is_admin());

-- Atomic Row-Locking Join RPC (prevents 5th player race condition & post-start joins)
CREATE OR REPLACE FUNCTION public.join_challenge_room_tx(
  p_code TEXT,
  p_profile_key TEXT,
  p_name TEXT,
  p_committee TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room public.challenge_rooms%ROWTYPE;
  v_count INT;
BEGIN
  SELECT * INTO v_room
  FROM public.challenge_rooms
  WHERE code = TRIM(p_code)
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'كود الغرفة غير موجود.');
  END IF;

  IF v_room.status = 'CLOSED' OR NOW() > v_room.expires_at THEN
    RETURN jsonb_build_object('error', 'كود التحدي منتهي الصلاحية أو تم إغلاق الغرفة.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.challenge_participants
    WHERE room_code = v_room.code AND profile_key = p_profile_key
  ) THEN
    IF v_room.status IN ('PLAYING', 'COUNTDOWN') THEN
      RETURN jsonb_build_object('ok', TRUE, 'reconnected', TRUE);
    END IF;
    RETURN jsonb_build_object('error', 'لا يمكن دخول نفس الحساب مرتين في نفس الغرفة.');
  END IF;

  IF v_room.status <> 'LOBBY' THEN
    RETURN jsonb_build_object('error', 'التحدي قد بدأ بالفعل، لا يمكن الانضمام بعد البداية.');
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.challenge_participants
  WHERE room_code = v_room.code;

  IF v_count >= v_room.max_players THEN
    RETURN jsonb_build_object('error', 'الغرفة ممتلئة بالفعل (الحد الأقصى للغرفة مكتمل).');
  END IF;

  INSERT INTO public.challenge_participants (
    room_code, profile_key, auth_user_id, display_name, committee, is_host, phase
  ) VALUES (
    v_room.code, p_profile_key, auth.uid(), TRIM(p_name), TRIM(p_committee), FALSE, 'WAITING'
  );

  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

-- Scheduled cleanup function for expired rooms
CREATE OR REPLACE FUNCTION public.cleanup_expired_challenge_rooms()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INT;
BEGIN
  UPDATE public.challenge_rooms
  SET status = 'CLOSED'
  WHERE status <> 'CLOSED' AND expires_at < NOW();

  DELETE FROM public.challenge_rooms
  WHERE expires_at < (NOW() - INTERVAL '24 hours');
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_challenge_rooms_expires
  ON public.challenge_rooms (status, expires_at);

CREATE INDEX IF NOT EXISTS idx_challenge_participants_room
  ON public.challenge_participants (room_code, score DESC NULLS LAST, duration_seconds ASC NULLS LAST);

-- 6) Performance Index for existing app_state table + Realtime publication
CREATE INDEX IF NOT EXISTS idx_app_state_updated_at
  ON public.app_state (updated_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'app_state'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.app_state;
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
