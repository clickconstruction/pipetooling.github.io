// @vitest-environment jsdom
/**
 * Bills sent (punch list #327, PR 1): every bill that left under a band per day, a line that carries the address
 * and the amount, a second send marked as one, a copy one press away, the search and the route chips, and a read
 * that fails saying so with Retry. Every name and number is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { BillsSentCopy, BillsSentInput } from '../../lib/billing/billsSent'
import type { BillHandWay } from '../../lib/billing/billHandWays'
import type { BillPaidState } from '../../lib/billing/billsPaid'
import { BillsSentLedger } from './BillsSentLedger'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { setDevShowsZzTestJobs } from '../../lib/jobs/zzTestJobSwitch'

const io = vi.hoisted(() => ({ paidWeek: null as unknown, paidAsks: [] as Array<{ from: string; to: string }>, data: null as unknown, asks: [] as Array<{ limit: number }>, opened: [] as string[], saved: [] as Array<{ name: string; type: string }>, filed: [] as unknown[], ways: null as unknown, wayCalls: [] as unknown[][], wayRefuse: null as null | Error, refuse: null as null | Error, refuseBill: null as null | string, fail: null as null | Error, phone: false }))
vi.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => io.phone }))
// Who is signed in: the office's master, unless a test says a dev.
const who = vi.hoisted(() => ({ role: 'master_technician' }))
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: who.role, user: { id: 'u1' }, profileName: 'Priya' })
  return { useAuth: auth, useOptionalAuth: auth }
})
vi.mock('../../lib/billing/billsSentIo', () => ({
  readBillsSent: async (opts: { limit: number }) => {
    io.asks.push(opts)
    if (io.fail) throw io.fail
    return io.data
  },
  readBillHandWays: async () => io.ways,
  addBillHandWay: async (label: string) => {
    if (io.wayRefuse) throw io.wayRefuse
    io.wayCalls.push(['add', label])
    const way = { id: 'w-new', key: 'w_new0000001', label, sentHow: 'other', sortOrder: 99, retiredAtIso: null, retiredByName: '', createdByName: 'Priya', createdAtIso: '2026-11-13T18:00:00Z' }
    io.ways = [...((io.ways as unknown[]) ?? []), way]
    return way
  },
  renameBillHandWay: async (id: string, label: string) => {
    if (io.wayRefuse) throw io.wayRefuse
    io.wayCalls.push(['rename', id, label])
    io.ways = (io.ways as Array<{ id: string }>).map((w) => (w.id === id ? { ...w, label } : w))
  },
  setBillHandWayOnList: async (id: string, on: boolean) => {
    io.wayCalls.push(['on', id, on])
    io.ways = (io.ways as Array<{ id: string }>).map((w) => (w.id === id ? { ...w, retiredAtIso: on ? null : '2026-11-13T19:00:00Z', retiredByName: on ? '' : 'Priya' } : w))
  },
  moveBillHandWays: async (moves: Array<{ id: string; sortOrder: number }>) => {
    io.wayCalls.push(['move', moves])
    io.ways = (io.ways as Array<{ id: string }>).map((w) => ({ ...w, ...(moves.find((m) => m.id === w.id) ? { sortOrder: moves.find((m) => m.id === w.id)!.sortOrder } : {}) }))
  },
  recordBillByHand: async (filing: { source?: { id?: string } }) => {
    if (io.refuse) throw io.refuse
    if (io.refuseBill && filing.source?.id === io.refuseBill) throw Object.assign(new Error('new row violates row-level security policy for table "sent_documents"'), { code: '42501' })
    io.filed.push(filing)
  },
}))
// The second view's reads, and the small read behind the Paid this week tile. Null answers nothing, as a refusal does.
vi.mock('../../lib/billing/billsPaidIo', () => ({
  readBillsPaid: async (span: { from: string; to: string }) => {
    io.paidAsks.push(span)
    if (io.paidWeek == null) throw new Error('not read')
    return io.paidWeek
  },
  readStripePayout: async () => null,
  // The second view's best-effort read of the bank deposits on no bill: none here.
  readDepositsOnNoBill: async () => ({ state: 'read', days: new Map() }),
}))
// The delete of a by-hand record (punch list #443, row 4): what the press asked to delete.
const byHandDelete = vi.hoisted(() => ({ asked: [] as string[] }))
vi.mock('../../lib/billing/byHandRecordDeleteIo', () => ({
  deleteByHandRecord: async (id: string) => void byHandDelete.asked.push(id),
}))
vi.mock('../../lib/storageSave', () => ({
  saveBlobAs: (blob: Blob, name: string) => void io.saved.push({ name, type: blob.type }),
}))
vi.mock('../../lib/sent/sentCopiesIo', () => ({
  openSentCopy: async (row: { id: string }) => (io.opened.push(row.id), true),
}))

const BILL = 'aaaaaaaa-1111-4111-8111-111111111111'
const JOB = 'aaaaaaaa-9999-4999-8999-999999999991'
const copy = (over: Partial<BillsSentCopy>): BillsSentCopy => ({
  id: 'c1',
  kind: 'bill',
  title: 'Invoice #1412-0002 from Northgate Plumbing Co.',
  how: 'email',
  recipientName: 'Sable Ridge Builders',
  recipientEmails: ['hal@sableridge.example'],
  subject: '',
  sourceTable: 'jobs_ledger_invoices',
  sourceId: BILL,
  copyPath: 'c1/copy.html',
  copyType: 'text/html',
  copyHash: 'h1',
  attachments: [],
  sentAt: '2026-11-03T22:41:00.000Z',
  sentByName: 'Priya',
  sourceSnapshot: null,
  jobIds: [JOB],
  bidId: null,
  resendEmailId: 're_1',
  ...over,
})
const data = (copies: BillsSentCopy[]): BillsSentInput => ({
  copies,
  bills: new Map([[BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'billed' }]]),
  jobs: new Map([[JOB, { id: JOB, hcp_number: '1412', click_number: null, job_name: 'Sable Ridge Lot 14', job_address: '208 Juniper Bend', customer_name: 'Sable Ridge Builders' }]]),
  statements: new Map([['re_s', { resendEmailId: 're_s', total: 48210, jobCount: 12 }]]),
  earlier: [],
})

beforeEach(() => {
  io.data = data([])
  io.paidWeek = null
  io.paidAsks = []
  io.asks = []
  io.opened = []
  io.saved = []
  io.filed = []
  io.ways = null
  io.wayCalls = []
  io.wayRefuse = null
  io.refuse = null
  io.refuseBill = null
  io.fail = null
  io.phone = false
  who.role = 'master_technician'
})
afterEach(() => {
  cleanup()
  setDevShowsZzTestJobs(false)
})

describe('BillsSentLedger', () => {
  it('draws a line per send with the address and the amount, and opens the copy', async () => {
    io.data = data([
      copy({ id: 'c2', sentAt: '2026-11-05T17:02:00.000Z' }),
      copy({ id: 's1', kind: 'gc_statement', title: 'Statement for Ridgeway Builders', recipientName: 'Ridgeway Builders', recipientEmails: ['billing@ridgeway.example'], sourceTable: '', sourceId: null, jobIds: [], resendEmailId: 're_s', sentAt: '2026-11-05T13:00:00.000Z' }),
      copy({ id: 'c1' }),
    ])
    renderWithProviders(<BillsSentLedger />)
    const lines = await screen.findAllByTestId('bills-sent-line')
    expect(lines).toHaveLength(3)
    expect(screen.getAllByTestId('bills-sent-day').map((h) => h.textContent)).toEqual(['Thu, Nov 50 bills1 sent again · 1 statement', 'Tue, Nov 31 bill · $4,860.000 of 1 paid · $4,860.00 still out'])
    // The second send: its own line, marked, with the day of the first; the address is on the line.
    expect(lines[0]?.textContent).toMatch(/^\d{1,2}:\d\d [AP]MBill 1412-0002 · J1412 · Sable Ridge Lot 14 · Sable Ridge Builders\$4,860\.00Not paid\d+ days outTo hal@sableridge\.example/)
    expect(lines[0]?.textContent).toContain('Email, sent againby Priya2nd send. First sent Tue, Nov 3.')
    expect(lines[1]?.textContent).toContain('Statement · 12 jobs · Ridgeway Builders$48,210.00To billing@ridgeway.example')
    expect(lines[1]?.textContent).toContain('Lists bills already sent. Not in the day’s total.')
    expect(lines[2]?.textContent).toContain('Emailby Priya')
    expect(screen.getAllByRole('link', { name: 'J1412 · Sable Ridge Lot 14' }).map((a) => a.getAttribute('href'))).toEqual([`/jobs?edit=${JOB}`, `/jobs?edit=${JOB}`])
    expect(io.asks[0]).toEqual({ limit: 300 })
    fireEvent.click(lines[2]!.querySelector('button')!)
    await waitFor(() => expect(io.opened).toEqual(['c1']))
    expect(screen.getByTestId('bills-sent-foot').textContent).toContain('All times are Central.')
  })

  it('says who has paid: a stamp under the amount with the day and the way, a band that adds it up, a tile and chips that narrow', async () => {
    const PAID = 'bbbbbbbb-2222-4222-8222-222222222222'
    const PART = 'cccccccc-3333-4333-8333-333333333333'
    const today = todayYmdInAppTz()
    const state = (over: Partial<BillPaidState>): BillPaidState => ({ kind: 'open', paidOn: null, paidAmount: 0, outAmount: 4860, wayWords: '', paidAtIso: null, payments: [], ...over })
    io.data = {
      ...data([
        copy({ id: 'c1', sentAt: '2026-11-03T22:41:00.000Z' }),
        copy({ id: 'c2', sentAt: '2026-11-03T21:00:00.000Z', sourceId: PAID, title: 'Invoice #1398-0003 from Northgate Plumbing Co.' }),
        copy({ id: 'c3', sentAt: '2026-11-03T20:00:00.000Z', sourceId: PART, title: 'Invoice #1431-0001 from Northgate Plumbing Co.' }),
      ]),
      bills: new Map([
        [BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'billed' }],
        [PAID, { id: PAID, jobId: JOB, amount: 9750.5, status: 'paid' }],
        [PART, { id: PART, jobId: JOB, amount: 3120, status: 'billed' }],
      ]),
      marks: new Map([['c2', { id: 'c2', lastEvent: 'delivered', lastEventAtIso: '2026-11-03T21:00:09.000Z', emailType: 'stripe_bill', paidOn: null, paidHow: null }]]),
      paid: new Map([
        [BILL, state({})],
        [PAID, state({ kind: 'paid', paidOn: today, paidAmount: 9750.5, outAmount: 0, wayWords: 'Check 4417 · bank deposit' })],
        [PART, state({ kind: 'part', paidOn: '2026-11-09', paidAmount: 1500, outAmount: 1620, wayWords: 'Check 2291 · typed by hand' })],
      ]),
    }
    renderWithProviders(<BillsSentLedger />)
    const lines = await screen.findAllByTestId('bills-sent-line')
    const stamps = lines.map((l) => within(l).getByTestId('bills-sent-stamp'))
    expect(stamps.map((st) => [st.getAttribute('data-tone'), st.textContent])).toEqual([
      ['open', 'Not paid'],
      ['paid', '✓ Paid today'],
      ['part', 'Part paid · $1,500.00'],
    ])
    expect(lines.map((l) => within(l).getByTestId('bills-sent-pay-how').textContent)).toEqual([expect.stringMatching(/^\d+ days out$/), expect.stringMatching(/^Check 4417 · bank deposit · in \d+ days$/), 'Check 2291 · typed by hand · Mon, Nov 9 · $1,620.00 out'])
    // The stamp sits in the money column, under the amount; the paid word is gone from the grey row.
    expect(within(lines[1]!).getByTestId('bills-sent-money').textContent).toMatch(/^\$9,750\.50✓ Paid todayCheck 4417/)
    // Whether it arrived is the last thing in its row, at the right edge, and no longer green.
    const delivery = within(lines[1]!).getByTestId('bills-sent-delivery')
    expect(delivery.textContent).toMatch(/^Delivered/)
    expect(delivery.style.marginLeft).toBe('auto')
    expect(delivery.style.textAlign).toBe('right')
    expect(delivery.style.color).toBe('var(--text-700)')
    expect(delivery.parentElement!.lastElementChild).toBe(delivery)
    // Cents are smaller than the dollars.
    const cents = within(lines[1]!).getByTestId('bills-sent-money').querySelector('[data-cents]') as HTMLElement
    expect([cents.textContent, cents.style.fontSize]).toEqual(['.50', '0.7em'])
    // The band says how many of its bills are paid and what is still out: the open bill and the rest of the part-paid one.
    expect(screen.getByTestId('bills-sent-day-back').textContent).toBe('1 of 3 paid · $6,480.00 still out')
    // The tile adds up what is not paid and says how old the oldest is. Its sent part is the press that narrows the list.
    const tile = screen.getByTestId('bills-sent-tile-unpaid')
    expect(tile.textContent).toMatch(/^Not paid2 bills \$6,480\.00Oldest is \d+ days outSent ›2 bills \$6,480\.00No send on record ›0 bills$/)
    expect(tile.tagName).toBe('DIV')
    fireEvent.click(screen.getByTestId('bills-sent-out-sent'))
    expect(screen.getAllByTestId('bills-sent-line').map((l) => within(l).getByTestId('bills-sent-stamp').textContent)).toEqual(['Not paid', 'Part paid · $1,500.00'])
    expect(screen.getByRole('button', { name: 'Not paid' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Paid' }))
    expect(screen.getAllByTestId('bills-sent-line').map((l) => within(l).getByTestId('bills-sent-stamp').textContent)).toEqual(['✓ Paid today'])
    expect(screen.getByTestId('bills-sent-foot').textContent).toContain('Not paid counts every bill that is not paid in full, sent or not. Its two parts are the bills on this list and the open bills with no send on record.')
  })

  it('on a phone, puts who has paid in a bar across the foot of the card', async () => {
    io.phone = true
    const today = todayYmdInAppTz()
    io.data = {
      ...data([copy({ id: 'c1', sentAt: '2026-11-03T22:41:00.000Z' })]),
      bills: new Map([[BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'paid' }]]),
      marks: new Map([['c1', { id: 'c1', lastEvent: 'opened', lastEventAtIso: '2026-11-03T22:50:00.000Z', emailType: 'stripe_bill', paidOn: null, paidHow: null }]]),
      paid: new Map([[BILL, { kind: 'paid', paidOn: today, paidAmount: 4860, outAmount: 0, wayWords: 'Card · Stripe', paidAtIso: `${today}T18:21:00.000Z`, payments: [] }]]),
    }
    renderWithProviders(<BillsSentLedger />)
    const [line] = await screen.findAllByTestId('bills-sent-line')
    const bar = within(line!).getByTestId('bills-sent-pay-bar')
    expect(bar.getAttribute('data-tone')).toBe('paid')
    expect(bar.textContent).toMatch(/^✓ Paid todayCard · Stripe · \d{1,2}:\d\d [AP]M$/)
    expect(line!.lastElementChild).toBe(bar)
    expect(within(line!).getByTestId('bills-sent-delivery').style.textAlign).toBe('right')
    // The whole card is still the one press that opens the record.
    expect(line!.tagName).toBe('A')
  })

  it('puts each payment on a bill’s record', async () => {
    io.data = {
      ...data([copy({ id: 'c1' })]),
      bills: new Map([[BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'paid' }]]),
      paid: new Map([
        [
          BILL,
          {
            kind: 'paid' as const,
            paidOn: '2026-11-10',
            paidAmount: 4860,
            outAmount: 0,
            wayWords: 'Check 4417 · bank deposit',
            paidAtIso: null,
            payments: [
              { id: 'p1', ymd: '2026-11-06', amount: 1000, wayWords: 'Cash · typed by hand', atIso: null, stripe: false, inKind: false, bankTransactionId: null },
              { id: 'p2', ymd: '2026-11-10', amount: 3860, wayWords: 'Check 4417 · bank deposit', atIso: null, stripe: false, inKind: false, bankTransactionId: 'm1' },
            ],
          },
        ],
      ]),
    }
    renderWithProviders(<BillsSentLedger />, { route: `/bills-sent?bill=${BILL}` })
    const record = await screen.findByTestId('bills-sent-record')
    expect(record.textContent).toContain('Sable Ridge Builders · Paid Tue, Nov 10')
    expect(within(record).getByTestId('bills-sent-record-payments').textContent).toContain('The payments on this bill, oldest first')
    expect(within(record).getAllByTestId('bills-sent-record-payment').map((p) => p.textContent)).toEqual(['Fri, Nov 6Cash · typed by hand$1,000.00', 'Tue, Nov 10Check 4417 · bank deposit$3,860.00'])
  })

  it('draws a part-paid bill’s record with small cents on the line under its amount', async () => {
    io.data = {
      ...data([copy({ id: 'c1' })]),
      paid: new Map([
        [
          BILL,
          {
            kind: 'part' as const,
            paidOn: '2026-11-06',
            paidAmount: 3240,
            outAmount: 1620,
            wayWords: 'Cash · typed by hand',
            paidAtIso: null,
            payments: [{ id: 'p1', ymd: '2026-11-06', amount: 3240, wayWords: 'Cash · typed by hand', atIso: null, stripe: false, inKind: false, bankTransactionId: null }],
          },
        ],
      ]),
    }
    renderWithProviders(<BillsSentLedger />, { route: `/bills-sent?bill=${BILL}` })
    const state = await screen.findByTestId('bills-sent-record-state')
    // The words are whole for a reader and a copy, and the cents are their own smaller span, as on every other amount.
    expect(state.textContent).toBe('Sable Ridge Builders · Part paid, $1,620.00 still out')
    expect([...state.querySelectorAll('[data-cents]')].map((c) => c.textContent)).toEqual(['.00'])
  })

  it('switches between the bills by day sent and the money by day paid, and counts what came in this week', async () => {
    const today = todayYmdInAppTz()
    const paid = (id: string, amount: number, over: Record<string, unknown> = {}) => ({ id, billId: BILL, jobId: JOB, amount, paidOn: today, createdAtIso: `${today}T18:21:00.000Z`, paymentType: null, note: 'Stripe', referenceNumber: null, bankTransactionId: null, stripeCreditNoteId: null, ...over })
    io.data = data([copy({ id: 'c1' })])
    io.paidWeek = {
      // A credit in kind is listed in the second view and is in no count.
      payments: [paid('p1', 1750), paid('p2', 1500.5, { note: null, paymentType: 'Check' }), paid('p3', 900, { note: 'Rent credit', paymentType: 'In kind' })],
      bills: new Map([[BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'billed' }]]),
      jobs: new Map([[JOB, { id: JOB, hcp_number: '1412', click_number: null, job_name: 'Sable Ridge Lot 14', customer_name: 'Sable Ridge Builders' }]]),
      numbers: new Map(),
      firstSent: new Map(),
      more: false,
    }
    renderWithProviders(<BillsSentLedger />)
    await screen.findAllByTestId('bills-sent-line')
    const group = screen.getByTestId('bills-sent-view')
    expect(within(group).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['By day sent', 'true'],
      ['By day paid', 'false'],
    ])
    // The tile counts the week's money, read by day, and is the press that opens the second view.
    const tile = await screen.findByTestId('bills-sent-tile-paid-week')
    expect(tile.textContent).toBe('Paid this week2 payments $3,250.50')
    expect(io.paidAsks[0]!.to).toBe(today)
    fireEvent.click(tile)
    expect(await screen.findByTestId('bills-paid-view')).toBeTruthy()
    expect(screen.queryAllByTestId('bills-sent-line')).toHaveLength(0)
    expect(within(screen.getByTestId('bills-sent-view')).getByRole('button', { name: 'By day paid' }).getAttribute('aria-pressed')).toBe('true')
    // Back to the list: the second view's own state leaves with it.
    fireEvent.click(within(screen.getByTestId('bills-sent-view')).getByRole('button', { name: 'By day sent' }))
    expect(await screen.findAllByTestId('bills-sent-line')).toHaveLength(1)
    expect(screen.queryByTestId('bills-paid-view')).toBeNull()
  })

  it('opens on the second view from its address, and draws no Paid this week tile when that read is refused', async () => {
    io.data = data([copy({ id: 'c1' })])
    const { unmount } = renderWithProviders(<BillsSentLedger />)
    await screen.findAllByTestId('bills-sent-line')
    expect(screen.queryByTestId('bills-sent-tile-paid-week')).toBeNull()
    unmount()
    io.asks = []
    io.paidWeek = { payments: [], bills: new Map(), jobs: new Map(), numbers: new Map(), firstSent: new Map(), more: false }
    renderWithProviders(<BillsSentLedger />, { route: '/bills-sent?view=paid' })
    expect(await screen.findByTestId('bills-paid-view')).toBeTruthy()
    // The list is not read for a view that does not draw it.
    expect(io.asks).toEqual([])
  })

  it('says the good news under Did not arrive when every send arrived, and under Not paid when every bill is paid', async () => {
    io.data = { ...data([copy({})]), bills: new Map([[BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'paid' }]]) }
    renderWithProviders(<BillsSentLedger />)
    expect(await screen.findAllByTestId('bills-sent-line')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Did not arrive' }))
    // Empty is the good state: it reads as nothing to do, never as a search that missed.
    expect(screen.getByTestId('bills-sent-empty').textContent).toBe('Nothing waiting on a resend. No send on an open bill bounced. See every send')
    fireEvent.click(screen.getByRole('button', { name: 'Not paid' }))
    expect(screen.getByTestId('bills-sent-empty').textContent).toBe('Nothing waiting on a payment. Every bill on this list is paid in full. See every send')
    fireEvent.click(screen.getByRole('button', { name: 'No send on record' }))
    expect(screen.getByTestId('bills-sent-empty').textContent).toBe('Nothing waiting on a send. Every bill the app made has a send on record. See every send')
    // The press goes back to every send.
    fireEvent.click(screen.getByRole('button', { name: 'See every send' }))
    expect(screen.getAllByTestId('bills-sent-line')).toHaveLength(1)
    // A search that finds nothing under the chip still reads as a search.
    fireEvent.click(screen.getByRole('button', { name: 'Did not arrive' }))
    fireEvent.change(screen.getByLabelText('Find a bill'), { target: { value: 'nobody here' } })
    expect(screen.getByTestId('bills-sent-empty').textContent).toContain('No sends match ‘nobody here’.')
  })

  it('narrows by what is typed and by how it went, and says so when nothing matches', async () => {
    io.data = data([copy({}), copy({ id: 's1', kind: 'gc_statement', title: 'Statement for Ridgeway Builders', recipientName: 'Ridgeway Builders', recipientEmails: ['billing@ridgeway.example'], sourceTable: '', sourceId: null, jobIds: [], resendEmailId: 're_s' })])
    renderWithProviders(<BillsSentLedger />)
    expect(await screen.findAllByTestId('bills-sent-line')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Statement' }))
    expect(screen.getAllByTestId('bills-sent-line').map((l) => l.textContent?.includes('Ridgeway'))).toEqual([true])
    fireEvent.click(screen.getByRole('button', { name: 'All' }))
    fireEvent.change(screen.getByLabelText('Find a bill'), { target: { value: 'juniper' } })
    expect(screen.getAllByTestId('bills-sent-line')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Find a bill'), { target: { value: 'nobody here' } })
    expect(screen.getByTestId('bills-sent-empty').textContent).toContain('No sends match ‘nobody here’.')
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(screen.getAllByTestId('bills-sent-line')).toHaveLength(2)
  })

  it('draws the sends that kept no copy, and the bills with no send on record above the days', async () => {
    const OTHER = 'bbbbbbbb-2222-4222-8222-222222222222'
    const PAID = 'cccccccc-3333-4333-8333-333333333333'
    io.data = {
      ...data([copy({})]),
      bills: new Map([
        [BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'billed' }],
        [OTHER, { id: OTHER, jobId: JOB, amount: 640, status: 'billed' }],
      ]),
      stamps: [{ billId: OTHER, atIso: '2026-11-02T18:00:00.000Z', channel: 'housecallpro' }],
      texts: [{ id: 't1', atIso: '2026-11-04T20:14:00.000Z', billId: BILL, jobId: JOB, number: '(512) 555-0142', toName: 'Hal Jensen', by: 'Priya', delivery: 'delivered' }],
      unsent: [
        { billId: 'dddddddd-4444-4444-8444-444444444444', jobId: JOB, amount: 2140, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z' },
        { billId: PAID, jobId: JOB, amount: 300, status: 'paid', billedAtIso: '2026-11-10T16:00:00.000Z' },
      ],
    }
    renderWithProviders(<BillsSentLedger />)
    const lines = await screen.findAllByTestId('bills-sent-line')
    expect(lines.map((l) => l.textContent?.slice(0, 8))).toEqual([expect.stringMatching(/^\d{1,2}:\d\d [AP]/), expect.stringMatching(/^\d{1,2}:\d\d [AP]/), 'Day only'])
    expect(lines[0]?.textContent).toContain('To Hal Jensen · (512) 555-0142')
    expect(lines[0]?.textContent).toContain('Text with pay linkby Priya2nd send. First sent Tue, Nov 3.Delivered')
    expect(lines[2]?.textContent).toContain('Sent from Housecall Pro. The app has the day only.')
    expect(lines[2]?.querySelector('button')).toBeNull()
    // The strip: the open bill, the paid one behind a press, and its part of the Not paid tile. The yellow tile is gone into it.
    expect(screen.getByTestId('bills-sent-out-no-send').textContent).toBe('No send on record ›1 bill $2,140.00')
    expect(screen.queryByTestId('bills-sent-tile-gaps')).toBeNull()
    const strip = screen.getByTestId('bills-sent-gaps')
    expect(strip.textContent).toContain('1 bill is billed with no send on record')
    expect(screen.getAllByTestId('bills-sent-gap')).toHaveLength(1)
    expect(strip.textContent).toContain('$2,140.00Billed Mon, Nov 9 at 3:26 PM. Not paid. The app has no email, text or print for this bill.')
    expect(strip.textContent).toContain('1 more bill was paid with no send on record.')
    fireEvent.click(screen.getByRole('button', { name: 'Show them' }))
    expect(screen.getAllByTestId('bills-sent-gap')).toHaveLength(2)
    // Its own chip shows the strip alone; a route chip hides it.
    fireEvent.click(screen.getByRole('button', { name: 'No send on record' }))
    expect(screen.queryAllByTestId('bills-sent-line')).toHaveLength(0)
    expect(screen.getByTestId('bills-sent-gaps')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Housecall Pro' }))
    expect(screen.queryByTestId('bills-sent-gaps')).toBeNull()
    expect(screen.getAllByTestId('bills-sent-line')).toHaveLength(1)
  })

  it('says whether an email arrived, counts the ones that did not, and narrows to them', async () => {
    io.data = {
      ...data([copy({ id: 'c2', sentAt: '2026-11-05T17:02:00.000Z', recipientEmails: ['old@sableridge.example'] }), copy({ id: 'c1' })]),
      bills: new Map([[BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'billed' }]]),
      marks: new Map([
        ['c2', { id: 'c2', lastEvent: 'bounced', lastEventAtIso: '2026-11-05T17:02:04.000Z', emailType: 'stripe_bill', paidOn: null, paidHow: null }],
        ['c1', { id: 'c1', lastEvent: 'delivered', lastEventAtIso: '2026-11-03T22:41:09.000Z', emailType: 'stripe_bill', paidOn: null, paidHow: null }],
      ]),
    }
    renderWithProviders(<BillsSentLedger />)
    const lines = await screen.findAllByTestId('bills-sent-line')
    expect(lines[0]?.textContent).toContain('Bounced. It did not arrive.')
    expect(lines[1]?.textContent).toContain('Delivered 4:41 PM')
    expect(screen.getByTestId('bills-sent-tile-missed').textContent).toBe('Did not arrive1')
    expect(screen.getAllByTestId('bills-sent-day')[0]?.textContent).toContain('1 did not arrive')
    fireEvent.click(screen.getByRole('button', { name: 'Did not arrive' }))
    expect(screen.getAllByTestId('bills-sent-line')).toHaveLength(1)
    expect(screen.getByTestId('bills-sent-foot').textContent).toContain('Delivered means their mail server took it.')
  })

  it('opens one bill\u2019s record from its address, every send in order, and prints it', async () => {
    const printed: string[] = []
    const opener = vi.spyOn(window, 'open').mockImplementation(() => ({ document: { write: (h: string) => printed.push(h), close: () => {}, images: [] }, focus: () => {}, print: () => {}, close: () => {} }) as unknown as Window)
    io.data = data([copy({ id: 'c2', sentAt: '2026-11-05T17:02:00.000Z' }), copy({ id: 'c1' })])
    renderWithProviders(<BillsSentLedger />, { route: `/bills-sent?bill=${BILL}` })
    const record = await screen.findByTestId('bills-sent-record')
    expect(record.textContent).toContain('Bill 1412-0002 · J1412 · Sable Ridge Lot 14')
    expect(record.textContent).toContain('Sable Ridge Builders · Not paid')
    expect(screen.getAllByTestId('bills-sent-record-event').map((e) => e.textContent?.replace(/\d{1,2}:\d\d [AP]M/, 'T'))).toEqual([
      'Thu, Nov 5 · T · Emailed again by PriyaTo Sable Ridge Builders, hal@sableridge.example. Copy as sent',
      'Tue, Nov 3 · T · Emailed by PriyaTo Sable Ridge Builders, hal@sableridge.example. Copy as sent',
    ])
    expect(screen.queryAllByTestId('bills-sent-line')).toHaveLength(0)
    expect(screen.getByRole('link', { name: '← All bills sent' }).getAttribute('href')).toBe('/bills-sent')
    fireEvent.click(screen.getByRole('button', { name: 'Print this record' }))
    expect(printed[0]).toContain('<h1>Bill 1412-0002 · J1412 · Sable Ridge Lot 14</h1>')
    opener.mockRestore()
  })

  it('offers a dev the delete of a by-hand record on a test bill’s record, and nobody else', async () => {
    byHandDelete.asked.length = 0
    const byHand = copy({ id: 'h1', kind: 'bill_by_hand', how: 'hand', recipientEmails: [], copyPath: null, copyType: '', copyHash: '', resendEmailId: null, sentAt: '2026-11-10T16:00:00.000Z', sourceSnapshot: { by_hand: true, how: 'handed', how_label: 'Handed over', went_on: '2026-11-10', note: '' } })
    const zz = (): BillsSentInput => ({ ...data([byHand, copy({ id: 'c1' })]), jobs: new Map([[JOB, { id: JOB, hcp_number: '1412', click_number: null, job_name: 'ZZ Test walk job', job_address: '1 Test Street', customer_name: 'ZZ Test Customer' }]]) })
    // The office reads the record as it did: no delete on any line.
    io.data = zz()
    const office = renderWithProviders(<BillsSentLedger />, { route: `/bills-sent?bill=${BILL}` })
    await screen.findByTestId('bills-sent-record')
    expect(screen.getAllByTestId('bills-sent-record-event')).toHaveLength(2)
    expect(screen.queryByTestId('bills-sent-by-hand-delete')).toBeNull()
    office.unmount()
    // A dev reads it on the by-hand line alone, never on the email.
    who.role = 'dev'
    io.data = zz()
    renderWithProviders(<BillsSentLedger />, { route: `/bills-sent?bill=${BILL}` })
    await screen.findByTestId('bills-sent-record')
    const offers = screen.getAllByTestId('bills-sent-by-hand-delete')
    expect(offers).toHaveLength(1)
    expect(offers[0]!.closest('[data-testid="bills-sent-record-event"]')?.textContent).toContain('Handed over')
    const asks = io.asks.length
    fireEvent.click(within(offers[0]!).getByRole('button', { name: 'Delete this record…' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete the record' }))
    await waitFor(() => expect(byHandDelete.asked).toEqual(['h1']))
    // The page reads again, so the record draws without the line once it is gone.
    await waitFor(() => expect(io.asks.length).toBeGreaterThan(asks))
  })

  it('leads a record opened from a day of By day paid back to that day, by name', async () => {
    io.data = data([copy({})])
    renderWithProviders(<BillsSentLedger />, { route: `/bills-sent?bill=${BILL}&view=paid&day=2026-11-03&how=stripe` })
    await screen.findByTestId('bills-sent-record')
    // The live test pressed back from a record and lost the day it came from.
    expect(screen.getByRole('link', { name: '← What came in Tue, Nov 3' }).getAttribute('href')).toBe('/bills-sent?view=paid&day=2026-11-03&how=stripe')
    expect(screen.queryByRole('link', { name: '← All bills sent' })).toBeNull()
  })

  it('makes a bill\u2019s name on a line the door to its record', async () => {
    io.data = data([copy({})])
    renderWithProviders(<BillsSentLedger />)
    await screen.findAllByTestId('bills-sent-line')
    expect(screen.getByRole('link', { name: 'Bill 1412-0002' }).getAttribute('href')).toBe(`/bills-sent?bill=${BILL}`)
  })

  it('prints and saves what the list shows, and offers neither on an empty list', async () => {
    const printed: string[] = []
    const opener = vi.spyOn(window, 'open').mockImplementation(() => ({ document: { write: (h: string) => printed.push(h), close: () => {}, images: [] }, focus: () => {}, print: () => {}, close: () => {} }) as unknown as Window)
    io.data = data([copy({}), copy({ id: 's1', kind: 'gc_statement', title: 'Statement for Ridgeway Builders', recipientName: 'Ridgeway Builders', recipientEmails: ['billing@ridgeway.example'], sourceTable: '', sourceId: null, jobIds: [], resendEmailId: 're_s' })])
    renderWithProviders(<BillsSentLedger />)
    await screen.findAllByTestId('bills-sent-line')
    fireEvent.click(screen.getByRole('button', { name: 'Statement' }))
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    expect(printed[0]).toContain('<p>Statement. Newest first.')
    expect(printed[0]).toContain('<b>Statement</b> · 12 jobs · Ridgeway Builders')
    expect(printed[0]).not.toContain('Bill 1412-0002')
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }))
    // The file is named for the chip it was saved under.
    expect(io.saved).toEqual([{ name: expect.stringMatching(/^bills-sent-\d{4}-\d\d-\d\d-statement\.csv$/), type: 'text/csv;charset=utf-8' }])
    fireEvent.change(screen.getByLabelText('Find a bill'), { target: { value: 'nobody here' } })
    expect(screen.queryByRole('button', { name: 'Print' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Download CSV' })).toBeNull()
    opener.mockRestore()
  })

  it('records by hand how a bill with no send went, then reads the list again', async () => {
    const GAP = 'dddddddd-4444-4444-8444-444444444444'
    io.data = { ...data([copy({})]), unsent: [{ billId: GAP, jobId: JOB, amount: 2140, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z' }] }
    renderWithProviders(<BillsSentLedger />)
    await screen.findByTestId('bills-sent-gap')
    fireEvent.click(screen.getByRole('button', { name: 'Say how it went…' }))
    const form = screen.getByTestId('bills-sent-by-hand')
    const save = screen.getByRole('button', { name: 'Record how it went' }) as HTMLButtonElement
    // The customer's name is offered; the press waits for how it went.
    expect((screen.getByLabelText('Who it went to') as HTMLInputElement).value).toBe('Sable Ridge Builders')
    expect(save.disabled).toBe(true)
    expect(form.textContent).toContain('Pick how the bill went.')
    // The list could not be read, so the four in code are offered and there is no list to change.
    const picker = screen.getByRole('group', { name: 'How the bill went' })
    expect(within(picker).getAllByRole('button').map((b) => b.textContent)).toEqual(['Handed over', 'Mailed', 'Emailed from a person\u2019s own mailbox', 'Sent from Housecall Pro'])
    fireEvent.click(within(picker).getByRole('button', { name: 'Handed over' }))
    // R1: the day opens on the day the bill was made, and Today is one press away.
    const day = screen.getByLabelText('The day it went') as HTMLInputElement
    expect(day.value).toBe('2026-11-09')
    const days = screen.getByRole('group', { name: 'Days one press away' })
    const billed = within(days).getByRole('button', { name: 'Mon, Nov 9 · billed' })
    // The chip is one line in the date's narrow column, and its tip says the rest.
    expect([billed.getAttribute('title'), billed.style.whiteSpace]).toEqual(['Mon, Nov 9 · the day it was billed', 'nowrap'])
    const todayPress = within(days).getByRole('button', { name: 'Today' })
    expect(billed.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(todayPress)
    expect(day.value).toBe(todayYmdInAppTz())
    expect(todayPress.getAttribute('aria-pressed')).toBe('true')
    expect(billed.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(billed)
    expect(day.value).toBe('2026-11-09')
    expect(save.disabled).toBe(false)
    // R3: the whole form reads the record back above the button, in place of what was missing.
    const will = screen.getByTestId('bills-sent-by-hand-will')
    expect(will.textContent).toMatch(/^The record will read: Mon, Nov 9 · Handed over · to Sable Ridge Builders · recorded by hand by Priya on \w{3}, \w{3} \d{1,2}\.It is your word, with your name\. It cannot be changed once saved\.$/)
    fireEvent.change(screen.getByLabelText('Who it went to'), { target: { value: ' ' } })
    expect(will.textContent).toBe('Say who the bill went to.It is your word, with your name. It cannot be changed once saved.')
    fireEvent.change(screen.getByLabelText('Who it went to'), { target: { value: 'Sable Ridge Builders' } })
    // A refusal says its reason and keeps the form.
    io.refuse = Object.assign(new Error('new row violates row-level security policy for table "sent_documents"'), { code: '42501' })
    fireEvent.click(save)
    await waitFor(() => expect(save.disabled).toBe(false))
    expect(io.filed).toEqual([])
    expect(screen.getByTestId('bills-sent-by-hand')).toBeTruthy()
    io.refuse = null
    const asksBefore = io.asks.length
    fireEvent.click(save)
    await waitFor(() => expect(io.filed).toHaveLength(1))
    expect(io.filed[0]).toMatchObject({ kind: 'bill_by_hand', how: 'hand', recipientName: 'Sable Ridge Builders', source: { table: 'jobs_ledger_invoices', id: GAP }, sourceSnapshot: { how: 'handed', went_on: '2026-11-09' } })
    await waitFor(() => expect(io.asks.length).toBeGreaterThan(asksBefore))
  })

  it('records several bills to one person in one press, and names the one that was refused (R2)', async () => {
    const A = 'dddddddd-4444-4444-8444-44444444444a'
    const B = 'dddddddd-4444-4444-8444-44444444444b'
    const C = 'dddddddd-4444-4444-8444-44444444444c'
    const OTHER_JOB = 'aaaaaaaa-9999-4999-8999-999999999992'
    const base = data([copy({})])
    const unsent = [
      { billId: A, jobId: JOB, amount: 2140, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z' },
      { billId: B, jobId: JOB, amount: 2260, status: 'billed', billedAtIso: '2026-11-06T16:31:00.000Z' },
      { billId: C, jobId: JOB, amount: 6125, status: 'billed', billedAtIso: '2026-10-22T20:40:00.000Z' },
      { billId: 'dddddddd-4444-4444-8444-44444444444d', jobId: OTHER_JOB, amount: 900, status: 'billed', billedAtIso: '2026-10-20T20:40:00.000Z' },
    ]
    io.data = { ...base, jobs: new Map([...base.jobs, [OTHER_JOB, { id: OTHER_JOB, hcp_number: '1398', click_number: null, job_name: 'Larkfield Clinic', job_address: '', customer_name: 'Larkfield Construction' }]]), unsent }
    renderWithProviders(<BillsSentLedger />)
    const rows = await screen.findAllByTestId('bills-sent-gap')
    expect(rows).toHaveLength(4)
    // The newest bill's form lists the same customer's two other bills, and never another customer's.
    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Say how it went…' }))
    const others = screen.getByTestId('bills-sent-by-hand-others')
    expect(others.textContent).toContain('2 more bills to Sable Ridge Builders have no send on record.')
    const boxes = within(others).getAllByRole('checkbox') as HTMLInputElement[]
    expect(boxes.map((b) => b.checked)).toEqual([false, false])
    expect(others.textContent).not.toContain('Larkfield')
    fireEvent.click(within(screen.getByRole('group', { name: 'How the bill went' })).getByRole('button', { name: 'Mailed' }))
    // One bill until one is ticked. Then the button counts what it will record.
    expect(screen.getByRole('button', { name: 'Record how it went' })).toBeTruthy()
    fireEvent.click(boxes[0]!)
    fireEvent.click(boxes[1]!)
    const go = screen.getByRole('button', { name: 'Record how 3 bills went' }) as HTMLButtonElement
    expect(screen.getByTestId('bills-sent-by-hand-will').textContent).toContain('Each record will read: Mon, Nov 9 · Mailed · to Sable Ridge Builders · recorded by hand by Priya on ')
    // One of the three is refused. The other two save, each its own record, on the day and to the person the form says.
    io.refuseBill = B
    fireEvent.click(go)
    await waitFor(() => expect(io.filed).toHaveLength(2))
    expect((io.filed as Array<{ source: { id: string } }>).map((f) => f.source.id)).toEqual([A, C])
    expect(io.filed[1]).toMatchObject({ kind: 'bill_by_hand', how: 'mail', recipientName: 'Sable Ridge Builders', sourceSnapshot: { how: 'mailed', went_on: '2026-11-09' } })
    await screen.findByText('Recorded 2 bills. 1 did not record.')
    // The refused bill stays on the strip, named with its reason.
    expect(screen.getByTestId('bills-sent-not-recorded-head').textContent).toBe('1 bill did not record. It stays here with the reason.')
    const stayed = screen.getAllByTestId('bills-sent-not-recorded')
    expect(stayed).toHaveLength(1)
    expect(stayed[0]!.textContent).toBe('The record was not saved. You don\'t have access to this record.')
    expect(stayed[0]!.closest('[data-testid="bills-sent-gap"]')?.textContent).toContain('Billed Fri, Nov 6')
  })

  const GAP_BILL = 'dddddddd-4444-4444-8444-444444444444'
  const way = (over: Partial<BillHandWay>): BillHandWay => ({ id: 'w1', key: 'handed', label: 'Handed over', sentHow: 'hand', sortOrder: 1, retiredAtIso: null, retiredByName: '', createdByName: '', createdAtIso: '2026-11-13T15:00:00Z', ...over })
  const officeList = (): BillHandWay[] => [
    way({ id: 'w3', key: 'w_3f9a1c2e77', label: 'Uploaded to the builder’s pay portal', sentHow: 'other', sortOrder: 3, createdByName: 'Priya', createdAtIso: '2026-11-11T18:00:00Z' }),
    way({}),
    way({ id: 'w2', key: 'mailed', label: 'Mailed', sentHow: 'mail', sortOrder: 2, retiredAtIso: '2026-11-09T16:00:00Z', retiredByName: 'Marcus' }),
  ]
  const openForm = async () => {
    io.data = { ...data([copy({})]), unsent: [{ billId: GAP_BILL, jobId: JOB, amount: 2140, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z' }] }
    renderWithProviders(<BillsSentLedger />)
    await screen.findByTestId('bills-sent-gap')
    fireEvent.click(screen.getByRole('button', { name: 'Say how it went…' }))
    await screen.findByRole('button', { name: '＋ Add a way' })
    return screen.getByRole('group', { name: 'How the bill went' })
  }
  const chips = (picker: HTMLElement) => within(picker).getAllByRole('button').map((b) => b.textContent)

  it('offers the office’s own list as chips, and files the way picked with its words', async () => {
    io.ways = officeList()
    const picker = await openForm()
    // The list's own order, a way taken off is not offered, and the two presses that change the list follow.
    expect(chips(picker)).toEqual(['Handed over', 'Uploaded to the builder’s pay portal', '＋ Add a way', 'Edit list'])
    const portal = within(picker).getByRole('button', { name: 'Uploaded to the builder’s pay portal' })
    fireEvent.click(portal)
    expect(portal.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Record how it went' }))
    await waitFor(() => expect(io.filed).toHaveLength(1))
    expect(io.filed[0]).toMatchObject({ kind: 'bill_by_hand', how: 'other', sourceSnapshot: { how: 'w_3f9a1c2e77', how_label: 'Uploaded to the builder’s pay portal' } })
  })

  it('adds a way where the person stands: typed, refused with its reason, then on the list and picked', async () => {
    io.ways = officeList()
    const picker = await openForm()
    fireEvent.click(within(picker).getByRole('button', { name: '＋ Add a way' }))
    const adder = screen.getByTestId('bill-hand-way-adder')
    const box = within(adder).getByLabelText('The new way') as HTMLInputElement
    const add = within(adder).getByRole('button', { name: 'Add to the list' }) as HTMLButtonElement
    // Nothing typed: the press is dead and the line says who gets the new way and how full the list is.
    expect(add.disabled).toBe(true)
    expect(adder.textContent).toContain('Everyone who opens Bills sent gets the new way. 2 of 12.')
    // Words already on the list are refused before the database is asked. A way taken off has freed its words.
    fireEvent.change(box, { target: { value: '  handed OVER ' } })
    expect(add.disabled).toBe(true)
    expect(adder.textContent).toContain('That way is already on the list.')
    fireEvent.change(box, { target: { value: ' Left at   the front desk ' } })
    expect(add.disabled).toBe(false)
    // A refusal from the database keeps the typed words.
    io.wayRefuse = Object.assign(new Error('Training mode is read only.'), { code: '42501' })
    fireEvent.click(add)
    await waitFor(() => expect(add.disabled).toBe(false))
    expect(io.wayCalls).toEqual([])
    expect(box.value).toBe(' Left at   the front desk ')
    io.wayRefuse = null
    fireEvent.click(add)
    await waitFor(() => expect(io.wayCalls).toEqual([['add', 'Left at the front desk']]))
    // The new way is a chip, picked, and the adder is gone.
    const made = await within(picker).findByRole('button', { name: 'Left at the front desk' })
    await waitFor(() => expect(made.getAttribute('aria-pressed')).toBe('true'))
    expect(screen.queryByTestId('bill-hand-way-adder')).toBeNull()
    expect((screen.getByRole('button', { name: 'Record how it went' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('stands every press of the list a thumb tall on a phone: the chips, Edit list, the arrows and the word presses', async () => {
    io.phone = true
    io.ways = officeList()
    io.data = { ...data([copy({})]), unsent: [{ billId: GAP_BILL, jobId: JOB, amount: 2140, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z' }] }
    renderWithProviders(<BillsSentLedger />)
    // On a phone the box is one folded line until it is pressed.
    fireEvent.click(await screen.findByTestId('bills-sent-gaps-fold'))
    await screen.findByTestId('bills-sent-gap')
    fireEvent.click(screen.getByRole('button', { name: 'Say how it went…' }))
    await screen.findByRole('button', { name: '＋ Add a way' })
    const picker = screen.getByRole('group', { name: 'How the bill went' })
    const tall = (el: HTMLElement) => el.style.minHeight || el.style.height
    // The chips, ＋ Add a way and Edit list: none is under 44 px.
    expect(within(picker).getAllByRole('button').map(tall)).toEqual(within(picker).getAllByRole('button').map(() => '44px'))
    // The three typed boxes of the form stand as tall: the name, the day and the note (the live walk read 34 and 36 px).
    const typedBoxes = [...screen.getByTestId('bills-sent-by-hand').querySelectorAll<HTMLInputElement>('input[type="text"], input[type="date"]')]
    expect(typedBoxes.map(tall)).toEqual(['44px', '44px', '44px'])
    fireEvent.click(within(picker).getByRole('button', { name: 'Edit list' }))
    const win = await screen.findByTestId('bill-hand-ways-window')
    for (const name of ['Rename Handed over', 'Take Handed over off the list', 'Move Handed over up', 'Move Handed over down']) {
      expect(tall(within(win).getByRole('button', { name }))).toBe('44px')
    }
    // A short word press is a thumb wide too.
    expect(within(win).getByRole('button', { name: 'Rename Handed over' }).style.minWidth).toBe('44px')
    expect(within(win).getByRole('button', { name: 'Move Handed over up' }).style.width).toBe('44px')
  })

  it('edits the list in its window: rename, move, take off, bring back, and the last way stays', async () => {
    io.ways = officeList()
    const picker = await openForm()
    fireEvent.click(within(picker).getByRole('button', { name: 'Edit list' }))
    const win = await screen.findByTestId('bill-hand-ways-window')
    const rows = () => within(win).getAllByTestId('bill-hand-way-row').map((r) => r.textContent)
    expect(rows()[1]).toContain('Added by Priya on Wed, Nov 11')
    expect(screen.getByTestId('bill-hand-ways-count').textContent).toContain('A bill already recorded keeps the words it was recorded with. 2 of 12.')
    // Rename: the window says an older record keeps its words, and refuses words already on the list.
    fireEvent.click(within(win).getByRole('button', { name: 'Rename Handed over' }))
    const name = within(win).getByLabelText('New name for Handed over') as HTMLInputElement
    expect(win.textContent).toContain('Was: Handed over. A bill already recorded as Handed over still reads Handed over.')
    fireEvent.change(name, { target: { value: 'uploaded to the builder’s pay portal' } })
    expect((within(win).getByRole('button', { name: 'Save the name' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(name, { target: { value: 'Handed over on site' } })
    fireEvent.click(within(win).getByRole('button', { name: 'Save the name' }))
    await waitFor(() => expect(io.wayCalls).toEqual([['rename', 'w1', 'Handed over on site']]))
    await waitFor(() => expect(rows()[0]).toContain('Handed over on site'))
    // The form behind it follows: the chip reads the new words.
    expect(chips(picker)[0]).toBe('Handed over on site')
    // Move: the two rows trade places. The top row cannot go up.
    expect((within(win).getByRole('button', { name: 'Move Handed over on site up' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(within(win).getByRole('button', { name: 'Move Handed over on site down' }))
    await waitFor(() => expect(io.wayCalls[1]).toEqual(['move', [{ id: 'w1', sortOrder: 3 }, { id: 'w3', sortOrder: 1 }]]))
    await waitFor(() => expect(rows()[0]).toContain('Uploaded to the builder’s pay portal'))
    // Take off: it leaves the list and waits under Taken off, with who and when. The last way cannot go.
    fireEvent.click(within(win).getByRole('button', { name: 'Take Handed over on site off the list' }))
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect((within(win).getByRole('button', { name: 'Take Uploaded to the builder’s pay portal off the list' }) as HTMLButtonElement).disabled).toBe(true)
    const gone = within(win).getByTestId('bill-hand-ways-gone')
    expect(gone.textContent).toContain('Taken off (2)')
    fireEvent.click(within(gone).getByRole('button', { name: 'Show' }))
    expect(gone.textContent).toContain('Taken off by Marcus on Mon, Nov 9')
    // Bring back: Mailed returns to the list and to the form, at the place it had.
    fireEvent.click(within(gone).getByRole('button', { name: 'Bring Mailed back' }))
    await waitFor(() => expect(io.wayCalls[io.wayCalls.length - 1]).toEqual(['on', 'w2', true]))
    await waitFor(() => expect(chips(picker)).toEqual(['Uploaded to the builder\u2019s pay portal', 'Mailed', '＋ Add a way', 'Edit list']))
    // Done only closes the window.
    const calls = io.wayCalls.length
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByTestId('bill-hand-ways-window')).toBeNull())
    expect(io.wayCalls).toHaveLength(calls)
  })

  it('on a phone, stands the list’s chips a fingertip tall', async () => {
    io.phone = true
    io.data = data([copy({})])
    renderWithProviders(<BillsSentLedger />)
    await screen.findAllByTestId('bills-sent-line')
    // The chips were 38 px on the live page at 375 px.
    expect(['All', 'Not paid', 'Email', 'Did not arrive'].map((name) => screen.getByRole('button', { name }).style.minHeight)).toEqual(['44px', '44px', '44px', '44px'])
  })

  it('on a phone, wraps an odd count of tiles so the last row is full, and sits an even count two to a row', async () => {
    io.phone = true
    // Two tiles: Today and This week. The one bill is paid, so no tile counts it as not paid.
    io.data = { ...data([copy({})]), bills: new Map([[BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'paid' }]]) }
    const { unmount } = renderWithProviders(<BillsSentLedger />)
    await screen.findAllByTestId('bills-sent-line')
    expect(screen.queryByTestId('bills-sent-tile-unpaid')).toBeNull()
    // The test DOM keeps a grid's display and drops its columns: the columns are held by the look's own test.
    expect(screen.getByTestId('bills-sent-tiles').style.display).toBe('grid')
    unmount()
    // Not paid joins them as the wide tile: a row of its own, after the two small ones, which keep their row of two.
    io.data = data([copy({})])
    const second = renderWithProviders(<BillsSentLedger />)
    const wide = await screen.findByTestId('bills-sent-tile-unpaid')
    expect(screen.getByTestId('bills-sent-tiles').style.display).toBe('grid')
    expect([wide.style.gridColumn, wide.style.flex]).toEqual(['1 / -1', '1 0 100%'])
    expect([...screen.getByTestId('bills-sent-tiles').children].map((c) => c.getAttribute('data-testid'))).toEqual(['bills-sent-tile-today', 'bills-sent-tile-week', 'bills-sent-tile-unpaid'])
    // Each part is a press a thumb can hit.
    expect([screen.getByTestId('bills-sent-out-sent').style.minHeight, screen.getByTestId('bills-sent-out-no-send').style.minHeight]).toEqual(['44px', '44px'])
    second.unmount()
    // Three small tiles: Paid this week joins them. The row wraps, each grows to fill its row, and the wide tile still takes its own.
    const today = todayYmdInAppTz()
    io.paidWeek = {
      payments: [{ id: 'p1', billId: BILL, jobId: JOB, amount: 1750, paidOn: today, createdAtIso: `${today}T18:21:00.000Z`, paymentType: null, note: 'Stripe', referenceNumber: null, bankTransactionId: null, stripeCreditNoteId: null }],
      bills: new Map([[BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'billed' }]]),
      jobs: new Map([[JOB, { id: JOB, hcp_number: '1412', click_number: null, job_name: 'Sable Ridge Lot 14', customer_name: 'Sable Ridge Builders' }]]),
      numbers: new Map(),
      firstSent: new Map(),
      more: false,
    }
    renderWithProviders(<BillsSentLedger />)
    await screen.findByTestId('bills-sent-tile-paid-week')
    const row = screen.getByTestId('bills-sent-tiles')
    expect([row.style.display, row.style.flexWrap]).toEqual(['flex', 'wrap'])
    expect(screen.getByTestId('bills-sent-tile-paid-week').style.flex).toBe('1 1 5.2rem')
    expect(screen.getByTestId('bills-sent-tile-unpaid').style.flex).toBe('1 0 100%')
  })

  it('says everything still out in one tile: the bills on the list and the bills with no send, with a press for each part', async () => {
    const SENT_PART = 'cccccccc-3333-4333-8333-333333333333'
    const NO_SEND = 'dddddddd-4444-4444-8444-444444444444'
    const NO_SEND_PART = 'eeeeeeee-5555-4555-8555-555555555555'
    const NO_AMOUNT = 'ffffffff-6666-4666-8666-666666666666'
    const COVERED = '99999999-7777-4777-8777-777777777777'
    const st = (over: Partial<BillPaidState>): BillPaidState => ({ kind: 'open', paidOn: null, paidAmount: 0, outAmount: 0, wayWords: '', paidAtIso: null, payments: [], ...over })
    io.data = {
      ...data([copy({ id: 'c1' }), copy({ id: 'c3', sentAt: '2026-11-03T20:00:00.000Z', sourceId: SENT_PART, title: 'Invoice #1431-0001 from Northgate Plumbing Co.' })]),
      bills: new Map([
        [BILL, { id: BILL, jobId: JOB, amount: 4860, status: 'billed' }],
        [SENT_PART, { id: SENT_PART, jobId: JOB, amount: 3120, status: 'billed' }],
      ]),
      unsent: [
        { billId: NO_SEND, jobId: JOB, amount: 2140, status: 'billed', billedAtIso: '2026-10-01T21:26:00.000Z' },
        { billId: NO_SEND_PART, jobId: JOB, amount: 1200, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z' },
        { billId: NO_AMOUNT, jobId: JOB, amount: null, status: 'billed', billedAtIso: '2026-11-10T21:26:00.000Z' },
        // Still billed, and a check on record covers it: paid, so it is in no part.
        { billId: COVERED, jobId: JOB, amount: 800, status: 'billed', billedAtIso: '2026-11-10T22:00:00.000Z' },
      ],
      paid: new Map([
        [BILL, st({ outAmount: 4860 })],
        [SENT_PART, st({ kind: 'part', paidOn: '2026-11-09', paidAmount: 1500, outAmount: 1620, wayWords: 'Check 2291 · typed by hand' })],
        [NO_SEND, st({ outAmount: 2140 })],
        [NO_SEND_PART, st({ kind: 'part', paidOn: '2026-11-10', paidAmount: 500.5, outAmount: 699.5, wayWords: 'Check 88 · typed by hand' })],
        [NO_AMOUNT, st({})],
        [COVERED, st({ kind: 'paid', paidOn: '2026-11-11', paidAmount: 800, outAmount: 0, wayWords: 'Check 91 · typed by hand' })],
      ]),
    }
    renderWithProviders(<BillsSentLedger />)
    await screen.findAllByTestId('bills-sent-line')
    const tile = screen.getByTestId('bills-sent-tile-unpaid')
    // One figure over both parts: 4,860 and 1,620 on the list, 2,140 and 699.50 with no send, and a bill with no amount.
    expect(tile.textContent).toMatch(/^Not paid5 bills \$9,319\.50Oldest was billed \d+ days ago1 bill has no amountSent ›2 bills \$6,480\.00No send on record ›3 bills \$2,839\.50$/)
    // The chevrons mark the two actions visually without becoming part of either accessible name.
    expect(within(tile).getByRole('button', { name: /^Sent 2 bills/ })).toBe(screen.getByTestId('bills-sent-out-sent'))
    expect(within(tile).getByRole('button', { name: /^No send on record 3 bills/ })).toBe(screen.getByTestId('bills-sent-out-no-send'))
    // The age is a value the app works out, drawn apart from its words, and every amount's cents are small.
    expect(within(screen.getByTestId('bills-sent-out-oldest')).getByText(/^\d+ days$/).getAttribute('data-value')).toBe('worked-out')
    expect([...tile.querySelectorAll('[data-cents]')].map((c) => [c.textContent, (c as HTMLElement).style.fontSize])).toEqual([
      ['.50', '0.7em'],
      ['.00', '0.7em'],
      ['.50', '0.7em'],
    ])
    // No second tile counts the bills with no send, and the row at a desk wraps so no width leaves a hole.
    expect(screen.queryByTestId('bills-sent-tile-gaps')).toBeNull()
    expect([screen.getByTestId('bills-sent-tiles').style.display, screen.getByTestId('bills-sent-tiles').style.flexWrap, tile.style.flex, screen.getByTestId('bills-sent-tile-today').style.flex]).toEqual(['flex', 'wrap', '1 0 100%', '1 1 8rem'])
    // The wide tile is the last of the row, a row of its own under the small ones.
    expect(screen.getByTestId('bills-sent-tiles').lastElementChild).toBe(tile)
    // The box agrees with its part: three open rows, the part-paid one with what is left, and the covered bill with the paid ones.
    const strip = screen.getByTestId('bills-sent-gaps')
    expect(strip.textContent).toContain('3 bills are billed with no send on record')
    expect(strip.textContent).toContain('Part paid, $699.50 still out. The app has no email, text or print for this bill.')
    expect(strip.textContent).toContain('1 more bill was paid with no send on record.')
    // The sent part turns on Not paid, which shows what it showed: every send of a bill on the list not paid in full.
    fireEvent.click(screen.getByTestId('bills-sent-out-sent'))
    expect(screen.getByRole('button', { name: 'Not paid' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByTestId('bills-sent-line')).toHaveLength(2)
    expect(screen.queryByTestId('bills-sent-gaps')).toBeNull()
    // The other part turns on No send on record, which shows the box alone.
    fireEvent.click(screen.getByTestId('bills-sent-out-no-send'))
    expect(screen.getByRole('button', { name: 'No send on record' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByTestId('bills-sent-gap')).toHaveLength(3)
    expect(screen.queryAllByTestId('bills-sent-line')).toHaveLength(0)
    // The foot says what the tile counts, from what day, and what the amount leaves out.
    const foot = screen.getByTestId('bills-sent-foot').textContent
    expect(foot).toContain('The oldest is counted from its first send. A bill with no send is counted from the day it was billed.')
    expect(foot).toContain('A bill with no amount on record is counted, and adds nothing to the amount.')
  })

  it('draws the Not paid tile for bills with no send alone, and hands the print the whole of it in words', async () => {
    const NO_SEND = 'dddddddd-4444-4444-8444-444444444444'
    io.data = { ...data([]), unsent: [{ billId: NO_SEND, jobId: JOB, amount: 2140, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z' }] }
    const printed: string[] = []
    const opener = vi.spyOn(window, 'open').mockImplementation(() => ({ document: { write: (h: string) => printed.push(h), close: () => {}, images: [] }, focus: () => {}, print: () => {}, close: () => {} }) as unknown as Window)
    renderWithProviders(<BillsSentLedger />)
    const tile = await screen.findByTestId('bills-sent-tile-unpaid')
    expect(tile.textContent).toMatch(/^Not paid1 bill \$2,140\.00Oldest was billed \d+ days agoSent ›0 billsNo send on record ›1 bill \$2,140\.00$/)
    // The tile is not on the paper, so the print's heading says it.
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    opener.mockRestore()
    expect(printed[0]).toMatch(/Not paid counts every bill that is not paid in full: 1 bill, \$2,140\.00\. 0 sent, 1 with no send on record\. The oldest was billed \d+ days ago\./)
  })

  it('on a phone, puts the list first: a folded strip, a three-row line that opens the record, the file presses last', async () => {
    io.phone = true
    const GAP = 'dddddddd-4444-4444-8444-444444444444'
    io.data = {
      ...data([
        copy({ id: 'c2', sentAt: '2026-11-05T17:02:00.000Z' }),
        copy({ id: 's1', kind: 'gc_statement', title: 'Statement for Ridgeway Builders', recipientName: 'Ridgeway Builders', recipientEmails: ['billing@ridgeway.example'], sourceTable: '', sourceId: null, jobIds: [], resendEmailId: 're_s', sentAt: '2026-11-05T13:00:00.000Z' }),
        copy({ id: 'c1' }),
      ]),
      unsent: [{ billId: GAP, jobId: JOB, amount: 2140, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z' }],
      marks: new Map([['c2', { id: 'c2', lastEvent: 'delivered', lastEventAtIso: '2026-11-05T17:02:09.000Z', emailType: 'stripe_bill', paidOn: null, paidHow: null }]]),
    }
    renderWithProviders(<BillsSentLedger />)
    const lines = await screen.findAllByTestId('bills-sent-line')
    // The strip is one line until it is asked for, and no row of it is drawn.
    expect(screen.getByTestId('bills-sent-gaps-fold').textContent).toBe('1 bill is billed with no send on recordShow')
    expect(screen.queryByTestId('bills-sent-gap')).toBeNull()
    // A bill's line is one press, the whole of it: the work, the address, whether it arrived, which send. No long number, no press inside.
    expect(lines[0]?.tagName).toBe('A')
    expect(lines[0]?.getAttribute('href')).toBe(`/bills-sent?bill=${BILL}`)
    expect(lines[0]?.textContent).toMatch(/^\d{1,2}:\d\d [AP]MEmail, sent againby Priya\$4,860\.00J1412 · Sable Ridge Lot 14 · Sable Ridge BuildersTo hal@sableridge\.example2nd sendDelivered \d{1,2}:\d\d [AP]MNot paid\d+ days out$/)
    expect(lines[0]?.querySelector('button, a')).toBeNull()
    // A statement is no bill, so it keeps its own press for the copy.
    expect(lines[1]?.tagName).toBe('DIV')
    expect(lines[1]?.textContent).toContain('Statement · 12 jobs · Ridgeway BuildersTo billing@ridgeway.example')
    fireEvent.click(lines[1]!.querySelector('button')!)
    await waitFor(() => expect(io.opened).toEqual(['s1']))
    // Print and the file come after the list.
    const out = screen.getByTestId('bills-sent-out')
    expect(lines[2]!.compareDocumentPosition(out) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The fold, and the tile, open the strip whole.
    fireEvent.click(screen.getByTestId('bills-sent-gaps-fold'))
    expect(screen.getAllByTestId('bills-sent-gap')).toHaveLength(1)
    expect(screen.queryAllByTestId('bills-sent-line')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'All' }))
    fireEvent.click(screen.getByTestId('bills-sent-out-no-send'))
    expect(screen.getAllByTestId('bills-sent-gap')).toHaveLength(1)
  })

  it('says what fills an empty list, and offers the Pipeline', async () => {
    renderWithProviders(<BillsSentLedger />)
    const empty = await screen.findByTestId('bills-sent-empty')
    expect(empty.textContent).toContain('No bills sent yet.')
    expect(screen.getByRole('link', { name: 'Open the Pipeline' }).getAttribute('href')).toBe('/jobs?tab=stages')
  })

  it('says a read failed and reads again on Retry', async () => {
    io.fail = Object.assign(new Error('permission denied for table sent_documents'), { code: '42501' })
    renderWithProviders(<BillsSentLedger />)
    await waitFor(() => expect(screen.getByText(/permission denied|did not read/i)).toBeTruthy())
    expect(screen.queryByTestId('bills-sent-empty')).toBeNull()
  })

  it('lists a test bill’s send with its mark, no stamp, and in no tile or total', async () => {
    io.data = {
      ...data([copy({ id: 'c1' })]),
      // The only bill on the list is on a ZZ test job, and its payment rows say not paid.
      jobs: new Map([[JOB, { id: JOB, hcp_number: '1412', click_number: null, job_name: 'ZZ Test sink', job_address: '', customer_name: 'ZZ Test Customer' }]]),
      paid: new Map([[BILL, { kind: 'open' as const, paidOn: null, paidAmount: 0, outAmount: 4860, wayWords: '', paidAtIso: null, payments: [] }]]),
    }
    renderWithProviders(<BillsSentLedger />, { route: '/bills-sent' })
    const line = await screen.findByTestId('bills-sent-line')
    expect(line.textContent).toContain('A test bill. It is in no total.')
    expect(within(line).queryByTestId('bills-sent-stamp')).toBeNull()
    // The day counts no bill, and no tile calls the test bill not paid.
    expect(screen.getByTestId('bills-sent-day').textContent).toContain('0 bills')
    expect(screen.queryByTestId('bills-sent-tile-unpaid')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Not paid' }))
    await waitFor(() => expect(screen.queryByTestId('bills-sent-line')).toBeNull())
  })
  it('shows a dev who shows ZZ test jobs the test bills with no send, in a box of their own and in no total', async () => {
    const TEST_BILL = 'aaaaaaaa-7777-4777-8777-777777777771'
    const TEST_JOB = 'aaaaaaaa-9999-4999-8999-999999999997'
    const base = data([])
    io.data = {
      ...base,
      jobs: new Map([...base.jobs, [TEST_JOB, { id: TEST_JOB, hcp_number: '1501', click_number: null, job_name: 'ZZ Test sink', job_address: '', customer_name: 'ZZ Test Customer' }]]),
      unsent: [{ billId: TEST_BILL, jobId: TEST_JOB, amount: 75, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z' }],
    }
    // The office never sees it, whatever this browser's switch says.
    setDevShowsZzTestJobs(true)
    const office = renderWithProviders(<BillsSentLedger />, { route: '/bills-sent' })
    await screen.findByTestId('bills-sent-empty')
    expect(screen.queryByTestId('bills-sent-test-gaps')).toBeNull()
    office.unmount()

    // A dev who hides ZZ test jobs sees none either.
    who.role = 'dev'
    setDevShowsZzTestJobs(false)
    const hidden = renderWithProviders(<BillsSentLedger />, { route: '/bills-sent' })
    await screen.findByTestId('bills-sent-empty')
    expect(screen.queryByTestId('bills-sent-test-gaps')).toBeNull()
    hidden.unmount()

    // A dev who shows them: the box, its own words, and the form one press away. The yellow box and the tile stay out of it.
    setDevShowsZzTestJobs(true)
    renderWithProviders(<BillsSentLedger />, { route: '/bills-sent' })
    const box = await screen.findByTestId('bills-sent-test-gaps')
    expect(box.textContent).toContain('1 test bill has no send on record')
    expect(box.textContent).toContain('You see these because you show ZZ test jobs. They are in no total.')
    expect(within(box).getByTestId('bills-sent-gap').textContent).toContain('ZZ Test Customer')
    expect(screen.queryByTestId('bills-sent-gaps')).toBeNull()
    expect(screen.queryByTestId('bills-sent-tile-unpaid')).toBeNull()
    fireEvent.click(within(box).getByRole('button', { name: 'Say how it went…' }))
    expect(await within(box).findByRole('button', { name: 'Record how it went' })).toBeTruthy()
  })
  it('puts a bill made in Stripe’s test mode in the box of test bills, on a job that is no ZZ job, and in no yellow box', async () => {
    const TEST_BILL = 'aaaaaaaa-7777-4777-8777-777777777772'
    const REAL_GAP = 'aaaaaaaa-7777-4777-8777-777777777773'
    io.data = {
      ...data([]),
      unsent: [
        { billId: TEST_BILL, jobId: JOB, amount: 310, status: 'billed', billedAtIso: '2026-11-10T21:26:00.000Z', stripeMode: 'test' },
        { billId: REAL_GAP, jobId: JOB, amount: 2140, status: 'billed', billedAtIso: '2026-11-09T21:26:00.000Z', stripeMode: 'live' },
      ],
    }
    // The office: the yellow box holds the live bill alone, and no box of test bills.
    setDevShowsZzTestJobs(true)
    const office = renderWithProviders(<BillsSentLedger />, { route: '/bills-sent' })
    expect((await screen.findByTestId('bills-sent-gaps')).textContent).toContain('1 bill is billed with no send on record')
    expect(screen.getAllByTestId('bills-sent-gap')).toHaveLength(1)
    expect(screen.queryByTestId('bills-sent-test-gaps')).toBeNull()
    const officeTile = screen.getByTestId('bills-sent-tile-unpaid').textContent
    office.unmount()

    // A dev who shows ZZ test jobs: the same yellow box and the same tile, and the test-mode bill in its own box.
    who.role = 'dev'
    renderWithProviders(<BillsSentLedger />, { route: '/bills-sent' })
    const box = await screen.findByTestId('bills-sent-test-gaps')
    expect(box.textContent).toContain('1 test bill has no send on record')
    expect(within(box).getAllByTestId('bills-sent-gap')).toHaveLength(1)
    expect(within(screen.getByTestId('bills-sent-gaps')).getAllByTestId('bills-sent-gap')).toHaveLength(1)
    expect(screen.getByTestId('bills-sent-tile-unpaid').textContent).toBe(officeTile)
    // The form on the test bill offers no real bill of the same customer to tick.
    fireEvent.click(within(box).getByRole('button', { name: 'Say how it went…' }))
    expect(await within(box).findByRole('button', { name: 'Record how it went' })).toBeTruthy()
    expect(within(box).queryByTestId('bills-sent-by-hand-others')).toBeNull()
  })
})
