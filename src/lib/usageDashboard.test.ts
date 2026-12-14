import { describe, expect, it } from 'vitest'
import {
  controlLabel,
  controlTotals,
  groupUsageEvents,
  errorsShown,
  guideOpens,
  dockRanking,
  needsYouStats,
  peopleBreakdown,
  quietPages,
  roleInFilter,
  topPages,
  weeklySeries,
  type UsageClickRow,
  type UsagePageRow,
  type UsageUserRow,
} from './usageDashboard'

const PAGES: UsagePageRow[] = [
  { role: 'dev', page: 'jobs:stages', minutes: 800, people: 2 },
  { role: 'assistant', page: 'jobs:stages', minutes: 200, people: 3 },
  { role: 'estimator', page: 'bids:bid-board', minutes: 500, people: 2 },
  { role: 'subcontractor', page: 'dashboard', minutes: 100, people: 5 },
  { role: 'dev', page: 'banking:ledger', minutes: 2, people: 1 },
]

describe('topPages', () => {
  it('aggregates across roles, sorts by minutes, scales bars to the leader', () => {
    const rows = topPages(PAGES, 'all', 10)
    expect(rows[0]).toEqual({ label: 'jobs:stages', value: 1000, people: 5, frac: 1 })
    expect(rows[1]?.label).toBe('bids:bid-board')
    expect(rows[1]?.frac).toBeCloseTo(0.5)
  })

  it('role filters slice the same rows', () => {
    expect(topPages(PAGES, 'estimators', 10).map((r) => r.label)).toEqual(['bids:bid-board'])
    expect(topPages(PAGES, 'field', 10).map((r) => r.label)).toEqual(['dashboard'])
    expect(roleInFilter('controller', 'office')).toBe(true)
  })
})

const CLICKS: UsageClickRow[] = [
  { role: 'dev', control: 'top-nav', target: '/jobs', clicks: 10, people: 2 },
  { role: 'assistant', control: 'top-nav', target: '/dashboard', clicks: 6, people: 3 },
  { role: 'dev', control: 'dock', target: '#dash-my-inbox', clicks: 4, people: 1 },
  { role: 'dev', control: 'dock', target: '#dash-billing', clicks: 7, people: 1 },
  { role: 'dev', control: 'needs-you', target: '#tally-self', clicks: 5, people: 1 },
  { role: 'dev', control: 'needs-you', target: '#skip', clicks: 2, people: 1 },
  { role: 'dev', control: 'needs-you', target: '#mode-walk', clicks: 3, people: 1 },
]

describe('click shaping', () => {
  it('controlTotals sums per control with friendly labels', () => {
    const rows = controlTotals(CLICKS)
    expect(rows[0]).toMatchObject({ label: 'top nav', value: 16, frac: 1 })
    expect(rows.find((r) => r.label === 'section dock')?.value).toBe(11)
  })

  it('counts badge changes, errors, clicks and unclassified events in separate rankings', () => {
    const event = (control: string, clicks: number): UsageClickRow => ({ role: 'assistant', control, target: '/jobs', clicks, people: 1 })
    const rows = [event('top-nav', 1), event('dispatch_badge_shown', 2), event('error_shown', 1), event('new_event', 7)]
    expect(groupUsageEvents(rows).map(group => group.rows.map(({ label, value, frac }) => [label, value, frac]))).toEqual([
      [['top nav', 1, 1]],
      [['Dispatch badge', 2, 1], ['Error notice', 1, 0.5]],
      [['new_event', 7, 1]],
    ])
    expect(groupUsageEvents([event('dispatch_badge_shown', 1)]).map(g => g.label)).toEqual(['What the app showed'])
    expect(groupUsageEvents([])).toEqual([])
  })

  it('dockRanking strips the #dash- prefix and sorts', () => {
    expect(dockRanking(CLICKS)).toEqual([
      { label: 'billing', clicks: 7 },
      { label: 'my inbox', clicks: 4 },
    ])
  })

  it('needsYouStats routes actions, skips, and mode switches', () => {
    const s = needsYouStats(CLICKS)
    expect(s.actions).toEqual([{ label: 'Open tally', clicks: 5 }])
    expect(s.skips).toBe(2)
    expect(s.revisits).toBe(0)
    expect(needsYouStats([...CLICKS, { ...CLICKS[0]!, control: 'needs-you', target: '#revisit', clicks: 4 }]).revisits).toBe(4)
    expect(s.modeSwitchesToWalk).toBe(3)
    expect(s.modeSwitchesToCards).toBe(0)
  })
})

describe('quietPages', () => {
  it('adds each role once per page key and excludes the threshold itself', () => {
    expect(quietPages([
      { page: 'jobs:stages', minutes: 10, people: 2, role: 'dev' },
      { page: 'jobs:stages', minutes: 10, people: 3, role: 'assistant' },
      { page: 'jobs:reports', minutes: 30, people: 4, role: 'estimator' },
    ], 30)).toEqual([{ page: 'jobs:stages', minutes: 20, visitors: 5 }])
  })

  it('lists pages under the threshold, quietest first', () => {
    expect(quietPages(PAGES, 150)).toEqual([
      { page: 'banking:ledger', minutes: 2, visitors: 1 },
      { page: 'dashboard', minutes: 100, visitors: 5 },
    ])
  })
})

describe('weeklySeries', () => {
  it('totals views, takes the max-week entity floor, scales bars', () => {
    const s = weeklySeries(
      [
        { surface: 'portal', bucket: '2026-08-17', views: 4, entities: 3 },
        { surface: 'portal', bucket: '2026-08-24', views: 8, entities: 5 },
        { surface: 'estimate_accept', bucket: '2026-08-24', views: 99, entities: 9 },
      ],
      'portal',
    )
    expect(s.totalViews).toBe(12)
    expect(s.totalEntities).toBe(5)
    expect(s.weeks.map((w) => w.frac)).toEqual([0.5, 1])
  })
})

const USERS: UsageUserRow[] = [
  { user_name: 'Robert Douglas', role: 'dev', page: 'jobs:stages', minutes: 700, active_days: 20 },
  { user_name: 'Robert Douglas', role: 'dev', page: 'dashboard', minutes: 300, active_days: 22 },
  { user_name: 'Wendi P', role: 'estimator', page: 'bids:pricing', minutes: 400, active_days: 15 },
  { user_name: 'Marcus V', role: 'subcontractor', page: 'dashboard', minutes: 120, active_days: 18 },
]

describe('peopleBreakdown', () => {
  it('groups role → person → top pages, everything sorted, names with spaces intact', () => {
    const groups = peopleBreakdown(USERS, 5)
    expect(groups.map((g) => g.role)).toEqual(['dev', 'estimator', 'subcontractor'])
    const robert = groups[0]?.people[0]
    expect(robert?.name).toBe('Robert Douglas')
    expect(robert?.minutes).toBe(1000)
    expect(robert?.activeDays).toBe(22)
    expect(robert?.frac).toBe(1)
    expect(robert?.topPages[0]).toEqual({ page: 'jobs:stages', minutes: 700, frac: 1 })
    expect(groups[1]?.people[0]?.frac).toBeCloseTo(0.4)
  })

  it('caps each person at topPagesPerPerson pages', () => {
    const groups = peopleBreakdown(USERS, 1)
    expect(groups[0]?.people[0]?.topPages).toHaveLength(1)
  })
})

describe('guideOpens (punch list #187 PR 1)', () => {
  const ROWS: UsageClickRow[] = [
    { role: 'assistant', control: 'guide_opened', target: '/help?g=quickfill#via=list', clicks: 5, people: 2 },
    { role: 'dev', control: 'guide_opened', target: '/help?g=quickfill#via=walk', clicks: 2, people: 1 },
    { role: 'estimator', control: 'guide_opened', target: '/help?g=bill-a-customer#via=link', clicks: 3, people: 1 },
    { role: 'assistant', control: 'guide_missing', target: '/help?g=gone-guide#via=link', clicks: 4, people: 1 },
    { role: 'assistant', control: 'top-nav', target: '/help', clicks: 9, people: 3 },
    { role: 'assistant', control: 'guide_opened', target: '/jobs', clicks: 1, people: 1 },
  ]

  it('ranks the guides opened, by door and by role, and counts the rest of the registry as never opened', () => {
    const g = guideOpens(ROWS, 438)
    expect(g.rows.map((r) => [r.slug, r.clicks, r.people, r.frac])).toEqual([
      ['quickfill', 7, 3, 1],
      ['bill-a-customer', 3, 1, 3 / 7],
    ])
    expect(g.rows[0]?.doors).toEqual([{ door: 'list', clicks: 5 }, { door: 'walk', clicks: 2 }])
    expect(g.rows[0]?.roles).toEqual([{ role: 'assistant', clicks: 5 }, { role: 'dev', clicks: 2 }])
    expect(g.opened).toBe(2)
    expect(g.neverOpened).toBe(436)
    expect(g.totalClicks).toBe(10)
    expect(g.byDoor).toEqual([{ door: 'list', clicks: 5 }, { door: 'link', clicks: 3 }, { door: 'walk', clicks: 2 }])
    expect(g.missing).toEqual([{ slug: 'gone-guide', clicks: 4 }])
  })

  it('a renamed guide\'s old opens count with its new ones (v2.7050, Farm Mode → Task Mode)', () => {
    const g = guideOpens(
      [
        { role: 'helpers', control: 'guide_opened', target: '/help?g=farm-mode#via=list', clicks: 4, people: 2 },
        { role: 'helpers', control: 'guide_opened', target: '/help?g=task-mode#via=share', clicks: 1, people: 1 },
      ],
      438,
    )
    expect(g.rows.map((r) => [r.slug, r.clicks])).toEqual([['task-mode', 5]])
    expect(g.opened).toBe(1)
    expect(g.neverOpened).toBe(437)
  })

  it('trims the ranked rows to the limit, reads every row for the counts, and is quiet on no rows', () => {
    expect(guideOpens(ROWS, 438, 1).rows.map((r) => r.slug)).toEqual(['quickfill'])
    expect(guideOpens(ROWS, 438, 1).opened).toBe(2)
    expect(guideOpens([], 438)).toEqual({ rows: [], opened: 0, neverOpened: 438, totalClicks: 0, byDoor: [], missing: [] })
  })
})

describe('errorsShown (punch list #187 PR 2)', () => {
  it('groups the rows by family, code and operation, most seen first, with who met them', () => {
    const rows: UsageClickRow[] = [
      { role: 'helpers', control: 'error_shown', target: '/network?code=-&op=clock%20in', clicks: 7, people: 3 },
      { role: 'assistant', control: 'error_shown', target: '/network?code=-&op=clock%20in', clicks: 1, people: 1 },
      { role: 'assistant', control: 'error_shown', target: '/server?code=42501&op=update%20job&status=403', clicks: 2, people: 1 },
      { role: 'assistant', control: 'error_shown', target: '/nowhere', clicks: 9, people: 1 },
      { role: 'assistant', control: 'top-nav', target: '/jobs', clicks: 9, people: 1 },
    ]
    expect(errorsShown(rows)).toEqual([
      { kind: 'network', code: '-', operation: 'clock in', clicks: 8, people: 4, roles: ['helpers', 'assistant'] },
      { kind: 'server', code: '42501', operation: 'update job', clicks: 2, people: 1, roles: ['assistant'] },
    ])
    expect(errorsShown(rows, 1)).toHaveLength(1)
    expect(errorsShown([])).toEqual([])
  })
})

describe('controlLabel', () => {
  it('names the row, the window and the Call press (v2.5904) and passes an unknown control through', () => {
    expect(controlLabel('pipeline-row')).toBe('Pipeline row')
    expect(controlLabel('job-window')).toBe('job window')
    expect(controlLabel('job-edit-row')).toBe('Edit tab row')
    expect(controlLabel('call_pressed')).toBe('Call')
    expect(controlLabel('something_new')).toBe('something_new')
  })
})
