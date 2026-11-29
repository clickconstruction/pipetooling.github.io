import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BILLING_TAB_RETIRED_WORDS, jobsPageTabs, retiredJobsTab, type JobsPageTabKey } from './jobsPageTabs'
import { isAssistantLike } from '../subcontractorLikeRole'

const words = (authRole: string | null, myRole: string | null = authRole) => jobsPageTabs({ authRole, myRole }).map((t) => t.label)

/**
 * The row as the Jobs page drew it before this kernel, one condition a button, copied from the page's markup
 * of v2.8285, less the Billing tab, which left in v2.8698: its bar now sits before whichever tab follows
 * Pipeline. A `|` is the thin bar. The kernel must draw the same row for every pair of roles.
 */
function rowBefore(authRole: string | null, myRole: string | null): string[] {
  const isPrimaryOrUnknown = authRole === 'primary' || myRole === 'primary' || (authRole === null && myRole === null)
  const showPrimaryRestrictedTabs = !isPrimaryOrUnknown
  const isSuperintendent = authRole === 'superintendent' || myRole === 'superintendent'
  const showStagesAndBillingTabs = showPrimaryRestrictedTabs && !isSuperintendent
  const showTeamsTab =
    showPrimaryRestrictedTabs && !isAssistantLike(authRole) && authRole !== 'superintendent' && myRole !== 'superintendent' && !isAssistantLike(myRole)
  const showTeamLaborTab = authRole !== 'assistant' && myRole !== 'assistant' && authRole !== 'superintendent' && myRole !== 'superintendent'
  const showSuperintendentExtraTabs = !isSuperintendent
  const row: string[] = []
  if (showTeamsTab) row.push('teams-summary:Crew P&L')
  row.push('reports:Reports')
  if (showStagesAndBillingTabs) row.push('stages:Pipeline')
  if (showPrimaryRestrictedTabs) {
    if (showStagesAndBillingTabs) row.push('|')
    if (showTeamLaborTab) row.push('combined-labor:Team')
    row.push('subs:Subs')
    if (showSuperintendentExtraTabs) row.push('parts:Parts')
    if (showSuperintendentExtraTabs) row.push('materials:Materials')
  }
  if (showPrimaryRestrictedTabs && showSuperintendentExtraTabs) row.push('job-summary:Job Summary')
  if (showPrimaryRestrictedTabs && showSuperintendentExtraTabs) row.push('|', 'inspections:Inspections')
  return row
}

function rowNow(authRole: string | null, myRole: string | null): string[] {
  return jobsPageTabs({ authRole, myRole }).flatMap((t) => (t.barBefore ? ['|', `${t.key}:${t.label}`] : [`${t.key}:${t.label}`]))
}

const ROLES = ['dev', 'master_technician', 'assistant', 'controller', 'superintendent', 'estimator', 'primary', 'helpers', 'subcontractor', 'digital_twin', 'a-role-added-later']

describe('jobsPageTabs', () => {
  it('a dev and a leader have the whole row, in its order', () => {
    const whole = ['Crew P&L', 'Reports', 'Pipeline', 'Team', 'Subs', 'Parts', 'Materials', 'Job Summary', 'Inspections']
    expect(words('dev')).toEqual(whole)
    expect(words('master_technician')).toEqual(whole)
  })

  it('an assistant has no Crew P&L and no Team', () => {
    expect(words('assistant')).toEqual(['Reports', 'Pipeline', 'Subs', 'Parts', 'Materials', 'Job Summary', 'Inspections'])
  })

  it('a controller has no Crew P&L and keeps Team', () => {
    expect(words('controller')).toEqual(['Reports', 'Pipeline', 'Team', 'Subs', 'Parts', 'Materials', 'Job Summary', 'Inspections'])
  })

  it('a superintendent has Reports and Subs', () => {
    expect(words('superintendent')).toEqual(['Reports', 'Subs'])
  })

  it('a primary has Reports alone, and so does a person whose role is not read yet', () => {
    expect(words('primary')).toEqual(['Reports'])
    expect(words(null, null)).toEqual(['Reports'])
  })

  it('reads the role on the person’s own row when the sign-in carries none yet', () => {
    expect(words(null, 'superintendent')).toEqual(['Reports', 'Subs'])
    expect(words(null, 'primary')).toEqual(['Reports'])
    expect(words(null, 'dev')).toEqual(words('dev'))
  })

  it('draws a thin bar after Pipeline and before Inspections, and nowhere else', () => {
    const bars = (role: string) => jobsPageTabs({ authRole: role, myRole: role }).filter((t) => t.barBefore).map((t) => t.key)
    expect(bars('dev')).toEqual<JobsPageTabKey[]>(['combined-labor', 'inspections'])
    expect(bars('assistant')).toEqual<JobsPageTabKey[]>(['subs', 'inspections'])
    expect(bars('superintendent')).toEqual([])
    expect(bars('primary')).toEqual([])
  })

  it('Materials alone carries words for a resting pointer', () => {
    const titled = jobsPageTabs({ authRole: 'dev', myRole: 'dev' }).filter((t) => t.title)
    expect(titled.map((t) => t.key)).toEqual(['materials'])
    expect(titled[0]!.title).toBe('Materials on site: what is in the cages and boxes on every job, what went missing, which containers are due a count')
  })

  it('has no Billing tab for any role (punch list #190, decision 5)', () => {
    for (const role of ROLES) expect(words(role), role).not.toContain('Billing')
  })

  it('lands an old Billing link, and its older ledger name, on the Pipeline', () => {
    expect(retiredJobsTab('billing')).toBe('stages')
    expect(retiredJobsTab('ledger')).toBe('stages')
    // A tab the row still has, the Billed stage's own address and no tab at all are left to the page.
    for (const tab of ['stages', 'reports', 'subs', 'billed', '', null, undefined, 'toString', 'constructor']) expect(retiredJobsTab(tab), String(tab)).toBeNull()
  })

  it('says where bills are made, in words that pass for a first-timer', () => {
    expect(BILLING_TAB_RETIRED_WORDS).toBe('The Billing tab is gone. Bills are made here on the Pipeline.')
  })

  it('every key is a tab once', () => {
    const keys = jobsPageTabs({ authRole: 'dev', myRole: 'dev' }).map((t) => t.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('draws the row the page drew before, for every pair of roles', () => {
    const each = [null, ...ROLES]
    let pairs = 0
    for (const authRole of each) {
      for (const myRole of each) {
        expect(rowNow(authRole, myRole), `${authRole} / ${myRole}`).toEqual(rowBefore(authRole, myRole))
        pairs += 1
      }
    }
    expect(pairs).toBe(144)
  })
})

/**
 * The smoke suite's list of Jobs tabs. `e2e/jobs-tabs.spec.ts` opens each `?tab=` cold and waits for the
 * tab's own words, but the suite runs after a deploy and never gates a PR: when Billing left the row
 * (v2.8698) its line kept waiting for *Specific Work* and the suite was red on every run. This test gates.
 * Retire or rename a tab and it names the spec line to change in the same PR.
 */
describe('e2e/jobs-tabs.spec.ts follows the row', () => {
  const spec = readFileSync(resolve(__dirname, '../../../e2e/jobs-tabs.spec.ts'), 'utf8')
  const block = spec.slice(spec.indexOf('const TABS'), spec.indexOf(']\n', spec.indexOf('const TABS')))
  const lines = [...block.matchAll(/\{ tab: '([^']+)', marker: ('[^']*'|\/[^\n]*?\/) \}/g)].map((m) => ({ tab: m[1] ?? '', marker: m[2] ?? '' }))
  const markerOf = (tab: string) => lines.find((l) => l.tab === tab)?.marker
  const devKeys: string[] = jobsPageTabs({ authRole: 'dev', myRole: 'dev' }).map((t) => t.key)
  /** Older addresses of Subs that the page still opens (`SUBS_TAB_ALIASES` in `pages/Jobs.tsx`); the Dashboard's pins use the first. */
  const SUBS_ADDRESSES = ['sub_sheet_ledger', 'work_orders', 'labor']
  /** Tabs of the row the suite does not open yet. Take a key out when its line joins the spec. */
  const NOT_OPENED_YET = ['materials']

  it('reads the spec’s list', () => {
    expect(lines.length).toBeGreaterThan(6)
    // A line this test cannot read would go unchecked: every `{ tab: '…'` of the list is one of the lines read.
    expect(block.match(/\{ tab: '/g)?.length).toBe(lines.length)
  })

  it('every tab the spec opens is a tab a dev has, an address of Subs, or an old link the page still lands', () => {
    const strays = lines.map((l) => l.tab).filter((tab) => !devKeys.includes(tab) && !SUBS_ADDRESSES.includes(tab) && retiredJobsTab(tab) === null)
    expect(strays).toEqual([])
  })

  it('an old link’s line waits for the words of the tab that answers it', () => {
    for (const l of lines) {
      const answeredBy = retiredJobsTab(l.tab)
      if (answeredBy !== null) expect(l.marker, l.tab).toBe(markerOf(answeredBy))
    }
    // The one old link the spec opens today, so this test cannot pass by reading nothing.
    expect(markerOf('billing')).toBe(markerOf('stages'))
  })

  it('every tab a dev has is opened, but the ones named as not opened yet', () => {
    const opened = lines.map((l) => (SUBS_ADDRESSES.includes(l.tab) ? 'subs' : l.tab))
    expect(devKeys.filter((k) => !opened.includes(k))).toEqual(NOT_OPENED_YET)
  })
})
