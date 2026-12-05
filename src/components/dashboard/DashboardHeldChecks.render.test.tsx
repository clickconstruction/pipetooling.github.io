// @vitest-environment jsdom
/**
 * The Dashboard's held checks (punch list #437, piece 3): a check at the bank with what it fits and the press that
 * holds it, the hold's window with its three totals, the lines the bank's answers draw, *Let it go…* behind its
 * confirm, a failed read with its reason, and nothing at all for a seat that is not the office's. The facts are
 * handed in; the rule is held by `heldCheck.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { BankCheck } from '../../lib/jobs/checkCleared'
import type { HeldCheckFacts, HeldCheckLineRow, HeldCheckOpenBill, HeldCheckRow } from '../../lib/jobs/heldCheck'
import DashboardHeldChecks from './DashboardHeldChecks'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

// Every name, address, job, check number, day and amount here is made up.
const TODAY = '2026-11-24'
const CHECK: BankCheck = { id: 'b1', amount: 16455.5, status: 'pending', depositedYmd: '2026-11-24', postedYmd: null, bankDayYmd: '2026-12-02', checkNumber: '1184', failureReason: null }
const bill = (invoiceId: string, jobId: string, jobNumber: string, jobName: string, open: number, sentYmd: string, over: Partial<HeldCheckOpenBill> = {}): HeldCheckOpenBill => ({ invoiceId, jobId, jobNumber, jobName, payerKey: 'c1', payerName: 'Marisol Okafor', place: '212 Larkspur Court, Austin', sentYmd, open, liened: true, ...over })
const BILLS: HeldCheckOpenBill[] = [
  bill('i1', 'j1', '2041', 'Okafor main house', 4420, '2026-11-02'),
  bill('i2', 'j1', '2041', 'Okafor main house', 3000, '2026-11-10'),
  bill('i3', 'j2', '2058', 'Okafor service visit', 5160.5, '2026-11-09'),
  bill('i4', 'j3', '2063', 'Okafor shower valves', 3875, '2026-08-18'),
  bill('i5', 'j4', '2071', 'Okafor trip charge', 640, '2026-09-03', { liened: false, place: '9 Other Road' }),
]
const HOLD: HeldCheckRow = { id: 'h1', mercury_transaction_id: 'b1', check_number: '1184', check_amount: 16455.5, payer_name: 'Marisol Okafor', received_on: null, deposited_on: '2026-11-24', bank_day: '2026-12-02', held_at: '2026-11-24T16:00:00Z', unread_at: null, counted_on: null, ended_at: null, end_reason: null, end_note: null }
const LINES: HeldCheckLineRow[] = BILLS.slice(0, 4).map((b, i) => ({ id: `l${i + 1}`, held_check_id: 'h1', job_id: b.jobId, invoice_id: b.invoiceId, amount: b.open, counted_at: null, payment_id: null, left_reason: null }))
const facts = (over: Partial<HeldCheckFacts> = {}): HeldCheckFacts => ({ holds: [], lines: [], bank: [CHECK], bankPayer: { b1: 'DEPOSIT' }, toHold: [CHECK], bills: BILLS, jobLabel: { j1: '2041 Okafor main house', j2: '2058 Okafor service visit', j3: '2063 Okafor shower valves' }, lienedJobIds: ['j1', 'j2', 'j3'], todayYmd: TODAY, ...over })

const text = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
const q = (sel: string): HTMLElement | null => document.querySelector<HTMLElement>(sel)

afterEach(cleanup)

describe('DashboardHeldChecks', () => {
  it('says a check is at the bank with what it fits, and one press holds it for those bills', async () => {
    const read = vi.fn(async () => facts())
    const hold = vi.fn(async () => undefined)
    renderWithProviders(<DashboardHeldChecks todayYmd={TODAY} role="assistant" read={read} hold={hold} />)
    await waitFor(() => expect(q('[data-held-check-offer]')).toBeTruthy())
    const offer = text(q('[data-held-check-offer]'))
    expect(offer).toContain('A check is at the bank. $16,455.50, check 1184, from Marisol Okafor. The bank says it clears Dec 2.')
    expect(offer).toContain('It fits 4 bills at 212 Larkspur Court, Austin to the cent. Those bills sit behind 3 filed liens.')
    fireEvent.click(screen.getByText('Hold it for these 4 bills'))
    await waitFor(() => expect(hold).toHaveBeenCalledTimes(1))
    expect(hold.mock.calls[0]).toEqual([
      'b1',
      [
        { invoiceId: 'i4', amount: 3875 },
        { invoiceId: 'i1', amount: 4420 },
        { invoiceId: 'i3', amount: 5160.5 },
        { invoiceId: 'i2', amount: 3000 },
      ],
    ])
    // The card reads again after the press.
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    expect(screen.getByText('The check is held for its 4 bills.')).toBeTruthy()
  })

  it('opens the hold with the bank’s facts, the bills placed and three totals', async () => {
    const hold = vi.fn(async () => undefined)
    renderWithProviders(<DashboardHeldChecks todayYmd={TODAY} role="controller" read={async () => facts()} hold={hold} />)
    await waitFor(() => expect(q('[data-held-check-see]')).toBeTruthy())
    fireEvent.click(q('[data-held-check-see]')!)
    expect(q('[data-hold-check-window="new"]')).toBeTruthy()
    expect(text(q('[data-hold-check-facts]'))).toContain('Check number1184')
    expect(text(q('[data-hold-check-facts]'))).toContain('The bank’s dayDec 2')
    // The payer's fifth bill is listed with nothing placed on it.
    expect(document.querySelectorAll('[data-hold-check-bill]').length).toBe(5)
    expect(text(q('[data-hold-check-totals]'))).toBe('The check$16,455.50Held for bills$16,455.50Left$0.00')
    expect(text(q('[data-hold-check-foot]'))).toBe('Nothing counts until the check clears. That is Dec 2, once the bank has posted it. The bills stay open.')
    fireEvent.click(screen.getByText('Hold this check for 4 bills'))
    await waitFor(() => expect(hold).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(q('[data-hold-check-window]')).toBeNull())
  })

  it('opens the hold with nothing placed when the check is for something else, and its press is dead', async () => {
    renderWithProviders(<DashboardHeldChecks todayYmd={TODAY} role="dev" read={async () => facts()} />)
    await waitFor(() => expect(q('[data-held-check-else]')).toBeTruthy())
    fireEvent.click(q('[data-held-check-else]')!)
    expect(document.querySelectorAll('[data-hold-check-bill]').length).toBe(0)
    const press = q('[data-hold-check-hold]') as HTMLButtonElement
    expect(press.textContent).toBe('Hold this check')
    expect(press.disabled).toBe(true)
    fireEvent.change(q('[data-hold-check-find]')!, { target: { value: 'trip' } })
    expect(document.querySelectorAll('[data-hold-check-bill]').length).toBe(1)
  })

  it('offers no fit when the check fits more than one way', async () => {
    const two = [bill('a1', 'ja', '3001', 'Brandt porch', 900, '2026-11-01', { payerKey: 'c2', payerName: 'Tavish Brandt' }), bill('a2', 'jb', '3002', 'Okafor gate', 900, '2026-11-03')]
    renderWithProviders(<DashboardHeldChecks todayYmd={TODAY} role="master_technician" read={async () => facts({ bills: two, bank: [{ ...CHECK, amount: 900 }], toHold: [{ ...CHECK, amount: 900 }] })} />)
    await waitFor(() => expect(q('[data-held-check-choose]')).toBeTruthy())
    expect(text(q('[data-held-check-fit]'))).toBe('It fits open bills more than one way. Say which bills it is for.')
    expect(q('[data-held-check-hold]')).toBeNull()
  })

  it('says the bank could not read a check, and lets it go behind a confirm', async () => {
    const letGo = vi.fn(async () => undefined)
    const drawer = { ...HOLD, mercury_transaction_id: null, unread_at: '2026-11-25T15:00:00Z' }
    renderWithProviders(<DashboardHeldChecks todayYmd="2026-11-25" role="assistant" read={async () => facts({ holds: [drawer], lines: LINES, toHold: [], bank: [], todayYmd: '2026-11-25' })} letGo={letGo} />)
    await waitFor(() => expect(q('[data-held-check-said="unread"]')).toBeTruthy())
    expect(text(q('[data-held-check-said="unread"]'))).toContain('The bank could not read check 1184. It never reached the payer’s bank. It is back in the drawer. Deposit it again.')
    fireEvent.click(q('[data-held-check-let-go]')!)
    await waitFor(() => expect(screen.getByText('Let this check go?')).toBeTruthy())
    expect(letGo).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Let it go'))
    await waitFor(() => expect(letGo).toHaveBeenCalledWith('h1'))
  })

  it('says a check came back in red, and one that cleared in green with the liens to release', async () => {
    const back = { ...HOLD, id: 'h2', ended_at: '2026-11-30T15:00:00Z', end_reason: 'came_back', end_note: 'Insufficient funds' }
    const counted = { ...HOLD, id: 'h3', check_number: '1201', ended_at: '2026-11-30T12:20:00Z', end_reason: 'counted', counted_on: '2026-11-30' }
    const lines = [...LINES.map((l) => ({ ...l, held_check_id: 'h2' })), ...LINES.map((l) => ({ ...l, id: `c${l.id}`, held_check_id: 'h3', counted_at: '2026-11-30T12:20:00Z' }))]
    const onOpenCase = vi.fn()
    const onOpenPayoffs = vi.fn()
    renderWithProviders(<DashboardHeldChecks todayYmd="2026-11-30" role="assistant" read={async () => facts({ holds: [back, counted], lines, toHold: [], bank: [{ ...CHECK, status: 'failed', postedYmd: '2026-11-25' }], todayYmd: '2026-11-30' })} onOpenCase={onOpenCase} onOpenPayoffs={onOpenPayoffs} />)
    await waitFor(() => expect(q('[data-held-check-said="came_back"]')).toBeTruthy())
    expect(text(q('[data-held-check-said="came_back"]'))).toContain('Check 1184 came back: insufficient funds. The bank posted it Nov 25 and took it back. It was never counted, so nothing has to be undone. 4 bills are open again.')
    fireEvent.click(q('[data-held-check-case]')!)
    expect(onOpenCase).toHaveBeenCalledWith('b1')
    expect(text(q('[data-held-check-said="counted"]'))).toContain('Check 1201 cleared.')
    expect(text(q('[data-held-check-said="counted"]'))).toContain('3 liens are paid and still on record.')
    fireEvent.click(q('[data-held-check-release]')!)
    expect(onOpenPayoffs).toHaveBeenCalledTimes(1)
  })

  it('draws nothing while a held check waits quietly at the bank', async () => {
    const read = vi.fn(async () => facts({ holds: [HOLD], lines: LINES, toHold: [] }))
    renderWithProviders(<DashboardHeldChecks todayYmd={TODAY} role="assistant" read={read} />)
    await waitFor(() => expect(read).toHaveBeenCalled())
    await Promise.resolve()
    expect(q('[data-held-checks]')).toBeNull()
  })

  it('says why when the read fails, and reads again on Try again', async () => {
    const read = vi.fn().mockRejectedValueOnce({ message: 'permission denied for table held_checks' }).mockResolvedValue(facts())
    renderWithProviders(<DashboardHeldChecks todayYmd={TODAY} role="assistant" read={read} />)
    await waitFor(() => expect(q('[data-held-checks-failure]')).toBeTruthy())
    expect(text(q('[data-held-checks-failure]'))).toContain('permission denied for table held_checks')
    fireEvent.click(screen.getByText('Try again'))
    await waitFor(() => expect(q('[data-held-check-offer]')).toBeTruthy())
  })

  it('reads nothing and draws nothing for a seat that is not the office’s', async () => {
    const read = vi.fn(async () => facts())
    renderWithProviders(<DashboardHeldChecks todayYmd={TODAY} role="primary" read={read} />)
    await Promise.resolve()
    expect(read).not.toHaveBeenCalled()
    expect(q('[data-held-checks]')).toBeNull()
  })
})
