import { describe, expect, it } from 'vitest'
import { filterActions, dueWords, actionSetupProblem } from './legalActions'
import { buildLegalTimeline } from './legalTimeline'
import { legalDeskFromSearch, legalDeskHref } from './legalDeskRoute'

describe('legal action boundaries', () => {
  it('round trips the new view without losing the timeline', () => {
    const url = legalDeskHref({ view: 'actions', account: 'c:test', tab: 'timeline' })
    expect(legalDeskFromSearch(new URL(url, 'https://example.org').searchParams)).toMatchObject({ view: 'actions', account: 'c:test', tab: 'timeline' })
  })
  it('keeps assignment data out of the portal projection', () => {
    const entries = [{ id: 'entry', matter_id: 'matter', occurred_on: '2026-11-01', kind: 'plan', body: 'Respond',
      meta: {}, via_portal: false, amount: null, created_by: null, acknowledged_at: null, created_at: '2026-10-31',
      action_owner_id: 'private', action_kind: 'internal' as const, reminder_days: 14 }]
    const input = { todayYmd: '2026-11-01', entries }
    expect(buildLegalTimeline({ ...input, reader: 'office' }).today[0]?.setup?.ownerId).toBe('private')
    expect(buildLegalTimeline({ ...input, reader: 'firm' }).today[0]?.setup).toBeUndefined()
  })
  it('shows my reminders and unassigned due items only, including the exact lead day', () => {
    const step = { id: '1', matter_id: 'm', payer_key: 'c:test', payer_name: 'Account', personal: false,
      body: 'Prepare', notes: null, deadline_key: null, due: '2026-11-08', owner_id: 'me', owner_name: 'Lead',
      action_kind: 'internal' as const, days: 7, remaining: 7 }
    const items = [step, { ...step, remaining: 8 }, { ...step, owner_id: 'other' }, { ...step, owner_id: null, remaining: -2 }]
    expect(filterActions(items, 'me', 'reminders', '', '')).toEqual([step, items[3]])
    expect([0, 1, -1].map(dueWords)).toEqual(['Due today', 'Due tomorrow', '1 day overdue'])
    expect(actionSetupProblem({ ownerId: 'other', dateKind: 'internal', days: 7 }, [{ id: 'me', name: 'Lead' }])).toBeTruthy()
  })
})
