import { describe, expect, it } from 'vitest'
import { canReleaseAnswers, getAnswerReleaseStatusText } from './answerRelease'

describe('answerRelease', () => {
  it('blocks release while attempt is in_progress even for immediate mode', () => {
    expect(
      canReleaseAnswers(
        { answer_release_mode: 'immediate', answer_release_at: null },
        'in_progress',
      ),
    ).toBe(false)

    expect(
      canReleaseAnswers(
        { answer_release_mode: 'immediate', answer_release_at: null },
        'submitted',
      ),
    ).toBe(true)
  })

  it('enforces manual release timestamp only after teacher releases', () => {
    expect(
      canReleaseAnswers(
        { answer_release_mode: 'manual', answer_release_at: null },
        'submitted',
      ),
    ).toBe(false)

    expect(
      canReleaseAnswers(
        {
          answer_release_mode: 'manual',
          answer_release_at: '2026-12-07T10:00:00.000Z',
        },
        'submitted',
        new Date('2026-12-07T11:00:00.000Z'),
      ),
    ).toBe(true)
  })

  it('enforces scheduled release timestamp against current time', () => {
    const exam = {
      answer_release_mode: 'scheduled' as const,
      answer_release_at: '2026-12-07T12:00:00.000Z',
    }

    expect(
      canReleaseAnswers(
        exam,
        'submitted',
        new Date('2026-12-07T11:59:59.000Z'),
      ),
    ).toBe(false)

    expect(
      canReleaseAnswers(
        exam,
        'expired',
        new Date('2026-12-07T12:00:00.000Z'),
      ),
    ).toBe(true)

    expect(getAnswerReleaseStatusText(exam)).toContain('2026')
  })
})
