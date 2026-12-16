import type { Page, Route } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * A font host that takes the request and never answers (FD-0095). Until the sheets in `index.html` loaded behind
 * the page, one stalled sheet from another host left a phone on a white screen for as long as it stalled. Signed
 * out and read-only: the Lien Desk's address lands on the sign-in page, and its button proves the app's own code
 * ran. `src/lib/outsideSheets.test.ts` holds the tags themselves on every PR.
 */

test.use({ viewport: { width: 375, height: 812 }, storageState: { cookies: [], origins: [] } })

/** Takes every stylesheet another host is asked for and leaves it unanswered. */
async function stallOutsideSheets(page: Page) {
  const waiting: Route[] = []
  await page.route(
    (url) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'cdnjs.cloudflare.com',
    (route) => {
      waiting.push(route)
    },
  )
  return waiting
}

test('the page draws while every outside stylesheet stalls, and turns each on when it comes', async ({ page }) => {
  const waiting = await stallOutsideSheets(page)
  // `commit`, since a page with a file still out never fires its load event.
  await page.goto('/lien-desk', { waitUntil: 'commit' })
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  expect(waiting.length, 'outside stylesheets asked for and left unanswered').toBe(3)

  for (const [i, route] of waiting.entries()) {
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'text/css', body: `:root { --late-sheet-${i}: on }` })
  }
  await expect
    .poll(() => page.evaluate(() => [0, 1, 2].map((i) => getComputedStyle(document.documentElement).getPropertyValue(`--late-sheet-${i}`).trim())))
    .toEqual(['on', 'on', 'on'])
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
})
