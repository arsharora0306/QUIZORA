# QUIZORA — Section 15 Quality Gate Runbook & Checklist

> **Execution Rule:** Do not mark live Supabase/Cloudflare scenarios as passed until actually executed against the target environment. Automated unit-test coverage is noted separately where verified by `npm run test -- --run`.

---

## Automated Baseline (Verified Locally)

- [x] `npx tsc --noEmit` — Exits with code `0`
- [x] `npm run test -- --run` — `5` test files, `14` unit tests passing:
  - `src/lib/scoringEngine.test.ts` (`4` tests passed)
  - `src/lib/examAllocation.test.ts` (`3` tests passed)
  - `src/lib/answerRelease.test.ts` (`3` tests passed)
  - `src/lib/exportResults.test.ts` (`2` tests passed)
  - `src/lib/aiQuestionGenerator.test.ts` (`2` tests passed)
- [x] `npm run build` — Production bundle compiles cleanly (`dist/` + `dist/_redirects`)
- [ ] `npm run test:e2e` (`npx playwright test`) — Pending browser binary install (`2` tests failed to launch: Chromium executable missing; run `npx playwright install` first)

---

## 16 Core End-to-End Scenarios

1. **[ ] Pending Execution — Home & Environment Status:** Load `/`, verify QUIZORA branding, tagline, responsive navigation, and live Supabase/auth status indicators.
2. **[ ] Pending Execution — Teacher Sign-Up & Profile Provisioning:** Register a teacher account on `/auth`, verify `on_auth_user_created` creates a `profiles` row with `role = 'teacher'`.
3. **[ ] Pending Execution — Student Sign-Up & Default Role:** Register a student account on `/auth`, verify `profiles` row has `role = 'student'`.
4. **[ ] Pending Execution — Teacher Dashboard & Profile Edit:** Open `/teacher`, update `full_name`, reload page, confirm persistence and real `0`-based summary counts.
5. **[ ] Pending Execution — Exam Creation, Editing & Duplication:** Create an exam at `/teacher/exams/new`, edit settings at `/teacher/exams/:examId/edit`, duplicate it, verify fresh `join_code` and `draft` status.
6. **[ ] Pending Execution — 7-Type Question Bank CRUD:** Create, edit, filter, and delete questions across all 7 types (`mcq`, `multiple_select`, `numerical`, `true_false`, `assertion_reason`, `case_study`, `one_word`) at `/teacher/questions`.
7. **[ ] Pending Execution — Exam Pool & Student Preview:** Configure eligible questions and target difficulty counts at `/teacher/exams/:examId/preview`, verify shortfall warnings and Teacher Review toggle.
8. **[ ] Pending Execution — Publish Validation & Shareable Join Link:** Attempt publishing with insufficient pool (expect error), then populate pool, publish, and copy `/exam/:joinCode`.
9. **[ ] Pending Execution — Student Join & Attempt Allocation:** Open `/join` or `/exam/:joinCode`, enter `student_name` and `student_identifier`, start attempt, verify `question_snapshot_json` has zero duplicate questions and no `answer_key_json`.
10. **[ ] Pending Execution — Resume `in_progress` Attempt Unchanged:** Refresh `/exam/:joinCode/take` mid-attempt, confirm exact same question order, option mappings, and restored answers.
11. **[ ] Pending Execution — Live Runner, Autosave & Offline Queue:** Answer questions, toggle Mark for Review, simulate offline/reconnect, verify `offline_queued` -> `saved` transition.
12. **[ ] Pending Execution — Deterministic Scoring & Persistence:** Submit attempt, verify `score`, `max_score`, `percentage`, and `accuracy` persisted to `exam_attempts`.
13. **[ ] Pending Execution — Teacher Results & Answer Release Control:** Open `/teacher/exams/:examId/results`, verify aggregate metrics, inspect per-question student breakdown, toggle `manual` answer release.
14. **[ ] Pending Execution — Student Answer Vault, Bookmarks & Practice Mode:** Open `/answer-vault`, filter (`all`, `incorrect`, `unanswered`, `bookmarked`), toggle bookmarks, run Practice Mode without altering official scores.
15. **[ ] Pending Execution — CSV Export & Print Views:** Export CSV from `/teacher/exams/:examId/results` and verify formula-injection neutralization (`'`), plus Print View on Results and Answer Vault (respecting `canReleaseAnswers`).
16. **[ ] Pending Execution — AI Question Studio & Manual Fallback:** Open `/teacher/ai-generate`, generate prompt, copy, paste Gemini JSON, validate, edit/reject drafts, and explicitly approve & save to Question Bank.

---

## Edge-Case & Security Gate Checklist

- **[ ] Pending Execution — Negative Marking:** Wrong answers deduct `negative_marks` while unanswered questions award `0` (verified in unit tests; verify in live attempt).
- **[ ] Pending Execution — Unanswered Questions (`0` Score):** Submitting blank responses yields `score = 0` and `accuracy = 0`.
- **[ ] Pending Execution — Multiple Submissions & `max_attempts`:** Double-clicking submit does not create duplicate scoring; exceeding `max_attempts` blocks new attempt creation.
- **[ ] Pending Execution — Expired Exams & Timer Auto-Submit:** Reaching deadline (`started_at + duration_minutes` or `ends_at`) auto-submits with `status = 'expired'`.
- **[ ] Pending Execution — Invalid Join Code:** Entering unknown/draft join code on `/join` displays a clear error without crashing.
- **[ ] Pending Execution — Unauthorized Access & RLS:** Unauthenticated `/teacher` or `/answer-vault` redirects to `/auth`; signed-in student visiting `/teacher` sees `Access Restricted`; student cannot read another student's `exam_attempts` or unreleased `answer_key_json`.
- **[ ] Pending Execution — Mobile (`390x844`) & Desktop (`1280x800`) Layouts:** No horizontal overflow, readable typography, accessible navigation across all pages.
- **[ ] Pending Execution — Cloudflare Pages Deep-Link Routing:** Direct browser refresh on `/teacher`, `/join`, `/answer-vault` serves `index.html` via `public/_redirects` (`200`).
