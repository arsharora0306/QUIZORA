import { useMemo, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import { QuestionEditor } from '../components/QuestionEditor'
import {
  useTeacherWorkspace,
  type QuestionUpsertInput,
} from '../hooks/useTeacherWorkspace'
import {
  parseBulkQuestionsInput,
  type BulkImportRowError,
} from '../lib/bulkQuestionImport'
import type {
  QuestionDifficulty,
  QuestionRow,
  QuestionType,
} from '../types/database'

const TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'MCQ',
  multiple_select: 'Multiple Select',
  numerical: 'Numerical',
  true_false: 'True / False',
  assertion_reason: 'Assertion & Reason',
  case_study: 'Case Study',
  one_word: 'One Word',
}

const DIFFICULTY_BADGES: Record<QuestionDifficulty, string> = {
  easy: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  medium: 'border-sky-400/40 bg-sky-400/10 text-sky-200',
  hard: 'border-coral/50 bg-coral/15 text-coral',
}

export function QuestionBankPage() {
  const {
    questions,
    isLoading,
    questionsError,
    createQuestion,
    isCreatingQuestion,
    updateQuestion,
    isUpdatingQuestion,
    deleteQuestion,
    isDeletingQuestion,
  } = useTeacherWorkspace()

  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | QuestionType>('all')
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | QuestionDifficulty>('all')

  const [editorOpen, setEditorOpen] = useState(false)
  const [editingQuestion, setEditingQuestion] = useState<QuestionRow | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null)

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [actionFeedback, setActionFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkRaw, setBulkRaw] = useState('')
  const [bulkValidQuestions, setBulkValidQuestions] = useState<
    QuestionUpsertInput[]
  >([])
  const [bulkErrors, setBulkErrors] = useState<BulkImportRowError[]>([])
  const [isImportingBulk, setIsImportingBulk] = useState(false)

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return questions.filter((item) => {
      if (typeFilter !== 'all' && item.question_type !== typeFilter) return false
      if (difficultyFilter !== 'all' && item.difficulty !== difficultyFilter) {
        return false
      }
      if (!q) return true
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q)
      )
    })
  }, [questions, searchQuery, typeFilter, difficultyFilter])

  const openCreateEditor = () => {
    setEditingQuestion(null)
    setSubmitError(null)
    setSubmitSuccess(null)
    setEditorOpen(true)
  }

  const openEditEditor = (question: QuestionRow) => {
    setEditingQuestion(question)
    setSubmitError(null)
    setSubmitSuccess(null)
    setEditorOpen(true)
  }

  const closeEditor = () => {
    setEditorOpen(false)
    setEditingQuestion(null)
    setSubmitError(null)
    setSubmitSuccess(null)
  }

  const handleSaveQuestion = async (values: QuestionUpsertInput) => {
    setSubmitError(null)
    setSubmitSuccess(null)
    setActionError(null)
    setActionFeedback(null)

    try {
      if (editingQuestion) {
        await updateQuestion({ questionId: editingQuestion.id, input: values })
        setSubmitSuccess('Question updated.')
        setActionFeedback('Question updated in your bank.')
      } else {
        await createQuestion(values)
        setSubmitSuccess('Question added to your bank.')
        setActionFeedback('New question added to your bank.')
      }
      setEditorOpen(false)
      setEditingQuestion(null)
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save question.',
      )
    }
  }

  const handleDelete = async (question: QuestionRow) => {
    setActionError(null)
    setActionFeedback(null)
    try {
      await deleteQuestion(question.id)
      setConfirmDeleteId(null)
      setActionFeedback('Question deleted from your bank.')
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete question.',
      )
    }
  }

  const handleBulkFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setBulkRaw(text)
    const parsed = parseBulkQuestionsInput(text)
    setBulkValidQuestions(parsed.validQuestions)
    setBulkErrors(parsed.errors)
  }

  const handleBulkValidate = () => {
    const parsed = parseBulkQuestionsInput(bulkRaw)
    setBulkValidQuestions(parsed.validQuestions)
    setBulkErrors(parsed.errors)
  }

  const handleBulkSave = async () => {
    if (bulkValidQuestions.length === 0) return
    setActionError(null)
    setActionFeedback(null)
    setIsImportingBulk(true)
    try {
      for (const item of bulkValidQuestions) {
        await createQuestion(item)
      }
      const importedCount = bulkValidQuestions.length
      setBulkValidQuestions([])
      setBulkErrors([])
      setBulkRaw('')
      setBulkOpen(false)
      setActionFeedback(`Imported ${importedCount} question(s) into your bank.`)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Bulk import failed.',
      )
    } finally {
      setIsImportingBulk(false)
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-midnight-navy text-warm-white">
      <header className="border-b border-slate-blue/70 bg-midnight-navy/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/teacher"
            className="inline-flex items-center gap-2 text-sm font-medium text-steel-blue transition-colors hover:text-warm-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Teacher Dashboard</span>
          </Link>
          <span className="text-sm font-bold tracking-widest text-warm-white">
            QUIZORA
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-warm-white">
              Question Bank
            </h1>
            <p className="mt-1 text-sm text-steel-blue">
              Author, filter, and maintain automatically-gradable questions across 7 formats.
            </p>
          </div>
          {!editorOpen && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setBulkOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-blue bg-deep-blue px-4 py-2.5 text-sm font-semibold text-warm-white transition-colors hover:border-coral"
              >
                <Upload className="h-4 w-4 text-coral" />
                <span>Bulk Import</span>
              </button>
              <button
                type="button"
                onClick={openCreateEditor}
                className="inline-flex items-center gap-2 rounded-lg bg-coral px-4 py-2.5 text-sm font-semibold text-warm-white transition-opacity hover:opacity-90"
              >
                <Plus className="h-4 w-4" />
                <span>New Question</span>
              </button>
            </div>
          )}
        </div>

        {(questionsError || actionError) && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-coral/60 bg-coral/15 px-4 py-3 text-sm text-warm-white"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
            <span>{questionsError || actionError}</span>
          </div>
        )}

        {actionFeedback && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{actionFeedback}</span>
          </div>
        )}

        {bulkOpen && !editorOpen && (
          <section
            aria-label="Bulk question import"
            className="space-y-4 rounded-2xl border border-slate-blue bg-deep-blue p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-warm-white">
                  Bulk Import Questions (CSV or JSON)
                </h2>
                <p className="mt-0.5 text-xs text-steel-blue">
                  CSV columns: <code>question_type,difficulty,topic,prompt,points,negative_marks,options,correct_answer</code> (pipe <code>|</code> separates options).
                </p>
              </div>
              <label className="cursor-pointer rounded-lg border border-slate-blue bg-midnight-navy px-3 py-1.5 text-xs font-semibold text-warm-white hover:border-coral">
                <span>Upload .csv / .json</span>
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  onChange={(e) => void handleBulkFileChange(e)}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={6}
              value={bulkRaw}
              onChange={(e) => setBulkRaw(e.target.value)}
              placeholder="Paste CSV rows or JSON array here..."
              className="w-full rounded-xl border border-slate-blue bg-midnight-navy p-3 font-mono text-xs text-warm-white focus:border-coral focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleBulkValidate}
                className="rounded-lg border border-slate-blue bg-midnight-navy px-4 py-2 text-xs font-semibold text-warm-white hover:border-coral"
              >
                Validate Rows
              </button>
              {bulkValidQuestions.length > 0 && (
                <button
                  type="button"
                  disabled={isImportingBulk}
                  onClick={() => void handleBulkSave()}
                  className="inline-flex items-center gap-2 rounded-lg bg-coral px-4 py-2 text-xs font-semibold text-warm-white disabled:opacity-60"
                >
                  {isImportingBulk && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>
                    Import {bulkValidQuestions.length} Valid Question(s)
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="text-xs text-steel-blue hover:text-warm-white"
              >
                Close
              </button>
            </div>

            {bulkErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-coral/60 bg-coral/15 p-3.5 text-xs text-warm-white"
              >
                <p className="font-semibold">
                  Row Validation Errors ({bulkErrors.length}):
                </p>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                  {bulkErrors.map((err, i) => (
                    <li key={i}>
                      Row {err.row}: {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {editorOpen && (
          <section
            aria-label={editingQuestion ? 'Edit question' : 'Create question'}
            className="rounded-2xl border border-slate-blue bg-deep-blue p-6 sm:p-8"
          >
            <h2 className="mb-5 text-lg font-semibold text-warm-white">
              {editingQuestion ? 'Edit Question' : 'Create New Question'}
            </h2>
            <QuestionEditor
              initialQuestion={editingQuestion}
              isSubmitting={isCreatingQuestion || isUpdatingQuestion}
              submitError={submitError}
              submitSuccess={submitSuccess}
              onCancel={closeEditor}
              onSubmit={handleSaveQuestion}
            />
          </section>
        )}

        <section
          aria-label="Filter questions"
          className="grid gap-3 rounded-xl border border-slate-blue bg-deep-blue p-4 sm:grid-cols-3"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel-blue" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search prompt or topic..."
              aria-label="Search questions by prompt or topic"
              className="w-full rounded-lg border border-slate-blue bg-midnight-navy py-2 pl-9 pr-3 text-sm text-warm-white placeholder:text-steel-blue/70 focus:border-coral focus:outline-none"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as 'all' | QuestionType)
            }
            aria-label="Filter by question type"
            className="rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
          >
            <option value="all">All Question Types</option>
            {(Object.keys(TYPE_LABELS) as QuestionType[]).map((type) => (
              <option key={type} value={type}>
                {TYPE_LABELS[type]}
              </option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) =>
              setDifficultyFilter(e.target.value as 'all' | QuestionDifficulty)
            }
            aria-label="Filter by difficulty"
            className="rounded-lg border border-slate-blue bg-midnight-navy px-3 py-2 text-sm text-warm-white focus:border-coral focus:outline-none"
          >
            <option value="all">All Difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </section>

        <section aria-label="Question list">
          {isLoading ? (
            <div className="flex items-center justify-center rounded-xl border border-slate-blue bg-deep-blue py-16 text-sm text-steel-blue">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-coral" />
              <span>Loading your question bank...</span>
            </div>
          ) : questions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-blue bg-deep-blue/60 px-6 py-14 text-center">
              <BookOpen className="mx-auto h-10 w-10 text-steel-blue" />
              <h2 className="mt-4 text-base font-semibold text-warm-white">
                Your question bank is empty
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-steel-blue">
                Add your first question to start building reusable assessments.
              </p>
              {!editorOpen && (
                <button
                  type="button"
                  onClick={openCreateEditor}
                  className="mt-6 inline-flex items-center gap-2 rounded-lg bg-coral px-5 py-2.5 text-sm font-semibold text-warm-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create First Question</span>
                </button>
              )}
            </div>
          ) : filteredQuestions.length === 0 ? (
            <div className="rounded-xl border border-slate-blue bg-deep-blue px-6 py-12 text-center">
              <p className="text-sm font-semibold text-warm-white">
                No questions match your current filters
              </p>
              <p className="mt-1 text-xs text-steel-blue">
                Try clearing the search query or switching type/difficulty filters.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {filteredQuestions.map((question) => {
                const confirmingDelete = confirmDeleteId === question.id
                return (
                  <li
                    key={question.id}
                    className="rounded-xl border border-slate-blue bg-deep-blue p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-0.5 text-xs font-medium text-warm-white">
                            {TYPE_LABELS[question.question_type]}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${DIFFICULTY_BADGES[question.difficulty]}`}
                          >
                            {question.difficulty}
                          </span>
                          <span className="text-xs font-medium text-steel-blue">
                            Topic: <span className="text-warm-white">{question.topic}</span>
                          </span>
                        </div>
                        <p className="text-sm font-medium text-warm-white">
                          {question.prompt}
                        </p>
                        <p className="text-xs text-steel-blue">
                          Points: {question.points} &middot; Negative marks:{' '}
                          {question.negative_marks}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditEditor(question)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-midnight-navy px-3 py-1.5 text-xs font-medium text-warm-white transition-colors hover:border-steel-blue"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        {!confirmingDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(question.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-coral/40 bg-coral/10 px-3 py-1.5 text-xs font-medium text-coral transition-colors hover:bg-coral/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {confirmingDelete && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-coral/40 bg-coral/10 px-3.5 py-2.5 text-xs">
                        <span className="text-warm-white">
                          Permanently delete this question?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isDeletingQuestion}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md border border-slate-blue bg-midnight-navy px-2.5 py-1 font-medium text-warm-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isDeletingQuestion}
                            onClick={() => void handleDelete(question)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-coral px-2.5 py-1 font-semibold text-warm-white disabled:opacity-60"
                          >
                            {isDeletingQuestion && (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            )}
                            <span>Confirm Delete</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}
