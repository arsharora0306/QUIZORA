import type { ExamAttemptStatus, ExamRow } from '../types/database'

export function canReleaseAnswers(
  exam: Pick<ExamRow, 'answer_release_mode' | 'answer_release_at'>,
  attemptStatus?: ExamAttemptStatus,
  now = new Date(),
): boolean {
  if (attemptStatus === 'in_progress') {
    return false
  }

  if (exam.answer_release_mode === 'immediate') {
    return true
  }

  if (exam.answer_release_mode === 'manual') {
    if (!exam.answer_release_at) return false
    const releasedAt = new Date(exam.answer_release_at)
    return !Number.isNaN(releasedAt.getTime()) && releasedAt <= now
  }

  if (exam.answer_release_mode === 'scheduled') {
    if (!exam.answer_release_at) return false
    const releaseTime = new Date(exam.answer_release_at)
    return !Number.isNaN(releaseTime.getTime()) && releaseTime <= now
  }

  return false
}

export function getAnswerReleaseStatusText(
  exam: Pick<ExamRow, 'answer_release_mode' | 'answer_release_at'>,
): string {
  if (exam.answer_release_mode === 'immediate') {
    return 'Released immediately after submission'
  }
  if (exam.answer_release_mode === 'manual') {
    return exam.answer_release_at
      ? `Manually released on ${new Date(exam.answer_release_at).toLocaleString()}`
      : 'Held for manual teacher release'
  }
  if (exam.answer_release_at) {
    const dt = new Date(exam.answer_release_at)
    return dt <= new Date()
      ? `Released as scheduled (${dt.toLocaleString()})`
      : `Scheduled for release on ${dt.toLocaleString()}`
  }
  return 'Scheduled release time not set'
}
