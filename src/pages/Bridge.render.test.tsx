// @vitest-environment jsdom
/**
 * Render smoke for The Bridge, the page itself (punch list #463, before its reads move into one hook). Every read
 * is the page's real loader over an empty company (`makeSupabaseStub`), so this pins the wiring and not a number:
 * who opens the page, what it reads on opening, that a desk's own read waits for its desk, and what the page draws
 * with nothing in the books. It must pass with no edit before and after the move.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { installDomShims, renderWithProviders } from '../test/renderSmokeMocks'

const { auth, calls, desk, bank } = vi.hoisted(() => ({ auth: { role: 'dev' as string }, calls: { from: [] as string[], rpc: [] as string[] }, desk: { sales: 0 }, bank: { down: false } }))

vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../test/renderSmokeMocks')
  const useAuth = () => makeUseAuthValue({ role: auth.role })
  return { useAuth, useOptionalAuth: useAuth }
})
vi.mock('../lib/jobs/zzTestJobSwitch', () => ({ useZzTestJobsHidden: () => false }))
vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub: make } = await import('../test/renderSmokeMocks')
  const stub = make()
  return {
    supabase: {
      ...stub,
      from: (table: string) => {
        calls.from.push(table)
        return stub.from()
      },
      rpc: (name: string) => {
        calls.rpc.push(name)
        return stub.rpc()
      },
    },
  }
})

// The Sales desk's own read, the real one, counted: it must wait for its desk.
vi.mock('../lib/bridge/sales/loadSalesDesk', async (original) => {
  const real = await original<typeof import('../lib/bridge/sales/loadSalesDesk')>()
  return {
    ...real,
    loadSalesDeskReads: (...args: Parameters<typeof real.loadSalesDeskReads>) => {
      desk.sales += 1
      return real.loadSalesDeskReads(...args)
    },
  }
})

// The bank's balance, the real read, with one switch: a bank that cannot be read leaves the typed cash field on the page.
vi.mock('../lib/bridge/cashAccountsIo', async (original) => {
  const real = await original<typeof import('../lib/bridge/cashAccountsIo')>()
  return {
    ...real,
    loadBankRead: (...args: Parameters<typeof real.loadBankRead>) => (bank.down ? Promise.reject(new Error('the bank is down')) : real.loadBankRead(...args)),
  }
})

installDomShims()

// The page is loaded once, here, so no case pays for it. Each case has room for a busy machine.
const { default: Bridge } = await import('./Bridge')
vi.setConfig({ testTimeout: 20_000 })

function open(route = '/bridge') {
  return renderWithProviders(<Bridge />, { route })
}

/** The page has stopped reading: no new read for a third of a second. */
async function quiet() {
  let seen = -1
  await waitFor(
    async () => {
      const now = calls.from.length + calls.rpc.length
      const still = now === seen
      seen = now
      if (!still) {
        await new Promise((r) => setTimeout(r, 330))
        throw new Error('still reading')
      }
    },
    { timeout: 8000, interval: 20 },
  )
}

/** The row of tabs keeps its one read (our place on The Scoreboard) for the session, so it is not the page's own. */
const distinct = (names: string[]) => [...new Set(names)].filter((name) => name !== 'scoreboard_months').sort()

/** What the page reads on opening with every desk closed, by table and by function. A move of the reads changes neither list. */
const TABLES_ON_OPENING = ['app_settings', 'bid_versions', 'bids', 'clock_sessions', 'customers', 'developments', 'estimates', 'job_activity_events', 'job_pct_events', 'jobs_ledger', 'jobs_ledger_invoices', 'jobs_ledger_payments', 'mercury_transactions', 'pay_stubs', 'people', 'people_labor_jobs', 'people_pay_config', 'reports', 'supply_house_invoices', 'supply_house_payment_lines', 'users']
const FUNCTIONS_ON_OPENING = ['count_unattributed_noncard_mercury_transactions', 'count_unlinked_mercury_transactions_for_tally', 'get_billed_customer_pay_speeds', 'list_job_promised_pay_dates', 'list_payment_chase_touches']

beforeEach(() => {
  auth.role = 'dev'
  calls.from.length = 0
  calls.rpc.length = 0
  desk.sales = 0
  bank.down = false
  window.localStorage.clear()
})
afterEach(() => cleanup())

describe('The Bridge, the page', () => {
  it('opens for a dev over an empty company: the row of tabs, the day, the week and the five steps', async () => {
    open()
    await quiet()
    expect(screen.getByTestId('bridge-sister-tab-bridge').textContent).toContain('The Bridge')
    expect(screen.getByTestId('bridge-date').textContent).toContain('8 weeks since')
    expect(screen.getByTestId('bridge-week')).toBeTruthy()
    for (const step of ['market', 'sales', 'build', 'bill', 'collect']) expect(screen.getByTestId(`bridge-strip-${step}`)).toBeTruthy()
    for (const door of ['flow', 'money', 'people']) expect(screen.getByTestId(`bridge-door-${door}`)).toBeTruthy()
    expect(screen.getByTestId('bridge-left-out-words').textContent).toContain('Nothing is left out.')
  })

  it('opens the sector controls from the accrual tile for the owner', async () => {
    auth.role = 'master_technician'
    open()
    await quiet()
    fireEvent.click(screen.getByTestId('bridge-week-tile-accrual'))
    fireEvent.click(await screen.findByTestId('bridge-sector-supply'))
    expect(screen.getByText('All balances are clear.')).toBeTruthy()
    expect(screen.getByTestId('bridge-sector-payroll').textContent).not.toContain('NaN')
    expect(screen.getByTestId('bridge-sector-subs')).toBeTruthy()
  })

  it('reads the same tables and functions on opening, and no desk’s own read', async () => {
    open()
    await quiet()
    expect(distinct(calls.from)).toEqual(TABLES_ON_OPENING)
    expect(distinct(calls.rpc)).toEqual(FUNCTIONS_ON_OPENING)
    expect(desk.sales).toBe(0)
  })

  it('reads the Sales desk once when its address opens it, and not before', async () => {
    open('/bridge?desk=sales')
    await waitFor(() => expect(desk.sales).toBe(1))
    await quiet()
    expect(desk.sales).toBe(1)
    expect(screen.getByTestId('bridge-sales-desk')).toBeTruthy()
  })

  it('keeps a floor typed and not yet set when cash on hand is set', async () => {
    bank.down = true
    open('/bridge?door=money')
    await quiet()
    const floor = (await screen.findByLabelText('Floor')) as HTMLInputElement
    const cash = screen.getByLabelText('Cash on hand today') as HTMLInputElement
    fireEvent.change(floor, { target: { value: '7250' } })
    fireEvent.change(cash, { target: { value: '164000' } })
    const before = calls.from.length
    fireEvent.click(screen.getByRole('button', { name: 'Save cash' }))
    await waitFor(() => expect(calls.from.length).toBeGreaterThan(before))
    await quiet()
    expect((screen.getByLabelText('Floor') as HTMLInputElement).value).toBe('7,250')
    expect((screen.getByLabelText('Cash on hand today') as HTMLInputElement).value).toBe('164,000')
  })

  it('does not save a negative or cleared floor as a positive amount or zero', async () => {
    bank.down = true
    open('/bridge?door=money')
    await quiet()
    const floor = await screen.findByLabelText('Floor')
    const save = screen.getByRole('button', { name: 'Save floor' })
    const before = calls.from.length
    for (const value of ['-1,234.56', '']) {
      fireEvent.change(floor, { target: { value } })
      fireEvent.blur(floor)
      fireEvent.click(save)
      await quiet()
      expect(calls.from.length).toBe(before)
    }
  })

  it.each(['assistant', 'controller', 'subcontractor', 'helpers', 'estimator', 'primary', 'superintendent'])('sends %s to the Dashboard and reads nothing', async (role) => {
    auth.role = role
    open()
    await new Promise((r) => setTimeout(r, 400))
    expect(screen.queryByTestId('bridge-sister-tabs')).toBeNull()
    expect(calls.from).toEqual([])
    expect(calls.rpc).toEqual([])
    expect(desk.sales).toBe(0)
  })
})

/**
 * The smoke suite opens the Bridge on the live site at a phone's width and waits for the page's own words, but it runs
 * after a deploy and never gates a PR. A phone's tab dropped *The* (v2.9256) and its line kept waiting for *The Bridge*,
 * so every run was red from 2026-12-03 until the line was mended. This test gates: change what the page draws there and it
 * names the line to change.
 */
describe('e2e/viewport-smoke.spec.ts waits for what the Bridge draws on a phone', () => {
  const spec = readFileSync(resolve(__dirname, '../../e2e/viewport-smoke.spec.ts'), 'utf8')
  const line = spec.match(/\{ path: '\/bridge', within: '([^']+)', marker: \/(.+?)\/,/)
  const realMatchMedia = window.matchMedia

  afterEach(() => {
    window.matchMedia = realMatchMedia
  })

  it('finds the line’s words in the place it looks, once the page has read its books', async () => {
    expect(line, 'the spec’s /bridge line was not read').not.toBeNull()
    const [, within = '', marker = ''] = line ?? []
    window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: /max-width: (640|768)px/.test(query) })) as typeof window.matchMedia
    open()
    // First paint is a phone's, and the books have not landed: the line must not be met yet.
    expect(screen.getByTestId('bridge-sister-tab-bridge').textContent).toBe('Bridge')
    expect(document.querySelector(within)).toBeNull()
    await quiet()
    expect(document.querySelector(within)?.textContent ?? '').toMatch(new RegExp(marker))
  })
})
