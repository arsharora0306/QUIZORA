import type {
  ExamRow,
  Json,
  QuestionDifficulty,
  QuestionRow,
} from '../types/database'

export interface ExamPoolConfig {
  selectedQuestionIds: string[]
  targetDifficultyCounts: Partial<Record<QuestionDifficulty, number>>
  targetTopicCounts: Record<string, number>
}

export interface PoolEligibilityReport {
  eligibleQuestions: QuestionRow[]
  eligibleCount: number
  requiredCount: number | null
  hasEnoughQuestions: boolean
  shortfall: number
  difficultyBreakdown: Record<QuestionDifficulty, number>
  topicBreakdown: Record<string, number>
  targetWarnings: string[]
}

export function parseExamPoolConfig(raw: Json | undefined): ExamPoolConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      selectedQuestionIds: [],
      targetDifficultyCounts: {},
      targetTopicCounts: {},
    }
  }

  const record = raw as Record<string, Json | undefined>

  const selectedQuestionIds = Array.isArray(record.selectedQuestionIds)
    ? record.selectedQuestionIds.filter(
        (item): item is string => typeof item === 'string',
      )
    : []

  const targetDifficultyCounts: Partial<Record<QuestionDifficulty, number>> = {}
  if (
    record.targetDifficultyCounts &&
    typeof record.targetDifficultyCounts === 'object' &&
    !Array.isArray(record.targetDifficultyCounts)
  ) {
    const diffRec = record.targetDifficultyCounts as Record<
      string,
      Json | undefined
    >
    for (const key of ['easy', 'medium', 'hard'] as QuestionDifficulty[]) {
      const val = diffRec[key]
      if (typeof val === 'number' && Number.isInteger(val) && val >= 0) {
        targetDifficultyCounts[key] = val
      }
    }
  }

  const targetTopicCounts: Record<string, number> = {}
  if (
    record.targetTopicCounts &&
    typeof record.targetTopicCounts === 'object' &&
    !Array.isArray(record.targetTopicCounts)
  ) {
    const topicRec = record.targetTopicCounts as Record<string, Json | undefined>
    for (const [topic, val] of Object.entries(topicRec)) {
      if (typeof val === 'number' && Number.isInteger(val) && val >= 0) {
        targetTopicCounts[topic] = val
      }
    }
  }

  return {
    selectedQuestionIds,
    targetDifficultyCounts,
    targetTopicCounts,
  }
}

export function serializeExamPoolConfig(config: ExamPoolConfig): Json {
  const cleanDiff: Record<string, number> = {}
  for (const key of ['easy', 'medium', 'hard'] as QuestionDifficulty[]) {
    const val = config.targetDifficultyCounts[key]
    if (typeof val === 'number' && Number.isInteger(val) && val > 0) {
      cleanDiff[key] = val
    }
  }

  const cleanTopics: Record<string, number> = {}
  for (const [topic, val] of Object.entries(config.targetTopicCounts)) {
    if (topic.trim() && typeof val === 'number' && Number.isInteger(val) && val > 0) {
      cleanTopics[topic.trim()] = val
    }
  }

  return {
    selectedQuestionIds: [...new Set(config.selectedQuestionIds)],
    targetDifficultyCounts: cleanDiff,
    targetTopicCounts: cleanTopics,
  }
}

export function getEligibleQuestions(
  allQuestions: QuestionRow[],
  config: ExamPoolConfig,
): QuestionRow[] {
  const selectedSet = new Set(config.selectedQuestionIds)
  return allQuestions.filter((q) => selectedSet.has(q.id))
}

export function evaluatePoolEligibility(
  exam: ExamRow,
  allQuestions: QuestionRow[],
  config: ExamPoolConfig,
): PoolEligibilityReport {
  const eligibleQuestions = getEligibleQuestions(allQuestions, config)
  const eligibleCount = eligibleQuestions.length
  const requiredCount = exam.questions_per_attempt

  const hasEnoughQuestions =
    requiredCount === null ? eligibleCount > 0 : eligibleCount >= requiredCount

  const shortfall =
    requiredCount === null
      ? eligibleCount === 0
        ? 1
        : 0
      : Math.max(0, requiredCount - eligibleCount)

  const difficultyBreakdown: Record<QuestionDifficulty, number> = {
    easy: 0,
    medium: 0,
    hard: 0,
  }
  const topicBreakdown: Record<string, number> = {}

  for (const q of eligibleQuestions) {
    difficultyBreakdown[q.difficulty] += 1
    topicBreakdown[q.topic] = (topicBreakdown[q.topic] ?? 0) + 1
  }

  const targetWarnings: string[] = []
  for (const diff of ['easy', 'medium', 'hard'] as QuestionDifficulty[]) {
    const target = config.targetDifficultyCounts[diff] ?? 0
    if (target > difficultyBreakdown[diff]) {
      targetWarnings.push(
        `Target ${diff} count (${target}) exceeds available eligible ${diff} questions (${difficultyBreakdown[diff]}).`,
      )
    }
  }

  for (const [topic, target] of Object.entries(config.targetTopicCounts)) {
    if (target > (topicBreakdown[topic] ?? 0)) {
      targetWarnings.push(
        `Target "${topic}" count (${target}) exceeds available eligible questions (${topicBreakdown[topic] ?? 0}).`,
      )
    }
  }

  return {
    eligibleQuestions,
    eligibleCount,
    requiredCount,
    hasEnoughQuestions,
    shortfall,
    difficultyBreakdown,
    topicBreakdown,
    targetWarnings,
  }
}
