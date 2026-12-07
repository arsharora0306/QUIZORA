import { useCallback, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { canReleaseAnswers } from '../lib/answerRelease'
import {
  getVaultBookmarks,
  toggleVaultBookmark,
  type VaultBookmarksMap,
} from '../lib/answerVaultStorage'
import {
  parseQuestionSnapshot,
  type ExamQuestionSnapshot,
} from '../lib/examAllocation'
import { findLocalAttemptById } from '../lib/localExamStore'
import { scoreAttempt, type AttemptScoreResult } from '../lib/scoringEngine'
import { supabase } from '../lib/supabase'
import type { ExamAttemptRow, ExamRow, Json } from '../types/database'
import { useAuth } from './useAuth'
import { getActiveAttemptStorageKey } from './useExamAttemptAllocation'

export interface AnswerVaultEntry {
  attempt: ExamAttemptRow
  exam: ExamRow | null
  snapshot: ExamQuestionSnapshot | null
  answersReleased: boolean
  releasedKeys: Record<string, Json> | null
  scoreResult: AttemptScoreResult | null
}

function getCachedLocalAttempts(): Array<{
  exam: ExamRow
  questions: Array<{ id: string; answer_key_json: Json }>
  attempt: ExamAttemptRow
}> {
  if (typeof window === 'undefined') return []
  const results: Array<{
    exam: ExamRow
    questions: Array<{ id: string; answer_key_json: Json }>
    attempt: ExamAttemptRow
  }> = []

  try {
    const prefix = getActiveAttemptStorageKey('')
    const examsById: Record<
      string,
      { exam: ExamRow; questions: Array<{ id: string; answer_key_json: Json }> }
    > = {}

    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith('quizora_local_workspace_')) continue
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw) as {
        exams?: ExamRow[]
        questions?: Array<{ id: string; answer_key_json: Json }>
      }
      const questions = Array.isArray(parsed.questions) ? parsed.questions : []
      for (const exam of Array.isArray(parsed.exams) ? parsed.exams : []) {
        examsById[exam.id] = { exam, questions }
      }
    }

    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith(prefix)) continue
      const examId = key.slice(prefix.length)
      const attemptId = localStorage.getItem(key)
      if (!examId || !attemptId) continue

      const attempt = findLocalAttemptById(examId, attemptId)
      const examEntry = examsById[examId]
      if (attempt && examEntry && attempt.status !== 'in_progress') {
        results.push({
          exam: examEntry.exam,
          questions: examEntry.questions,
          attempt,
        })
      }
    }
  } catch {
    // Ignore storage errors
  }

  return results
}

export function useAnswerVault() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const bookmarkOwnerKey = userId ?? 'guest'

  const [bookmarks, setBookmarks] = useState<VaultBookmarksMap>(() =>
    getVaultBookmarks(bookmarkOwnerKey),
  )

  useEffect(() => {
    setBookmarks(getVaultBookmarks(bookmarkOwnerKey))
  }, [bookmarkOwnerKey])

  const vaultQuery = useQuery<AnswerVaultEntry[], Error>({
    queryKey: ['student', 'answer-vault', bookmarkOwnerKey],
    queryFn: async () => {
      if (!supabase || !userId) {
        const cached = getCachedLocalAttempts()
        return cached.map(({ exam, questions, attempt }) => {
          const snapshot = parseQuestionSnapshot(attempt.question_snapshot_json)
          const answersReleased = canReleaseAnswers(exam, attempt.status)

          let releasedKeys: Record<string, Json> | null = null
          let scoreResult: AttemptScoreResult | null = null

          if (answersReleased && snapshot) {
            const subsetKeys: Record<string, Json> = {}
            for (const q of questions) {
              subsetKeys[q.id] = q.answer_key_json
            }
            releasedKeys = subsetKeys
            scoreResult = scoreAttempt({
              snapshot,
              answersState: attempt.answers_json,
              answerKeysByQuestionId: subsetKeys,
            })
          }

          return {
            attempt,
            exam,
            snapshot,
            answersReleased,
            releasedKeys,
            scoreResult,
          }
        })
      }

      const { data: attemptRows, error: attemptsError } = await supabase
        .from('exam_attempts')
        .select('*')
        .eq('student_id', userId)
        .order('created_at', { ascending: false })

      if (attemptsError) {
        throw new Error(attemptsError.message)
      }

      const attempts = (attemptRows as ExamAttemptRow[]) ?? []
      if (attempts.length === 0) return []

      const examIds = [...new Set(attempts.map((a) => a.exam_id))]
      const { data: examRows, error: examsError } = await supabase
        .from('exams')
        .select('*')
        .in('id', examIds)

      if (examsError) {
        throw new Error(examsError.message)
      }

      const examById: Record<string, ExamRow> = {}
      for (const ex of (examRows as ExamRow[]) ?? []) {
        examById[ex.id] = ex
      }

      // Collect question IDs ONLY for attempts where answers are actually released
      const releasedQuestionIds = new Set<string>()
      const parsedSnapshots: Record<string, ExamQuestionSnapshot | null> = {}

      for (const attempt of attempts) {
        const snapshot = parseQuestionSnapshot(attempt.question_snapshot_json)
        parsedSnapshots[attempt.id] = snapshot
        const exam = examById[attempt.exam_id] ?? null
        if (
          exam &&
          snapshot &&
          canReleaseAnswers(exam, attempt.status)
        ) {
          for (const q of snapshot.questions) {
            releasedQuestionIds.add(q.questionId)
          }
        }
      }

      const releasedKeysByQuestionId: Record<string, Json> = {}
      if (releasedQuestionIds.size > 0) {
        const { data: keyRows, error: keysError } = await supabase
          .from('questions')
          .select('id, answer_key_json')
          .in('id', [...releasedQuestionIds])

        if (!keysError && Array.isArray(keyRows)) {
          for (const row of keyRows as Array<{
            id: string
            answer_key_json: Json
          }>) {
            releasedKeysByQuestionId[row.id] = row.answer_key_json
          }
        }
      }

      return attempts.map((attempt) => {
        const exam = examById[attempt.exam_id] ?? null
        const snapshot = parsedSnapshots[attempt.id] ?? null
        const answersReleased = Boolean(
          exam && canReleaseAnswers(exam, attempt.status),
        )

        let releasedKeys: Record<string, Json> | null = null
        let scoreResult: AttemptScoreResult | null = null

        if (answersReleased && snapshot) {
          const subsetKeys: Record<string, Json> = {}
          for (const q of snapshot.questions) {
            if (releasedKeysByQuestionId[q.questionId] !== undefined) {
              subsetKeys[q.questionId] = releasedKeysByQuestionId[q.questionId]
            }
          }
          releasedKeys = subsetKeys
          scoreResult = scoreAttempt({
            snapshot,
            answersState: attempt.answers_json,
            answerKeysByQuestionId: subsetKeys,
          })
        }

        return {
          attempt,
          exam,
          snapshot,
          answersReleased,
          releasedKeys,
          scoreResult,
        }
      })
    },
  })

  const toggleBookmark = useCallback(
    (attemptId: string, questionId: string) => {
      const next = toggleVaultBookmark(bookmarkOwnerKey, attemptId, questionId)
      setBookmarks(next)
    },
    [bookmarkOwnerKey],
  )

  return {
    entries: vaultQuery.data ?? [],
    isLoading: vaultQuery.isLoading,
    error: vaultQuery.error?.message ?? null,
    bookmarks,
    toggleBookmark,
  }
}
