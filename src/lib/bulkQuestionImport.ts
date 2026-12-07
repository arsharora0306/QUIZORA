import type { QuestionUpsertInput } from '../hooks/useTeacherWorkspace'
import type {
  Json,
  QuestionDifficulty,
  QuestionType,
} from '../types/database'

export const SUPPORTED_QUESTION_TYPES: QuestionType[] = [
  'mcq',
  'multiple_select',
  'numerical',
  'true_false',
  'assertion_reason',
  'case_study',
  'one_word',
]

export interface BulkImportRowError {
  row: number
  message: string
}

export interface BulkImportResult {
  validQuestions: QuestionUpsertInput[]
  errors: BulkImportRowError[]
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim()
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenceMatch ? fenceMatch[1].trim() : trimmed
}

function asRecord(val: unknown): Record<string, unknown> | null {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>
  }
  return null
}

function parseJsonBulkQuestions(rawText: string): BulkImportResult {
  const cleaned = stripCodeFences(rawText)
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned)
  } catch (err) {
    return {
      validQuestions: [],
      errors: [
        {
          row: 1,
          message: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse error'}`,
        },
      ],
    }
  }

  let items: unknown[] = []
  if (Array.isArray(parsed)) {
    items = parsed
  } else {
    const obj = asRecord(parsed)
    if (obj && Array.isArray(obj.questions)) {
      items = obj.questions
    } else {
      return {
        validQuestions: [],
        errors: [
          {
            row: 1,
            message: 'Expected a JSON array of questions (or { "questions": [...] }).',
          },
        ],
      }
    }
  }

  if (items.length === 0) {
    return {
      validQuestions: [],
      errors: [{ row: 1, message: 'The JSON array contains no questions.' }],
    }
  }

  const validQuestions: QuestionUpsertInput[] = []
  const errors: BulkImportRowError[] = []

  items.forEach((rawItem, idx) => {
    const row = idx + 1
    const item = asRecord(rawItem)
    if (!item) {
      errors.push({ row, message: 'Expected a JSON object.' })
      return
    }

    const qType = item.question_type
    if (
      typeof qType !== 'string' ||
      !SUPPORTED_QUESTION_TYPES.includes(qType as QuestionType)
    ) {
      errors.push({
        row,
        message: `Unsupported question_type "${String(qType)}". Only the 7 auto-gradable types are allowed.`,
      })
      return
    }

    const diff = item.difficulty
    if (diff !== 'easy' && diff !== 'medium' && diff !== 'hard') {
      errors.push({ row, message: `Invalid difficulty "${String(diff)}".` })
      return
    }

    const topic = typeof item.topic === 'string' ? item.topic.trim() : ''
    const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : ''
    if (topic.length < 2 || prompt.length < 3) {
      errors.push({
        row,
        message: 'Both topic and prompt must be non-empty strings.',
      })
      return
    }

    const points = typeof item.points === 'number' ? item.points : 1
    const negativeMarks =
      typeof item.negative_marks === 'number' ? item.negative_marks : 0
    if (!Number.isFinite(points) || points <= 0) {
      errors.push({ row, message: 'points must be > 0.' })
      return
    }
    if (!Number.isFinite(negativeMarks) || negativeMarks < 0) {
      errors.push({ row, message: 'negative_marks must be >= 0.' })
      return
    }

    const payload = asRecord(item.payload_json) ?? {}
    const answerKey = asRecord(item.answer_key_json)
    if (!answerKey) {
      errors.push({ row, message: 'answer_key_json must be an object.' })
      return
    }

    if (qType === 'mcq') {
      const opts = Array.isArray(payload.options)
        ? payload.options.filter(
            (o): o is string => typeof o === 'string' && o.trim().length > 0,
          )
        : []
      const correctIdx = answerKey.correctIndex
      if (
        opts.length < 2 ||
        typeof correctIdx !== 'number' ||
        !Number.isInteger(correctIdx) ||
        correctIdx < 0 ||
        correctIdx >= opts.length
      ) {
        errors.push({ row, message: 'MCQ requires options (min 2) and valid correctIndex.' })
        return
      }
    } else if (qType === 'multiple_select') {
      const opts = Array.isArray(payload.options)
        ? payload.options.filter(
            (o): o is string => typeof o === 'string' && o.trim().length > 0,
          )
        : []
      const indices = Array.isArray(answerKey.correctIndices)
        ? answerKey.correctIndices.filter(
            (n): n is number =>
              typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < opts.length,
          )
        : []
      if (opts.length < 2 || indices.length === 0) {
        errors.push({
          row,
          message: 'Multiple select requires options (min 2) and valid correctIndices.',
        })
        return
      }
    } else if (qType === 'numerical') {
      if (
        typeof answerKey.target !== 'number' ||
        !Number.isFinite(answerKey.target)
      ) {
        errors.push({
          row,
          message: 'Numerical requires a finite numeric answer_key_json.target.',
        })
        return
      }
      const tol =
        typeof answerKey.tolerance === 'number' ? answerKey.tolerance : 0
      if (!Number.isFinite(tol) || tol < 0) {
        errors.push({ row, message: 'Numerical tolerance must be >= 0.' })
        return
      }
    } else if (qType === 'true_false') {
      if (typeof answerKey.answer !== 'boolean') {
        errors.push({
          row,
          message: 'True/False requires boolean answer_key_json.answer.',
        })
        return
      }
    } else if (qType === 'assertion_reason') {
      const opt = answerKey.correctOption
      if (
        typeof payload.assertion !== 'string' ||
        !payload.assertion.trim() ||
        typeof payload.reason !== 'string' ||
        !payload.reason.trim() ||
        (opt !== 'A' && opt !== 'B' && opt !== 'C' && opt !== 'D')
      ) {
        errors.push({
          row,
          message:
            'Assertion & Reason requires assertion, reason, and correctOption (A/B/C/D).',
        })
        return
      }
    } else if (qType === 'one_word') {
      const accepted = Array.isArray(answerKey.acceptedAnswers)
        ? answerKey.acceptedAnswers.filter(
            (v): v is string => typeof v === 'string' && v.trim().length > 0,
          )
        : []
      if (accepted.length === 0) {
        errors.push({
          row,
          message: 'One word requires non-empty acceptedAnswers.',
        })
        return
      }
    } else if (qType === 'case_study') {
      if (
        typeof payload.passage !== 'string' ||
        !payload.passage.trim() ||
        !Array.isArray(payload.subquestions) ||
        payload.subquestions.length === 0 ||
        !Array.isArray(answerKey.answers) ||
        answerKey.answers.length === 0
      ) {
        errors.push({
          row,
          message: 'Case study requires passage, subquestions, and answers.',
        })
        return
      }
    }

    validQuestions.push({
      question_type: qType as QuestionType,
      difficulty: diff as QuestionDifficulty,
      topic,
      prompt,
      payload_json: payload as Json,
      answer_key_json: answerKey as Json,
      points,
      negative_marks: negativeMarks,
    })
  })

  return { validQuestions, errors }
}

function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    const nextChar = text[i + 1]

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentCell += '"'
        i += 1
      } else if (char === '"') {
        inQuotes = false
      } else {
        currentCell += char
      }
    } else if (char === '"') {
      inQuotes = true
    } else if (char === ',') {
      currentRow.push(currentCell.trim())
      currentCell = ''
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && nextChar === '\n') {
        i += 1
      }
      currentRow.push(currentCell.trim())
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow)
      }
      currentRow = []
      currentCell = ''
    } else {
      currentCell += char
    }
  }

  currentRow.push(currentCell.trim())
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow)
  }

  return rows
}

export function parseBulkQuestionsInput(
  rawText: string,
  format: 'auto' | 'json' | 'csv' = 'auto',
): BulkImportResult {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return {
      validQuestions: [],
      errors: [{ row: 0, message: 'Paste CSV or JSON content, or upload a file.' }],
    }
  }

  const detectedJson =
    format === 'json' ||
    (format === 'auto' &&
      (trimmed.startsWith('[') ||
        trimmed.startsWith('{') ||
        trimmed.startsWith('```')))

  if (detectedJson) {
    return parseJsonBulkQuestions(trimmed)
  }

  const matrix = parseCsvMatrix(trimmed)
  if (matrix.length < 2) {
    return {
      validQuestions: [],
      errors: [
        {
          row: 1,
          message:
            'CSV requires a header row and at least one data row (columns: question_type,difficulty,topic,prompt,points,negative_marks,options,correct_answer,tolerance,unit).',
        },
      ],
    }
  }

  const headers = matrix[0].map((h) => h.toLowerCase().trim())
  const colIndex = (name: string) => headers.indexOf(name)

  const validQuestions: QuestionUpsertInput[] = []
  const errors: BulkImportRowError[] = []

  for (let r = 1; r < matrix.length; r += 1) {
    const rowNum = r + 1
    const cells = matrix[r]
    const get = (name: string): string => {
      const idx = colIndex(name)
      return idx >= 0 && idx < cells.length ? cells[idx].trim() : ''
    }

    const qType = get('question_type').toLowerCase()
    if (!SUPPORTED_QUESTION_TYPES.includes(qType as QuestionType)) {
      errors.push({
        row: rowNum,
        message: `Unsupported question_type "${qType}". Only the 7 auto-gradable types are allowed.`,
      })
      continue
    }

    const difficulty = get('difficulty').toLowerCase()
    if (
      difficulty !== 'easy' &&
      difficulty !== 'medium' &&
      difficulty !== 'hard'
    ) {
      errors.push({
        row: rowNum,
        message: `Invalid difficulty "${difficulty}" (must be easy, medium, or hard).`,
      })
      continue
    }

    const topic = get('topic')
    const prompt = get('prompt')
    if (topic.length < 2 || prompt.length < 3) {
      errors.push({
        row: rowNum,
        message: 'Both topic and prompt are required.',
      })
      continue
    }

    const points = Number(get('points') || '1')
    const negativeMarks = Number(get('negative_marks') || '0')
    if (!Number.isFinite(points) || points <= 0) {
      errors.push({ row: rowNum, message: 'points must be > 0.' })
      continue
    }
    if (!Number.isFinite(negativeMarks) || negativeMarks < 0) {
      errors.push({ row: rowNum, message: 'negative_marks must be >= 0.' })
      continue
    }

    const optionsRaw = get('options')
    const options = optionsRaw
      ? optionsRaw
          .split('|')
          .map((o) => o.trim())
          .filter(Boolean)
      : []
    const answerRaw = get('correct_answer')

    let payload_json: Json = {}
    let answer_key_json: Json = {}

    if (qType === 'mcq') {
      const idx = Number(answerRaw)
      if (
        options.length < 2 ||
        !Number.isInteger(idx) ||
        idx < 0 ||
        idx >= options.length
      ) {
        errors.push({
          row: rowNum,
          message:
            'MCQ requires pipe-separated options (min 2) and a 0-based numeric correct_answer index.',
        })
        continue
      }
      payload_json = { options }
      answer_key_json = { correctIndex: idx }
    } else if (qType === 'multiple_select') {
      const indices = answerRaw
        .split('|')
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && n >= 0 && n < options.length)
      if (options.length < 2 || indices.length === 0) {
        errors.push({
          row: rowNum,
          message:
            'Multiple select requires pipe-separated options and pipe-separated 0-based correct_answer indices.',
        })
        continue
      }
      payload_json = { options, scoringMode: 'exact' }
      answer_key_json = { correctIndices: [...new Set(indices)], scoringMode: 'exact' }
    } else if (qType === 'numerical') {
      const target = Number(answerRaw)
      const tolerance = Number(get('tolerance') || '0')
      const unit = get('unit')
      if (answerRaw === '' || !Number.isFinite(target)) {
        errors.push({
          row: rowNum,
          message: 'Numerical requires a finite numeric correct_answer.',
        })
        continue
      }
      if (!Number.isFinite(tolerance) || tolerance < 0) {
        errors.push({
          row: rowNum,
          message: 'Numerical tolerance must be >= 0.',
        })
        continue
      }
      payload_json = unit ? { unit } : {}
      answer_key_json = { target, tolerance }
    } else if (qType === 'true_false') {
      const norm = answerRaw.toLowerCase()
      if (norm !== 'true' && norm !== 'false') {
        errors.push({
          row: rowNum,
          message: 'True/False requires correct_answer to be "true" or "false".',
        })
        continue
      }
      answer_key_json = { answer: norm === 'true' }
    } else if (qType === 'one_word') {
      const accepted = answerRaw
        .split('|')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean)
      if (accepted.length === 0) {
        errors.push({
          row: rowNum,
          message: 'One word requires at least one accepted variant in correct_answer.',
        })
        continue
      }
      payload_json = { caseSensitive: false }
      answer_key_json = { acceptedAnswers: accepted }
    } else if (qType === 'assertion_reason') {
      const assertion = get('assertion')
      const reason = get('reason')
      const choice = answerRaw.toUpperCase()
      if (
        !assertion ||
        !reason ||
        (choice !== 'A' && choice !== 'B' && choice !== 'C' && choice !== 'D')
      ) {
        errors.push({
          row: rowNum,
          message:
            'Assertion & Reason CSV requires assertion, reason, and correct_answer in A/B/C/D.',
        })
        continue
      }
      payload_json = {
        assertion,
        reason,
        options: [
          'Both Assertion and Reason are true, and Reason is the correct explanation of Assertion.',
          'Both Assertion and Reason are true, but Reason is NOT the correct explanation of Assertion.',
          'Assertion is true, but Reason is false.',
          'Assertion is false, but Reason is true.',
        ],
      }
      answer_key_json = { correctOption: choice }
    } else {
      errors.push({
        row: rowNum,
        message:
          'Case study questions with nested subquestions must be imported via JSON format.',
      })
      continue
    }

    validQuestions.push({
      question_type: qType as QuestionType,
      difficulty: difficulty as QuestionDifficulty,
      topic,
      prompt,
      payload_json,
      answer_key_json,
      points,
      negative_marks: negativeMarks,
    })
  }

  return { validQuestions, errors }
}
