import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Loader2, Plus, Trash2 } from 'lucide-react'
import type { QuestionUpsertInput } from '../hooks/useTeacherWorkspace'
import type {
  Json,
  QuestionDifficulty,
  QuestionRow,
  QuestionType,
} from '../types/database'

interface QuestionEditorProps {
  initialQuestion?: QuestionRow | null
  isSubmitting: boolean
  submitError: string | null
  submitSuccess: string | null
  onCancel: () => void
  onSubmit: (values: QuestionUpsertInput) => Promise<void> | void
}

type AssertionChoice = 'A' | 'B' | 'C' | 'D'
type SubquestionType = 'mcq' | 'true_false' | 'numerical' | 'one_word'

interface CaseStudySubquestionDraft {
  id: string
  prompt: string
  type: SubquestionType
  options: string[]
  correctIndex: number
  boolAnswer: boolean
  numTarget: string
  numTolerance: string
  oneWordVariants: string
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'Multiple Choice (Single)',
  multiple_select: 'Multiple Select',
  numerical: 'Numerical',
  true_false: 'True / False',
  assertion_reason: 'Assertion & Reason',
  case_study: 'Case Study (Auto-Gradable)',
  one_word: 'One Word',
}

const ASSERTION_REASON_CHOICES: Array<{ key: AssertionChoice; label: string }> = [
  {
    key: 'A',
    label:
      'Both Assertion and Reason are true, and Reason is the correct explanation of Assertion.',
  },
  {
    key: 'B',
    label:
      'Both Assertion and Reason are true, but Reason is NOT the correct explanation of Assertion.',
  },
  {
    key: 'C',
    label: 'Assertion is true, but Reason is false.',
  },
  {
    key: 'D',
    label: 'Assertion is false, but Reason is true.',
  },
]

function asRecord(value: Json | undefined): Record<string, Json | undefined> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, Json | undefined>
  }
  return {}
}

function asStringArray(value: Json | undefined, fallback: string[]): string[] {
  if (Array.isArray(value)) {
    const strings = value.filter((item): item is string => typeof item === 'string')
    if (strings.length > 0) return strings
  }
  return fallback
}

function createEmptySubquestion(index: number): CaseStudySubquestionDraft {
  return {
    id: `sq-${Date.now()}-${index}`,
    prompt: '',
    type: 'mcq',
    options: ['', ''],
    correctIndex: 0,
    boolAnswer: true,
    numTarget: '',
    numTolerance: '0',
    oneWordVariants: '',
  }
}

export function QuestionEditor({
  initialQuestion,
  isSubmitting,
  submitError,
  submitSuccess,
  onCancel,
  onSubmit,
}: QuestionEditorProps) {
  const isEditing = Boolean(initialQuestion)

  const [questionType, setQuestionType] = useState<QuestionType>(
    initialQuestion?.question_type ?? 'mcq',
  )
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>(
    initialQuestion?.difficulty ?? 'medium',
  )
  const [topic, setTopic] = useState(initialQuestion?.topic ?? '')
  const [prompt, setPrompt] = useState(initialQuestion?.prompt ?? '')
  const [points, setPoints] = useState(String(initialQuestion?.points ?? 1))
  const [negativeMarks, setNegativeMarks] = useState(
    String(initialQuestion?.negative_marks ?? 0),
  )

  // MCQ / Multiple Select
  const [options, setOptions] = useState<string[]>(['', '', '', ''])
  const [mcqCorrectIndex, setMcqCorrectIndex] = useState<number>(0)
  const [multiCorrectIndices, setMultiCorrectIndices] = useState<number[]>([0])
  const [multiScoringMode, setMultiScoringMode] = useState<'exact' | 'partial'>(
    'exact',
  )

  // Numerical
  const [numTarget, setNumTarget] = useState('')
  const [numTolerance, setNumTolerance] = useState('0')
  const [numUnit, setNumUnit] = useState('')

  // True/False
  const [trueFalseAnswer, setTrueFalseAnswer] = useState(true)

  // Assertion-Reason
  const [assertionText, setAssertionText] = useState('')
  const [reasonText, setReasonText] = useState('')
  const [assertionChoice, setAssertionChoice] = useState<AssertionChoice>('A')

  // One Word
  const [oneWordVariants, setOneWordVariants] = useState('')

  // Case Study
  const [casePassage, setCasePassage] = useState('')
  const [subquestions, setSubquestions] = useState<CaseStudySubquestionDraft[]>([
    createEmptySubquestion(1),
  ])

  const [validationError, setValidationError] = useState<string | null>(null)

  useEffect(() => {
    if (!initialQuestion) return

    setQuestionType(initialQuestion.question_type)
    setDifficulty(initialQuestion.difficulty)
    setTopic(initialQuestion.topic)
    setPrompt(initialQuestion.prompt)
    setPoints(String(initialQuestion.points))
    setNegativeMarks(String(initialQuestion.negative_marks))

    const payload = asRecord(initialQuestion.payload_json)
    const answerKey = asRecord(initialQuestion.answer_key_json)

    if (initialQuestion.question_type === 'mcq') {
      setOptions(asStringArray(payload.options, ['', '', '', '']))
      setMcqCorrectIndex(
        typeof answerKey.correctIndex === 'number' ? answerKey.correctIndex : 0,
      )
    } else if (initialQuestion.question_type === 'multiple_select') {
      setOptions(asStringArray(payload.options, ['', '', '', '']))
      const indices = Array.isArray(answerKey.correctIndices)
        ? answerKey.correctIndices.filter((n): n is number => typeof n === 'number')
        : [0]
      setMultiCorrectIndices(indices.length > 0 ? indices : [0])
      setMultiScoringMode(
        answerKey.scoringMode === 'partial' || payload.scoringMode === 'partial'
          ? 'partial'
          : 'exact',
      )
    } else if (initialQuestion.question_type === 'numerical') {
      setNumTarget(
        typeof answerKey.target === 'number' ? String(answerKey.target) : '',
      )
      setNumTolerance(
        typeof answerKey.tolerance === 'number' ? String(answerKey.tolerance) : '0',
      )
      setNumUnit(typeof payload.unit === 'string' ? payload.unit : '')
    } else if (initialQuestion.question_type === 'true_false') {
      setTrueFalseAnswer(Boolean(answerKey.answer))
    } else if (initialQuestion.question_type === 'assertion_reason') {
      setAssertionText(
        typeof payload.assertion === 'string' ? payload.assertion : '',
      )
      setReasonText(typeof payload.reason === 'string' ? payload.reason : '')
      const choice = answerKey.correctOption
      setAssertionChoice(
        choice === 'A' || choice === 'B' || choice === 'C' || choice === 'D'
          ? choice
          : 'A',
      )
    } else if (initialQuestion.question_type === 'one_word') {
      const variants = asStringArray(answerKey.acceptedAnswers, [])
      setOneWordVariants(variants.join(', '))
    } else if (initialQuestion.question_type === 'case_study') {
      setCasePassage(typeof payload.passage === 'string' ? payload.passage : '')
      const rawSubs = Array.isArray(payload.subquestions) ? payload.subquestions : []
      const rawAnswers = Array.isArray(answerKey.answers) ? answerKey.answers : []

      if (rawSubs.length > 0) {
        const mapped: CaseStudySubquestionDraft[] = rawSubs.map((raw, idx) => {
          const sq = asRecord(raw)
          const sqId = typeof sq.id === 'string' ? sq.id : `sq-${idx + 1}`
          const sqType =
            sq.type === 'mcq' ||
            sq.type === 'true_false' ||
            sq.type === 'numerical' ||
            sq.type === 'one_word'
              ? sq.type
              : 'mcq'
          const matchedAns = rawAnswers
            .map((a) => asRecord(a))
            .find((a) => a.id === sqId)

          return {
            id: sqId,
            prompt: typeof sq.prompt === 'string' ? sq.prompt : '',
            type: sqType,
            options: asStringArray(sq.options, ['', '']),
            correctIndex:
              typeof matchedAns?.correctIndex === 'number'
                ? matchedAns.correctIndex
                : 0,
            boolAnswer:
              typeof matchedAns?.answer === 'boolean' ? matchedAns.answer : true,
            numTarget:
              typeof matchedAns?.target === 'number'
                ? String(matchedAns.target)
                : '',
            numTolerance:
              typeof matchedAns?.tolerance === 'number'
                ? String(matchedAns.tolerance)
                : '0',
            oneWordVariants: asStringArray(matchedAns?.acceptedAnswers, []).join(
              ', ',
            ),
          }
        })
        setSubquestions(mapped)
      }
    }
  }, [initialQuestion])

  const updateOption = (index: number, value: string) => {
    setOptions((prev) => prev.map((opt, i) => (i === index ? value : opt)))
  }

  const addOption = () => {
    setOptions((prev) => [...prev, ''])
  }

  const removeOption = (index: number) => {
    if (options.length <= 2) return
    setOptions((prev) => prev.filter((_, i) => i !== index))
    if (mcqCorrectIndex >= index && mcqCorrectIndex > 0) {
      setMcqCorrectIndex((prev) => prev - 1)
    }
    setMultiCorrectIndices((prev) =>
      prev
        .filter((i) => i !== index)
        .map((i) => (i > index ? i - 1 : i)),
    )
  }

  const toggleMultiIndex = (index: number) => {
    setMultiCorrectIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
    )
  }

  const buildPayloadAndValidate = (): QuestionUpsertInput | null => {
    const trimmedTopic = topic.trim()
    const trimmedPrompt = prompt.trim()

    if (trimmedTopic.length < 2) {
      setValidationError('Topic must be at least 2 characters.')
      return null
    }
    if (trimmedPrompt.length < 3) {
      setValidationError('Question prompt must be at least 3 characters.')
      return null
    }

    const parsedPoints = Number(points)
    if (!Number.isFinite(parsedPoints) || parsedPoints <= 0) {
      setValidationError('Points must be greater than 0.')
      return null
    }

    const parsedNegative = Number(negativeMarks)
    if (!Number.isFinite(parsedNegative) || parsedNegative < 0) {
      setValidationError('Negative marks must be 0 or greater.')
      return null
    }

    let payload_json: Json = {}
    let answer_key_json: Json = {}

    if (questionType === 'mcq') {
      const cleaned = options.map((o) => o.trim())
      if (cleaned.length < 2 || cleaned.some((o) => !o)) {
        setValidationError('MCQ requires at least 2 non-empty options.')
        return null
      }
      if (mcqCorrectIndex < 0 || mcqCorrectIndex >= cleaned.length) {
        setValidationError('Select a valid correct option for MCQ.')
        return null
      }
      payload_json = { options: cleaned }
      answer_key_json = { correctIndex: mcqCorrectIndex }
    } else if (questionType === 'multiple_select') {
      const cleaned = options.map((o) => o.trim())
      if (cleaned.length < 2 || cleaned.some((o) => !o)) {
        setValidationError('Multiple select requires at least 2 non-empty options.')
        return null
      }
      const validIndices = [...new Set(multiCorrectIndices)].filter(
        (i) => i >= 0 && i < cleaned.length,
      )
      if (validIndices.length === 0) {
        setValidationError('Select at least 1 correct option for multiple select.')
        return null
      }
      payload_json = { options: cleaned, scoringMode: multiScoringMode }
      answer_key_json = {
        correctIndices: validIndices.sort((a, b) => a - b),
        scoringMode: multiScoringMode,
      }
    } else if (questionType === 'numerical') {
      const targetVal = Number(numTarget)
      const toleranceVal = Number(numTolerance)
      if (numTarget.trim() === '' || !Number.isFinite(targetVal)) {
        setValidationError('Enter a valid target number.')
        return null
      }
      if (!Number.isFinite(toleranceVal) || toleranceVal < 0) {
        setValidationError('Numeric tolerance must be 0 or greater.')
        return null
      }
      payload_json = numUnit.trim() ? { unit: numUnit.trim() } : {}
      answer_key_json = { target: targetVal, tolerance: toleranceVal }
    } else if (questionType === 'true_false') {
      payload_json = {}
      answer_key_json = { answer: trueFalseAnswer }
    } else if (questionType === 'assertion_reason') {
      if (!assertionText.trim() || !reasonText.trim()) {
        setValidationError('Both Assertion and Reason text are required.')
        return null
      }
      payload_json = {
        assertion: assertionText.trim(),
        reason: reasonText.trim(),
        options: ASSERTION_REASON_CHOICES.map((c) => c.label),
      }
      answer_key_json = { correctOption: assertionChoice }
    } else if (questionType === 'one_word') {
      const variants = [
        ...new Set(
          oneWordVariants
            .split(/[\n,]+/)
            .map((v) => v.trim().toLowerCase())
            .filter(Boolean),
        ),
      ]
      if (variants.length === 0) {
        setValidationError('Enter at least one accepted one-word answer variant.')
        return null
      }
      payload_json = { caseSensitive: false }
      answer_key_json = { acceptedAnswers: variants }
    } else if (questionType === 'case_study') {
      if (casePassage.trim().length < 10) {
        setValidationError('Case study passage must be at least 10 characters.')
        return null
      }
      if (subquestions.length === 0) {
        setValidationError('Case study requires at least 1 subquestion.')
        return null
      }

      const builtSubquestions: Json[] = []
      const builtAnswers: Json[] = []

      for (let i = 0; i < subquestions.length; i += 1) {
        const sq = subquestions[i]
        const sqPrompt = sq.prompt.trim()
        if (!sqPrompt) {
          setValidationError(`Subquestion #${i + 1} needs a prompt.`)
          return null
        }

        if (sq.type === 'mcq') {
          const cleanedOpts = sq.options.map((o) => o.trim())
          if (cleanedOpts.length < 2 || cleanedOpts.some((o) => !o)) {
            setValidationError(
              `Subquestion #${i + 1} (MCQ) needs at least 2 non-empty options.`,
            )
            return null
          }
          builtSubquestions.push({
            id: sq.id,
            prompt: sqPrompt,
            type: 'mcq',
            options: cleanedOpts,
          })
          builtAnswers.push({
            id: sq.id,
            type: 'mcq',
            correctIndex: sq.correctIndex,
          })
        } else if (sq.type === 'true_false') {
          builtSubquestions.push({
            id: sq.id,
            prompt: sqPrompt,
            type: 'true_false',
          })
          builtAnswers.push({
            id: sq.id,
            type: 'true_false',
            answer: sq.boolAnswer,
          })
        } else if (sq.type === 'numerical') {
          const targetVal = Number(sq.numTarget)
          const tolVal = Number(sq.numTolerance)
          if (sq.numTarget.trim() === '' || !Number.isFinite(targetVal)) {
            setValidationError(
              `Subquestion #${i + 1} (Numerical) needs a valid target number.`,
            )
            return null
          }
          if (!Number.isFinite(tolVal) || tolVal < 0) {
            setValidationError(
              `Subquestion #${i + 1} tolerance must be 0 or greater.`,
            )
            return null
          }
          builtSubquestions.push({
            id: sq.id,
            prompt: sqPrompt,
            type: 'numerical',
          })
          builtAnswers.push({
            id: sq.id,
            type: 'numerical',
            target: targetVal,
            tolerance: tolVal,
          })
        } else {
          const variants = [
            ...new Set(
              sq.oneWordVariants
                .split(/[\n,]+/)
                .map((v) => v.trim().toLowerCase())
                .filter(Boolean),
            ),
          ]
          if (variants.length === 0) {
            setValidationError(
              `Subquestion #${i + 1} (One Word) needs at least 1 accepted variant.`,
            )
            return null
          }
          builtSubquestions.push({
            id: sq.id,
            prompt: sqPrompt,
            type: 'one_word',
          })
          builtAnswers.push({
            id: sq.id,
            type: 'one_word',
            acceptedAnswers: variants,
          })
        }
      }

      payload_json = {
        passage: casePassage.trim(),
        subquestions: builtSubquestions,
      }
      answer_key_json = { answers: builtAnswers }
    }

    return {
      question_type: questionType,
      difficulty,
      topic: trimmedTopic,
      prompt: trimmedPrompt,
      payload_json,
      answer_key_json,
      points: parsedPoints,
      negative_marks: parsedNegative,
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setValidationError(null)
    const payload = buildPayloadAndValidate()
    if (!payload) return
    await onSubmit(payload)
  }

  const errorMessage = validationError || submitError

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="q-type"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
          >
            Question Type
          </label>
          <select
            id="q-type"
            value={questionType}
            onChange={(e) => setQuestionType(e.target.value as QuestionType)}
            className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
          >
            {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((type) => (
              <option key={type} value={type}>
                {QUESTION_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="q-difficulty"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
          >
            Difficulty
          </label>
          <select
            id="q-difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
            className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="q-points"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
          >
            Points (&gt; 0)
          </label>
          <input
            id="q-points"
            type="number"
            min={0.25}
            step="any"
            value={points}
            onChange={(e) => setPoints(e.target.value)}
            className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="q-negative"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
          >
            Negative Marks (&ge; 0)
          </label>
          <input
            id="q-negative"
            type="number"
            min={0}
            step="any"
            value={negativeMarks}
            onChange={(e) => setNegativeMarks(e.target.value)}
            className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2.5 text-sm text-warm-white focus:border-coral focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="q-topic"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
        >
          Topic *
        </label>
        <input
          id="q-topic"
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. Kinematics, Organic Chemistry, Linear Algebra"
          className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="q-prompt"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
        >
          {questionType === 'case_study'
            ? 'Case Study Title / Prompt *'
            : 'Question Prompt *'}
        </label>
        <textarea
          id="q-prompt"
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Enter the question statement..."
          className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3.5 py-2.5 text-sm text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
        />
      </div>

      {(questionType === 'mcq' || questionType === 'multiple_select') && (
        <div className="space-y-3 rounded-xl border border-slate-blue bg-midnight-navy/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-steel-blue">
              Options ({questionType === 'mcq' ? 'Select 1 correct' : 'Select 1+ correct'})
            </span>
            <button
              type="button"
              onClick={addOption}
              className="inline-flex items-center gap-1 rounded-md border border-slate-blue bg-deep-blue px-2.5 py-1 text-xs font-medium text-warm-white hover:border-coral"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Option</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2.5">
                {questionType === 'mcq' ? (
                  <input
                    type="radio"
                    name="mcq-correct"
                    checked={mcqCorrectIndex === idx}
                    onChange={() => setMcqCorrectIndex(idx)}
                    aria-label={`Mark option ${idx + 1} as correct`}
                    className="h-4 w-4 accent-coral"
                  />
                ) : (
                  <input
                    type="checkbox"
                    checked={multiCorrectIndices.includes(idx)}
                    onChange={() => toggleMultiIndex(idx)}
                    aria-label={`Mark option ${idx + 1} as correct`}
                    className="h-4 w-4 accent-coral"
                  />
                )}
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => updateOption(idx, e.target.value)}
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeOption(idx)}
                    aria-label={`Remove option ${idx + 1}`}
                    className="rounded-md p-1.5 text-steel-blue hover:text-coral"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {questionType === 'multiple_select' && (
            <div className="pt-2">
              <label
                htmlFor="multi-scoring-mode"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
              >
                Scoring Mode
              </label>
              <select
                id="multi-scoring-mode"
                value={multiScoringMode}
                onChange={(e) =>
                  setMultiScoringMode(e.target.value as 'exact' | 'partial')
                }
                className="rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-xs text-warm-white focus:border-coral focus:outline-none"
              >
                <option value="exact">Exact match only</option>
                <option value="partial">Partial credit</option>
              </select>
            </div>
          )}
        </div>
      )}

      {questionType === 'numerical' && (
        <div className="grid gap-4 rounded-xl border border-slate-blue bg-midnight-navy/60 p-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="num-target"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Target Number *
            </label>
            <input
              id="num-target"
              type="number"
              step="any"
              value={numTarget}
              onChange={(e) => setNumTarget(e.target.value)}
              placeholder="e.g. 9.81"
              className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="num-tolerance"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Tolerance (&ge; 0)
            </label>
            <input
              id="num-tolerance"
              type="number"
              min={0}
              step="any"
              value={numTolerance}
              onChange={(e) => setNumTolerance(e.target.value)}
              className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="num-unit"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Unit (Optional)
            </label>
            <input
              id="num-unit"
              type="text"
              value={numUnit}
              onChange={(e) => setNumUnit(e.target.value)}
              placeholder="e.g. m/s^2"
              className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
            />
          </div>
        </div>
      )}

      {questionType === 'true_false' && (
        <div className="rounded-xl border border-slate-blue bg-midnight-navy/60 p-4">
          <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-steel-blue">
            Correct Answer
          </span>
          <div className="flex gap-3">
            {[true, false].map((val) => (
              <button
                key={String(val)}
                type="button"
                onClick={() => setTrueFalseAnswer(val)}
                aria-pressed={trueFalseAnswer === val}
                className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                  trueFalseAnswer === val
                    ? 'border-coral bg-coral/15 text-warm-white'
                    : 'border-slate-blue bg-midnight-navy text-steel-blue hover:text-warm-white'
                }`}
              >
                {val ? 'True' : 'False'}
              </button>
            ))}
          </div>
        </div>
      )}

      {questionType === 'assertion_reason' && (
        <div className="space-y-4 rounded-xl border border-slate-blue bg-midnight-navy/60 p-4">
          <div>
            <label
              htmlFor="ar-assertion"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Assertion (A) *
            </label>
            <textarea
              id="ar-assertion"
              rows={2}
              value={assertionText}
              onChange={(e) => setAssertionText(e.target.value)}
              className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="ar-reason"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Reason (R) *
            </label>
            <textarea
              id="ar-reason"
              rows={2}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
            />
          </div>
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-steel-blue">
              Correct Combination
            </span>
            {ASSERTION_REASON_CHOICES.map((choice) => (
              <label
                key={choice.key}
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-blue bg-midnight-navy p-2.5 text-xs text-warm-white"
              >
                <input
                  type="radio"
                  name="ar-choice"
                  checked={assertionChoice === choice.key}
                  onChange={() => setAssertionChoice(choice.key)}
                  className="mt-0.5 h-4 w-4 accent-coral"
                />
                <span>
                  <strong className="text-coral">{choice.key}.</strong> {choice.label}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {questionType === 'one_word' && (
        <div className="rounded-xl border border-slate-blue bg-midnight-navy/60 p-4">
          <label
            htmlFor="one-word-variants"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
          >
            Accepted Answer Variants (comma or newline separated) *
          </label>
          <textarea
            id="one-word-variants"
            rows={2}
            value={oneWordVariants}
            onChange={(e) => setOneWordVariants(e.target.value)}
            placeholder="e.g. osmosis, Osmosis"
            className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
          />
          <p className="mt-1 text-xs text-steel-blue">
            Variants are trimmed and normalized to lowercase during grading.
          </p>
        </div>
      )}

      {questionType === 'case_study' && (
        <div className="space-y-4 rounded-xl border border-slate-blue bg-midnight-navy/60 p-4">
          <div>
            <label
              htmlFor="cs-passage"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
            >
              Shared Passage / Scenario *
            </label>
            <textarea
              id="cs-passage"
              rows={4}
              value={casePassage}
              onChange={(e) => setCasePassage(e.target.value)}
              placeholder="Enter the case study passage..."
              className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-steel-blue">
              Auto-Gradable Subquestions
            </span>
            <button
              type="button"
              onClick={() =>
                setSubquestions((prev) => [
                  ...prev,
                  createEmptySubquestion(prev.length + 1),
                ])
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-blue bg-deep-blue px-2.5 py-1 text-xs font-medium text-warm-white hover:border-coral"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Subquestion</span>
            </button>
          </div>

          <div className="space-y-3">
            {subquestions.map((sq, idx) => (
              <div
                key={sq.id}
                className="space-y-3 rounded-lg border border-slate-blue bg-deep-blue p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-warm-white">
                    Subquestion #{idx + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={sq.type}
                      onChange={(e) => {
                        const nextType = e.target.value as SubquestionType
                        setSubquestions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, type: nextType } : item,
                          ),
                        )
                      }}
                      className="rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1 text-xs text-warm-white"
                    >
                      <option value="mcq">MCQ</option>
                      <option value="true_false">True / False</option>
                      <option value="numerical">Numerical</option>
                      <option value="one_word">One Word</option>
                    </select>
                    {subquestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSubquestions((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        aria-label={`Remove subquestion ${idx + 1}`}
                        className="p-1 text-steel-blue hover:text-coral"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <input
                  type="text"
                  value={sq.prompt}
                  onChange={(e) =>
                    setSubquestions((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, prompt: e.target.value } : item,
                      ),
                    )
                  }
                  placeholder="Subquestion prompt..."
                  className="w-full rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-xs text-warm-white focus:border-coral focus:outline-none"
                />

                {sq.type === 'mcq' && (
                  <div className="space-y-2">
                    {sq.options.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`sq-${sq.id}`}
                          checked={sq.correctIndex === optIdx}
                          onChange={() =>
                            setSubquestions((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, correctIndex: optIdx }
                                  : item,
                              ),
                            )
                          }
                          className="h-3.5 w-3.5 accent-coral"
                        />
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) =>
                            setSubquestions((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      options: item.options.map((o, oi) =>
                                        oi === optIdx ? e.target.value : o,
                                      ),
                                    }
                                  : item,
                              ),
                            )
                          }
                          placeholder={`Option ${optIdx + 1}`}
                          className="flex-1 rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1.5 text-xs text-warm-white"
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setSubquestions((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, options: [...item.options, ''] }
                              : item,
                          ),
                        )
                      }
                      className="text-xs font-medium text-coral hover:underline"
                    >
                      + Add option
                    </button>
                  </div>
                )}

                {sq.type === 'true_false' && (
                  <div className="flex gap-2">
                    {[true, false].map((val) => (
                      <button
                        key={String(val)}
                        type="button"
                        onClick={() =>
                          setSubquestions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, boolAnswer: val } : item,
                            ),
                          )
                        }
                        className={`rounded-md border px-3 py-1 text-xs font-semibold ${
                          sq.boolAnswer === val
                            ? 'border-coral bg-coral/15 text-warm-white'
                            : 'border-slate-blue bg-midnight-navy text-steel-blue'
                        }`}
                      >
                        {val ? 'True' : 'False'}
                      </button>
                    ))}
                  </div>
                )}

                {sq.type === 'numerical' && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      value={sq.numTarget}
                      onChange={(e) =>
                        setSubquestions((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, numTarget: e.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="Target number"
                      className="rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1.5 text-xs text-warm-white"
                    />
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={sq.numTolerance}
                      onChange={(e) =>
                        setSubquestions((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, numTolerance: e.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="Tolerance (>= 0)"
                      className="rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1.5 text-xs text-warm-white"
                    />
                  </div>
                )}

                {sq.type === 'one_word' && (
                  <input
                    type="text"
                    value={sq.oneWordVariants}
                    onChange={(e) =>
                      setSubquestions((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, oneWordVariants: e.target.value }
                            : item,
                        ),
                      )
                    }
                    placeholder="Accepted variants (comma-separated)"
                    className="w-full rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1.5 text-xs text-warm-white"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-coral/60 bg-coral/15 px-4 py-3 text-xs text-warm-white"
        >
          {errorMessage}
        </div>
      )}

      {submitSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{submitSuccess}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-blue/70 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-blue bg-midnight-navy px-4 py-2 text-sm font-semibold text-warm-white transition-colors hover:border-steel-blue"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 rounded-lg bg-coral px-5 py-2 text-sm font-semibold text-warm-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{isEditing ? 'Update Question' : 'Save Question'}</span>
        </button>
      </div>
    </form>
  )
}
