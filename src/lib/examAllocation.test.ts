import { describe, expect, it } from 'vitest'
import {
  buildQuestionSnapshot,
  parseQuestionSnapshot,
  selectQuestionsForAttempt,
  serializeQuestionSnapshot,
  toStudentSnapshotView,
} from './examAllocation'
import type { ExamPoolConfig } from './examPool'
import type { ExamRow, QuestionRow } from '../types/database'

const baseExam: ExamRow = {
  id: 'exam-1',
  teacher_id: 'teacher-1',
  title: 'Sample Quiz',
  description: null,
  instructions: null,
  status: 'published',
  join_code: 'QZ123456',
  duration_minutes: 30,
  starts_at: null,
  ends_at: null,
  max_attempts: 2,
  questions_per_attempt: 3,
  randomize_questions: true,
  randomize_options: true,
  answer_release_mode: 'immediate',
  answer_release_at: null,
  pool_config_json: {},
  created_at: '2026-12-07T00:00:00Z',
}

const sampleQuestions: QuestionRow[] = [
  {
    id: 'q-1',
    teacher_id: 'teacher-1',
    question_type: 'mcq',
    difficulty: 'easy',
    topic: 'Physics',
    prompt: 'Q1 prompt',
    payload_json: { options: ['A', 'B', 'C', 'D'] },
    answer_key_json: { correctIndex: 0 },
    points: 2,
    negative_marks: 0,
    created_at: '2026-12-07T00:00:00Z',
  },
  {
    id: 'q-2',
    teacher_id: 'teacher-1',
    question_type: 'true_false',
    difficulty: 'medium',
    topic: 'Math',
    prompt: 'Q2 prompt',
    payload_json: {},
    answer_key_json: { answer: true },
    points: 1,
    negative_marks: 0,
    created_at: '2026-12-07T00:00:00Z',
  },
  {
    id: 'q-3',
    teacher_id: 'teacher-1',
    question_type: 'numerical',
    difficulty: 'hard',
    topic: 'Physics',
    prompt: 'Q3 prompt',
    payload_json: {},
    answer_key_json: { target: 42, tolerance: 0 },
    points: 3,
    negative_marks: 0,
    created_at: '2026-12-07T00:00:00Z',
  },
  {
    id: 'q-4',
    teacher_id: 'teacher-1',
    question_type: 'one_word',
    difficulty: 'easy',
    topic: 'Chemistry',
    prompt: 'Q4 prompt',
    payload_json: { caseSensitive: false },
    answer_key_json: { acceptedAnswers: ['neon'] },
    points: 1,
    negative_marks: 0,
    created_at: '2026-12-07T00:00:00Z',
  },
]

describe('examAllocation', () => {
  it('samples unique eligible questions with zero duplicate IDs and respects questions_per_attempt', () => {
    const config: ExamPoolConfig = {
      selectedQuestionIds: ['q-1', 'q-2', 'q-3', 'q-4'],
      targetDifficultyCounts: { easy: 1, medium: 1, hard: 1 },
      targetTopicCounts: {},
    }

    const picked = selectQuestionsForAttempt(baseExam, sampleQuestions, config)
    expect(picked).toHaveLength(3)

    const ids = picked.map((q) => q.id)
    expect(new Set(ids).size).toBe(3)
  })

  it('never leaks answer_key_json into snapshot or student view and preserves optionOrder mapping', () => {
    const snapshot = buildQuestionSnapshot(baseExam, [sampleQuestions[0]])
    expect(snapshot.questions).toHaveLength(1)
    expect(snapshot.questions[0].optionOrder).toHaveLength(4)
    expect(
      (snapshot.questions[0] as unknown as Record<string, unknown>)
        .answer_key_json,
    ).toBeUndefined()

    const studentView = toStudentSnapshotView(snapshot)
    expect(
      (studentView[0] as unknown as Record<string, unknown>).optionOrder,
    ).toBeUndefined()
    expect(
      (studentView[0] as unknown as Record<string, unknown>).answer_key_json,
    ).toBeUndefined()
  })

  it('preserves snapshot unchanged across serialize/parse round-trip (resume behavior)', () => {
    const original = buildQuestionSnapshot(baseExam, sampleQuestions.slice(0, 3))
    const serialized = serializeQuestionSnapshot(original)
    const restored = parseQuestionSnapshot(serialized)

    expect(restored).not.toBeNull()
    expect(restored?.generatedAt).toBe(original.generatedAt)
    expect(restored?.questions.map((q) => q.questionId)).toEqual(
      original.questions.map((q) => q.questionId),
    )
  })
})
