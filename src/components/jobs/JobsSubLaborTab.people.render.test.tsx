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

  it("a paid-up person's name opens their paid sheets", async () => {
    renderWithProviders(<JobsSubLaborTab {...props({ laborJobs: [paidSheet('p3', 'Pat Paid', '2026-11-02')] })} />)
    await settle()
    expect(document.body.textContent).not.toContain('S-p3')
    fireEvent.click(screen.getByRole('button', { name: 'Pat Paid' }))
    expect(document.body.textContent).toContain('S-p3')
  })
})
