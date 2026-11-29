// @vitest-environment jsdom
/**
 * Follow up's panel when a read fails over rows already drawn (finding 333). The first read lands, then the read the
 * page makes on coming back to focus fails: with the sign-in lock the line offers Retry and the press reads again;
 * a refusal shows its reason with no press; a lost signal offers Retry and reads once by itself when the signal is
 * back; and a press refused while the read still stands failed keeps its own line beside it. The rows stay drawn
 * through all of it. No kept queue here: over one, the stamp carries Retry (`FollowUpPanel.kept.render.test.tsx`).
 * Every person is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders, SMOKE_AUTH_USER_ID } from '../../test/renderSmokeMocks'
import type { FollowUpContactRow, FollowUpMessageRow, FollowUpRows } from '../../lib/followUp/followUpRows'
import { QUEUE_READ_OFFLINE_WORDS } from '../../lib/followUp/queue'
import type { FollowUpIo } from '../../lib/followUp/followUpIo'
import { OFFLINE_ERROR_MESSAGE } from '../../lib/networkErrorMessage'
import { AUTH_LOCK_ERROR_MESSAGE, DatabaseError } from '../../utils/errorHandling'
import { FollowUpPanel, type FollowUpPanelProps } from './FollowUpPanel'
import type { Teammate } from './WhoHasItPill'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../../lib/navClickTelemetry', () => ({ recordNavClick: () => {} }))
const screenIs = { phone: false }
vi.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => screenIs.phone }))

const TODAY = '2026-10-02'
const NOW = '2026-10-02T17:00:00.000Z'
const ME: Teammate = { id: SMOKE_AUTH_USER_ID, name: 'Robert', role: 'estimator' }
const ROSA: Teammate = { id: 'u-rosa', name: 'Rosa', role: 'assistant' }

const greg: FollowUpContactRow = {
  id: 'greg',
  kind: 'trade',
  customer_id: null,
  customer_contact_person_id: null,
  gc_company_id: 'hillside',
  gc_company_person_id: null,
  person_id: null,
  name: null,
  goes_by: null,
  off_since: null,
  off_why: null,
  off_by: null,
  prospect_id: null,
  supply_house_id: null,
  supply_house_contact_id: null,
  team_prospect_id: null,
  state: 'waiting',
  snoozed_until: null,
  has_user_id: ROSA.id,
  has_since: '2026-10-01T15:00:00.000Z',
  has_how: 'handed',
}
const gregAsks: FollowUpMessageRow = {
  id: 'm-greg',
  contact_id: 'greg',
  channel_id: null,
  bid_id: null,
  project_id: null,
  jobs_ledger_id: null,
  channel: 'text',
  direction: 'in',
  who_user_id: null,
  who_text: '',
  at: '2026-10-01T14:00:00.000Z',
  subject: null,
  body: 'Is the detention pond in sitework or ours?',
  optout_line: null,
  back_on: null,
  back_by: null,
  back_words: null,
  back_done_at: null,
}
const ROWS: FollowUpRows = {
  contacts: [greg],
  channels: [],
  records: { gcCompanies: [{ id: 'hillside', name: 'Hillside Excavation', contact_name: 'Greg Paulk', trades: ['Sitework'] }] },
  messages: [gregAsks],
  heard: [],
  owed: [],
}

/** The sign-in lock taken ahead of the request, as Safari words it. */
const lockTaken = () => Object.assign(new Error('Lock was stolen by another request'), { name: 'AbortError' })
const timedOut = () => new DatabaseError('Failed to read Follow up: canceling statement due to statement timeout', '57014', null, { serverMessage: 'canceling statement due to statement timeout' })
const lostSignal = () => new DatabaseError(OFFLINE_ERROR_MESSAGE, undefined, undefined, { kind: 'network' })

type Settle = { resolve: (rows: FollowUpRows) => void; reject: (e: unknown) => void }
let pending: Settle[] = []
const loadQueue = vi.fn(() => new Promise<FollowUpRows>((resolve, reject) => pending.push({ resolve, reject })))
const land = async (rows: FollowUpRows = ROWS) => {
  const all = pending
  pending = []
  await act(async () => {
    for (const p of all) p.resolve(rows)
  })
}
const fail = async (e: unknown) => {
  const all = pending
  pending = []
  await act(async () => {
    for (const p of all) p.reject(e)
  })
}

function fakeIo(overrides: Partial<FollowUpIo> = {}): FollowUpIo {
  const none = vi.fn(async () => undefined)
  return {
    loadQueue,
    loadHighlights: vi.fn(async () => []),
    count: vi.fn(async () => 0),
    takeIt: none,
    handTo: none,
    setState: vi.fn(async () => null),
    noReplyNeeded: vi.fn(async () => undefined),
    loadDoneFold: vi.fn(async () => ({ said: [], filed: [] })),
    markOwed: vi.fn(async () => 'o-new'),
    owedDone: vi.fn(async () => 'n-new'),
    owedSentDone: none,
    writeDown: none,
    readQuestion: none,
    addNote: vi.fn(async () => 'n-new'),
    logCall: vi.fn(async () => 'm-call-new'),
    setBackDay: none,
    backDone: none,
    highlight: vi.fn(async () => 'h-new'),
    unhighlight: none,
    callAdd: vi.fn(async () => 'c-new'),
    callDone: none,
    callMove: none,
    setPrefers: none,
    putBack: none,
    ...overrides,
  }
}

function renderPanel(io: FollowUpIo = fakeIo()) {
  const props: FollowUpPanelProps<never, never> = { me: ME, team: [ME, ROSA], io, onOpenThread: vi.fn(), say: vi.fn(), laneLook: 'bands', todayYmd: TODAY, nowIso: NOW }
  renderWithProviders(<FollowUpPanel {...props} />)
  return props
}

const panel = () => document.querySelector<HTMLElement>('[data-follow-up-panel]')!
const rowsDrawn = () => screen.getByRole('heading', { name: 'Needs a reply (1)' })
const retry = () => screen.queryByRole('button', { name: 'Retry' })

/** The first read lands and the lanes draw; then the tab comes back to focus and the page reads again. */
async function drawnThenReadAgain() {
  await waitFor(() => expect(loadQueue).toHaveBeenCalledTimes(1))
  await land()
  await screen.findByRole('heading', { name: 'Needs a reply (1)' })
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
  await waitFor(() => expect(loadQueue).toHaveBeenCalledTimes(2))
}

beforeEach(() => {
  pending = []
  loadQueue.mockClear()
  screenIs.phone = false
})
afterEach(() => {
  cleanup()
  pending = []
})

describe('FollowUpPanel, a read that fails over rows already drawn (finding 333)', () => {
  it('the sign-in lock: the line says Try again and carries Retry, the rows stay, and the press reads again', async () => {
    renderPanel()
    await drawnThenReadAgain()
    await fail(lockTaken())

    const press = await screen.findByRole('button', { name: 'Retry' })
    expect(panel().textContent).toContain(AUTH_LOCK_ERROR_MESSAGE)
    // Said once: the panel's line, and no second red line under it.
    expect(panel().textContent!.split(AUTH_LOCK_ERROR_MESSAGE)).toHaveLength(2)
    expect(rowsDrawn()).toBeTruthy()
    expect(screen.queryByText('Loading who is waiting on us…')).toBeNull()

    fireEvent.click(press)
    await waitFor(() => expect(loadQueue).toHaveBeenCalledTimes(3))
    // While the read is out there is nothing to press twice.
    expect(retry()).toBeNull()
    await land()
    await waitFor(() => expect(panel().textContent).not.toContain(AUTH_LOCK_ERROR_MESSAGE))
    expect(retry()).toBeNull()
    expect(rowsDrawn()).toBeTruthy()
  })

  it('the press is a fingertip tall on a phone', async () => {
    screenIs.phone = true
    renderPanel()
    await drawnThenReadAgain()
    await fail(lockTaken())
    const press = await screen.findByRole('button', { name: 'Retry' })
    expect(press.style.minHeight).toBe('44px')
  })

  it('a lock taken a second time keeps the line and hands the press back', async () => {
    renderPanel()
    await drawnThenReadAgain()
    await fail(lockTaken())
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(loadQueue).toHaveBeenCalledTimes(3))
    await fail(lockTaken())
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(panel().textContent).toContain(AUTH_LOCK_ERROR_MESSAGE)
  })

  it('a refusal shows its reason with nothing to press, and the rows stay', async () => {
    renderPanel()
    await drawnThenReadAgain()
    await fail(timedOut())
    await waitFor(() => expect(panel().textContent).toMatch(/statement timeout/))
    expect(retry()).toBeNull()
    expect(rowsDrawn()).toBeTruthy()
  })

  it('a lost signal offers Retry and reads once by itself when the signal is back', async () => {
    renderPanel()
    await drawnThenReadAgain()
    await fail(lostSignal())
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(panel().textContent).toContain(QUEUE_READ_OFFLINE_WORDS)
    expect(panel().textContent!.split(QUEUE_READ_OFFLINE_WORDS)).toHaveLength(2)
    expect(panel().textContent).not.toMatch(/saved/)
    expect(rowsDrawn()).toBeTruthy()

    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await waitFor(() => expect(loadQueue).toHaveBeenCalledTimes(3))
    await land()
    await waitFor(() => expect(panel().textContent).not.toContain(QUEUE_READ_OFFLINE_WORDS))
    expect(retry()).toBeNull()
    // One read for the one return of the signal, never two.
    expect(loadQueue).toHaveBeenCalledTimes(3)
  })

  it('a press refused while the read still stands failed keeps its own line beside the read’s', async () => {
    const refused = new DatabaseError('Failed to set a conversation’s state: That conversation is not there.', 'P0001', null, { serverMessage: 'That conversation is not there.' })
    renderPanel(fakeIo({ noReplyNeeded: vi.fn(async () => Promise.reject(refused)) }))
    await drawnThenReadAgain()
    await fail(lockTaken())
    await screen.findByRole('button', { name: 'Retry' })

    const row = within(screen.getByRole('region', { name: 'Needs a reply' }).querySelector<HTMLElement>('[data-follow-up-row="greg"]')!)
    fireEvent.click(row.getByRole('button', { name: 'No reply needed' }))
    expect((await screen.findByText('That conversation is not there.')).getAttribute('role')).toBe('alert')
    expect(panel().textContent).toContain(AUTH_LOCK_ERROR_MESSAGE)
    expect(retry()).not.toBeNull()
  })
})
