-- QUIZORA RLS Policies and Auth Profile Trigger Migration
-- Enables Row Level Security on all core tables, creates the auth.users
-- profile provisioning trigger, and defines least-privilege RLS policies.

-- 1. Enable Row Level Security on all core tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;

-- 2. Auth user -> profile provisioning trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role text;
  resolved_name text;
BEGIN
  requested_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'student');

  -- Safely default to 'student' unless an explicit valid 'teacher' role is provided
  IF requested_role NOT IN ('teacher', 'student') THEN
    requested_role := 'student';
  END IF;

  resolved_name := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'User'
  );

  INSERT INTO public.profiles (id, role, full_name)
  VALUES (NEW.id, requested_role, resolved_name)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 3. RLS Policies: profiles
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

-- 4. RLS Policies: questions (teacher CRUD on own rows)
DROP POLICY IF EXISTS questions_teacher_select ON public.questions;
CREATE POLICY questions_teacher_select
  ON public.questions
  FOR SELECT
  TO authenticated
  USING (teacher_id = auth.uid());

DROP POLICY IF EXISTS questions_teacher_insert ON public.questions;
CREATE POLICY questions_teacher_insert
  ON public.questions
  FOR INSERT
  TO authenticated
  WITH CHECK (teacher_id = auth.uid());

DROP POLICY IF EXISTS questions_teacher_update ON public.questions;
CREATE POLICY questions_teacher_update
  ON public.questions
  FOR UPDATE
  TO authenticated
  USING (teacher_id = auth.uid())
  WITH CHECK (teacher_id = auth.uid());

DROP POLICY IF EXISTS questions_teacher_delete ON public.questions;
CREATE POLICY questions_teacher_delete
  ON public.questions
  FOR DELETE
  TO authenticated
  USING (teacher_id = auth.uid());

-- 5. RLS Policies: exams (teacher CRUD on own rows; students read published)
DROP POLICY IF EXISTS exams_teacher_select ON public.exams;
CREATE POLICY exams_teacher_select
  ON public.exams
  FOR SELECT
  TO authenticated
  USING (teacher_id = auth.uid());

DROP POLICY IF EXISTS exams_teacher_insert ON public.exams;
CREATE POLICY exams_teacher_insert
  ON public.exams
  FOR INSERT
  TO authenticated
  WITH CHECK (teacher_id = auth.uid());

DROP POLICY IF EXISTS exams_teacher_update ON public.exams;
CREATE POLICY exams_teacher_update
  ON public.exams
  FOR UPDATE
  TO authenticated
  USING (teacher_id = auth.uid())
  WITH CHECK (teacher_id = auth.uid());

DROP POLICY IF EXISTS exams_teacher_delete ON public.exams;
CREATE POLICY exams_teacher_delete
  ON public.exams
  FOR DELETE
  TO authenticated
  USING (teacher_id = auth.uid());

DROP POLICY IF EXISTS exams_student_select_published ON public.exams;
CREATE POLICY exams_student_select_published
  ON public.exams
  FOR SELECT
  TO authenticated
  USING (status = 'published');

-- 6. RLS Policies: exam_attempts
-- Teachers can read attempts for exams they own
DROP POLICY IF EXISTS exam_attempts_teacher_select ON public.exam_attempts;
CREATE POLICY exam_attempts_teacher_select
  ON public.exam_attempts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.exams e
      WHERE e.id = exam_attempts.exam_id
        AND e.teacher_id = auth.uid()
    )
  );

-- Students can read, insert, and update only their own attempts
DROP POLICY IF EXISTS exam_attempts_student_select_own ON public.exam_attempts;
CREATE POLICY exam_attempts_student_select_own
  ON public.exam_attempts
  FOR SELECT
  TO authenticated
  USING (student_id = auth.uid());

DROP POLICY IF EXISTS exam_attempts_student_insert_own ON public.exam_attempts;
CREATE POLICY exam_attempts_student_insert_own
  ON public.exam_attempts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.exams e
      WHERE e.id = exam_attempts.exam_id
        AND e.status = 'published'
    )
  );

DROP POLICY IF EXISTS exam_attempts_student_update_own ON public.exam_attempts;
CREATE POLICY exam_attempts_student_update_own
  ON public.exam_attempts
  FOR UPDATE
  TO authenticated
  USING (student_id = auth.uid())
  WITH CHECK (student_id = auth.uid());
