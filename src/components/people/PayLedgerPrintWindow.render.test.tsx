// @vitest-environment jsdom
/**
 * Render smoke for Print ledger… (punch list #467, step 3): the window reads one person's lines, shows the paper as
 * its preview, opens on the day pay is counted from, and redraws when a date is changed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { PayLedgerPrintWindow } from './PayLedgerPrintWindow'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

const TABLE_ROWS: Record<string, unknown[]> = {
  pay_stub_payments: [{ pay_stub_id: 'w2', amount: 350, paid_at: '2026-07-29T17:00:00Z', memo: 'an office note', source_kind: 'cashapp', source_id: '#D-4KX2M7QPL' }],
  pay_stub_deductions: [{ pay_stub_id: 'w1', description: 'Backcharge: Overnight loan', amount: 648, created_at: null }],
  pay_stub_additional_lines: [],
  people_hours: [{ work_date: '2026-11-10', hours: 6 }],
  people_pay_config: [],
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'range', 'limit', 'is']) builder[m] = () => builder
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(onFulfilled, onRejected)
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(TABLE_ROWS[table] ?? []), rpc: () => Promise.resolve({ data: [], error: null }) } }
})

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
  vi.restoreAllMocks()
})

const STUBS = [
  { id: 'old', period_start: '2026-03-01', period_end: '2026-03-07', hours_total: 10, gross_pay: 180 },
  { id: 'w1', period_start: '2026-06-28', period_end: '2026-07-04', hours_total: 36, gross_pay: 648 },
  { id: 'w2', period_start: '2026-07-19', period_end: '2026-07-25', hours_total: 40, gross_pay: 720 },
]
const frameDoc = () => (screen.getByTestId('pay-ledger-frame') as HTMLIFrameElement).getAttribute('srcdoc') ?? ''

describe('PayLedgerPrintWindow', () => {
  it('opens on the day pay is counted from, with the paper as its preview', async () => {
    renderWithProviders(<PayLedgerPrintWindow personName="Dana Whitfield" payStubs={STUBS} countFrom="2026-04-01" onClose={() => {}} />)
    expect(screen.getByText('Reading the ledger…')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Print' }) as HTMLButtonElement).disabled).toBe(true)

    await screen.findByTestId('pay-ledger-frame')
    expect(document.querySelector('[data-pay-ledger-range]')?.getAttribute('data-pay-ledger-range')?.startsWith('2026-04-01..')).toBe(true)
    const doc = frameDoc()
    expect(doc).toContain('Pay ledger — Dana Whitfield')
    // The week a Less line closed by itself is on the paper, and the report before the start day is not.
    expect(doc).toContain('Less: Backcharge: Overnight loan')
    expect(doc).toContain('Jun 28')
    expect(doc).not.toContain('Mar 1 –')
    // How a payment was sent, never the office's note on it.
    expect(doc).toContain('Cash App #D-4KX2M7QPL')
    expect(doc).not.toContain('an office note')
    expect((screen.getByRole('button', { name: 'Print' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('redraws the paper when the first day is changed, and refuses a day before the start', async () => {
    renderWithProviders(<PayLedgerPrintWindow personName="Dana Whitfield" payStubs={STUBS} countFrom="2026-04-01" onClose={() => {}} />)
    await screen.findByTestId('pay-ledger-frame')
    fireEvent.click(screen.getByRole('button', { name: /the ledger's first day/i }))
    const field = document.querySelector('input[type="date"]') as HTMLInputElement
    fireEvent.change(field, { target: { value: '2026-03-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    // The field's own floor answers first, in the changeable value's words.
    expect(await screen.findByText('Pick Apr 1 or later.')).toBeTruthy()
    // A day in the year before names the year, so the wrong year is plain (punch list #481, finding 806).
    fireEvent.change(field, { target: { value: '2025-04-15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(await screen.findByText('Pick Apr 1, 2026 or later.')).toBeTruthy()
    expect(screen.queryByText('Pick Apr 1 or later.')).toBeNull()

    fireEvent.change(field, { target: { value: '2026-07-10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await vi.waitFor(() => expect(document.querySelector('[data-pay-ledger-range]')?.getAttribute('data-pay-ledger-range')?.startsWith('2026-07-10..')).toBe(true))
    expect(frameDoc()).not.toContain('Jun 28')
    expect(frameDoc()).toContain('Jul 19')
  })

  it('puts a charge not yet taken from pay on the paper, from the offsets the opening screen hands in', async () => {
    // Made-up rows. The second one was taken from week w1, so it is that week's Less line and nothing more.
    const offsets = [
      { id: 'o1', type: 'damage', amount: 120, occurred_date: '2026-07-08', description: 'Cracked a tub on the made-up job', pay_stub_id: null },
      { id: 'o2', type: 'backcharge', amount: 648, occurred_date: '2026-06-30', description: 'Overnight loan', pay_stub_id: 'w1' },
    ]
    renderWithProviders(<PayLedgerPrintWindow personName="Dana Whitfield" payStubs={STUBS} countFrom="2026-04-01" offsets={offsets} onClose={() => {}} />)
    await screen.findByTestId('pay-ledger-frame')
    const doc = frameDoc()
    expect(doc).toContain('Damage · Jul 8')
    expect(doc).toContain('Cracked a tub on the made-up job')
    expect(doc).toContain('Not yet taken from pay')
    expect(doc).toContain('Balance, still owed')
    expect(doc.split('Overnight loan').length - 1).toBe(1)
  })

  it('starts at the first report when no start day is set', async () => {
    renderWithProviders(<PayLedgerPrintWindow personName="Dana Whitfield" payStubs={STUBS} countFrom={null} onClose={() => {}} />)
    await screen.findByTestId('pay-ledger-frame')
    expect(document.querySelector('[data-pay-ledger-range]')?.getAttribute('data-pay-ledger-range')?.startsWith('2026-03-01..')).toBe(true)
    expect(frameDoc()).toContain('Mar 1 –')
  })

  // Punch list #520: Print used to ignore a refused tab, so on a phone the press did nothing and said nothing.
  describe('Print', () => {
    const PAPER_TITLE = 'Pay ledger · Dana Whitfield'
    async function drawAndPrint() {
      renderWithProviders(<PayLedgerPrintWindow personName="Dana Whitfield" payStubs={STUBS} countFrom="2026-04-01" onClose={onClose} />)
      await screen.findByTestId('pay-ledger-frame')
      fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    }
    const onClose = vi.fn()
    const paperFrame = () => screen.queryByTitle(PAPER_TITLE) as HTMLIFrameElement | null
    // The paper's frame prints through its own window, which jsdom does not have: every frame gets one that counts.
    const framePrint = vi.fn()
    const frameWindow = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')
    beforeEach(() => {
      framePrint.mockClear()
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { configurable: true, get: () => ({ focus: () => {}, print: framePrint }) })
    })
    afterEach(() => {
      if (frameWindow) Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', frameWindow)
    })

    it('opens the paper in the app on a phone, and asks for no tab', async () => {
      stubPhoneWidth(true)
      const open = vi.spyOn(window, 'open').mockReturnValue(null)
      await drawAndPrint()
      expect(open).not.toHaveBeenCalled()
      const frame = paperFrame()
      expect(frame?.getAttribute('srcdoc')).toContain('Pay ledger — Dana Whitfield')
      // The paper prints as soon as it is drawn, from the window it is read in, and once.
      fireEvent.load(frame!)
      fireEvent.load(frame!)
      expect(framePrint).toHaveBeenCalledTimes(1)
    })

    it('opens the paper in the app at a desk when the browser refuses the tab', async () => {
      const open = vi.spyOn(window, 'open').mockReturnValue(null)
      await drawAndPrint()
      expect(open).toHaveBeenCalledTimes(1)
      expect(paperFrame()?.getAttribute('srcdoc')).toContain('Pay ledger — Dana Whitfield')
    })

    it('keeps to the tab at a desk when the browser opens one', async () => {
      const tab = { document: { write: vi.fn(), close: vi.fn() }, focus: vi.fn(), print: vi.fn(), close: vi.fn(), onafterprint: null }
      vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
      await drawAndPrint()
      expect(tab.print).toHaveBeenCalledTimes(1)
      expect(paperFrame()).toBeNull()
    })

    it('closes the paper alone on Escape, and the window on the next', async () => {
      stubPhoneWidth(true)
      onClose.mockClear()
      await drawAndPrint()
      expect(paperFrame()).not.toBeNull()
      fireEvent.keyDown(document, { key: 'Escape' })
      await vi.waitFor(() => expect(paperFrame()).toBeNull())
      expect(onClose).not.toHaveBeenCalled()
      expect(screen.getByTestId('pay-ledger-frame')).toBeTruthy()
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })
})
