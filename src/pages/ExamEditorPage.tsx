import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  PlayCircle,
  QrCode,
  Save,
  Send,
  Trash2,
  Trophy,
  X,
} from 'lucide-react'
import { ExamForm } from '../components/ExamForm'
import { QrCodeCard } from '../components/QrCodeCard'
import { useAuth } from '../hooks/useAuth'
import {
  useTeacherExam,
  useTeacherWorkspace,
  type ExamUpsertInput,
  type QuestionUpsertInput,
} from '../hooks/useTeacherWorkspace'
import {
  parseBulkQuestionsInput,
  type BulkImportRowError,
} from '../lib/bulkQuestionImport'
import { buildExamJoinUrl, copyTextToClipboard } from '../lib/examLink'
import { parseExamPoolConfig, serializeExamPoolConfig } from '../lib/examPool'
import {
  buildQuizPrompt,
  type QuizPromptContext,
} from '../lib/quizPromptBuilder'
import type { QuestionDifficulty } from '../types/database'

export function ExamEditorPage() {
  const { examId } = useParams<{ examId: string }>()
  const isEditing = Boolean(examId)
  const navigate = useNavigate()
  const { isAuthenticated, role } = useAuth()

  const {
    createExam,
    isCreatingExam,
    updateExam,
    isUpdatingExam,
    createQuestion,
    updateExamPool,
    updateExamStatus,
    isUpdatingExamStatus,
  } = useTeacherWorkspace()

  const examQuery = useTeacherExam(examId)

  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const [tutorialOpen, setTutorialOpen] = useState(false)

  const [pasteModalOpen, setPasteModalOpen] = useState(false)
  const [generatedPrompt, setGeneratedPrompt] = useState('')
  const [clipboardCopied, setClipboardCopied] = useState<boolean | null>(null)
  const [rawJsonInput, setRawJsonInput] = useState('')
  const [draftQuestions, setDraftQuestions] = useState<QuestionUpsertInput[]>([])
  const [parseErrors, setParseErrors] = useState<BulkImportRowError[]>([])
  const [isSavingQuestions, setIsSavingQuestions] = useState(false)
  const [pasteFeedback, setPasteFeedback] = useState<string | null>(null)
  const [pendingPoolIds, setPendingPoolIds] = useState<string[]>([])

  const handleCopyLink = async (joinCode: string) => {
    const ok = await copyTextToClipboard(buildExamJoinUrl(joinCode))
    if (ok) {
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 2000)
    }
  }

  const handleGenerateQuiz = async (context: QuizPromptContext) => {
    const prompt = buildQuizPrompt(context)
    setGeneratedPrompt(prompt)
    setPasteFeedback(null)
    setPasteModalOpen(true)

    const ok = await copyTextToClipboard(prompt)
    setClipboardCopied(ok)

    if (typeof window !== 'undefined') {
      window.open('https://gemini.google.com', '_blank', 'noopener,noreferrer')
    }
  }

  const handleValidatePaste = () => {
    setPasteFeedback(null)
    const parsed = parseBulkQuestionsInput(rawJsonInput)
    setDraftQuestions(parsed.validQuestions)
    setParseErrors(parsed.errors)
  }

  const updateDraft = (idx: number, patch: Partial<QuestionUpsertInput>) => {
    setDraftQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)),
    )
  }

  const removeDraft = (idx: number) => {
    setDraftQuestions((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSaveDraftQuestions = async () => {
    if (draftQuestions.length === 0) return
    setIsSavingQuestions(true)
    setPasteFeedback(null)
    setParseErrors([])

    try {
      const createdIds: string[] = []
      for (const item of draftQuestions) {
        const created = await createQuestion(item)
        createdIds.push(created.id)
      }

      if (isEditing && examId && examQuery.data) {
        const existingPool = parseExamPoolConfig(examQuery.data.pool_config_json)
        const nextPool = serializeExamPoolConfig({
          ...existingPool,
          selectedQuestionIds: [
            ...existingPool.selectedQuestionIds,
            ...createdIds,
          ],
        })
        await updateExamPool({ examId, poolConfig: nextPool })
      } else {
        setPendingPoolIds((prev) => [...new Set([...prev, ...createdIds])])
      }

      setPasteFeedback(
        isEditing
          ? `Saved ${createdIds.length} question(s) and attached them to this exam.`
          : `Saved ${createdIds.length} question(s). They will auto-attach when you launch this exam.`,
      )
      setDraftQuestions([])
      setRawJsonInput('')
    } catch (err) {
      setParseErrors([
        {
          row: 0,
          message:
            err instanceof Error ? err.message : 'Unable to save questions.',
        },
      ])
    } finally {
      setIsSavingQuestions(false)
    }
  }

  const handlePublishExam = async () => {
    if (!examId) return
    setSubmitError(null)
    setSubmitSuccess(null)
    try {
      await updateExamStatus({ examId, status: 'published' })
      setSubmitSuccess('Exam published! Student link and leaderboard are active.')
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to publish exam.',
      )
    }
  }

  const handleSubmit = async (values: ExamUpsertInput) => {
    setSubmitError(null)
    setSubmitSuccess(null)

    try {
      if (isEditing && examId) {
        await updateExam({ examId, input: values })
        setSubmitSuccess('Exam settings saved.')
      } else {
        const created = await createExam(values)
        if (pendingPoolIds.length > 0) {
          await updateExamPool({
            examId: created.id,
            poolConfig: serializeExamPoolConfig({
              selectedQuestionIds: pendingPoolIds,
              targetDifficultyCounts: {},
              targetTopicCounts: {},
            }),
          })
          setPendingPoolIds([])
        }
        setSubmitSuccess('Exam launched! Redirecting to editor...')
        navigate(`/teacher/exams/${created.id}/edit`, { replace: true })
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save exam.',
      )
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-midnight-navy text-warm-white">
      <header className="border-b border-slate-blue/70 bg-midnight-navy/90">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/teacher"
            className="inline-flex items-center gap-2 text-sm font-medium text-steel-blue transition-colors hover:text-warm-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Teacher Dashboard</span>
          </Link>
          <span className="font-mono text-sm font-bold tracking-widest text-warm-white">
            QUIZORA
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-warm-white sm:text-3xl">
              {isEditing ? 'Edit Exam' : 'Create New Exam'}
            </h1>
            <p className="mt-1 text-sm text-steel-blue">
              Set title and time, copy the prompt, and paste your quiz questions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setPasteFeedback(null)
                setPasteModalOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-deep-blue px-3.5 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral"
            >
              <ClipboardPaste className="h-3.5 w-3.5 text-coral" />
              <span>Paste Quiz</span>
            </button>
            {isEditing && examQuery.data && (
              <>
                <Link
                  to={`/teacher/exams/${examQuery.data.id}/preview`}
                  className="rounded-lg border border-slate-blue bg-deep-blue px-3.5 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral"
                >
                  Preview
                </Link>
                <Link
                  to={`/teacher/exams/${examQuery.data.id}/results`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-blue bg-deep-blue px-3.5 py-2 text-xs font-semibold text-warm-white transition-colors hover:border-coral"
                >
                  <Trophy className="h-3.5 w-3.5 text-coral" />
                  <span>Results</span>
                </Link>
                {examQuery.data.status !== 'published' && (
                  <button
                    type="button"
                    disabled={isUpdatingExamStatus}
                    onClick={() => void handlePublishExam()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-coral px-3.5 py-2 text-xs font-semibold text-warm-white disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Publish</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setTutorialOpen(true)}
          className="quizora-tactile-btn flex w-full items-center justify-between gap-4 rounded-2xl border-2 border-sky-400/70 bg-gradient-to-r from-sky-400/20 via-deep-blue to-deep-blue px-6 py-5 text-left shadow-[0_0_28px_rgba(56,189,248,0.2)] transition-all hover:border-sky-300"
        >
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-400 text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.45)]">
              <PlayCircle className="h-7 w-7" />
            </span>
            <div>
              <span className="block text-base font-extrabold uppercase tracking-wide text-white sm:text-lg">
                Learn How to Make Quiz
              </span>
              <span className="mt-0.5 block text-xs text-slate-300 sm:text-sm">
                Watch the quick video guide: 4 simple steps to create &amp; publish a quiz.
              </span>
            </div>
          </div>
          <span className="hidden rounded-full bg-sky-400 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-950 sm:inline-block">
            Watch Video
          </span>
        </button>

        {(!isAuthenticated || role !== 'teacher') && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-coral/60 bg-coral/15 px-4 py-3 text-xs text-warm-white"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
            <span>
              You must be signed in as a teacher to create or save exams.
            </span>
          </div>
        )}

        {isEditing && examQuery.data?.status === 'published' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs">
              <div className="flex min-w-0 items-center gap-2 text-emerald-200">
                <Link2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="font-semibold">Student Link:</span>
                <span className="truncate font-mono">
                  {buildExamJoinUrl(examQuery.data.join_code)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowQr((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-midnight-navy px-3 py-1.5 font-semibold text-warm-white hover:border-emerald-400"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>{showQr ? 'Hide QR' : 'QR Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyLink(examQuery.data!.join_code)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-midnight-navy px-3 py-1.5 font-semibold text-warm-white hover:border-emerald-400"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            {showQr && (
              <QrCodeCard
                value={buildExamJoinUrl(examQuery.data.join_code)}
                label={`Join: ${examQuery.data.join_code}`}
                filename={`quizora-${examQuery.data.join_code}-qr.svg`}
              />
            )}
          </div>
        )}

        {!isEditing && pendingPoolIds.length > 0 && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              {pendingPoolIds.length} question(s) saved and ready — click{' '}
              <strong>Create Exam</strong> below to attach them.
            </span>
          </div>
        )}

        <div className="rounded-2xl border border-slate-blue bg-deep-blue p-6 sm:p-8">
          {isEditing && examQuery.isLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-steel-blue">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-coral" />
              <span>Loading exam...</span>
            </div>
          ) : isEditing && examQuery.error ? (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl border border-coral/60 bg-coral/15 px-4 py-3 text-sm text-warm-white"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-coral" />
              <span>{examQuery.error.message}</span>
            </div>
          ) : isEditing && !examQuery.data ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-warm-white">
                Exam not found
              </p>
              <p className="mt-1 text-sm text-steel-blue">
                This exam does not exist or belongs to another teacher account.
              </p>
              <Link
                to="/teacher"
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-coral px-4 py-2 text-sm font-semibold text-warm-white"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Return to Dashboard</span>
              </Link>
            </div>
          ) : (
            <ExamForm
              initialValues={isEditing ? examQuery.data : null}
              isSubmitting={isCreatingExam || isUpdatingExam}
              submitError={submitError}
              submitSuccess={submitSuccess}
              submitLabel={isEditing ? 'Save Changes' : 'Create Exam'}
              onGenerateQuiz={(ctx) => void handleGenerateQuiz(ctx)}
              onSubmit={handleSubmit}
            />
          )}
        </div>
      </main>

      {tutorialOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Learn How to Make Quiz"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-3xl space-y-4 rounded-2xl border border-sky-400/35 bg-deep-blue p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4 border-b border-slate-blue/70 pb-3">
              <div>
                <h2 className="text-lg font-bold text-warm-white">
                  How to Make a Quiz
                </h2>
                <p className="text-xs text-steel-blue">
                  4 quick steps: Title &amp; Time → Copy Prompt → Paste JSON → Publish Link
                </p>
              </div>
              <button
                type="button"
                aria-label="Close video guide"
                onClick={() => setTutorialOpen(false)}
                className="rounded-lg border border-slate-blue p-1.5 text-steel-blue hover:text-warm-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <video
              src="/how-to-generate-quiz.webm"
              controls
              autoPlay
              playsInline
              className="aspect-video w-full rounded-xl border border-slate-blue bg-black"
            />
          </div>
        </div>
      )}

      {pasteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Paste Quiz JSON"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-slate-blue bg-deep-blue p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-blue/70 pb-4">
              <div>
                <h2 className="text-lg font-bold text-warm-white">
                  Paste Quiz JSON &amp; Edit Questions
                </h2>
                <p className="mt-0.5 text-xs text-steel-blue">
                  Paste Gemini&apos;s JSON output below to validate, edit, and save to your Question Bank.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                aria-label="Close Paste Quiz modal"
                className="rounded-lg border border-slate-blue bg-midnight-navy p-1.5 text-steel-blue hover:text-warm-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {generatedPrompt && (
              clipboardCopied ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                  <span>Prompt copied to clipboard! Paste it into Gemini.</span>
                  <a
                    href="https://gemini.google.com/app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-300 underline"
                  >
                    <span>Open Gemini</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ) : (
                <div className="space-y-2 rounded-lg border border-coral/50 bg-coral/10 p-3 text-xs text-warm-white">
                  <div className="flex items-center justify-between">
                    <span>Copy the prompt manually if clipboard access was blocked:</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextToClipboard(generatedPrompt)
                        setClipboardCopied(ok)
                      }}
                      className="inline-flex items-center gap-1 rounded border border-slate-blue bg-midnight-navy px-2 py-1 font-semibold"
                    >
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </button>
                  </div>
                  <textarea
                    readOnly
                    rows={4}
                    value={generatedPrompt}
                    className="w-full rounded-md border border-slate-blue bg-midnight-navy p-2 font-mono text-[11px] text-steel-blue"
                  />
                </div>
              )
            )}

            <div>
              <label
                htmlFor="paste-quiz-json"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-steel-blue"
              >
                Quiz JSON Output
              </label>
              <textarea
                id="paste-quiz-json"
                rows={6}
                value={rawJsonInput}
                onChange={(e) => setRawJsonInput(e.target.value)}
                placeholder="Paste JSON array here..."
                className="w-full rounded-xl border border-slate-blue bg-midnight-navy p-3 font-mono text-xs text-warm-white focus:border-coral focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleValidatePaste}
                className="rounded-lg border border-slate-blue bg-midnight-navy px-4 py-2 text-xs font-semibold text-warm-white hover:border-coral"
              >
                Validate &amp; Preview
              </button>
              {draftQuestions.length > 0 && (
                <button
                  type="button"
                  disabled={isSavingQuestions}
                  onClick={() => void handleSaveDraftQuestions()}
                  className="inline-flex items-center gap-2 rounded-lg bg-coral px-4 py-2 text-xs font-semibold text-warm-white disabled:opacity-60"
                >
                  {isSavingQuestions ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>
                    Save {draftQuestions.length} Question(s)
                  </span>
                </button>
              )}
            </div>

            {parseErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-coral/60 bg-coral/15 p-3 text-xs text-warm-white"
              >
                <p className="font-semibold">Validation Errors:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {parseErrors.map((err, i) => (
                    <li key={i}>
                      {err.row > 0 ? `Item ${err.row}: ` : ''}
                      {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {pasteFeedback && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/10 p-3 text-xs text-emerald-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{pasteFeedback}</span>
              </div>
            )}

            {draftQuestions.length > 0 && (
              <div className="space-y-3 rounded-xl border border-slate-blue bg-midnight-navy p-4">
                <p className="text-xs font-semibold text-warm-white">
                  Edit Validated Questions ({draftQuestions.length})
                </p>
                <ul className="max-h-60 space-y-3 overflow-y-auto text-xs">
                  {draftQuestions.map((q, idx) => (
                    <li
                      key={idx}
                      className="space-y-2 rounded-lg border border-slate-blue/70 bg-deep-blue p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase text-coral">
                          {q.question_type}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeDraft(idx)}
                          className="inline-flex items-center gap-1 text-[11px] text-coral hover:underline"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) => updateDraft(idx, { prompt: e.target.value })}
                        className="w-full rounded border border-slate-blue bg-midnight-navy p-2 text-xs text-warm-white"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={q.topic}
                          onChange={(e) => updateDraft(idx, { topic: e.target.value })}
                          aria-label="Draft topic"
                          className="rounded border border-slate-blue bg-midnight-navy px-2 py-1 text-xs text-warm-white"
                        />
                        <select
                          value={q.difficulty}
                          onChange={(e) =>
                            updateDraft(idx, {
                              difficulty: e.target.value as QuestionDifficulty,
                            })
                          }
                          aria-label="Draft difficulty"
                          className="rounded border border-slate-blue bg-midnight-navy px-2 py-1 text-xs text-warm-white"
                        >
                          <option value="easy">Easy</option>
                          <option value="medium">Medium</option>
                          <option value="hard">Hard</option>
                        </select>
                        <input
                          type="number"
                          min={0.5}
                          step="any"
                          value={q.points}
                          onChange={(e) =>
                            updateDraft(idx, { points: Number(e.target.value) })
                          }
                          aria-label="Draft points"
                          className="rounded border border-slate-blue bg-midnight-navy px-2 py-1 text-xs text-warm-white"
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
