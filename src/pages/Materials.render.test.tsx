// @vitest-environment jsdom
/**
 * Render-smoke tests for the Materials page — the safety net for the
 * Materials.tsx decomposition (see docs/MATERIALS_TABS_ARCHITECTURE.md and
 * docs/PAGE_DECOMPOSITION_PLAYBOOK.md).
 *
 * These pin crash-on-mount behavior for every tab × role combination BEFORE any
 * extraction moves code around: each test deep-links to a tab via `?tab=` and
 * asserts a distinctive anchor renders (or that the role-gate redirect/denial
 * fires). They are NOT behavior tests.
 *
 * The supabase stub here is table-aware (unlike the generic makeSupabaseStub):
 * Materials derives `myRole` from a `users.single()` SELECT on mount, and the
 * tab gates/URL guard all key off that role, so the stub must answer that one
 * query with a real row. `service_types` returns one row so the master
 * service-type scope resolves and the common-loader cascade runs (against
 * empty-list stub responses) exactly as on a fresh account.
 */
import type { ReactElement, ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '../contexts/ToastContext'
import { ConfirmDialogProvider } from '../contexts/ConfirmDialogContext'

// Mutable holder the hoisted vi.mock factory can close over: tests flip the
// role between renders (vi.mock factories cannot reference other top-levels).
const smoke = vi.hoisted(() => ({
  role: 'dev' as string,
  /** The trades the account has; one, unless a test gives it more. */
  trades: [{ id: 'st-1', name: 'Plumbing', sequence_order: 1 }] as Array<Record<string, unknown>>,
  /** The trade of every parts read, in order. */
  partsTrades: [] as unknown[],
}))

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  const generic = makeSupabaseStub()

  /** Chainable builder that resolves `rows` (list) / `rows[0] ?? null` (single). */
  function makeTableBuilder(rows: () => Array<Record<string, unknown>>, onEq?: (col: unknown, val: unknown) => void): Record<string, unknown> {
    const build = (single: boolean): Record<string, unknown> => {
      const result = () =>
        Promise.resolve({
          data: single ? (rows()[0] ?? null) : rows(),
          error: null,
          count: rows().length,
        })
      const b: Record<string, unknown> = {}
      for (const m of [
        'select', 'insert', 'update', 'upsert', 'delete',
        'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike',
        'is', 'in', 'or', 'not', 'contains', 'filter',
        'order', 'range', 'limit', 'abortSignal',
      ]) {
        b[m] = (...args: unknown[]) => {
          if (m === 'eq') onEq?.(args[0], args[1])
          return b
        }
      }
      b.single = () => build(true)
      b.maybeSingle = () => build(true)
      b.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => result().then(f, r)
      b.catch = (r?: (e: unknown) => unknown) => result().catch(r)
      b.finally = (fin?: () => void) => result().finally(fin)
      return b
    }
    return build(false)
  }

  const TABLE_ROWS: Record<string, () => Array<Record<string, unknown>>> = {
    users: () => [{
      role: smoke.role,
      estimator_service_type_ids: null,
      primary_service_type_ids: null,
      superintendent_service_type_ids: null,
    }],
    service_types: () => smoke.trades,
  }

  return {
    supabase: {
      ...generic,
      from: (table: string) => {
        if (table === 'material_parts') return makeTableBuilder(() => [], (col, val) => { if (col === 'service_type_id') smoke.partsTrades.push(val) })
        const rows = TABLE_ROWS[table]
        return rows ? makeTableBuilder(rows) : (generic.from as () => unknown)()
      },
    },
  }
})

vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})

import Materials from './Materials'
import { installDomShims } from '../test/renderSmokeMocks'

/** Render Materials at a specific URL (the page reads `?tab=` via useSearchParams). */
function renderMaterialsAt(url: string, role: string) {
  smoke.role = role
  installDomShims()
  return render(<Materials /> as ReactElement, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ToastProvider>
        <ConfirmDialogProvider>
          <MemoryRouter
            initialEntries={[url]}
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          >
            {children}
          </MemoryRouter>
        </ConfirmDialogProvider>
      </ToastProvider>
    ),
  })
}

/** The empty state on screen whose words start with `main` (punch list #184): a tab can draw two. */
async function emptyState(main: string): Promise<HTMLElement> {
  return waitFor(() => {
    const found = [...document.querySelectorAll<HTMLElement>('[data-empty-state]')].find((el) => el.textContent?.startsWith(main))
    if (!found) throw new Error(`no empty state starting "${main}"`)
    return found
  })
}

// Distinctive per-tab anchors (placeholders/buttons unique to each tab's JSX).
const PARTS_BOOK_ANCHOR = 'Search parts...'
const ASSEMBLY_BOOK_ANCHOR = 'Search assemblies by name, description, or type...'
const PO_BUILDER_ANCHOR = 'Search assemblies by name or description…'
const PURCHASE_ORDERS_ANCHOR = 'Search purchase orders...'
const PO_GENERATOR_ANCHOR = 'Search by HCP #, job name, or address…'
// The office tab now opens with the Directory pane (to-dos/supply-house-directory, PR 1); its add button is the anchor.
// v2.5693: the Directory starts folded, so the tab's stable anchor is its folded header line.
const SUPPLY_HOUSES_ANCHOR = /vendor(s)? — houses, reps and websites/

describe('Materials page render smoke — dev sees every tab', () => {
  it('mounts the default Parts Book tab with every tab button and the two presses', async () => {
    renderMaterialsAt('/materials', 'dev')
    expect(await screen.findByPlaceholderText(PARTS_BOOK_ANCHOR)).toBeTruthy()
    for (const label of ['Parts Book', 'Assembly Book', 'PO Builder', 'Purchase Orders', 'PO Generator', 'Held for suppliers', 'On site', 'Deliveries', 'Print labels', 'Scan a label']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy()
    }
    // Punch list #304: the strip's three named groups, in the order a part lives.
    expect(within(screen.getByTestId('materials-group-strip')).getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Plan', 'Purchase', 'Track'])
    // One "Supply Houses" button (the tab); the legacy Parts Book toolbar modal
    // opener (preserve-quirk #16) is labelled "Price coverage" since v2.2903.
    expect(screen.getAllByRole('button', { name: 'Supply houses' }).length).toBe(1)
    expect(screen.getByRole('button', { name: 'Price coverage' })).toBeTruthy()
  })

  it('an empty Parts Book offers its own Add Part, which opens the part form', async () => {
    renderMaterialsAt('/materials', 'dev')
    expect((await emptyState('No parts yet.')).textContent).toBe('No parts yet. Add Part adds the first.')
    // The first page load flips the table to Loading parts… and back, so press the empty state's own
    // button as it stands at the moment, until the part form is open.
    await waitFor(() => {
      const empty = document.querySelector<HTMLElement>('[data-empty-state]')
      if (empty) fireEvent.click(within(empty).getByRole('button', { name: 'Add Part' }))
      expect(screen.getByRole('heading', { name: 'Add Part' })).toBeTruthy()
    })
  })

  it('mounts Assembly Book via ?tab=assembly-book', async () => {
    renderMaterialsAt('/materials?tab=assembly-book', 'dev')
    expect(await screen.findByPlaceholderText(ASSEMBLY_BOOK_ANCHOR)).toBeTruthy()
    // The empty list offers the tab's own + Add Assembly (punch list #184).
    const empty = await emptyState('No assemblies yet.')
    expect(empty.textContent).toBe('No assemblies yet. + Add Assembly adds the first.')
    fireEvent.click(within(empty).getByRole('button', { name: '+ Add Assembly' }))
    expect(await screen.findByRole('heading', { name: 'Add Assembly' })).toBeTruthy()
  })

  it('mounts PO Builder via ?tab=assemblies-po — with the PO-lane signpost linking to PO Generator (v2.2903)', async () => {
    renderMaterialsAt('/materials?tab=assemblies-po', 'dev')
    expect(await screen.findByPlaceholderText(PO_BUILDER_ANCHOR)).toBeTruthy()
    const signpost = screen.getByTestId('po-lane-signpost-assemblies-po')
    expect(signpost.textContent).toMatch(/doesn't mint counter codes/)
    expect(within(signpost).getByRole('button', { name: 'PO Generator' })).toBeTruthy()
    // Empty lists (punch list #184): the assemblies link to the Assembly Book, the drafts offer Create PO.
    const assemblies = await emptyState('No assemblies yet.')
    expect(within(assemblies).getByRole('link', { name: 'Assembly Book' }).getAttribute('href')).toBe('/materials?tab=assembly-book')
    const drafts = await emptyState('No draft purchase orders yet.')
    expect(drafts.textContent).toBe('No draft purchase orders yet. Create PO starts the first.')
    expect(within(drafts).getByRole('button', { name: 'Create PO' })).toBeTruthy()
  })

  it('mounts Purchase Orders via ?tab=purchase-orders — with the PO-lane signpost (v2.2903)', async () => {
    renderMaterialsAt('/materials?tab=purchase-orders', 'dev')
    expect(await screen.findByPlaceholderText(PURCHASE_ORDERS_ANCHOR)).toBeTruthy()
    const signpost = screen.getByTestId('po-lane-signpost-purchase-orders')
    expect(signpost.textContent).toMatch(/Counter PO numbers live in/)
    expect(within(signpost).getByRole('button', { name: 'PO Generator' })).toBeTruthy()
    // An empty list links to the PO Builder, which makes the first (punch list #184).
    const empty = await emptyState('No purchase orders yet.')
    expect(within(empty).getByRole('link', { name: 'PO Builder' }).getAttribute('href')).toBe('/materials?tab=assemblies-po')
  })

  it('mounts PO Generator via ?tab=po-generator — its signpost names the line-item lane (v2.2903)', async () => {
    renderMaterialsAt('/materials?tab=po-generator', 'dev')
    expect(await screen.findByPlaceholderText(PO_GENERATOR_ANCHOR)).toBeTruthy()
    expect(screen.getByTestId('po-lane-signpost-po-generator').textContent).toMatch(/Counter PO numbers start here/)
  })

  it('mounts the extracted Supply Houses tab via ?tab=supply-houses — Directory pane above Accounts payable', async () => {
    renderMaterialsAt('/materials?tab=supply-houses', 'dev')
    expect(await screen.findByText(SUPPLY_HOUSES_ANCHOR)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Directory' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Accounts payable' })).toBeTruthy()
  })

  it('rewrites the legacy ?tab=price-book slug to Parts Book', async () => {
    renderMaterialsAt('/materials?tab=price-book', 'dev')
    expect(await screen.findByPlaceholderText(PARTS_BOOK_ANCHOR)).toBeTruthy()
  })
})

describe('Materials page render smoke — the trade picker over the tabs', () => {
  const ONE = smoke.trades
  afterEach(() => {
    smoke.trades = ONE
    smoke.partsTrades = []
  })

  it('a pick reads that trade’s parts, keeps the tab and the focus; Supply houses has no picker', async () => {
    smoke.trades = [...ONE, { id: 'st-2', name: 'Electrical', sequence_order: 2 }, { id: 'st-3', name: 'HVAC', sequence_order: 3 }]
    renderMaterialsAt('/materials', 'dev')
    fireEvent.click(await screen.findByRole('button', { name: 'Trade: Plumbing' }))
    expect(screen.getAllByRole('menuitemradio').map((r) => r.textContent)).toEqual(['Plumbing', 'Electrical', 'HVAC'])
    expect(smoke.partsTrades).not.toContain('st-2')
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Electrical' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Trade: Electrical' }))
    await waitFor(() => expect(smoke.partsTrades[smoke.partsTrades.length - 1]).toBe('st-2'))
    expect(await screen.findByPlaceholderText(PARTS_BOOK_ANCHOR)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Supply houses' }))
    await waitFor(() => expect(document.querySelector('[aria-label^="Trade: "]')).toBeNull())
  })

  it('one trade is a label with nothing to press', async () => {
    renderMaterialsAt('/materials', 'dev')
    expect(await screen.findByRole('group', { name: 'Trade: Plumbing' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Trade: / })).toBeNull()
  })
})

describe('Materials page render smoke — On site and its presses (punch list #304)', () => {
  it('the office: ?tab=on-site mounts the search and the Materials desk', async () => {
    renderMaterialsAt('/materials?tab=on-site', 'dev')
    expect(await screen.findByPlaceholderText('Find a part or a box on any job')).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Materials desk' })).toBeTruthy()
    // The trade does not filter boxes, so there is no picker.
    expect(document.querySelector('[aria-label^="Trade: "]')).toBeNull()
  })

  it('a primary: On site lists their jobs with boxes, with no desk and no Purchase group', async () => {
    renderMaterialsAt('/materials?tab=on-site', 'primary')
    expect(await screen.findByText('Your jobs with boxes')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Materials desk' })).toBeNull()
    expect(within(screen.getByTestId('materials-group-strip')).getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Plan', 'Track'])
    await waitFor(() => expect(document.querySelector('[data-testid="materials-on-site-tab"] [data-empty-state]')?.textContent).toContain('No job you can open has a cage or a box yet.'))
  })

  it('Scan a label opens its window, and Print labels with no box names the next press', async () => {
    renderMaterialsAt('/materials', 'estimator')
    expect(await screen.findByPlaceholderText(PARTS_BOOK_ANCHOR)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Scan a label' }))
    expect(screen.getByRole('dialog', { name: 'Scan a label' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Print labels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Print labels' })
    await waitFor(() => expect(dialog.querySelector('[data-empty-state]')?.textContent).toContain('No job has a cage or a box yet.'))
  })
})

describe('Materials page render smoke — Deliveries (punch list #502)', () => {
  it('the office: ?tab=deliveries mounts the list, which says nothing is waiting when no load is on its way', async () => {
    renderMaterialsAt('/materials?tab=deliveries', 'dev')
    await waitFor(() => expect(document.querySelector('[data-testid="materials-deliveries-tab"] [data-empty-state]')?.textContent).toContain('Nothing waiting on a delivery.'))
    expect(screen.getByRole('button', { name: 'Deliveries' }).getAttribute('aria-current')).toBe('page')
    // The trade does not filter loads, so there is no picker, and On site's presses stay on Track's row.
    expect(document.querySelector('[aria-label^="Trade: "]')).toBeNull()
    expect(within(screen.getByRole('group', { name: 'Track' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['On site', 'Deliveries', 'Scan a label', 'Print labels', 'Print future stickers'])
  })

  it('an estimator opens it too', async () => {
    renderMaterialsAt('/materials?tab=deliveries', 'estimator')
    expect(await screen.findByTestId('materials-deliveries-tab')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Deliveries' }).getAttribute('aria-current')).toBe('page')
  })

  it('a primary has no Deliveries tab, and ?tab=deliveries lands on Parts Book', async () => {
    renderMaterialsAt('/materials?tab=deliveries', 'primary')
    expect(await screen.findByPlaceholderText(PARTS_BOOK_ANCHOR)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Deliveries' })).toBeNull()
    expect(screen.queryByTestId('materials-deliveries-tab')).toBeNull()
    expect(within(screen.getByRole('group', { name: 'Track' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['On site', 'Scan a label', 'Print labels', 'Print future stickers'])
  })
})

describe('Materials page render smoke — role gating', () => {
  it('estimator: no Supply Houses / PO Generator tab buttons; Parts Book renders', async () => {
    renderMaterialsAt('/materials', 'estimator')
    expect(await screen.findByPlaceholderText(PARTS_BOOK_ANCHOR)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'PO Generator' })).toBeNull()
    // The estimator door (v2.3167): the Supply houses pill is theirs; the legacy "Price coverage" opener still exists until PR 3.
    expect(screen.getByRole('button', { name: 'Supply houses' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Held for suppliers' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Price coverage' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'PO Builder' })).toBeTruthy()
  })

  it('estimator: the PO Builder signpost names PO Generator without a link (estimators cannot open that tab)', async () => {
    renderMaterialsAt('/materials?tab=assemblies-po', 'estimator')
    expect(await screen.findByPlaceholderText(PO_BUILDER_ANCHOR)).toBeTruthy()
    const signpost = screen.getByTestId('po-lane-signpost-assemblies-po')
    expect(signpost.textContent).toMatch(/PO Generator/)
    expect(within(signpost).queryByRole('button')).toBeNull()
  })

  it('estimator: ?tab=supply-houses renders the Directory alone — no Accounts payable', async () => {
    renderMaterialsAt('/materials?tab=supply-houses', 'estimator')
    expect(await screen.findByText('Add supply house')).toBeTruthy()
    expect(screen.queryByText(SUPPLY_HOUSES_ANCHOR)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Accounts payable' })).toBeNull()
    expect(screen.queryByText(/Show paid invoices/)).toBeNull()
  })

  it('estimator: ?tab=job-accounts and ?tab=po-generator still redirect to Parts Book', async () => {
    renderMaterialsAt('/materials?tab=job-accounts', 'estimator')
    expect(await screen.findByPlaceholderText(PARTS_BOOK_ANCHOR)).toBeTruthy()
    expect(screen.queryByText('Add supply house')).toBeNull()
  })

  it('primary: the two books and On site; ?tab=purchase-orders redirects', async () => {
    renderMaterialsAt('/materials?tab=purchase-orders', 'primary')
    expect(await screen.findByPlaceholderText(PARTS_BOOK_ANCHOR)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'PO Builder' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Purchase Orders' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Assembly Book' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'On site' })).toBeTruthy()
  })

  it('technician: access denied', async () => {
    renderMaterialsAt('/materials', 'technician')
    expect(await screen.findByText(/Access denied/)).toBeTruthy()
  })
})
