// @vitest-environment jsdom
/**
 * Render smoke for What we buy (punch list #298 PR 4a, v2.7114): the figures, a matched part and a code with no part
 * as rows, the sort, the house filter, a span with nothing in it offering Clear the filters, the bills not counted,
 * and a read that fails showing its reason. The sums are whatWeBuy.ts (kernel-tested); this holds the wiring.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import type { PurchaseData, PurchaseLinesIo } from '../../lib/materials/lines/purchaseLinesIo'
import type { HeldBillsIo } from '../../lib/materials/lines/heldBillsIo'
import type { PurchaseLine } from '../../lib/materials/lines/whatWeBuy'
import type { PriceFiling } from './PriceOverTime'
import { WhatWeBuyTab } from './WhatWeBuyTab'

vi.mock('../../hooks/useAuth', async () => {
  const m = await import('../../test/renderSmokeMocks')
  return m.useAuthModuleMock({ role: 'assistant' })
})
// The page opens on the six months that end with today's; the made-up bills sit in October 2026.
vi.mock('../../utils/dateUtils', async (orig) => ({ ...(await orig<typeof import('../../utils/dateUtils')>()), todayYmdInAppTz: () => '2026-11-12' }))

const line = (over: Partial<PurchaseLine> & { id: string }): PurchaseLine => ({ invoiceId: 'b1', houseId: 'h1', datedOn: '2026-10-22', lineKind: 'part', houseCode: '', description: '', unit: 'EA', pricingUnit: 'each', unitPrice: null, partId: null, quantity: null, extendedCents: null, ...over })

// Made up: copper tube matched through the crosswalk at one house, a pipe code no one has matched at another, a fuel charge.
const data: PurchaseData = {
  lines: [
    line({ id: '1', invoiceId: 'b1', houseCode: 'RS-11204', description: '3/4 X 10 TYPE L COP TUBE', unit: 'FT', quantity: 80, unitPrice: 3.84, extendedCents: 30720 }),
    line({ id: '2', invoiceId: 'b2', houseCode: 'RS-11204', description: '3/4 X 10 TYPE L COP TUBE', unit: 'FT', quantity: 200, unitPrice: 3.78, extendedCents: 75600, datedOn: '2026-09-18' }),
    line({ id: '3', invoiceId: 'b3', houseId: 'h2', houseCode: '0417-2210', description: 'PVC SCH40 PIPE 2X20 PE', quantity: 30, unitPrice: 50.36, extendedCents: 151080 }),
    line({ id: '4', invoiceId: 'b1', lineKind: 'charge', description: 'FUEL SURCHARGE', extendedCents: 650 }),
  ],
  teaches: [{ houseId: 'h1', codeKey: 'RS11204', partId: 'p-tube', notAPart: false }],
  partNames: new Map([['p-tube', 'Copper tube, type L, 3/4 in.']]),
  houseNames: new Map([['h1', 'Ridgeway Supply'], ['h2', 'Pecan Supply Co']]),
  shares: [{ invoiceId: 'b1', jobId: 'j1', pct: 100 }],
  jobNames: new Map([['j1', 'JP1042 Oak Hollow C']]),
  counterBills: new Set(),
}

function mount(io: PurchaseLinesIo = { load: vi.fn(async () => data), bookPrices: vi.fn(async () => []) }, heldIo?: HeldBillsIo, filing?: PriceFiling) {
  return renderWithProviders(<WhatWeBuyTab io={io} heldIo={heldIo} filing={filing} />)
}

/** Opens Price over time on the copper tube, whose book price at Ridgeway is $3.62 and whose last bill there says $3.84. */
async function openTube(filing: PriceFiling | undefined, book = [{ houseId: 'h1', price: 3.62, checkedOn: '2026-07-14' }]) {
  const io: PurchaseLinesIo = { load: vi.fn(async () => data), bookPrices: vi.fn(async () => book) }
  mount(io, undefined, filing)
  const page = await screen.findByTestId('what-we-buy')
  fireEvent.click(within(page).getByRole('button', { name: 'Copper tube, type L, 3/4 in.' }))
  const price = await screen.findByTestId('price-over-time')
  await within(price).findByTestId('price-book')
  return { io, price }
}
const FILED = { ok: true as const, filed: true as const, lineId: '1', paperId: 'paper-1', price: 3.84, datedOn: '2026-10-22', was: { price: 3.62, effectiveDate: '2026-07-14' } }

afterEach(() => cleanup())

describe('WhatWeBuyTab', () => {
  it('draws the figures and a row for a part and for a code with no part, the most spent first', async () => {
    mount()
    const page = await screen.findByTestId('what-we-buy')
    expect(within(page).getByTestId('what-we-buy-parts').textContent).toMatch(/\$2,574.*on 3 bills that add up/)
    expect(within(page).getByTestId('what-we-buy-charges').textContent).toMatch(/\$7.*freight, fuel, fees/)
    expect(within(page).getByTestId('what-we-buy-distinct').textContent).toMatch(/2.*1 by code only, no part yet/)
    const rows = within(page).getAllByTestId('what-we-buy-row')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.textContent).toMatch(/PVC SCH40 PIPE 2X20 PE/)
    expect(rows[0]!.textContent).toMatch(/no part yet · Pecan Supply Co 0417-2210/)
    expect(rows[0]!.textContent).toMatch(/1 time.*30 EA.*\$1,511.*Pecan Supply Co.*\$50\.36/)
    expect(rows[1]!.textContent).toMatch(/Copper tube, type L, 3\/4 in\./)
    expect(rows[1]!.textContent).toMatch(/2 times.*280 FT.*\$1,063.*Ridgeway Supply.*\$3\.84/)
    // The month strip reads its figures out.
    expect(within(rows[1]!).getByRole('img').getAttribute('aria-label')).toMatch(/Sep 2026 \$756, Oct 2026 \$307/)
  })

  it('sorts by how often, and holds the page to a house', async () => {
    mount()
    const page = await screen.findByTestId('what-we-buy')
    fireEvent.click(within(page).getByRole('button', { name: 'How often' }))
    await settle()
    expect(within(page).getAllByTestId('what-we-buy-row')[0]!.textContent).toMatch(/Copper tube/)
    fireEvent.change(within(page).getByLabelText('House'), { target: { value: 'h2' } })
    await settle()
    const rows = within(page).getAllByTestId('what-we-buy-row')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.textContent).toMatch(/PVC SCH40 PIPE/)
    expect(within(page).getByTestId('what-we-buy-charges').textContent).toMatch(/\$0/)
  })

  it('holds the page to a job by the bill’s share', async () => {
    mount()
    const page = await screen.findByTestId('what-we-buy')
    fireEvent.change(within(page).getByLabelText('Job'), { target: { value: 'j1' } })
    await settle()
    const rows = within(page).getAllByTestId('what-we-buy-row')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.textContent).toMatch(/1 time.*80 FT.*\$307/)
  })

  it('a span with nothing in it says so and offers Clear the filters', async () => {
    mount()
    const page = await screen.findByTestId('what-we-buy')
    fireEvent.change(within(page).getByLabelText('To month'), { target: { value: '2026-08' } })
    await settle()
    expect(within(page).queryAllByTestId('what-we-buy-row')).toHaveLength(0)
    expect(page.textContent).toMatch(/No purchases match the filters\./)
    fireEvent.click(within(page).getAllByRole('button', { name: 'Clear the filters' })[0]!)
    await settle()
    expect(within(page).getAllByTestId('what-we-buy-row')).toHaveLength(2)
  })

  it('says how many bills are not counted, with the door to their reasons', async () => {
    const heldIo: HeldBillsIo = {
      load: vi.fn(async () => ({
        invoices: [
          { id: 'x', supplyHouseId: 'h1', number: 'S-1', dateYmd: '2026-10-01', amountCents: 100, link: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view' },
          { id: 'y', supplyHouseId: 'h1', number: 'S-2', dateYmd: '2026-10-02', amountCents: 100, link: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view' },
        ],
        papers: [{ id: 'px', invoiceId: 'x', checkState: 'off' as const, checkNote: 'The lines are $12.40 short of the subtotal' }],
        holds: [{ invoiceId: 'y', why: 'cannot_open' as const, note: '' }],
        houseNames: new Map([['h1', 'Ridgeway Supply']]),
      })),
    }
    mount(undefined, heldIo)
    const tile = await screen.findByTestId('what-we-buy-not-counted')
    expect(tile.textContent).toMatch(/2/)
    expect(within(tile).getByRole('link', { name: 'Supply houses' }).getAttribute('href')).toBe('/materials?tab=supply-houses')
  })

  it('a row’s name opens Price over time on that row, and the strip comes back', async () => {
    const io: PurchaseLinesIo = { load: vi.fn(async () => data), bookPrices: vi.fn(async () => [{ houseId: 'h1', price: 3.62, checkedOn: '2026-07-14' }]) }
    mount(io)
    const page = await screen.findByTestId('what-we-buy')
    fireEvent.click(within(page).getByRole('button', { name: 'Copper tube, type L, 3/4 in.' }))
    const price = await screen.findByTestId('price-over-time')
    expect(within(price).getByRole('heading', { name: 'Copper tube, type L, 3/4 in.' })).toBeTruthy()
    expect(price.textContent).toMatch(/2 purchases since Sep 18 · every purchase is a point/)
    expect(within(price).getAllByTestId('price-point')).toHaveLength(2)
    expect(io.bookPrices).toHaveBeenCalledWith('p-tube')
    // The last price at the house, its change since the purchase before, and the book beside it.
    const last = within(price).getByTestId('price-last-paid')
    expect(last.textContent).toMatch(/Last paid · Ridgeway Supply.*\$3\.84.*Oct 22 · up 2% since Sep 18/)
    expect((await within(price).findByTestId('price-book')).textContent).toMatch(/\$3\.62.*checked Jul 14.*stale/)
    expect(within(price).getByTestId('price-book-line')).toBeTruthy()
    // A reader handed no filing, an estimator among them, reads the book's card and gets no press.
    expect(within(price).queryByTestId('price-book-use')).toBeNull()
    // The purchases are a table too, newest first, with the bill's job.
    const rows = within(price).getAllByTestId('price-row')
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/Oct 22.*Ridgeway Supply.*80 FT.*\$3\.84.*JP1042 Oak Hollow C/), expect.stringMatching(/Sep 18.*200 FT.*\$3\.78/)])
    // A point says itself on focus.
    fireEvent.focus(within(price).getAllByTestId('price-point')[0]!)
    expect((await within(price).findByTestId('price-tip')).textContent).toMatch(/\$3\.78 · Sep 18 · Ridgeway Supply · 200 FT/)
    fireEvent.click(within(page).getByRole('tab', { name: 'What we buy' }))
    await settle()
    expect(within(page).getAllByTestId('what-we-buy-row')).toHaveLength(2)
  })

  it('the office’s book card offers the last price paid there, and the press files that bill’s line with an Undo', async () => {
    const filing: PriceFiling = { file: vi.fn(async () => FILED), takeBack: vi.fn(async () => ({ ok: true as const, restored: true, why: null })) }
    const { io, price } = await openTube(filing)
    const press = within(price).getByTestId('price-book-use')
    expect(press.textContent).toBe('Use $3.84')
    expect(press.getAttribute('title')).toBe('Set the book’s price at Ridgeway Supply to $3.84, from a bill of Oct 22')
    expect(within(price).getByTestId('price-book').contains(press)).toBe(true)
    fireEvent.click(press)
    await settle()
    // The bill's own line, its price for one, its own pricing unit and the house's own factor: nothing else is sent.
    expect(filing.file).toHaveBeenCalledTimes(1)
    expect(filing.file).toHaveBeenCalledWith({ supplyHouseId: 'h1', partId: 'p-tube', lineId: '1', unitPrice: 3.84, pricingUnit: 'each', unitFactor: 1, cameBy: 'pasted' })
    expect(await screen.findByText('The book now has $3.84 at Ridgeway Supply, from a bill.')).toBeTruthy()
    // The book is read again, so the card shows what it now holds.
    expect(io.bookPrices).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await settle()
    expect(filing.takeBack).toHaveBeenCalledWith('1')
    expect(await screen.findByText('The book’s price is back to what it was.')).toBeTruthy()
    expect(io.bookPrices).toHaveBeenCalledTimes(3)
  })

  it('a move past a quarter asks first, and only a yes sends it again as looked at', async () => {
    const moved = { ok: true as const, filed: false as const, why: 'moved' as const, price: 3.84, onFile: { price: 2.9, effectiveDate: '2026-07-14' } }
    const file = vi.fn().mockResolvedValueOnce(moved).mockResolvedValueOnce(moved).mockResolvedValueOnce(FILED)
    const filing: PriceFiling = { file, takeBack: vi.fn() }
    const { price } = await openTube(filing)
    fireEvent.click(within(price).getByTestId('price-book-use'))
    const ask = await screen.findByText('The book has $2.90 at Ridgeway Supply. The bill says $3.84. A move this big is often a unit, like a stick against a foot. Check the bill before you use it.')
    expect(ask).toBeTruthy()
    // Leave the book: nothing more is sent.
    fireEvent.click(screen.getByRole('button', { name: 'Leave the book' }))
    await settle()
    expect(file).toHaveBeenCalledTimes(1)
    // Again, and this time yes.
    fireEvent.click(within(price).getByTestId('price-book-use'))
    await screen.findByText(/A move this big is often a unit/)
    const yes = screen.getAllByRole('button', { name: 'Use $3.84' }).find((b) => b.getAttribute('data-testid') !== 'price-book-use')!
    fireEvent.click(yes)
    await settle()
    expect(file).toHaveBeenCalledTimes(3)
    expect(file.mock.calls[2]![0]).toMatchObject({ lineId: '1', allowBigMove: true })
    expect(file.mock.calls[0]![0]).not.toHaveProperty('allowBigMove')
    expect(await screen.findByText('The book now has $3.84 at Ridgeway Supply, from a bill.')).toBeTruthy()
  })

  it('a newer price in the book is kept and said, and a refusal shows its reason', async () => {
    const file = vi
      .fn()
      .mockResolvedValueOnce({ ok: true as const, filed: false as const, why: 'newer_on_file' as const, price: 3.84, onFile: { price: 3.9, effectiveDate: '2026-11-01' } })
      .mockResolvedValueOnce({ ok: false as const, notLive: false, error: 'The price could not be filed: That row is already filed.' })
    const { price } = await openTube({ file, takeBack: vi.fn() })
    fireEvent.click(within(price).getByTestId('price-book-use'))
    expect((await within(price).findByTestId('price-book-use-error')).textContent).toBe('The book’s price at Ridgeway Supply is newer than this bill. It is kept.')
    fireEvent.click(within(price).getByTestId('price-book-use'))
    await settle()
    expect(within(price).getByTestId('price-book-use-error').textContent).toBe('The price could not be filed: That row is already filed.')
    expect(within(price).getByTestId('price-book-use-error').getAttribute('role')).toBe('alert')
  })

  it('a book checked on or after the last bill offers nothing', async () => {
    const { price } = await openTube({ file: vi.fn(), takeBack: vi.fn() }, [{ houseId: 'h1', price: 3.84, checkedOn: '2026-10-22' }])
    expect(within(price).queryByTestId('price-book-use')).toBeNull()
  })

  it('Price over time with no row picked offers the most spent, and a search narrows them', async () => {
    mount()
    const page = await screen.findByTestId('what-we-buy')
    fireEvent.click(within(page).getByRole('tab', { name: 'Price over time' }))
    const price = await screen.findByTestId('price-over-time')
    const picker = within(price).getByTestId('price-picker')
    expect(within(picker).getAllByRole('button').map((b) => b.textContent)).toEqual(['PVC SCH40 PIPE 2X20 PE · Pecan Supply Co 0417-2210', 'Copper tube, type L, 3/4 in.'])
    fireEvent.change(within(picker).getByLabelText('Find a part or a code'), { target: { value: '0417' } })
    await settle()
    expect(within(picker).getAllByRole('button')).toHaveLength(1)
    fireEvent.change(within(picker).getByLabelText('Find a part or a code'), { target: { value: 'zzz' } })
    await settle()
    expect(picker.textContent).toMatch(/No parts or codes match ‘zzz’\./)
    fireEvent.click(within(picker).getByRole('button', { name: 'Clear the search' }))
    await settle()
    expect(within(picker).getAllByRole('button')).toHaveLength(2)
  })

  it('What to stock ranks by trips, says where and how it reads, and a name opens its prices', async () => {
    // Wax rings on four separate days, two or three at a time, on small bills; the tube twice, so it is not listed.
    const wax = (id: string, day: string, qty: number) => line({ id, invoiceId: `w-${id}`, houseCode: 'RS-90021', description: 'WAX RING W/HORN', quantity: qty, unitPrice: 3.1, extendedCents: Math.round(qty * 310), datedOn: day })
    const stock: PurchaseData = { ...data, lines: [...data.lines, wax('w1', '2026-11-03', 2), wax('w2', '2026-10-27', 3), wax('w3', '2026-10-05', 2), wax('w4', '2026-09-30', 2)], shares: [...data.shares, { invoiceId: 'w-w1', jobId: 'j1', pct: 100 }] }
    mount({ load: vi.fn(async () => stock), bookPrices: vi.fn(async () => []) })
    const page = await screen.findByTestId('what-we-buy')
    fireEvent.click(within(page).getByRole('tab', { name: 'What to stock' }))
    const view = await screen.findByTestId('what-to-stock')
    const rows = within(view).getAllByTestId('what-to-stock-row')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.textContent).toMatch(/WAX RING W\/HORN.*no part yet · Ridgeway Supply RS-90021/)
    expect(rows[0]!.textContent).toMatch(/4.*2 to 3 EA.*1.*\$28.*the counter, Ridgeway Supply.*a trip every 23 days for a \$3\.10 part/)
    expect(within(view).getByTestId('what-to-stock-limit-purchases').textContent).toMatch(/cannot answer how many the jobs used/)
    expect(within(view).getByTestId('what-to-stock-limit-big-box').textContent).toMatch(/Big-box card purchases are not here/)
    // A shorter window with nothing in it offers the longest one.
    fireEvent.change(within(view).getByLabelText('Window'), { target: { value: '30' } })
    await settle()
    expect(view.textContent).toMatch(/Nothing was bought on 3 separate days in the last 30 days\./)
    fireEvent.click(within(view).getByRole('button', { name: 'Look at 180 days' }))
    await settle()
    fireEvent.click(within(view).getByRole('button', { name: 'WAX RING W/HORN' }))
    expect(within(await screen.findByTestId('price-over-time')).getByRole('heading', { name: 'WAX RING W/HORN' })).toBeTruthy()
  })

  it('a reader of no bill’s job, an estimator, gets no Job filter, no line about a split and no Jobs column', async () => {
    // What an estimator's read answers (punch list #298, call 7): the lines, and no bill's job or job name.
    const wax = (id: string, day: string, qty: number) => line({ id, invoiceId: `w-${id}`, houseCode: 'RS-90021', description: 'WAX RING W/HORN', quantity: qty, unitPrice: 3.1, extendedCents: Math.round(qty * 310), datedOn: day })
    const theirs: PurchaseData = { ...data, lines: [...data.lines, wax('w1', '2026-11-03', 2), wax('w2', '2026-10-27', 3), wax('w3', '2026-10-05', 2), wax('w4', '2026-09-30', 2)], shares: [], jobNames: new Map() }
    mount({ load: vi.fn(async () => theirs), bookPrices: vi.fn(async () => []) })
    const page = await screen.findByTestId('what-we-buy')
    expect(within(page).getByLabelText('House')).toBeTruthy()
    expect(within(page).queryByLabelText('Job')).toBeNull()
    expect(page.textContent).toMatch(/Counts bills and credits whose lines add up/)
    expect(page.textContent).not.toMatch(/split across jobs/)
    expect(within(page).queryByTestId('what-we-buy-not-counted')).toBeNull()
    fireEvent.click(within(page).getByRole('tab', { name: 'What to stock' }))
    const view = await screen.findByTestId('what-to-stock')
    expect(within(view).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Part', 'Trips', 'At a time', 'Spent', 'Where', 'Read as'])
    expect(within(view).getAllByTestId('what-to-stock-row')[0]!.textContent).toMatch(/4.*2 to 3 EA.*\$28.*the counter, Ridgeway Supply/)
  })

  it('a reader of the bills’ jobs keeps the Job filter and the line about a split', async () => {
    mount()
    const page = await screen.findByTestId('what-we-buy')
    expect(within(page).getByLabelText('Job')).toBeTruthy()
    expect(page.textContent).toMatch(/A bill split across jobs by percent/)
  })

  it('no line on file points at Supply houses, and a failed read says its reason', async () => {
    const none = mount({ load: vi.fn(async () => ({ ...data, lines: [] })), bookPrices: vi.fn(async () => []) })
    expect((await screen.findByTestId('what-we-buy')).textContent).toMatch(/No bill lines yet\./)
    none.unmount()
    mount({ load: vi.fn(async () => Promise.reject(new Error('permission denied for view supply_purchase_lines'))), bookPrices: vi.fn(async () => []) })
    expect(await screen.findByText(/permission denied for view supply_purchase_lines/)).toBeTruthy()
  })
})
