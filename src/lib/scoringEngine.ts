import type { AttemptAnswersState, AttemptAnswerValue } from '../hooks/useExamSession'
import type { ExamQuestionSnapshot, ExamQuestionSnapshotItem } from './examAllocation'
import type { Json, QuestionType } from '../types/database'

export type QuestionScoreStatus =
  | 'correct'
  | 'partial'
  | 'wrong'
  | 'unanswered'

export interface QuestionScoreBreakdown {
  questionId: string
  questionType: QuestionType
  status: QuestionScoreStatus
  earnedPoints: number
  maxPoints: number
  negativeApplied: number
}

export interface AttemptScoreResult {
  score: number
  max_score: number
  percentage: number
  accuracy: number
  answeredCount: number
  correctCount: number
  partialCount: number
  wrongCount: number
  unansweredCount: number
  breakdown: QuestionScoreBreakdown[]
}

export interface ScoreAttemptInput {
  snapshot: ExamQuestionSnapshot
  answersState: AttemptAnswersState | Json
  answerKeysByQuestionId: Record<string, Json>
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function clamp(min: number, max: number, value: number): number {
  return Math.max(min, Math.min(max, value))
}

function asRecord(value: Json | undefined): Record<string, Json | undefined> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>
  }
  return {}
}

function extractResponses(
  answersState: AttemptAnswersState | Json,
): Record<string, AttemptAnswerValue> {
  if (!answersState || typeof answersState !== 'object' || Array.isArray(answersState)) {
    return {}
  }
  const rec = answersState as unknown as Record<string, unknown>
  if (rec.responses && typeof rec.responses === 'object' && !Array.isArray(rec.responses)) {
    return rec.responses as Record<string, AttemptAnswerValue>
  }
  return {}
}

function normalizeOneWord(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function isUnansweredValue(
  question: ExamQuestionSnapshotItem,
  response: AttemptAnswerValue | undefined,
): boolean {
  if (response === undefined || response === null) return true
  if (question.questionType === 'mcq') return typeof response !== 'number'
  if (question.questionType === 'multiple_select') {
    return !Array.isArray(response) || response.length === 0
  }
  if (question.questionType === 'true_false') return typeof response !== 'boolean'
  if (
    question.questionType === 'numerical' ||
    question.questionType === 'one_word' ||
    question.questionType === 'assertion_reason'
  ) {
    return typeof response !== 'string' || response.trim().length === 0
  }
  if (question.questionType === 'case_study') {
    if (typeof response !== 'object' || Array.isArray(response)) return true
    return !Object.values(response).some((v) =>
      typeof v === 'string' ? v.trim().length > 0 : v !== undefined,
    )
  }
  return true
}

function scoreMcq(
  item: ExamQuestionSnapshotItem,
  response: AttemptAnswerValue | undefined,
  answerKey: Record<string, Json | undefined>,
): QuestionScoreBreakdown {
  if (typeof response !== 'number') {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'unanswered',
      earnedPoints: 0,
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  const originalIndex = item.optionOrder
    ? item.optionOrder[response]
    : response
  const correctIndex =
    typeof answerKey.correctIndex === 'number' ? answerKey.correctIndex : -1

  if (originalIndex === correctIndex) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'correct',
      earnedPoints: round2(item.points),
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  return {
    questionId: item.questionId,
    questionType: item.questionType,
    status: 'wrong',
    earnedPoints: round2(-item.negativeMarks),
    maxPoints: item.points,
    negativeApplied: item.negativeMarks,
  }
}

function scoreMultipleSelect(
  item: ExamQuestionSnapshotItem,
  response: AttemptAnswerValue | undefined,
  answerKey: Record<string, Json | undefined>,
): QuestionScoreBreakdown {
  if (!Array.isArray(response) || response.length === 0) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'unanswered',
      earnedPoints: 0,
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  const selectedOriginal = [
    ...new Set(
      response
        .map((dispIdx) =>
          item.optionOrder ? item.optionOrder[dispIdx] : dispIdx,
        )
        .filter((idx): idx is number => typeof idx === 'number'),
    ),
  ]

  const correctIndices = Array.isArray(answerKey.correctIndices)
    ? answerKey.correctIndices.filter((n): n is number => typeof n === 'number')
    : []
  const correctSet = new Set(correctIndices)

  const scoringMode =
    answerKey.scoringMode === 'exact' || answerKey.scoringMode === 'partial'
      ? answerKey.scoringMode
      : item.payload.scoringMode === 'partial'
        ? 'partial'
        : 'exact'

  const hasWrongSelection = selectedOriginal.some((idx) => !correctSet.has(idx))
  const selectedCorrectCount = selectedOriginal.filter((idx) =>
    correctSet.has(idx),
  ).length
  const isExactMatch =
    !hasWrongSelection &&
    correctSet.size > 0 &&
    selectedCorrectCount === correctSet.size

  if (isExactMatch) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'correct',
      earnedPoints: round2(item.points),
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  if (scoringMode === 'partial' && !hasWrongSelection && selectedCorrectCount > 0) {
    const partialEarned = round2(
      (selectedCorrectCount / correctSet.size) * item.points,
    )
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'partial',
      earnedPoints: partialEarned,
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  return {
    questionId: item.questionId,
    questionType: item.questionType,
    status: 'wrong',
    earnedPoints: round2(-item.negativeMarks),
    maxPoints: item.points,
    negativeApplied: item.negativeMarks,
  }
}

function scoreNumerical(
  item: ExamQuestionSnapshotItem,
  response: AttemptAnswerValue | undefined,
  answerKey: Record<string, Json | undefined>,
): QuestionScoreBreakdown {
  if (typeof response !== 'string' || response.trim() === '') {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'unanswered',
      earnedPoints: 0,
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  const studentVal = Number(response.trim())
  const target = typeof answerKey.target === 'number' ? answerKey.target : NaN
  const tolerance =
    typeof answerKey.tolerance === 'number' && answerKey.tolerance >= 0
      ? answerKey.tolerance
      : 0

  if (
    Number.isFinite(studentVal) &&
    Number.isFinite(target) &&
    Math.abs(studentVal - target) <= tolerance
  ) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'correct',
      earnedPoints: round2(item.points),
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  return {
    questionId: item.questionId,
    questionType: item.questionType,
    status: 'wrong',
    earnedPoints: round2(-item.negativeMarks),
    maxPoints: item.points,
    negativeApplied: item.negativeMarks,
  }
}

function scoreTrueFalse(
  item: ExamQuestionSnapshotItem,
  response: AttemptAnswerValue | undefined,
  answerKey: Record<string, Json | undefined>,
): QuestionScoreBreakdown {
  if (typeof response !== 'boolean') {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'unanswered',
      earnedPoints: 0,
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  if (response === Boolean(answerKey.answer)) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'correct',
      earnedPoints: round2(item.points),
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  return {
    questionId: item.questionId,
    questionType: item.questionType,
    status: 'wrong',
    earnedPoints: round2(-item.negativeMarks),
    maxPoints: item.points,
    negativeApplied: item.negativeMarks,
  }
}

function scoreAssertionReason(
  item: ExamQuestionSnapshotItem,
  response: AttemptAnswerValue | undefined,
  answerKey: Record<string, Json | undefined>,
): QuestionScoreBreakdown {
  if (typeof response !== 'string' || response.trim() === '') {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'unanswered',
      earnedPoints: 0,
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  const normalizedResponse = response.trim().toUpperCase()
  const correctOption =
    typeof answerKey.correctOption === 'string'
      ? answerKey.correctOption.trim().toUpperCase()
      : ''

  if (normalizedResponse === correctOption) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'correct',
      earnedPoints: round2(item.points),
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  return {
    questionId: item.questionId,
    questionType: item.questionType,
    status: 'wrong',
    earnedPoints: round2(-item.negativeMarks),
    maxPoints: item.points,
    negativeApplied: item.negativeMarks,
  }
}

function scoreOneWord(
  item: ExamQuestionSnapshotItem,
  response: AttemptAnswerValue | undefined,
  answerKey: Record<string, Json | undefined>,
): QuestionScoreBreakdown {
  if (typeof response !== 'string' || response.trim() === '') {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'unanswered',
      earnedPoints: 0,
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  const normalizedStudent = normalizeOneWord(response)
  const accepted = Array.isArray(answerKey.acceptedAnswers)
    ? answerKey.acceptedAnswers
        .filter((v): v is string => typeof v === 'string')
        .map(normalizeOneWord)
    : []

  if (accepted.includes(normalizedStudent)) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'correct',
      earnedPoints: round2(item.points),
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  return {
    questionId: item.questionId,
    questionType: item.questionType,
    status: 'wrong',
    earnedPoints: round2(-item.negativeMarks),
    maxPoints: item.points,
    negativeApplied: item.negativeMarks,
  }
}

function scoreCaseStudy(
  item: ExamQuestionSnapshotItem,
  response: AttemptAnswerValue | undefined,
  answerKey: Record<string, Json | undefined>,
): QuestionScoreBreakdown {
  if (
    !response ||
    typeof response !== 'object' ||
    Array.isArray(response) ||
    isUnansweredValue(item, response)
  ) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'unanswered',
      earnedPoints: 0,
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  const subAnswers = Array.isArray(answerKey.answers)
    ? answerKey.answers.map((a) => asRecord(a))
    : []

  if (subAnswers.length === 0) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'unanswered',
      earnedPoints: 0,
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  const subResponses = response as Record<string, number | boolean | string>
  let correctSubCount = 0

  for (const ans of subAnswers) {
    const sqId = typeof ans.id === 'string' ? ans.id : ''
    const sqType = typeof ans.type === 'string' ? ans.type : ''
    const studentVal = subResponses[sqId]
    if (studentVal === undefined || studentVal === null) continue

    if (sqType === 'mcq' && typeof studentVal === 'number') {
      const order = item.subquestionOptionOrders?.[sqId]
      const originalIdx = order ? order[studentVal] : studentVal
      if (originalIdx === ans.correctIndex) {
        correctSubCount += 1
      }
    } else if (sqType === 'true_false' && typeof studentVal === 'boolean') {
      if (studentVal === Boolean(ans.answer)) {
        correctSubCount += 1
      }
    } else if (sqType === 'numerical' && typeof studentVal === 'string') {
      const numVal = Number(studentVal.trim())
      const target = typeof ans.target === 'number' ? ans.target : NaN
      const tol =
        typeof ans.tolerance === 'number' && ans.tolerance >= 0
          ? ans.tolerance
          : 0
      if (
        studentVal.trim() !== '' &&
        Number.isFinite(numVal) &&
        Number.isFinite(target) &&
        Math.abs(numVal - target) <= tol
      ) {
        correctSubCount += 1
      }
    } else if (sqType === 'one_word' && typeof studentVal === 'string') {
      const norm = normalizeOneWord(studentVal)
      const accepted = Array.isArray(ans.acceptedAnswers)
        ? ans.acceptedAnswers
            .filter((v): v is string => typeof v === 'string')
            .map(normalizeOneWord)
        : []
      if (norm && accepted.includes(norm)) {
        correctSubCount += 1
      }
    }
  }

  if (correctSubCount === subAnswers.length) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'correct',
      earnedPoints: round2(item.points),
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  if (correctSubCount > 0) {
    return {
      questionId: item.questionId,
      questionType: item.questionType,
      status: 'partial',
      earnedPoints: round2((correctSubCount / subAnswers.length) * item.points),
      maxPoints: item.points,
      negativeApplied: 0,
    }
  }

  return {
    questionId: item.questionId,
    questionType: item.questionType,
    status: 'wrong',
    earnedPoints: round2(-item.negativeMarks),
    maxPoints: item.points,
    negativeApplied: item.negativeMarks,
  }
}

export function scoreAttempt({
  snapshot,
  answersState,
  answerKeysByQuestionId,
}: ScoreAttemptInput): AttemptScoreResult {
  const responses = extractResponses(answersState)
  const breakdown: QuestionScoreBreakdown[] = []

  for (const item of snapshot.questions) {
    const response = responses[item.questionId]
    const answerKey = asRecord(answerKeysByQuestionId[item.questionId])

    if (isUnansweredValue(item, response)) {
      breakdown.push({
        questionId: item.questionId,
        questionType: item.questionType,
        status: 'unanswered',
        earnedPoints: 0,
        maxPoints: item.points,
        negativeApplied: 0,
      })
      continue
    }

    switch (item.questionType) {
      case 'mcq':
        breakdown.push(scoreMcq(item, response, answerKey))
        break
      case 'multiple_select':
        breakdown.push(scoreMultipleSelect(item, response, answerKey))
        break
      case 'numerical':
        breakdown.push(scoreNumerical(item, response, answerKey))
        break
      case 'true_false':
        breakdown.push(scoreTrueFalse(item, response, answerKey))
        break
      case 'assertion_reason':
        breakdown.push(scoreAssertionReason(item, response, answerKey))
        break
      case 'one_word':
        breakdown.push(scoreOneWord(item, response, answerKey))
        break
      case 'case_study':
        breakdown.push(scoreCaseStudy(item, response, answerKey))
        break
    }
  }

  const maxScore = round2(
    breakdown.reduce((sum, item) => sum + item.maxPoints, 0),
  )
  const rawScore = round2(
    breakdown.reduce((sum, item) => sum + item.earnedPoints, 0),
  )

  const correctCount = breakdown.filter((b) => b.status === 'correct').length
  const partialCount = breakdown.filter((b) => b.status === 'partial').length
  const wrongCount = breakdown.filter((b) => b.status === 'wrong').length
  const unansweredCount = breakdown.filter(
    (b) => b.status === 'unanswered',
  ).length
  const answeredCount = breakdown.length - unansweredCount

  const percentage =
    maxScore > 0 ? clamp(0, 100, round2((Math.max(0, rawScore) / maxScore) * 100)) : 0

  const accuracy =
    answeredCount > 0
      ? clamp(0, 100, round2((correctCount / answeredCount) * 100))
      : 0

  return {
    score: rawScore,
    max_score: maxScore,
    percentage,
    accuracy,
    answeredCount,
    correctCount,
    partialCount,
    wrongCount,
    unansweredCount,
    breakdown,
  }
}
