import { test, expect } from './fixtures'
import { LINK_MISSING_KEY } from '../src/lib/portal/linkMissingKey'

/**
 * The review room's public route (Submittals stage 4a): a cold load without a token
 * renders the missing-key line instead of a blank page or the sign-in redirect.
 * READ-ONLY — no room is opened, nothing is logged.
 */
test('/submittal with no token says the link is missing its key', async ({ page }) => {
  await page.goto('/submittal')
  // The page's own line, read from where the page reads it: v2.8970 changed the words and stranded this spec.
  await expect(page.getByText(LINK_MISSING_KEY)).toBeVisible()
})
