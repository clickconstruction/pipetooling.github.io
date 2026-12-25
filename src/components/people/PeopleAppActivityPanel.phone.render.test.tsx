// @vitest-environment jsdom
/**
 * People → Review → Activity on a phone (punch list #519): both tables read as rows, the 7 day and 30 day figures
 * are named, and Grant and Revoke sit on a line of their own. Made-up people, addresses and phone numbers.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import PeopleAppActivityPanel from './PeopleAppActivityPanel'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

vi.mock('../../lib/supabase', () => {
  const builder = (rows: () => unknown[]): Record<string, unknown> => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'delete', 'eq', 'gte', 'order']) b[m] = () => b
    b.then = (ok?: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(ok, no)
    return b
  }
  return { supabase: { from: (table: string) => builder(() => (table === 'user_app_activity_daily' ? DAILY : table === 'user_app_activity_viewers' ? VIEWERS : [])) } }
})

const today = new Date().toISOString().slice(0, 10)
const DAILY = [
  { user_id: 'u-ann', activity_date: today, last_seen_at: `${today}T15:00:00Z`, active_seconds: 5400, users: { name: 'Ann Sample', email: 'ann@example.com' } },
  { user_id: 'u-ben', activity_date: today, last_seen_at: null, active_seconds: 600, users: { name: 'Ben Sample', email: null } },
]
const VIEWERS = [{ viewer_user_id: 'u-ann' }]
const USERS = [
  { id: 'u-ann', name: 'Ann Sample', email: 'ann@example.com', phone: '512-555-0142', role: 'assistant' },
  { id: 'u-ben', name: 'Ben Sample', email: null, phone: null, role: 'master_technician' },
]

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

const row = (attr: string, id: string) => document.querySelector(`[${attr}="${id}"]`) as HTMLElement

describe('App activity on a phone', () => {
  it('a person is a row that names the last seen time and the two totals', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleAppActivityPanel enabled canManageGrants={false} users={USERS} authUserId="u-dev" />)
    await waitFor(() => expect(row('data-activity-row', 'u-ann')).toBeTruthy())
    const ann = row('data-activity-row', 'u-ann')
    expect(ann.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(ann.closest('[data-pay-window]')).not.toBeNull()
    expect(within(ann.querySelector('[data-cell="title"]') as HTMLElement).getByRole('button', { name: 'Day-by-day activity for Ann Sample' })).toBeTruthy()
    expect(ann.querySelector('[data-label="Active (7d)"]')!.textContent).toBe('1:30')
    expect(ann.querySelector('[data-label="Active (30d)"]')!.textContent).toBe('1:30')
    expect(ann.querySelector('[data-label="Last seen"]')!.hasAttribute('data-blank')).toBe(false)
    const ben = row('data-activity-row', 'u-ben')
    expect(ben.querySelector('[data-label="Email"]')!.hasAttribute('data-blank')).toBe(true)
    expect(ben.querySelector('[data-label="Last seen"]')!.hasAttribute('data-blank')).toBe(true)
    expect(ben.querySelector('[data-label="Active (7d)"]')!.textContent).toBe('0:10')
  })

  it('who can see the tab reads as rows, with Grant or Revoke on a line of its own', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PeopleAppActivityPanel enabled canManageGrants users={USERS} authUserId="u-dev" />)
    await waitFor(() => expect(row('data-activity-grant-row', 'u-ann')).toBeTruthy())
    await waitFor(() => expect(within(row('data-activity-grant-row', 'u-ann')).getByRole('button').textContent).toBe('Revoke'))
    const ann = row('data-activity-grant-row', 'u-ann')
    expect(ann.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(ann.closest('[data-pay-window]')).not.toBeNull()
    expect(ann.querySelector('[data-cell="title"]')!.textContent).toBe('Ann Sample')
    expect(ann.querySelector('[data-cell="end"]')!.textContent).toBe('assistant')
    expect(ann.querySelector('[data-label="Phone"]')!.textContent).toBe('512-555-0142')
    const ben = row('data-activity-grant-row', 'u-ben')
    expect(ben.querySelector('[data-label="Phone"]')!.hasAttribute('data-blank')).toBe(true)
    expect(within(ben.querySelector('[data-cell="whole"]') as HTMLElement).getByRole('button').textContent).toBe('Grant')
    expect(screen.getByRole('button', { name: /Hide access/ }).closest('[data-pay-window]')).not.toBeNull()
  })
})
