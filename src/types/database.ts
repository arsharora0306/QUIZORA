import type { UserRole } from './auth'

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type QuestionType =
  | 'mcq'
  | 'multiple_select'
  | 'numerical'
  | 'true_false'
  | 'assertion_reason'
  | 'case_study'
  | 'one_word'

export type QuestionDifficulty = 'easy' | 'medium' | 'hard'

export type ExamStatus = 'draft' | 'published' | 'completed' | 'archived'

export type AnswerReleaseMode = 'immediate' | 'manual' | 'scheduled'

export type ExamAttemptStatus = 'in_progress' | 'submitted' | 'expired'

export interface ProfileRow {
  id: string
  role: UserRole
  full_name: string
  created_at: string
}

export interface QuestionRow {
  id: string
  teacher_id: string
  question_type: QuestionType
  difficulty: QuestionDifficulty
  topic: string
  prompt: string
  payload_json: Json
  answer_key_json: Json
  points: number
  negative_marks: number
  created_at: string
}

export interface ExamRow {
  id: string
  teacher_id: string
  title: string
  description: string | null
  instructions: string | null
  status: ExamStatus
  join_code: string
  duration_minutes: number
  starts_at: string | null
  ends_at: string | null
  max_attempts: number
  questions_per_attempt: number | null
  randomize_questions: boolean
  randomize_options: boolean
  answer_release_mode: AnswerReleaseMode
  answer_release_at: string | null
  pool_config_json: Json
  created_at: string
}

export interface ExamAttemptRow {
  id: string
  exam_id: string
  student_id: string | null
  student_name: string
  student_identifier: string
  status: ExamAttemptStatus
  question_snapshot_json: Json
  answers_json: Json
  score: number | null
  max_score: number | null
  percentage: number | null
  accuracy: number | null
  started_at: string
  submitted_at: string | null
  created_at: string
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow
        Insert: Omit<ProfileRow, 'created_at'> & { created_at?: string }
        Update: Partial<Omit<ProfileRow, 'id'>>
      }
      questions: {
        Row: QuestionRow
        Insert: Omit<QuestionRow, 'id' | 'created_at' | 'payload_json' | 'answer_key_json' | 'points' | 'negative_marks'> & {
          id?: string
          payload_json?: Json
          answer_key_json?: Json
          points?: number
          negative_marks?: number
          created_at?: string
        }
        Update: Partial<Omit<QuestionRow, 'id'>>
      }
      exams: {
        Row: ExamRow
        Insert: Omit<
          ExamRow,
          | 'id'
          | 'status'
          | 'max_attempts'
          | 'randomize_questions'
          | 'randomize_options'
          | 'answer_release_mode'
          | 'created_at'
          | 'description'
          | 'instructions'
          | 'starts_at'
          | 'ends_at'
          | 'questions_per_attempt'
          | 'answer_release_at'
          | 'pool_config_json'
        > & {
          id?: string
          description?: string | null
          instructions?: string | null
          status?: ExamStatus
          starts_at?: string | null
          ends_at?: string | null
          max_attempts?: number
          questions_per_attempt?: number | null
          randomize_questions?: boolean
          randomize_options?: boolean
          answer_release_mode?: AnswerReleaseMode
          answer_release_at?: string | null
          pool_config_json?: Json
          created_at?: string
        }
        Update: Partial<Omit<ExamRow, 'id'>>
      }
      exam_attempts: {
        Row: ExamAttemptRow
        Insert: Omit<
          ExamAttemptRow,
          | 'id'
          | 'student_id'
          | 'status'
          | 'question_snapshot_json'
          | 'answers_json'
          | 'score'
          | 'max_score'
          | 'percentage'
          | 'accuracy'
          | 'started_at'
          | 'submitted_at'
          | 'created_at'
        > & {
          id?: string
          student_id?: string | null
          status?: ExamAttemptStatus
          question_snapshot_json?: Json
          answers_json?: Json
          score?: number | null
          max_score?: number | null
          percentage?: number | null
          accuracy?: number | null
          started_at?: string
          submitted_at?: string | null
          created_at?: string
        }
        Update: Partial<Omit<ExamAttemptRow, 'id'>>
      }
    }
  }
}
