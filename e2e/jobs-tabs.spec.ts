import { test, expect } from './fixtures'

/**
 * Every Jobs tab cold-loads and renders its distinctive surface. Assertions
 * are STRUCTURAL (headings/column labels), never data-exact — prod data moves.
 *
 * `src/lib/jobs/jobsPageTabs.test.ts` reads this list and fails a PR when a `tab` here is no
 * longer a tab of the row: the suite never gates a PR, so the Billing tab's retirement (v2.8698)
 * left its row waiting 30 seconds for the tab's own words on every run for two days.
 */

const TABS: Array<{ tab: string; marker: RegExp | string }> = [
  { tab: 'teams-summary', marker: 'Labor Cost' },
  { tab: 'reports', marker: /Reports/ },
  { tab: 'stages', marker: 'Billed Awaiting Payment' },
  // The Billing tab left the row in v2.8698. Its old link lands on the Pipeline (`retiredJobsTab`),
  // so the marker is the Pipeline's own.
  { tab: 'billing', marker: 'Billed Awaiting Payment' },
  { tab: 'combined-labor', marker: /./ },
  { tab: 'sub_sheet_ledger', marker: 'Sub Labor Due' },
  { tab: 'parts', marker: 'Parts from Tally' },
  // The overhead train (v2.3258–v2.3261) replaced the "Revenue before Overhead"
  // tile with Revenue / Gross profit / Overhead charged / True profit. "Overhead
  // charged" only renders for some dial settings; "True profit" is always on the
  // default view and appears on no other Jobs tab.
  { tab: 'job-summary', marker: 'True profit' },
  { tab: 'inspections', marker: /Inspections?/ },
]

for (const { tab, marker } of TABS) {
  test(`tab ${tab} cold-loads without erroring`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto(`/jobs?tab=${tab}`)
    await expect(page.locator('main')).toContainText(marker, { timeout: 30_000 })
    await expect(page.locator('main')).not.toContainText('Something went wrong')
    expect(errors).toEqual([])
  })
}

// FIXME(under investigation): the fill lands but the value reads back empty
// after Billing→Stages in CI, despite the component being verifiably
// always-mounted (no key/boundary; jsdom active-flip test passes). Suspects:
// the fill racing React's listener attach, or a real reset in the tab-click
// path the jsdom test bypasses. Quarantined, tracked — do not delete.
// The tab it switched to was Billing, retired in v2.8698; it switches to Parts now.
test.fixme('Stages tab state survives switching tabs and back (always-mounted contract)', async ({ page }) => {
  await page.goto('/jobs?tab=stages')
  const search = page.getByPlaceholder(/Search HCP, name, address/)
  await search.fill('e2e-persistence-probe')
  await page.getByRole('button', { name: 'Parts', exact: true }).click()
  await expect(page.locator('main')).toContainText('Parts from Tally')
  await page.getByRole('button', { name: 'Pipeline', exact: true }).click()
  await expect(page.getByPlaceholder(/Search HCP, name, address/)).toHaveValue('e2e-persistence-probe')
})
