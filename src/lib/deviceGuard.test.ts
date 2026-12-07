import { describe, expect, it } from 'vitest'
import { isDesktopAttemptAllowed } from './deviceGuard'

describe('deviceGuard', () => {
  it('allows desktop/PC viewports with desktop user agents', () => {
    expect(
      isDesktopAttemptAllowed(
        1280,
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      ),
    ).toBe(true)
  })

  it('blocks mobile phones and narrow mobile viewports', () => {
    expect(
      isDesktopAttemptAllowed(
        390,
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
      ),
    ).toBe(false)
    expect(
      isDesktopAttemptAllowed(
        768,
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      ),
    ).toBe(false)
  })
})
