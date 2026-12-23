// @vitest-environment jsdom
/**
 * Render smokes for the people Pay used to drop (punch list #518, step 2): a person who is paid up and a person
 * a sheet was paid past its total for are listed under the ones we owe, and a search for one answers for them.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { installDomShims, makeLaborJob, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import JobsSubLaborTab from './JobsSubLaborTab'
import { subLaborJobBalance } from '../../lib/subLaborOutstanding'

vi.mock('../../hooks/useIsNarrowScreen', () => ({ useIsNarrowScreen: () => false }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})
vi.mock('../dispatchMode/DispatchModeFooter', () => ({ DISPATCH_MODE_FOOTER_HEIGHT_PX: 56 }))

beforeAll(installDomShims)
afterEach(cleanup)

const year = new Date().getFullYear() === 2026 ? '' : ', 2026'

/** A person's own name on the people list, by the press that opens their row. */
const nameOf = (who: string) => [...document.querySelectorAll('[data-pay-row] button[aria-expanded]')].find((b) => b.textContent?.includes(who)) as HTMLElement

/** A sheet paid by one payment: `times` its total, on `day`. */
function paidSheet(id: string, name: string, day: string, times = 1, method: string | null = 'zelle') {
  const job = makeLaborJob({ id, assigned_to_name: name, job_number: `S-${id}` })
  job.payments = [{ id: `pay-${id}`, amount: subLaborJobBalance(job).totalCost * times, memo: null, created_at: `${day}T15:00:00Z`, payment_date: day, method } as NonNullable<typeof job.payments>[number]]
  return job
}

function props(over: Record<string, unknown> = {}) {
  return {
    error: null,
    subLaborSearch: '',
    onSubLaborSearchChange: () => {},
    laborJobs: [],
    laborJobsLoading: false,
    laborJobNamesByJobId: {},
    jobs: [],
    authUserId: 'u-1',
    laborJobAssigneesByJobId: new Map(),
    subLaborDueTotal: 0,
    onNewLaborJob: () => {},
    onEditLaborJob: vi.fn(),
    onPrintJobSubSheet: vi.fn(),
    onUpdateLaborJobDate: () => {},
    onSetLaborJobStage: () => {},
    onOpenMakePayment: vi.fn(),
    onOpenBackcharge: vi.fn(),
    hideToolbar: true,
    ...over,
  } as unknown as Parameters<typeof JobsSubLaborTab>[0]
}

describe('JobsSubLaborTab · people with nothing open (#518)', () => {
  it('lists a paid-up person under the ones we owe, with what was paid and the last payment', async () => {
    const owed = makeLaborJob({ id: 'open-1', assigned_to_name: 'Opal Owed', job_number: 'S-1' })
    renderWithProviders(<JobsSubLaborTab {...props({ laborJobs: [owed, paidSheet('p1', 'Pat Paid', '2026-11-02')] })} />)
    await settle()
    const section = document.querySelector('[data-pay-paid-up]') as HTMLElement
    expect(section.textContent).toContain('Paid up · 1 person')
    const row = section.querySelector('[data-pay-person="paid"]') as HTMLElement
    expect(row.textContent).toContain('Pat Paid')
    expect(row.textContent).toContain('1 sheet')
    expect(row.textContent).toContain('paid up')
    expect(row.textContent).toContain('paid to date')
    expect(row.textContent).toContain(`last paid Nov 2${year}`)
    expect(row.textContent).toContain('by Zelle')
    // Nobody is overpaid, so that section is not drawn. The owed person is in neither.
    expect(document.querySelector('[data-pay-overpaid]')).toBeNull()
    expect(section.textContent).not.toContain('Opal Owed')
  })

  it('gives a sheet paid past its total a row of its own under Overpaid', async () => {
    renderWithProviders(<JobsSubLaborTab {...props({ laborJobs: [paidSheet('o1', 'Olive Over', '2026-08-14', 2, null)] })} />)
    await settle()
    const section = document.querySelector('[data-pay-overpaid]') as HTMLElement
    expect(section.textContent).toContain('Overpaid · 1 person')
    const row = section.querySelector('[data-pay-person="over"]') as HTMLElement
    expect(row.textContent).toContain('Olive Over')
    expect(row.textContent).toContain('over by $')
    expect(row.textContent).toContain(`last paid Aug 14${year}`)
    // An overpaid person is not also called paid up.
    expect(document.querySelector('[data-pay-paid-up]')).toBeNull()
  })

  it('a search for a paid-up person answers for that person, not for everyone', async () => {
    renderWithProviders(<JobsSubLaborTab {...props({ subLaborSearch: 'Pat', laborJobs: [makeLaborJob({ id: 'open-2', assigned_to_name: 'Opal Owed' }), paidSheet('p2', 'Pat Paid', '2026-11-02')] })} />)
    await settle()
    expect(document.querySelector('[data-pay-nothing-owed]')?.textContent).toBe('Nothing is owed to Pat Paid.')
    expect(document.body.textContent).not.toContain('All contractors are paid up.')
    expect(document.querySelector('[data-pay-person="paid"]')?.textContent).toContain('Pat Paid')
  })

  it('shows the last five paid, and Show all lists the rest', async () => {
    const sheets = Array.from({ length: 7 }, (_, i) => paidSheet(`m${i}`, `Person ${i}`, `2026-10-0${i + 1}`))
    renderWithProviders(<JobsSubLaborTab {...props({ laborJobs: sheets })} />)
    await settle()
    expect(document.querySelectorAll('[data-pay-person="paid"]')).toHaveLength(5)
    // The most lately paid leads.
    expect(document.querySelector('[data-pay-person="paid"]')?.textContent).toContain('Person 6')
    fireEvent.click(screen.getByRole('button', { name: 'Show all 7' }))
    expect(document.querySelectorAll('[data-pay-person="paid"]')).toHaveLength(7)
  })

  it("a paid-up person's row opens in place on their paid sheets, and a sheet's door shows it below (step 3)", async () => {
    renderWithProviders(<JobsSubLaborTab {...props({ laborJobs: [paidSheet('p3', 'Pat Paid', '2026-11-02')] })} />)
    await settle()
    const name = nameOf('Pat Paid')
    expect(name.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(name)
    expect(name.getAttribute('aria-expanded')).toBe('true')
    const block = document.querySelector('[data-pay-person-open] [data-testid="sub-owed-block"]') as HTMLElement
    // Nothing is open, so the block starts on the history.
    expect(block.querySelector('button[aria-pressed="true"]')?.textContent).toBe('Paid · 1')
    expect(block.textContent).toContain('the history · nothing here is owed')
    // The sheet's own row is behind the Paid chip: its door picks the chip and opens the row.
    expect(document.querySelector('table')?.textContent ?? '').not.toContain('S-p3')
    fireEvent.click([...block.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Open the sheet ›')!)
    expect(screen.getByRole('button', { name: /^Paid \d/, pressed: true })).toBeTruthy()
    expect(document.querySelector('table')?.textContent).toContain('S-p3')
    fireEvent.click(name)
    expect(document.querySelector('[data-pay-person-open]')).toBeNull()
  })

  it('an owed row opens in place into agreed, paid, back-charged and open, and says when they were last paid (step 3)', async () => {
    const open = makeLaborJob({ id: 'open-3', assigned_to_name: 'Opal Owed', job_number: 'S-3', payments: [{ id: 'pp', amount: 10, memo: null, created_at: '2026-10-21T15:00:00Z', payment_date: '2026-10-21' }] })
    const never = makeLaborJob({ id: 'open-4', assigned_to_name: 'Ned Never', job_number: 'S-4' })
    renderWithProviders(<JobsSubLaborTab {...props({ laborJobs: [open, never] })} />)
    await settle()
    const last = [...document.querySelectorAll('[data-pay-last-paid]')].map((e) => e.textContent)
    expect(last).toContain(` · last paid Oct 21${year} · $10.00`)
    expect(last).toContain(' · never paid')
    fireEvent.click(nameOf('Opal Owed'))
    const block = document.querySelector('[data-pay-person-open] [data-testid="sub-owed-block"]') as HTMLElement
    const strip = block.querySelector('[data-testid="sub-owed-strip"]') as HTMLElement
    expect(strip.textContent).toContain('Agreed$60.00')
    expect(strip.textContent).toContain('Paid$10.00')
    expect(strip.textContent).toContain('Still open$50.00')
    // The strip's sum is held against the figure in the row.
    expect(block.querySelector('[data-testid="sub-owed-check"]')?.textContent).toBe('✓ the figure in the column')
    // One row is open at a time.
    fireEvent.click(nameOf('Ned Never'))
    expect(document.querySelectorAll('[data-pay-person-open]')).toHaveLength(1)
    expect(document.querySelector('[data-pay-person-open]')?.textContent).toContain('Ned Never')
  })

  it('a person owed on a handshake wears a No agreement chip, a quiet Draft button and no red hatching (step 4)', async () => {
    renderWithProviders(<JobsSubLaborTab {...props({ laborJobs: [makeLaborJob({ id: 'gap-1', assigned_to_name: 'Hank Handshake', job_number: 'S-9' })] })} />)
    await settle()
    const row = document.querySelector('[data-pay-row]') as HTMLElement
    expect(row.querySelector('[data-pay-no-agreement]')?.textContent).toBe('No agreement')
    const draft = [...row.querySelectorAll('button')].find((b) => b.textContent === 'Draft a work order…') as HTMLElement
    expect(draft.style.background).toBe('var(--surface)')
    expect(row.innerHTML).not.toContain('repeating-linear-gradient')
  })

  it("every sheet row says the sheet's own day (step 4)", async () => {
    renderWithProviders(<JobsSubLaborTab {...props({ laborJobs: [makeLaborJob({ id: 'day-1', job_number: 'S-10', job_date: '2026-11-13' }), makeLaborJob({ id: 'day-2', job_number: 'S-10', job_date: '2026-11-20' })] })} />)
    await settle()
    expect(document.querySelector('[data-sub-sheet-day="day-1"]')?.textContent).toBe(`sheet of Nov 13${year}`)
    expect(document.querySelector('[data-sub-sheet-day="day-2"]')?.textContent).toBe(`sheet of Nov 20${year}`)
  })
})
