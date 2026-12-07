import { expect, test } from '@playwright/test'

/**
 * Non-destructive Playwright E2E smoke & layout checks for QUIZORA.
 *
 * Live Supabase/Cloudflare scenarios are tracked in:
 *   tests/e2e/section15-quality-gate.md
 */

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
]

for (const vp of VIEWPORTS) {
  test.describe(`QUIZORA non-destructive smoke (${vp.name})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } })

    test('public routes render cleanly without overflow or console/page errors', async ({
      page,
    }) => {
      const consoleErrors: string[] = []
      const pageErrors: string[] = []

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text())
        }
      })
      page.on('pageerror', (err) => {
        pageErrors.push(err.message)
      })

      // 1. Home route
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'QUIZORA' })).toBeVisible()
      const homeOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      )
      expect(homeOverflow).toBe(false)

      // 2. Teacher-only Auth route & administrator WhatsApp notice
      await page.goto('/auth')
      await expect(
        page.getByRole('heading', { name: /teacher sign in/i }),
      ).toBeVisible()
      await expect(
        page.getByText(/Want to become a QUIZORA teacher\? Contact our administrator on WhatsApp\./i),
      ).toBeVisible()

      // 3. Join route & invalid/empty join code handling
      await page.goto('/join')
      await expect(
        page.getByRole('heading', { name: /join an assessment/i }),
      ).toBeVisible()
      const findExamButton = page.getByRole('button', { name: /find exam/i })
      if (await findExamButton.isEnabled()) {
        await findExamButton.click()
        await expect(page.getByRole('alert')).toBeVisible()
      }

      // 4. Unauthenticated protected routes redirect to /auth
      await page.goto('/teacher')
      await expect(page).toHaveURL(/\/auth$/)

      await page.goto('/answer-vault')
      await expect(page).toHaveURL(/\/auth$/)

      expect(consoleErrors).toEqual([])
      expect(pageErrors).toEqual([])
    })
  })
}
