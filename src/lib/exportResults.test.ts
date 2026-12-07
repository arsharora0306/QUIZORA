import { describe, expect, it } from 'vitest'
import { buildResultsCsv, sanitizeCsvCell } from './exportResults'

describe('exportResults', () => {
  it('neutralizes formula-injection prefixes and escapes quotes/commas/newlines', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc")
    expect(sanitizeCsvCell('-10')).toBe("'-10")
    expect(sanitizeCsvCell('@IMPORTXML')).toBe("'@IMPORTXML")
    expect(sanitizeCsvCell('Hello, "World"\nLine 2')).toBe(
      '"Hello, ""World""\nLine 2"',
    )
  })

  it('builds valid CSV rows for exam results', () => {
    const csv = buildResultsCsv(
      { title: 'Midterm, Section A', join_code: 'QZ1234' },
      [
        {
          studentName: '=EVIL()',
          studentIdentifier: 'STU-01',
          status: 'submitted',
          score: 18,
          maxScore: 20,
          percentage: 90,
          accuracy: 95,
          startedAt: '2026-12-07T10:00:00Z',
          submittedAt: '2026-12-07T10:25:00Z',
        },
      ],
    )

    const lines = csv.split('\r\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('Exam Title,Join Code,Student Name')
    expect(lines[1]).toContain('"Midterm, Section A",QZ1234,\'=EVIL(),STU-01')
  })
})
