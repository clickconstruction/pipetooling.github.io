// @vitest-environment jsdom
/**
 * The doors into Submission & Followup that never pass through the URL router: the Bid
 * Board's Last contact cell and the By builder lens's "View submissions" glass. Both set the
 * tab by state, so the router's role gate (`resolveBidsTabRoute`) never sees them — the page
 * hands each door to its child only when `bidsTabOpenFor('submission-followup', role)` says
 * the tab stands. What a role may open is `lib/bids/bidsTabAccess` (its matrix test pins the
 * rule); this pins that the two doors follow it.
 *
 * The supabase stub is table-aware, like the Materials page smoke: the page reads its role
 * from a `users.single()` SELECT on mount, and one bid under one builder gives both children
 * a row to draw.
 */
import type { ReactElement, ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '../contexts/ToastContext'
import { ConfirmDialogProvider } from '../contexts/ConfirmDialogContext'
import { ThemeProvider } from '../contexts/ThemeContext'

const smoke = vi.hoisted(() => ({ role: 'dev' as string, unsent: false, robot: false, history: false }))

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub, SMOKE_AUTH_USER_ID } = await import('../test/renderSmokeMocks')
  const generic = makeSupabaseStub()

  /** Chainable builder that resolves `rows` (list) / `rows[0] ?? null` (single). */
  function makeTableBuilder(rows: () => Array<Record<string, unknown>>): Record<string, unknown> {
    const build = (single: boolean): Record<string, unknown> => {
      const result = () => Promise.resolve({ data: single ? (rows()[0] ?? null) : rows(), error: null, count: rows().length })
      const b: Record<string, unknown> = {}
      for (const m of [
        'select', 'insert', 'update', 'upsert', 'delete',
        'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike',
        'is', 'in', 'or', 'not', 'contains', 'filter',
        'order', 'range', 'limit', 'abortSignal',
      ]) {
        b[m] = () => b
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

  const builder = { id: 'gc-kestrin', name: 'Kestrin Contracting', master_user_id: SMOKE_AUTH_USER_ID, contact_info: null, address: null }

  const TABLE_ROWS: Record<string, () => Array<Record<string, unknown>>> = {
    users: () => [{
      role: smoke.role,
      estimator_service_type_ids: null,
      primary_service_type_ids: null,
      superintendent_service_type_ids: null,
    }],
    service_types: () => [{ id: 'st-1', name: 'Plumbing', sequence_order: 1 }],
    customers: () => [builder],
    bids: () => [{
      id: 'bid-1',
      bid_number: '482',
      project_name: 'Jarvis Burgers',
      bid_value: 100000,
      outcome: null,
      bid_due_date: '2026-08-01',
      bid_date_sent: smoke.unsent ? null : '2026-08-01',
      last_contact: '2026-08-10T15:00:00Z',
      customer_id: builder.id,
      gc_builder_id: null,
      service_type_id: 'st-1',
      estimator_id: SMOKE_AUTH_USER_ID,
      account_manager_id: null,
      created_by: SMOKE_AUTH_USER_ID,
      adopted_into_bid_id: null,
      customers: builder,
      bids_gc_builders: null,
      estimator: null,
      account_manager: null,
      service_type: { id: 'st-1', name: 'Plumbing', color: null },
    }].flatMap((bid) => smoke.history ? [
      bid,
      { ...bid, id: 'bid-2', bid_number: '483', project_name: 'Jarvis Cafe', bid_date_sent: '2026-08-12', outcome: 'won' },
      { ...bid, id: 'bid-3', bid_number: '484', project_name: 'Jarvis Deli', bid_date_sent: '2026-08-05', outcome: 'lost' },
      { ...bid, id: 'bid-4', bid_number: '485', project_name: 'Jarvis Store', bid_date_sent: null },
      { ...bid, id: 'bid-5', bid_number: '486', project_name: 'Jarvis Shop', bid_date_sent: null, outcome: 'won' },
      { ...bid, id: 'bid-6', bid_number: '487', project_name: 'Jarvis Mall', bid_date_sent: '2026-07-21', outcome: 'started_or_complete' },
    ] : [bid]),
  }

  return {
    supabase: {
      ...generic,
      from: (table: string) => {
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

// Seed the five visible segments while the page owns the bid and opens the real status sheet.
vi.mock('../hooks/useBidRobotLayer', async (importOriginal) => {
  const real = await importOriginal<typeof import('../hooks/useBidRobotLayer')>()
  return {
    ...real,
    useBidRobotLayer: (...args: Parameters<typeof real.useBidRobotLayer>) => {
      const layer = real.useBidRobotLayer(...args)
      return smoke.robot ? {
        ...layer,
        robotLineFor: () => ({
          head: 'Working.', line: 'Reading the plans.', group: 'working', tone: 'blue',
          bar: ['now', 'todo', 'todo', 'todo', 'todo'], press: null,
        }),
      } : layer
    },
  }
})

import Bids from './Bids'
import { installDomShims, settle, SMOKE_AUTH_USER_ID } from '../test/renderSmokeMocks'
import { bidsTabOpenFor } from '../lib/bids/bidsTabAccess'
import { followupLensCaption } from '../lib/bids/bidsLenses'

/** jsdom has no `CSS.escape`; the tab strips use it to find the open tab's button. */
function installCssEscapeShim() {
  const g = globalThis as { CSS?: { escape?: (value: string) => string } }
  if (!g.CSS) g.CSS = {}
  if (!g.CSS.escape) g.CSS.escape = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`)
}

function renderBidsAt(url: string, role: string) {
  smoke.role = role
  installDomShims()
  installCssEscapeShim()
  return render((<Bids />) as ReactElement, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ThemeProvider>
        <ToastProvider>
          <ConfirmDialogProvider>
            <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              {children}
            </MemoryRouter>
          </ConfirmDialogProvider>
        </ToastProvider>
      </ThemeProvider>
    ),
  })
}

const settingsKey='bid-consolidated:v1:'+SMOKE_AUTH_USER_ID
const boardViewKey = 'bid-team-view:' + SMOKE_AUTH_USER_ID

afterEach(() => {
  localStorage.removeItem(boardViewKey)
  localStorage.removeItem(settingsKey)
  localStorage.removeItem('bid-team:v1:' + SMOKE_AUTH_USER_ID + ':bid-1')
  smoke.unsent = false
  smoke.robot = false
  smoke.history = false
  cleanup()
})

const BIDS_ROLES = ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary', 'superintendent'] as const

const lastContactDoors = () => screen.queryAllByRole('button', { name: /8\/10/ })
const viewSubmissionsDoors = () => screen.queryAllByTitle('View submissions')
const onByStatus = () => screen.queryByText(followupLensCaption('submission-followup')) != null

function openPicker() {
  fireEvent.click(screen.getByRole('button', { name: 'More board tools' }))
  expect(screen.queryByRole('button', { name: 'Team board' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Consolidated' }).getAttribute('aria-pressed')).toBe('true')
}

/** The page past its role load, the seeded bid drawn. */
async function landOnBoard(role: string) {
  renderBidsAt('/bids?tab=bid-board', role)
  await waitFor(() => expect(document.querySelector('[data-tabkey="bid-board"]')).toBeTruthy())
  await waitFor(() => {
    if (bidsTabOpenFor('submission-followup', role) && localStorage.getItem(boardViewKey) !== 'classic') {
      expect(screen.getByRole('button', { name: /^Pipeline 1/ })).toBeTruthy()
    } else {
      expect(screen.getAllByText(/Jarvis Burgers/).length).toBeGreaterThan(0)
    }
  })
  await settle()
}

describe('Bids — the Bid Board’s Last contact door', () => {
  it.each(BIDS_ROLES)('%s: the door is drawn only when By status stands for the role', async (role) => {
    await landOnBoard(role)
    expect(!!screen.queryByRole('button', { name: 'More board tools' })).toBe(bidsTabOpenFor('submission-followup', role))
    if (bidsTabOpenFor('submission-followup', role)) {
      openPicker()
      fireEvent.click(screen.getByRole('button', { name: /^Pipeline 1/ }))
    }
    // The date is what the row knows; every role that reads the board reads it.
    expect(screen.getAllByText(/8\/10/).length).toBeGreaterThan(0)
    const doors = lastContactDoors()
    if (!bidsTabOpenFor('submission-followup', role)) {
      expect(doors).toHaveLength(0)
      return
    }
    expect(doors.length).toBeGreaterThan(0)
    fireEvent.click(doors[0]!)
    await waitFor(() => expect(onByStatus()).toBe(true))
  })

  it('a primary and a superintendent are the two roles it is closed to', () => {
    expect(BIDS_ROLES.filter((role) => !bidsTabOpenFor('submission-followup', role))).toEqual(['primary', 'superintendent'])
  })
})

describe('Bids — the By builder lens’s View submissions door', () => {
  it.each(BIDS_ROLES.filter((role) => bidsTabOpenFor('builder-review', role)))('%s: the glass is drawn only when By status stands for the role', async (role) => {
    renderBidsAt('/bids?tab=builder-review', role)
    await waitFor(() => expect(screen.getByText(followupLensCaption('builder-review'))).toBeTruthy())
    await waitFor(() => expect(screen.getAllByText(/Jarvis Burgers/).length).toBeGreaterThan(0))
    await settle()
    const doors = viewSubmissionsDoors()
    if (!bidsTabOpenFor('submission-followup', role)) {
      expect(doors).toHaveLength(0)
      return
    }
    expect(doors.length).toBeGreaterThan(0)
    fireEvent.click(doors[0]!)
    await waitFor(() => expect(onByStatus()).toBe(true))
  })
})

describe('Bid Board view switch', () => {
  it('keeps board tools, filters and the visibility breakdown together on Consolidated', async () => {
    smoke.unsent = true
    await landOnBoard('estimator')
    const button = (name: string | RegExp) => screen.getByRole('button', { name })
    const header = document.querySelector('.cu-head')!
    expect(header.contains(button('My bids'))).toBe(true)
    expect(header.contains(button('View preferences'))).toBe(true)
    expect(button('More board tools').textContent).toContain('Board tools')
    expect(button('Visibility breakdown').textContent).toMatch(/1 of 1 shown.*0 hidden/)
    fireEvent.keyDown(document.body, { key: '/' })
    expect(document.activeElement).toBe(screen.getByLabelText('Search all bids'))
    fireEvent.click(button('Filters'))
    expect(button('Filters').getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(button('Parked 0'))
    expect(button('Active 1').getAttribute('aria-pressed')).toBe('true')
    expect(button('Parked 0').getAttribute('aria-pressed')).toBe('true')
    expect(button('Pipeline 1').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(button('Developments'))
    expect(screen.getByPlaceholderText('Find a development')).toBeTruthy()
    fireEvent.click(button('Tools'))
    expect(screen.queryByPlaceholderText('Find a development')).toBeNull()
    expect(button('Filters 1').getAttribute('aria-expanded')).toBe('false')
    expect(button('Tools').getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(button('Clear filters'))
    expect(button('Parked 0').getAttribute('aria-pressed')).toBe('false')
    fireEvent.change(screen.getByLabelText('Project type filter'), { target: { value: 'Healthcare' } })
    expect(button('Visibility breakdown').textContent).toMatch(/0 of 1 shown.*1 hidden/)
    fireEvent.click(button('Clear filters'))
    expect((screen.getByLabelText('Project type filter') as HTMLSelectElement).value).toBe('')
    fireEvent.click(button('Visibility breakdown'))
    expect(screen.getByText('0 hidden in Pipeline')).toBeTruthy()
    fireEvent.click(button('Back to Pipeline'))
    expect(button('Visibility breakdown')).toBeTruthy()
  })

  it('finds records outside the saved list without changing it and restores personal choices', async()=>{
    await landOnBoard('estimator')
    const press=(name:string|RegExp)=>fireEvent.click(screen.getByRole('button',{name}))
    const search=()=>screen.getByRole('searchbox',{name:'Search all bids'})
    const find=()=>fireEvent.change(search(),{target:{value:'Kestrin 482'}})
    find()
    expect(screen.getByText('Outside this view · 1')).toBeTruthy()
    press('This view 0')
    expect(document.querySelector('.cu-hit')).toBeNull()
    press('Show all matches')
    expect(document.querySelector('.cu-hit')).toBeTruthy()
    press('Back to Worklist')
    press('Sent bids 1')
    press('My bids')
    fireEvent.change(screen.getByLabelText('Group bids'),{target:{value:'person'}})
    const saved=localStorage.getItem(settingsKey)
    find()
    expect(screen.getByText('In this view · 1')).toBeTruthy()
    expect(localStorage.getItem(settingsKey)).toBe(saved)
    cleanup()
    await landOnBoard('estimator')
    expect((search() as HTMLInputElement).value).toBe('')
    expect(screen.getByRole('button',{name:'Sent bids 1'}).getAttribute('aria-pressed')).toBe('true')
    expect((screen.getByLabelText('Group bids') as HTMLSelectElement).value).toBe('person')
    expect(screen.getByRole('button',{name:'My bids'}).getAttribute('aria-pressed')).toBe('true')
    press('View preferences')
    fireEvent.click(screen.getByLabelText('Remember my view'))
    expect(JSON.parse(localStorage.getItem(settingsKey)!)).toEqual({remember:false})
  })

  it('keeps both progress strips, file and estimate shortcuts on a collapsed Consolidated row across visits', async () => {
    smoke.unsent = true
    smoke.robot = true
    localStorage.setItem(boardViewKey, 'classic')
    await landOnBoard('estimator')
    fireEvent.click(screen.getByRole('button', { name: 'Consolidated' }))
    expect(localStorage.getItem(boardViewKey)).toBe('consolidated')
    cleanup()
    await landOnBoard('estimator')
    fireEvent.click(screen.getByRole('button', { name: 'More board tools' }))
    expect(screen.getByRole('button', { name: 'Consolidated' }).getAttribute('aria-pressed')).toBe('true')
    const bar = await screen.findByRole('button', { name: 'Robot progress for Jarvis Burgers' })
    expect(bar.previousElementSibling?.getAttribute('aria-label')).toMatch(/^Bid flow/)
    expect(bar.querySelectorAll('[data-part]')).toHaveLength(5)
    expect(screen.getByRole('button', { name: 'Expand bid' }).getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelectorAll('[data-bid-board-link-slots] [data-link-kind]')).toHaveLength(4)
    expect(screen.getByRole('button', { name: /^Photos:/ })).toBeTruthy()
    expect(document.querySelector('.bc-row.bt-head .bc-tools')?.textContent).toBe('Tools')
    const tools = document.querySelector('.bc-row > div.bc-tools')!
    const [estimate, links] = tools.children
    expect(estimate?.getAttribute('aria-label')).toBe('Estimate')
    expect(estimate?.querySelectorAll('button')).toHaveLength(5)
    expect(links?.getAttribute('aria-label')).toBe('Links')
    expect(links?.querySelector('[data-bid-board-link-slots]')).toBeTruthy()
    expect(tools.nextElementSibling?.querySelector('[aria-label="Expand bid"]')).toBeTruthy()
    fireEvent.click(bar)
    expect(await screen.findByRole('dialog', { name: /Robot on b482/ })).toBeTruthy()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Expand bid' }))
    expect(screen.getByRole('button', { name: 'Set next step' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Classic' }))
    expect(localStorage.getItem(boardViewKey)).toBe('classic')
  })

  it('opens the right robot status from the purple bar and returns focus on Escape', async () => {
    smoke.unsent = true
    smoke.robot = true
    await landOnBoard('estimator')
    const bar = await screen.findByRole('button', { name: 'Robot progress for Jarvis Burgers' })
    expect(bar.querySelectorAll('[data-part]')).toHaveLength(5)
    expect(bar.getAttribute('aria-haspopup')).toBe('dialog')
    bar.focus()
    fireEvent.click(bar)
    const dialog = await screen.findByRole('dialog', { name: /Robot on b482.*Jarvis Burgers/ })
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(screen.getByTestId('robot-status-subtitle').textContent).toBeTruthy()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(dialog.isConnected).toBe(false)
    expect(document.activeElement).toBe(bar)
    openPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Classic' }))
  })

  it('carries a saved wait into Consolidated and remembers Show people & robots', async () => {
    smoke.unsent = true
    smoke.robot = true
    localStorage.setItem(boardViewKey, 'team')
    localStorage.setItem('bid-team:v1:' + SMOKE_AUTH_USER_ID + ':bid-1', JSON.stringify({
      stage: 'unsent', decision: 'go', wait: { on: 'Plan update', until: '' },
    }))
    await landOnBoard('estimator')
    expect(screen.getByRole('button', { name: 'Waiting 1' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Plan update' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show people & robots' }))
    expect(within(screen.getByRole('group', { name: 'People' })).getByRole('button', { name: 'Unsent 1' })).toBeTruthy()
    // A missing plan takes priority over general progress for the assigned estimator.
    const chip = within(screen.getByRole('group', { name: 'Robots' })).getByRole('button', { name: 'Needs you 1' })
    fireEvent.click(chip)
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    cleanup()
    await landOnBoard('estimator')
    expect(screen.getByRole('button', { name: 'Hide people & robots' }).getAttribute('aria-expanded')).toBe('true')
    openPicker()
    expect(screen.getByRole('button', { name: 'Archived bids' })).toBeTruthy()
  })

  it('opens a saved Team choice in Consolidated and keeps file slots and personal waits across Classic', async () => {
    localStorage.setItem(boardViewKey, 'team')
    smoke.unsent = true
    await landOnBoard('estimator')
    const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
    expect(screen.getByRole('button', { name: /^Worklist 1/ })).toBeTruthy()
    expect(document.querySelectorAll('[data-bid-board-link-slots] [data-link-kind]')).toHaveLength(4)
    expect(screen.getByRole('button', { name: /^Photos:/ })).toBeTruthy()
    openPicker()
    press('Expand bid')
    press('Set next step')
    fireEvent.change(screen.getByLabelText('Waiting on'), { target: { value: 'Supplier quote' } })
    press('Save wait')
    press('Classic')
    press('Consolidated')
    press(/^Waiting 1/)
    press('Supplier quote')
    press('Resolve wait')
    openPicker()
    press('Classic')
  })

  it('remembers a deliberate Classic choice and a switch back to Consolidated across visits', async () => {
    await landOnBoard('estimator')
    expect(localStorage.getItem(boardViewKey)).toBeNull()
    openPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Classic' }))
    cleanup()
    await landOnBoard('estimator')
    expect(screen.getByRole('button', { name: 'Classic' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Consolidated' }))
    cleanup()
    await landOnBoard('estimator')
    expect(screen.getByRole('button', { name: /^Worklist 0/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('finds sent bids outside Worklist and keeps the sent bid actions', async () => {
    await landOnBoard('estimator')
    const search = screen.getByRole('searchbox', { name: 'Search all bids' }) as HTMLInputElement
    fireEvent.change(search, { target: { value: 'Burgers' } })
    expect(screen.getByText('Outside this view · 1')).toBeTruthy()
    expect(search.value).toBe('Burgers')
    fireEvent.change(search, { target: { value: 'Burgersz' } })
    expect(document.querySelector('.cu-hit')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Worklist' }))
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 sent bid' }))
    expect(screen.getByRole('button', { name: 'Sent bids 1' }).getAttribute('aria-pressed')).toBe('true')
    const row = within(screen.getByRole('article', { name: 'Jarvis Burgers' }))
    expect(row.getByText(/Aug 1|8\/1$/)).toBeTruthy()
    expect(row.getByText('Awaiting decision')).toBeTruthy()
    expect(row.queryByTitle('Edit due date')).toBeNull()
    expect(row.getByRole('button', { name: /Open in Cover Letter/i })).toBeTruthy()
    fireEvent.click(row.getByTitle('Update last contact'))
    await waitFor(() => expect(onByStatus()).toBe(true))
  })

  it('lists sent bids newest first across outcomes, excludes unstamped bids and keeps Worklist separate', async () => {
    smoke.history = true
    renderBidsAt('/bids?tab=bid-board', 'estimator')
    const sent = await screen.findByRole('button', { name: 'Sent bids 4' })
    await settle()
    const names = () => screen.getAllByRole('article').map((row) => row.getAttribute('aria-label'))
    expect(names()).toEqual(['Jarvis Store'])
    fireEvent.click(sent)
    expect(names()).toEqual(['Jarvis Cafe', 'Jarvis Deli', 'Jarvis Burgers', 'Jarvis Mall'])
    fireEvent.click(screen.getByRole('button', { name: 'Show people & robots' }))
    fireEvent.click(screen.getByRole('button', { name: 'Awaiting decision 1' }))
    expect(names()).toEqual(['Jarvis Burgers'])
    fireEvent.click(screen.getByRole('button', { name: 'Worklist 1' }))
    expect(names()).toEqual(['Jarvis Store'])
  })

  it('starts in Consolidated, excludes submitted bids from Worklist and keeps all the doors in Pipeline', async () => {
    await landOnBoard('estimator')
    const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
    openPicker()
    press(/^Pipeline 1/)
    for (const name of ['Counts', 'Takeoffs', 'Labor', 'Pricing', 'Cover Letter']) {
      expect(screen.getByRole('button', { name: new RegExp('Open in ' + name + ' — Jarvis Burgers', 'i') })).toBeTruthy()
    }
    expect(screen.getByRole('button', { name: /^Worklist 0/ })).toBeTruthy()
    expect(document.querySelector('[data-bid-board-link-slots]')).toBeTruthy()
    press('Classic')
    expect(lastContactDoors().length).toBeGreaterThan(0)
    press('Consolidated')
    press(/^Pipeline 1/)
    fireEvent.click(screen.getByTitle('Update last contact'))
    await waitFor(() => expect(onByStatus()).toBe(true))
  })
})
