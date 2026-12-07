import { getEligibleQuestions, type ExamPoolConfig } from './examPool'
import type {
  ExamRow,
  Json,
  QuestionDifficulty,
  QuestionRow,
  QuestionType,
} from '../types/database'

export interface ExamQuestionSnapshotItem {
  questionId: string
  orderIndex: number
  questionType: QuestionType
  difficulty: QuestionDifficulty
  topic: string
  prompt: string
  points: number
  negativeMarks: number
  payload: Record<string, Json | undefined>
  optionOrder?: number[]
  subquestionOptionOrders?: Record<string, number[]>
}

export interface ExamQuestionSnapshot {
  version: 1
  generatedAt: string
  totalPoints: number
  questions: ExamQuestionSnapshotItem[]
}

export interface StudentSnapshotQuestion {
  questionId: string
  orderIndex: number
  questionType: QuestionType
  topic: string
  prompt: string
  points: number
  negativeMarks: number
  payload: Record<string, Json | undefined>
}

function getRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1)
    crypto.getRandomValues(arr)
    return arr[0] % maxExclusive
  }
  return Math.floor(Math.random() * maxExclusive)
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = getRandomInt(i + 1)
    const temp = copy[i]
    copy[i] = copy[j]
    copy[j] = temp
  }
  return copy
}

function asRecord(value: Json | undefined): Record<string, Json | undefined> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return { ...(value as Record<string, Json | undefined>) }
  }
  return {}
}

function createShuffledOptionOrder(length: number): number[] {
  const indices = Array.from({ length }, (_, idx) => idx)
  return shuffleArray(indices)
}

/**
 * Samples unique eligible questions respecting optional difficulty/topic target counts,
 * with zero duplicate question IDs per attempt.
 */
export function selectQuestionsForAttempt(
  exam: ExamRow,
  allQuestions: QuestionRow[],
  config: ExamPoolConfig,
): QuestionRow[] {
  const eligible = getEligibleQuestions(allQuestions, config)
  if (eligible.length === 0) {
    return []
  }

  const targetTotal = Math.min(
    eligible.length,
    exam.questions_per_attempt ?? eligible.length,
  )

  const pickedIds = new Set<string>()
  const picked: QuestionRow[] = []

  const addQuestion = (q: QuestionRow) => {
    if (pickedIds.has(q.id) || picked.length >= targetTotal) return
    pickedIds.add(q.id)
    picked.push(q)
  }

  // 1. Satisfy optional difficulty target counts without duplicates
  for (const diff of ['easy', 'medium', 'hard'] as QuestionDifficulty[]) {
    const target = config.targetDifficultyCounts[diff] ?? 0
    if (target <= 0) continue
    const candidates = shuffleArray(
      eligible.filter((q) => q.difficulty === diff && !pickedIds.has(q.id)),
    )
    for (let i = 0; i < Math.min(target, candidates.length); i += 1) {
      addQuestion(candidates[i])
    }
  }

  // 2. Satisfy optional topic target counts without duplicates
  for (const [topic, target] of Object.entries(config.targetTopicCounts)) {
    if (target <= 0) continue
    const alreadyForTopic = picked.filter((q) => q.topic === topic).length
    const needed = Math.max(0, target - alreadyForTopic)
    if (needed === 0) continue
    const candidates = shuffleArray(
      eligible.filter((q) => q.topic === topic && !pickedIds.has(q.id)),
    )
    for (let i = 0; i < Math.min(needed, candidates.length); i += 1) {
      addQuestion(candidates[i])
    }
  }

  // 3. Fill remaining slots from remaining eligible questions
  if (picked.length < targetTotal) {
    const remaining = eligible.filter((q) => !pickedIds.has(q.id))
    const orderedRemaining = exam.randomize_questions
      ? shuffleArray(remaining)
      : remaining
    for (const q of orderedRemaining) {
      if (picked.length >= targetTotal) break
      addQuestion(q)
    }
  }

  return exam.randomize_questions ? shuffleArray(picked) : picked
}

/**
 * Builds an immutable question_snapshot_json payload for exam_attempts.
 * Never includes answer_key_json in the snapshot.
 */
export function buildQuestionSnapshot(
  exam: ExamRow,
  selectedQuestions: QuestionRow[],
): ExamQuestionSnapshot {
  let totalPoints = 0

  const snapshotQuestions: ExamQuestionSnapshotItem[] = selectedQuestions.map(
    (q, orderIndex) => {
      totalPoints += q.points
      const payload = asRecord(q.payload_json)
      let optionOrder: number[] | undefined
      let subquestionOptionOrders: Record<string, number[]> | undefined

      if (
        exam.randomize_options &&
        (q.question_type === 'mcq' || q.question_type === 'multiple_select') &&
        Array.isArray(payload.options)
      ) {
        const opts = payload.options
        optionOrder = createShuffledOptionOrder(opts.length)
        payload.options = optionOrder.map((origIdx) => opts[origIdx])
      }

      if (
        exam.randomize_options &&
        q.question_type === 'case_study' &&
        Array.isArray(payload.subquestions)
      ) {
        const orders: Record<string, number[]> = {}
        payload.subquestions = payload.subquestions.map((rawSq, sqIdx) => {
          const sq = asRecord(rawSq)
          if (sq.type === 'mcq' && Array.isArray(sq.options)) {
            const opts = sq.options
            const sqId = typeof sq.id === 'string' ? sq.id : `sq-${sqIdx}`
            const order = createShuffledOptionOrder(opts.length)
            orders[sqId] = order
            sq.options = order.map((origIdx) => opts[origIdx])
          }
          return sq
        })
        if (Object.keys(orders).length > 0) {
          subquestionOptionOrders = orders
        }
      }

      const item: ExamQuestionSnapshotItem = {
        questionId: q.id,
        orderIndex,
        questionType: q.question_type,
        difficulty: q.difficulty,
        topic: q.topic,
        prompt: q.prompt,
        points: q.points,
        negativeMarks: q.negative_marks,
        payload,
      }

      if (optionOrder) {
        item.optionOrder = optionOrder
      }
      if (subquestionOptionOrders) {
        item.subquestionOptionOrders = subquestionOptionOrders
      }

      return item
    },
  )

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    totalPoints,
    questions: snapshotQuestions,
  }
}

export function serializeQuestionSnapshot(snapshot: ExamQuestionSnapshot): Json {
  return snapshot as unknown as Json
}

export function parseQuestionSnapshot(
  raw: Json | undefined,
): ExamQuestionSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null
  }
  const rec = raw as Record<string, Json | undefined>
  if (!Array.isArray(rec.questions)) {
    return null
  }

  return {
    version: 1,
    generatedAt:
      typeof rec.generatedAt === 'string'
        ? rec.generatedAt
        : new Date().toISOString(),
    totalPoints: typeof rec.totalPoints === 'number' ? rec.totalPoints : 0,
    questions: rec.questions as unknown as ExamQuestionSnapshotItem[],
  }
}

/**
 * Strips internal option-mapping metadata for student-facing rendering
 * while preserving shuffled options and never exposing answer keys.
 */
export function toStudentSnapshotView(
  snapshot: ExamQuestionSnapshot,
): StudentSnapshotQuestion[] {
  return snapshot.questions.map((q) => ({
    questionId: q.questionId,
    orderIndex: q.orderIndex,
    questionType: q.questionType,
    topic: q.topic,
    prompt: q.prompt,
    points: q.points,
    negativeMarks: q.negativeMarks,
    payload: q.payload,
  }))
}
