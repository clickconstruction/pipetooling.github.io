// @vitest-environment jsdom
/**
 * The Subs Ledger's By date list on a phone (punch list #521): each payment's card carries the tick against the
 * bank, the bank match and its way back, the sending and what is left on the sheet, each press a fingertip tall.
 * The ledger is shared by Jobs → Subs and People → Subs, so a caller that cannot tick is covered too, and a desk
 * keeps its table. The hook that talks to the database is stood in for, as in the bank test.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { BankLine } from '../../lib/subWorkOrders/subPaymentBankMatch'
import type { SubSendingResult } from '../../types/laborJob'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

const narrow = { on: true }
vi.mock('../../hooks/useIsNarrowScreen', () => ({ useIsNarrowScreen: () => narrow.on }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

const bankState = {
  matchedByPayment: new Map<string, string>(),
  bankById: new Map<string, BankLine>(),
  bank: null as BankLine[] | null,
  reading: false,
  readBank: vi.fn(async (): Promise<{ ok: true; count: number } | { ok: false; message: string }> => ({ ok: true, count: 0 })),
  match: vi.fn(async (): Promise<SubSendingResult> => ({ ok: true })),
  unmatch: vi.fn(async (): Promise<SubSendingResult> => ({ ok: true })),
  reloadMatches: vi.fn(async () => {}),
}
vi.mock('../../hooks/useSubPaymentBank', () => ({ useSubPaymentBank: () => bankState }))

import { installDomShims, makeLaborJob, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { SubPaymentsLedger } from './SubPaymentsLedger'

beforeAll(installDomShims)
afterEach(() => {
  cleanup()
  narrow.on = true
  bankState.matchedByPayment = new Map()
  bankState.bankById = new Map()
  bankState.bank = null
  bankState.reading = false
  vi.clearAllMocks()
})

const TALL = `${PHONE_PRESS_MIN_HEIGHT}px`
const line = (id: string, amount: number, ymd: string, payee: string): BankLine => ({ id, amount, ymd, payee, memo: '' })
function sheet() {
  const job = makeLaborJob({ id: 'bank', assigned_to_name: 'Harlow Drywall', job_number: 'S-2300', address: '8 Cedar Ct' })
  job.payments = [
    { id: 'p-a', amount: 20, memo: 'draw', created_at: '2025-11-03T17:00:00Z', payment_date: '2025-11-03', method: 'check', method_ref: '1042', sending_no: 12 },
    { id: 'p-b', amount: 15, memo: 'second', created_at: '2025-11-05T17:00:00Z', payment_date: '2025-11-05', method: 'zelle' },
    { id: 'p-back', amount: -5, memo: 'damage', created_at: '2025-11-06T18:00:00Z', payment_date: null },
  ]
  return job
}
function mount(over: Record<string, unknown> = {}) {
  const props = {
    error: null,
    laborJobs: [sheet()],
    laborJobsLoading: false,
    laborJobNamesByJobId: {},
    laborJobAssigneesByJobId: new Map(),
    onOpenSheet: vi.fn(),
    onOpenPay: vi.fn(),
    onSetChecked: vi.fn(async (): Promise<SubSendingResult> => ({ ok: true })),
    onBankChanged: vi.fn(),
    ...over,
  }
  renderWithProviders(<SubPaymentsLedger {...(props as unknown as Parameters<typeof SubPaymentsLedger>[0])} />)
  return props
}
const showAll = () => fireEvent.click(screen.getByRole('button', { name: 'All' }))
const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T | null

describe('SubPaymentsLedger · By date on a phone, for a caller that can tick', () => {
  it('each payment card carries the tick a fingertip tall, and a back-charge has none', async () => {
    mount()
    await settle()
    showAll()
    expect(q('table')).toBeNull()
    expect(document.querySelectorAll('[data-ledger-card]')).toHaveLength(3)
    for (const id of ['p-a', 'p-b']) {
      const label = q(`[data-ledger-tick="${id}"]`)!
      expect(label.tagName).toBe('LABEL')
      expect(label.style.minHeight).toBe(TALL)
      expect(label.contains(q(`[data-ledger-check="${id}"]`))).toBe(true)
      expect(label.textContent).toContain('Checked against the bank')
    }
    // A sending's tick takes every line of it, and the card says so since a phone has no hover.
    expect(q('[data-ledger-tick="p-a"]')!.textContent).toContain('Every line of the same sending is ticked with it.')
    expect(q('[data-ledger-tick="p-b"]')!.textContent).not.toContain('Every line')
    expect(q('[data-ledger-check="p-back"]')).toBeNull()
    expect(q('[data-ledger-bank-row="p-back"]')).toBeNull()
  })

  it('ticking a payment saves the tick and does not open the sheet', async () => {
    const props = mount()
    await settle()
    showAll()
    fireEvent.click(q('[data-ledger-check="p-a"]')!)
    await waitFor(() => expect(props.onSetChecked).toHaveBeenCalledWith('p-a', true))
    expect(props.onOpenSheet).not.toHaveBeenCalled()
  })

  it('a ticked payment says the day and who ticked it, and unticking clears it', async () => {
    const job = sheet()
    job.payments![0]!.checked_at = '2025-11-20T18:00:00Z'
    job.payments![0]!.checked_by_name = 'Dana Reyes'
    const props = mount({ laborJobs: [job] })
    await settle()
    showAll()
    const box = q<HTMLInputElement>('[data-ledger-check="p-a"]')!
    expect(box.checked).toBe(true)
    expect(q('[data-ledger-tick="p-a"]')!.textContent).toBe('Checked against the bank Nov 20, 2025 by Dana Reyes')
    // The tick says it, so the line above does not say it a second time.
    expect(q('[data-ledger-line="p-a"]')!.textContent).not.toContain('✓ checked')
    fireEvent.click(box)
    await waitFor(() => expect(props.onSetChecked).toHaveBeenCalledWith('p-a', false))
  })

  it('a card says its sending and what is left on the sheet, and its press opens the sheet', async () => {
    const props = mount()
    await settle()
    showAll()
    const press = q('[data-ledger-line="p-a"]')!
    expect(press.tagName).toBe('BUTTON')
    expect(press.style.minHeight).toBe(TALL)
    expect(press.textContent).toContain('sending 12')
    expect(q('[data-ledger-left="p-a"]')!.textContent).toMatch(/^Left on the sheet \$/)
    fireEvent.click(press)
    expect(props.onOpenSheet).toHaveBeenCalledWith(expect.objectContaining({ id: 'bank' }))
  })

  it('Find bank lines is offered on a phone, a fingertip tall, and reads the bank', async () => {
    mount()
    await settle()
    showAll()
    const find = screen.getByRole('button', { name: 'Find bank lines' })
    expect(find.style.minHeight).toBe(TALL)
    fireEvent.click(find)
    await waitFor(() => expect(bankState.readBank).toHaveBeenCalledWith('2025-10-30'))
  })

  it('a payment with a bank line that fits offers it on its card, and picking it matches', async () => {
    bankState.bank = [line('t-a', 20, '2025-11-04', 'HARLOW DRYWALL LLC'), line('t-other', 99, '2025-11-04', 'Someone')]
    const props = mount()
    await settle()
    showAll()
    expect(q('[data-ledger-bank-said]')!.textContent).toBe('2 bank lines read. 1 payment has one to match.')
    const pick = q<HTMLSelectElement>('[data-ledger-match="p-a"]')!
    expect(q('[data-ledger-card="p-a"]')!.contains(pick)).toBe(true)
    expect(pick.style.height).toBe(TALL)
    // 16 px, so an iPhone does not zoom the page into the pick.
    expect(pick.style.fontSize).toBe('16px')
    expect([...pick.options].map((o) => o.textContent)).toEqual(['Match to a bank line…', 'Nov 4, 2025 · HARLOW DRYWALL LLC · $20.00'])
    expect(q('[data-ledger-match="p-b"]')).toBeNull()
    fireEvent.change(pick, { target: { value: 't-a' } })
    await waitFor(() => expect(bankState.match).toHaveBeenCalledWith('p-a', 't-a'))
    await waitFor(() => expect(props.onBankChanged).toHaveBeenCalledTimes(1))
  })

  it('a matched payment says the bank line it left on, and Undo takes it off', async () => {
    bankState.matchedByPayment = new Map([['p-a', 't-a']])
    bankState.bankById = new Map([['t-a', line('t-a', 20, '2025-11-04', 'HARLOW DRYWALL LLC')]])
    bankState.bank = [line('t-a', 20, '2025-11-04', 'HARLOW DRYWALL LLC')]
    const props = mount()
    await settle()
    showAll()
    expect(q('[data-ledger-matched="p-a"]')!.textContent).toContain('bank Nov 4, 2025 · HARLOW DRYWALL LLC')
    expect(q('[data-ledger-match="p-a"]')).toBeNull()
    const undo = screen.getByRole('button', { name: 'Take this payment off its bank line' })
    expect(undo.style.minHeight).toBe(TALL)
    fireEvent.click(undo)
    await waitFor(() => expect(bankState.unmatch).toHaveBeenCalledWith('p-a'))
    await waitFor(() => expect(props.onBankChanged).toHaveBeenCalledTimes(1))
  })

  it('draws the pay windows’ phone rule and marks the bar and the list for it', async () => {
    mount()
    await settle()
    showAll()
    expect([...document.querySelectorAll('style')].some((s) => s.textContent?.includes('[data-pay-window]'))).toBe(true)
    expect(q('[data-ledger-phone]')!.hasAttribute('data-pay-window')).toBe(true)
    expect(screen.getByRole('button', { name: 'Not checked' }).closest('[data-pay-window]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'By date' }).closest('[data-pay-window]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Download CSV' }).closest('[data-pay-window]')).not.toBeNull()
  })
})

describe('SubPaymentsLedger · By date on a phone, for a caller that cannot tick', () => {
  it('has no tick, no bank row and no Find bank lines, and a ticked line still says it is checked', async () => {
    const job = sheet()
    job.payments![0]!.checked_at = '2025-11-20T18:00:00Z'
    mount({ laborJobs: [job], onSetChecked: undefined, onBankChanged: undefined })
    await settle()
    showAll()
    expect(document.querySelectorAll('[data-ledger-card]')).toHaveLength(3)
    expect(q('[data-ledger-check]')).toBeNull()
    expect(q('[data-ledger-bank-row]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Find bank lines' })).toBeNull()
    expect(q('[data-ledger-line="p-a"]')!.textContent).toContain('✓ checked')
  })
})

describe('SubPaymentsLedger · By date at a desk', () => {
  it('keeps its table, its small tick and its picker, with no phone rule and nothing marked', async () => {
    narrow.on = false
    bankState.bank = [line('t-a', 20, '2025-11-04', 'HARLOW DRYWALL LLC')]
    mount()
    await settle()
    showAll()
    expect(q('table')).not.toBeNull()
    expect(q('[data-ledger-card]')).toBeNull()
    expect(q('[data-pay-window]')).toBeNull()
    expect([...document.querySelectorAll('style')].some((s) => s.textContent?.includes('[data-pay-window]'))).toBe(false)
    const box = q<HTMLInputElement>('[data-ledger-check="p-a"]')!
    expect(box.closest('td')).not.toBeNull()
    expect(box.style.width).toBe('16px')
    expect(q<HTMLSelectElement>('[data-ledger-match="p-a"]')!.style.height).toBe('')
    expect(screen.getByRole('button', { name: 'Read the bank again' }).style.minHeight).toBe('')
  })
})
