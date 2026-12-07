-- QUIZORA Exam Pool Configuration Migration
-- Adds pool_config_json to public.exams for storing selected question IDs
-- and optional target difficulty/topic distribution counts.

ALTER TABLE public.exams
  ADD COLUMN IF NOT EXISTS pool_config_json jsonb NOT NULL DEFAULT '{}'::jsonb;
