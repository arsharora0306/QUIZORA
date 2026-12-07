export function normalizeJoinCode(raw: string): string {
  return raw.replace(/\s+/g, '').trim().toUpperCase()
}

export function buildExamJoinPath(joinCode: string): string {
  const normalized = normalizeJoinCode(joinCode)
  return `/exam/${encodeURIComponent(normalized)}`
}

export function buildExamJoinUrl(joinCode: string): string {
  const path = buildExamJoinPath(joinCode)
  if (typeof window === 'undefined') {
    return path
  }
  return `${window.location.origin}${path}`
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to legacy copy fallback
    }
  }

  if (typeof document === 'undefined') {
    return false
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)
    return copied
  } catch {
    return false
  }
}
