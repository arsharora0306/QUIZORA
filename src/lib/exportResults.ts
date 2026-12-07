import type { Row } from 'write-excel-file/browser'
import type { ExamAttemptStatus, ExamRow } from '../types/database'

export interface ExportResultRow {
  studentName: string
  studentIdentifier: string
  status: ExamAttemptStatus
  score: number
  maxScore: number
  percentage: number
  accuracy: number
  startedAt: string
  submittedAt: string | null
}

const FORMULA_PREFIX_PATTERN = /^[=+\-@\t\r]/

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }

  let str = String(value)
  if (FORMULA_PREFIX_PATTERN.test(str)) {
    str = `'${str}`
  }

  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }

  return str
}

function sanitizeSheetText(value: string): string {
  return FORMULA_PREFIX_PATTERN.test(value) ? `'${value}` : value
}

export function buildResultsCsv(
  exam: Pick<ExamRow, 'title' | 'join_code'>,
  rows: ExportResultRow[],
): string {
  const headers = [
    'Exam Title',
    'Join Code',
    'Student Name',
    'Student Identifier',
    'Status',
    'Score',
    'Max Score',
    'Percentage (%)',
    'Accuracy (%)',
    'Started At',
    'Submitted At',
  ]

  const lines = [headers.map(sanitizeCsvCell).join(',')]

  for (const row of rows) {
    const cells = [
      exam.title,
      exam.join_code,
      row.studentName,
      row.studentIdentifier,
      row.status,
      row.score,
      row.maxScore,
      row.percentage,
      row.accuracy,
      row.startedAt,
      row.submittedAt ?? '',
    ]
    lines.push(cells.map(sanitizeCsvCell).join(','))
  }

  return lines.join('\r\n')
}

export function buildResultsTsv(
  exam: Pick<ExamRow, 'title' | 'join_code'>,
  rows: ExportResultRow[],
): string {
  const headers = [
    'Exam Title',
    'Join Code',
    'Student Name',
    'Student Identifier',
    'Status',
    'Score',
    'Max Score',
    'Percentage (%)',
    'Accuracy (%)',
    'Started At',
    'Submitted At',
  ]

  const lines = [headers.join('\t')]

  for (const row of rows) {
    const cells = [
      sanitizeSheetText(exam.title),
      sanitizeSheetText(exam.join_code),
      sanitizeSheetText(row.studentName),
      sanitizeSheetText(row.studentIdentifier),
      row.status,
      String(row.score),
      String(row.maxScore),
      String(row.percentage),
      String(row.accuracy),
      row.startedAt,
      row.submittedAt ?? '',
    ].map((c) => c.replace(/[\t\r\n]+/g, ' '))
    lines.push(cells.join('\t'))
  }

  return lines.join('\n')
}

export function buildCsvFilename(joinCode: string): string {
  const safeCode = joinCode.replace(/[^a-zA-Z0-9_-]/g, '_') || 'exam'
  return `quizora-results-${safeCode}.csv`
}

export function buildXlsxFilename(joinCode: string): string {
  const safeCode = joinCode.replace(/[^a-zA-Z0-9_-]/g, '_') || 'exam'
  return `quizora-results-${safeCode}.xlsx`
}

export function downloadResultsCsv(
  exam: Pick<ExamRow, 'title' | 'join_code'>,
  rows: ExportResultRow[],
): void {
  if (typeof window === 'undefined' || rows.length === 0) return

  const csv = buildResultsCsv(exam, rows)
  const blob = new Blob([`\uFEFF${csv}`], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = buildCsvFilename(exam.join_code)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export async function downloadResultsXlsx(
  exam: Pick<ExamRow, 'title' | 'join_code'>,
  rows: ExportResultRow[],
): Promise<void> {
  if (typeof window === 'undefined' || rows.length === 0) return

  const headerRow: Row = [
    { type: String, value: 'Exam Title', fontWeight: 'bold' },
    { type: String, value: 'Join Code', fontWeight: 'bold' },
    { type: String, value: 'Student Name', fontWeight: 'bold' },
    { type: String, value: 'Student Identifier', fontWeight: 'bold' },
    { type: String, value: 'Status', fontWeight: 'bold' },
    { type: String, value: 'Score', fontWeight: 'bold' },
    { type: String, value: 'Max Score', fontWeight: 'bold' },
    { type: String, value: 'Percentage (%)', fontWeight: 'bold' },
    { type: String, value: 'Accuracy (%)', fontWeight: 'bold' },
    { type: String, value: 'Started At', fontWeight: 'bold' },
    { type: String, value: 'Submitted At', fontWeight: 'bold' },
  ]

  const dataRows: Row[] = rows.map((row) => [
    { type: String, value: sanitizeSheetText(exam.title) },
    { type: String, value: sanitizeSheetText(exam.join_code) },
    { type: String, value: sanitizeSheetText(row.studentName) },
    { type: String, value: sanitizeSheetText(row.studentIdentifier) },
    { type: String, value: row.status },
    { type: Number, value: row.score },
    { type: Number, value: row.maxScore },
    { type: Number, value: row.percentage },
    { type: Number, value: row.accuracy },
    { type: String, value: row.startedAt },
    { type: String, value: row.submittedAt ?? '' },
  ])

  const sheetData: Row[] = [headerRow, ...dataRows]
  const { default: writeXlsxFile } = await import('write-excel-file/browser')

  const blob = (await writeXlsxFile(sheetData, {
    sheet: 'Exam Results',
  })) as unknown as Blob
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = buildXlsxFilename(exam.join_code)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
