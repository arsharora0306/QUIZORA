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
import { getCachedSubmittedLocalAttempts } from '../lib/quizoraLocalStore'
import { scoreAttempt, type AttemptScoreResult } from '../lib/scoringEngine'
import type { ExamAttemptRow, ExamRow, Json } from '../types/database'
import { useAuth } from './useAuth'

export interface AnswerVaultEntry {
  attempt: ExamAttemptRow
  exam: ExamRow | null
  snapshot: ExamQuestionSnapshot | null
  answersReleased: boolean
  releasedKeys: Record<string, Json> | null
  scoreResult: AttemptScoreResult | null
}

export function useAnswerVault() {
  const { user } = useAuth()
  const bookmarkOwnerKey = user?.id ?? 'guest'

  const [bookmarks, setBookmarks] = useState<VaultBookmarksMap>(() =>
    getVaultBookmarks(bookmarkOwnerKey),
  )

  useEffect(() => {
    setBookmarks(getVaultBookmarks(bookmarkOwnerKey))
  }, [bookmarkOwnerKey])

  const vaultQuery = useQuery<AnswerVaultEntry[], Error>({
    queryKey: ['student', 'answer-vault', bookmarkOwnerKey],
    queryFn: async () => {
      const cached = getCachedSubmittedLocalAttempts()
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
