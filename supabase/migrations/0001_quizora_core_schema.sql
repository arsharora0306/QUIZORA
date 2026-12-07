-- QUIZORA Core Schema Migration
-- Creates profiles, questions, exams, and exam_attempts tables with
-- foreign keys, check constraints, and indexes.
-- Note: RLS policies are intentionally deferred to a subsequent migration.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('teacher', 'student')),
  full_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role
  ON public.profiles (role);

-- 2. questions
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_type text NOT NULL CHECK (
    question_type IN (
      'mcq',
      'multiple_select',
      'numerical',
      'true_false',
      'assertion_reason',
      'case_study',
      'one_word'
    )
  ),
  difficulty text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  topic text NOT NULL,
  prompt text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  answer_key_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  points numeric(6, 2) NOT NULL DEFAULT 1 CHECK (points >= 0),
  negative_marks numeric(6, 2) NOT NULL DEFAULT 0 CHECK (negative_marks >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_questions_teacher_id
  ON public.questions (teacher_id);

CREATE INDEX IF NOT EXISTS idx_questions_teacher_topic_difficulty
  ON public.questions (teacher_id, topic, difficulty);

CREATE INDEX IF NOT EXISTS idx_questions_type
  ON public.questions (question_type);

-- 3. exams
CREATE TABLE IF NOT EXISTS public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  instructions text,
  status text NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'published', 'completed', 'archived')
  ),
  join_code text NOT NULL UNIQUE,
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  max_attempts integer NOT NULL DEFAULT 1 CHECK (max_attempts > 0),
  questions_per_attempt integer CHECK (
    questions_per_attempt IS NULL OR questions_per_attempt > 0
  ),
  randomize_questions boolean NOT NULL DEFAULT false,
  randomize_options boolean NOT NULL DEFAULT false,
  answer_release_mode text NOT NULL DEFAULT 'immediate' CHECK (
    answer_release_mode IN ('immediate', 'manual', 'scheduled')
  ),
  answer_release_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_exams_window CHECK (
    ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at
  )
);

CREATE INDEX IF NOT EXISTS idx_exams_teacher_status
  ON public.exams (teacher_id, status);

CREATE INDEX IF NOT EXISTS idx_exams_join_code
  ON public.exams (join_code);

-- 4. exam_attempts
CREATE TABLE IF NOT EXISTS public.exam_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  student_name text NOT NULL,
  student_identifier text NOT NULL,
  status text NOT NULL DEFAULT 'in_progress' CHECK (
    status IN ('in_progress', 'submitted', 'expired')
  ),
  question_snapshot_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  answers_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  score numeric(8, 2),
  max_score numeric(8, 2),
  percentage numeric(5, 2) CHECK (
    percentage IS NULL OR (percentage >= 0 AND percentage <= 100)
  ),
  accuracy numeric(5, 2) CHECK (
    accuracy IS NULL OR (accuracy >= 0 AND accuracy <= 100)
  ),
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_exam_attempts_submission_time CHECK (
    submitted_at IS NULL OR submitted_at >= started_at
  )
);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_exam_status
  ON public.exam_attempts (exam_id, status);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_student_id
  ON public.exam_attempts (student_id);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_exam_identifier
  ON public.exam_attempts (exam_id, student_identifier);
