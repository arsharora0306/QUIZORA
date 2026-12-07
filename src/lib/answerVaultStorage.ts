function getBookmarkStorageKey(userId: string): string {
  return `quizora_vault_bookmarks_${userId}`
}

export type VaultBookmarksMap = Record<string, string[]>

export function getVaultBookmarks(userId: string): VaultBookmarksMap {
  if (typeof window === 'undefined' || !userId) {
    return {}
  }
  try {
    const raw = window.localStorage.getItem(getBookmarkStorageKey(userId))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }
    const clean: VaultBookmarksMap = {}
    for (const [attemptId, ids] of Object.entries(parsed)) {
      if (Array.isArray(ids)) {
        clean[attemptId] = ids.filter(
          (id): id is string => typeof id === 'string',
        )
      }
    }
    return clean
  } catch {
    return {}
  }
}

export function saveVaultBookmarks(
  userId: string,
  bookmarks: VaultBookmarksMap,
): void {
  if (typeof window === 'undefined' || !userId) return
  try {
    window.localStorage.setItem(
      getBookmarkStorageKey(userId),
      JSON.stringify(bookmarks),
    )
  } catch {
    // Ignore storage quota errors
  }
}

export function toggleVaultBookmark(
  userId: string,
  attemptId: string,
  questionId: string,
): VaultBookmarksMap {
  const current = getVaultBookmarks(userId)
  const existing = current[attemptId] ?? []
  const exists = existing.includes(questionId)
  const nextForAttempt = exists
    ? existing.filter((id) => id !== questionId)
    : [...existing, questionId]

  const updated: VaultBookmarksMap = {
    ...current,
    [attemptId]: nextForAttempt,
  }
  saveVaultBookmarks(userId, updated)
  return updated
}
