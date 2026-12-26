// @vitest-environment jsdom
/**
 * Render smoke for Employment's hover text on a phone (punch list #520, PR 3). What the four pay figures mean, what
 * the Office wage box is for, why Schedule is dead and what the account-link chip means all lived in `title`
 * attributes, which a touch cannot read. A phone draws them as words. A desk keeps its hover. Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import PeopleEmploymentTab from './PeopleEmploymentTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'controller' })
})

// Cy is on the roster with no login, so his Schedule press is dead and the list's chip reads No login user.
const ROSTER = [{ id: 'p1', name: 'Cy Sample', kind: 'helper', email: null, archived_at: null, account_user_id: null, start_date: null, end_date: null }]
vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[] | null): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'in', 'order', 'range', 'limit', 'is', 'gte', 'lte', 'not', 'or']) builder[m] = () => builder
    builder.maybeSingle = () => makeBuilder(null)
    builder.single = () => makeBuilder(null)
    builder.then = (ok?: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: null, count: 0 }).then(ok, no)
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table === 'people' ? ROSTER : []), rpc: () => Promise.resolve({ data: [], error: null }) } }
})

const USERS = [{ id: 'u1', name: 'Ann Sample', role: 'helpers', email: null }]
const tab = () =>
  renderWithProviders(
    <PeopleEmploymentTab
      users={USERS}
      authUserId="u9"
      payConfig={{}}
      payConfigById={{}}
      payConfigDraft={{}}
      payConfigOfficeWageDraft={{}}
      payConfigSaving={false}
      salaryTemplateByPersonName={{}}
      onUpsertPayConfig={() => {}}
      onHourlyWageChange={() => {}}
      onOfficeHourlyWageChange={() => {}}
      onViewPayReport={() => {}}
    />,
  )
const open = async (name: RegExp) => {
  tab()
  fireEvent.click(await screen.findByRole('button', { name }))
  await settle()
}
const one = (selector: string) => document.querySelector(selector)

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  stubPhoneWidth(false)
})

describe('Employment, the words a desk hovers for', () => {
  it('on a phone, says what the four pay figures mean and what the Office wage box is for', async () => {
    stubPhoneWidth(true)
    await open(/Ann Sample/)
    const fold = screen.getByText('What these four mean').closest('details')!
    for (const word of ['Avg.', 'Paid.', 'Due.', 'Upcoming.']) expect(fold.textContent).toContain(word)
    expect(fold.textContent).toContain('Generated pay reports not yet fully paid')
    expect(one('[data-office-wage-words]')!.textContent).toContain('Blank = same as hourly wage')
    // Ann has a login and a clean link, so there is nothing to explain about either.
    expect(one('[data-no-schedule]')).toBeNull()
    expect(one('[data-link-health]')).toBeNull()
  })

  it('on a phone, says why Schedule is dead and what the account-link note means', async () => {
    stubPhoneWidth(true)
    await open(/Cy Sample/)
    expect((screen.getByRole('button', { name: 'Schedule' }) as HTMLButtonElement).disabled).toBe(true)
    expect(one('[data-no-schedule]')!.textContent).toBe('Schedule is off. No login user — schedules exist only for people with an account.')
    expect(one('[data-link-health]')!.textContent).toContain('No login user.')
    expect(one('[data-link-health]')!.textContent).toContain('an explicit account link, or an exact (trimmed) name match')
  })

  it('at a desk, keeps every one of them in hover text and draws none', async () => {
    stubPhoneWidth(false)
    await open(/Cy Sample/)
    expect(one('[data-phone-words]')).toBeNull()
    expect(screen.getByTitle('Generated pay reports not yet fully paid')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Schedule' }).getAttribute('title')).toBe('No login user — schedules exist only for people with an account')
    expect(screen.getByText('No login user').getAttribute('title')).toContain('How pay tables find this person')
  })
})
