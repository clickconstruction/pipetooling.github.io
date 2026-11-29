// @vitest-environment jsdom
/**
 * Messages, cut 2's screens, C1: Follow up inside the thread window (v2.5314). Over a fake io, with the open thread
 * mocked and the window's read again a spy: who has it in the header, the back and snoozed pills, ⋯'s state rows, each
 * press saying the kernel's words and asking the window to read again, a refusal keeping its words, and nothing drawn
 * for another person or off the office team. The people are the prototype's demo people.
 */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Contact } from '../../lib/contacts/kernel'
import type { FollowUpThreadIo, FollowUpThreadRows } from '../../lib/followUp/followUpThreadIo'
import type { BidMoneyLine } from '../../lib/bids/bidMoneyLine'
import type { ThreadMessage } from '../../lib/messages/thread'
import { OFFICE_HOURS, type OfficeHours } from '../../lib/messages/hasRule'
import { dayAfter } from '../../lib/calls/callTasks'
import { BACK_CLEARED_TOAST } from '../../lib/followUp/queue'
import { dayLabel } from '../../lib/messages/owed'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { owedStore } from '../../lib/followUp/owedStore'
import { SMOKE_AUTH_USER_ID, renderWithProviders } from '../../test/renderSmokeMocks'
import { DatabaseError } from '../../utils/errorHandling'
import { MessagesRereadContext } from '../gc/messages/useMessagesReread'
import { useFollowUpThreadSlots } from './useFollowUpThreadSlots'
import { useOwedSettling } from './useOwedSettling'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
const auth = vi.hoisted(() => ({ role: 'estimator' }))
vi.mock('../../hooks/useAuth', async () => {
  const { makeUseAuthValue, useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  const value = () => makeUseAuthValue({ role: auth.role, profileName: 'Robert' })
  return { ...useAuthModuleMock(), useAuth: value, useOptionalAuth: value }
})
// The real sheet, with one press beside it that says a word was taken off: the stub client lists no word on record,
// so *Never said that* cannot be reached through the sheet here (its own smoke proves that press).
const neverSaid = vi.hoisted(() => ({ ymd: '2026-10-09', claim: false }))
vi.mock('../jobs/SetPromisedPayDateModal', async (importOriginal) => {
  const real = await importOriginal<typeof import('../jobs/SetPromisedPayDateModal')>()
  const Sheet = real.default
  return {
    ...real,
    default: (props: Parameters<typeof Sheet>[0]) => (
      <>
        <Sheet {...props} />
        <span data-testid="say-never" onClick={() => props.onWord?.({ kind: 'never', ymd: neverSaid.ymd, claim: neverSaid.claim })} />
      </>
    ),
  }
})
const open = vi.hoisted(() => ({ contactId: 'greg' as string | null }))
vi.mock('../gc/messages/useThreadWindow', () => ({
  useThreadWindow: () => ({ contactId: open.contactId, at: null, openThread: () => undefined, closeThread: () => undefined }),
}))

const GREG: Contact = {
  id: 'greg',
  kind: 'trade',
  name: 'Greg Paulk',
  goesBy: null,
  company: 'Hillside Excavation',
  trade: 'Sitework',
  record: { table: 'gc_companies', id: 'hillside' },
  channels: [],
  jobIds: [],
  defaultJobId: null,
}
const PRIYA: Contact = { ...GREG, id: 'priya', kind: 'customer', name: 'Dr. Priya Raman', company: 'Helotes Dental Office', record: null }

const note = (id: string, patch: Record<string, unknown> = {}) => ({
  id,
  contact_id: 'greg',
  channel_id: null,
  bid_id: null,
  project_id: null,
  jobs_ledger_id: null,
  channel: 'note',
  direction: 'team',
  who_user_id: 'u-rosa',
  who_text: '',
  at: '2026-09-28T15:00:00.000Z',
  subject: null,
  body: 'Call Greg about the pond.',
  optout_line: null,
  back_on: '2026-10-02',
  back_by: 'u-rosa',
  back_words: null,
  back_done_at: null,
  ...patch,
})

/** Rosa has Greg and holds Priya too; her note brings Greg back on Friday. */
const rows = (contact: Partial<FollowUpThreadRows['contact'] & object> = {}): FollowUpThreadRows => ({
  contact: { state: 'waiting', snoozed_until: null, has_user_id: 'u-rosa', has_since: '2026-10-01T15:00:00.000Z', has_how: 'took', ...contact },
  notes: [note('n1')],
  holders: [
    { id: 'greg', state: 'waiting', snoozed_until: null, has_user_id: 'u-rosa' },
    { id: 'priya', state: 'waiting', snoozed_until: null, has_user_id: 'u-rosa' },
  ],
  owed: [],
  promises: [],
})

function fakeIo(over: Partial<FollowUpThreadIo> = {}, read: FollowUpThreadRows = rows()): FollowUpThreadIo {
  return {
    loadThread: vi.fn(async () => read),
    loadTeam: vi.fn(async () => [
      { id: SMOKE_AUTH_USER_ID, name: 'Robert', role: 'estimator' },
      { id: 'u-rosa', name: 'Rosa', role: 'assistant' },
    ]),
    takeIt: vi.fn(async () => undefined),
    handTo: vi.fn(async () => undefined),
    setState: vi.fn(async () => null),
    noReplyNeeded: vi.fn(async () => undefined),
    backDone: vi.fn(async () => undefined),
    markOwed: vi.fn(async () => 'o-new'),
    callAdd: vi.fn(async () => 'c-new'),
    setPrefers: vi.fn(async () => undefined),
    ...over,
  }
}

/** Cut 3's reply box, as far as a settle goes: it takes one while it is mounted. */
function BoxStandIn({ contactId }: { contactId: string }) {
  const settling = useOwedSettling(contactId, { owedDone: async () => 'n1' })
  return settling.active ? <p>The box is marking it done.</p> : null
}

/** The slots as the window draws them, for one person, with or without a reply box. */
function Harness({ io, contact, box = false, line, loadLines, lines, folded }: { io: FollowUpThreadIo; contact: Contact; box?: boolean; line?: ThreadMessage; loadLines?: (customerId: string) => Promise<BidMoneyLine[]>; lines?: readonly ThreadMessage[]; folded?: boolean }) {
  const slots = useFollowUpThreadSlots(io, loadLines)
  return (
    <div>
      <div data-testid="under">{line ? slots.underLine?.(line, contact) : null}</div>
      <div data-testid="header">{folded === undefined ? slots.headerRight?.(contact) : slots.headerRight?.(contact, { folded })}</div>
      <div data-testid="status">{slots.statusRow?.(contact, lines)}</div>
      <div data-testid="above">{slots.aboveBox?.(contact)}</div>
      <div data-testid="court">{JSON.stringify(slots.court?.(contact) ?? null)}</div>
      {box && <BoxStandIn contactId={contact.id} />}
      <div data-testid="more">
        {(slots.menuRows?.(contact) ?? []).map((r) => (
          <button key={r.key} type="button" title={r.tip} disabled={r.disabled} onClick={r.onPress}>
            {r.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const reread = vi.fn()
function renderThread(io: FollowUpThreadIo, contact: Contact = GREG, box = false, line?: ThreadMessage, loadLines?: (customerId: string) => Promise<BidMoneyLine[]>, lines?: readonly ThreadMessage[]) {
  renderWithProviders(
    <MessagesRereadContext.Provider value={reread}>
      <Harness io={io} contact={contact} box={box} line={line} loadLines={loadLines} lines={lines} />
    </MessagesRereadContext.Provider>,
  )
}

/** A text we sent, as the thread holds it. */
const sentText = (patch: Partial<ThreadMessage> = {}): ThreadMessage => ({
  id: 'm-out',
  contactId: 'priya',
  jobId: null,
  channel: 'text',
  direction: 'out',
  at: new Date().toISOString(),
  who: 'Rosa',
  body: 'Your estimate is ready.',
  ...patch,
})
const header = () => within(screen.getByTestId('header'))
const status = () => within(screen.getByTestId('status'))
const more = () => within(screen.getByTestId('more'))
const above = () => within(screen.getByTestId('above'))

/** Lets a press that awaits nothing visible finish. */
const settleTick = () => act(async () => { await Promise.resolve(); await Promise.resolve() })

/** Greg is owed the plans or an addendum by Friday, marked by Rosa. */
const OWED_ROW = {
  id: 'o1',
  contact_id: 'greg',
  what: 'the plans or an addendum',
  by_day: '2026-10-09',
  by_words: null,
  marked_by: 'u-rosa',
  marked_at: '2026-09-26T19:30:00.000Z',
  done_at: null,
  done_how: null,
  done_note_message_id: null,
}

beforeEach(() => {
  auth.role = 'estimator'
  open.contactId = 'greg'
  reread.mockClear()
})
afterEach(() => {
  cleanup()
  act(() => owedStore.cancel(owedStore.get().contactId))
})

describe('Follow up in the thread window', () => {
  it('draws who has it, the back pill and ⋯’s rows for the open thread', async () => {
    renderThread(fakeIo())
    const pill = await header().findByRole('button', { name: 'Rosa has this' })
    expect(pill.className).toBe('thread-head-control') // bare in the header (v2.5542)
    const back = screen.getByText('↩ back Fri Oct 2').closest('[data-follow-up-back]') as HTMLElement
    expect(back.getAttribute('title')).toMatch(/^Comes back Fri Oct 2\. A note by Rosa brings this row back/)
    expect(more().getAllByRole('button').map((b) => b.textContent)).toEqual(['No reply needed', 'Remind me Monday'])
  })

  it('fills the court slot from the read: what we owe and a written promise’s day (punch list #140 PR 7)', async () => {
    renderThread(
      fakeIo(
        {},
        {
          ...rows(),
          owed: [{ id: 'o1', contact_id: 'greg', what: 'the revised quote', by_day: null, by_words: null, marked_by: 'u-rosa', marked_at: '2026-10-01T15:00:00.000Z', done_at: null, done_how: null, done_note_message_id: null }],
          promises: [{ id: 'p1', message_id: '31', kind: 'said', state: 'written', day: '2099-01-09', day_words: null, writes: null, decided_by: 'u-rosa', decided_at: '2026-10-02T18:00:00.000Z', message: { contact_id: 'greg', at: '2026-10-02T18:00:00.000Z' } }],
        },
      ),
    )
    await waitFor(() => expect(JSON.parse(screen.getByTestId('court').textContent!)).toMatchObject({ owed: { what: 'the revised quote' }, promisedUntil: expect.stringMatching(/^until .* · their word$/) }))
  })

  it('takes it from the picker, says so, reads again and asks the window to read the thread again', async () => {
    const io = fakeIo()
    renderThread(io)
    fireEvent.click(await header().findByRole('button', { name: 'Rosa has this' }))
    // Rosa holds two open conversations.
    expect(screen.getByRole('menuitemradio', { name: /^Rosa/ }).textContent).toContain('holds 2 waiting')
    fireEvent.click(screen.getByRole('button', { name: /^I'll take it/ }))
    expect(await screen.findByText('You have Greg Paulk.')).toBeTruthy()
    expect(io.takeIt).toHaveBeenCalledWith('greg')
    expect(reread).toHaveBeenCalledTimes(1)
    expect(io.loadThread).toHaveBeenCalledTimes(2)
  })

  it('⋯ closes an open conversation, and reopens a closed one', async () => {
    const io = fakeIo()
    renderThread(io)
    fireEvent.click(await more().findByRole('button', { name: 'No reply needed' }))
    expect(await screen.findByText('Greg Paulk cleared from Follow up.')).toBeTruthy()
    expect(io.noReplyNeeded).toHaveBeenCalledWith('greg', 'Robert')
    cleanup()

    const closed = fakeIo({}, rows({ state: 'done', has_user_id: null, has_since: null, has_how: null }))
    renderThread(closed)
    fireEvent.click(await more().findByRole('button', { name: 'Reopen' }))
    expect(await screen.findByText('Greg Paulk is back in Follow up.')).toBeTruthy()
    expect(closed.setState).toHaveBeenCalledWith('greg', 'waiting')
  })

  it('the status row offers No reply needed while it is open, and says who closed it once it is done (v2.7029)', async () => {
    const status = () => within(screen.getByTestId('status'))
    const io = fakeIo()
    renderThread(io)
    fireEvent.click(await status().findByRole('button', { name: 'No reply needed' }))
    expect(await screen.findByText('Greg Paulk cleared from Follow up.')).toBeTruthy()
    expect(io.noReplyNeeded).toHaveBeenCalledWith('greg', 'Robert')
    expect(JSON.parse(screen.getByTestId('court').textContent ?? 'null')).toMatchObject({ closed: false })
    cleanup()

    const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
    const lines: ThreadMessage[] = [
      { id: 'm-in', contactId: 'greg', jobId: null, channel: 'text', direction: 'in', at: new Date(Date.now() - 7_200_000).toISOString(), who: 'Greg Paulk', body: 'Thanks, got it.' },
      { id: 'm-said', contactId: 'greg', jobId: null, channel: 'event', direction: 'team', at: hourAgo, who: 'Rosa', body: 'Rosa said on Nov 12 that no reply is needed.' },
    ]
    const closed = fakeIo({}, rows({ state: 'done', has_user_id: null, has_since: null, has_how: null }))
    renderThread(closed, GREG, false, undefined, undefined, lines)
    expect(await status().findByText(/^Done · no reply needed · Rosa, /)).toBeTruthy()
    expect(status().queryByRole('button', { name: 'No reply needed' })).toBeNull()
    expect(JSON.parse(screen.getByTestId('court').textContent ?? 'null')).toMatchObject({ closed: true })
    fireEvent.click(status().getByRole('button', { name: 'Reopen' }))
    expect(await screen.findByText('Greg Paulk is back in Follow up.')).toBeTruthy()
    expect(closed.setState).toHaveBeenCalledWith('greg', 'waiting')
  })

  it('× clears a note’s day, and a snoozed conversation says until when', async () => {
    const io = fakeIo({}, rows({ state: 'snoozed', snoozed_until: '2026-10-05' }))
    renderThread(io)
    expect(await status().findByText('snoozed until Mon Oct 5')).toBeTruthy()
    fireEvent.click(status().getByRole('button', { name: 'Clear the day' }))
    expect(await screen.findByText(BACK_CLEARED_TOAST)).toBeTruthy()
    expect(io.backDone).toHaveBeenCalledWith('n1')
  })

  it('a refused press says its own words, and the window does not read again', async () => {
    const refused = new DatabaseError('Failed to change a conversation: That conversation is not there.', 'P0001', null, {
      serverMessage: 'That conversation is not there.',
      operationName: 'change a conversation',
    })
    renderThread(fakeIo({ setState: vi.fn(async () => Promise.reject(refused)) }))
    fireEvent.click(await more().findByRole('button', { name: 'Remind me Monday' }))
    expect(await screen.findByText('That conversation is not there.')).toBeTruthy()
    await waitFor(() => expect(more().getByRole('button', { name: 'Remind me Monday' })).toHaveProperty('disabled', false))
    expect(reread).not.toHaveBeenCalled()
  })

  it('draws nothing for another person than the open thread, or for someone off the office team', async () => {
    const io = fakeIo()
    renderThread(io, PRIYA)
    await waitFor(() => expect(io.loadThread).toHaveBeenCalledWith('greg', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)))
    expect(screen.getByTestId('header').textContent).toBe('')
    expect(screen.getByTestId('more').textContent).toBe('')
    cleanup()

    auth.role = 'superintendent'
    const off = fakeIo()
    renderThread(off)
    await waitFor(() => expect(screen.getByTestId('header').textContent).toBe(''))
    expect(off.loadThread).not.toHaveBeenCalled()
  })
})

describe('what we owe, in the thread window (C2)', () => {
  it('We owe them… opens the strip, and Mark it writes it with its words and reads again', async () => {
    const io = fakeIo()
    renderThread(io)
    fireEvent.click(await status().findByRole('button', { name: 'We owe them…' }))
    fireEvent.click(above().getByRole('button', { name: 'a call back' }))
    fireEvent.click(above().getByRole('button', { name: 'Mark it' }))
    expect(await screen.findByText('Marked: we owe Greg Paulk a call back.')).toBeTruthy()
    expect(io.markOwed).toHaveBeenCalledWith('greg', 'a call back', { ymd: null, words: null })
    expect(reread).toHaveBeenCalledTimes(1)
    expect(io.loadThread).toHaveBeenCalledTimes(2)
  })

  it('with something owed: Mark it done, with a team note hands the box a settle, and a landed settle reads again', async () => {
    const io = fakeIo({}, { ...rows(), owed: [OWED_ROW] })
    renderThread(io, GREG, true)
    fireEvent.click(await status().findByRole('button', { name: 'Change what we owe' }))
    expect(above().getByRole('button', { name: 'the plans or an addendum ▾' })).toBeTruthy()
    fireEvent.click(above().getByRole('button', { name: 'Mark it done, with a team note' }))
    expect(owedStore.get()).toMatchObject({ contactId: 'greg', owed: { what: 'the plans or an addendum', byYmd: '2026-10-09', markedBy: 'Rosa' } })
    expect(screen.getByTestId('above').textContent).toBe('')
    expect(screen.getByText('The box is marking it done.')).toBeTruthy()

    const reads = vi.mocked(io.loadThread).mock.calls.length
    act(() => owedStore.landed())
    await waitFor(() => expect(io.loadThread).toHaveBeenCalledTimes(reads + 1))
  })

  it('tells the box what we owe the open person once read, and forgets it when the thread closes', async () => {
    renderThread(fakeIo({}, { ...rows(), owed: [OWED_ROW] }))
    await waitFor(() => expect(owedStore.get().open).toMatchObject({ contactId: 'greg', owed: { what: 'the plans or an addendum' } }))
    cleanup()
    expect(owedStore.get().open).toBeNull()
  })

  it('leaving the thread ends a settle it started', async () => {
    const io = fakeIo({}, { ...rows(), owed: [OWED_ROW] })
    renderThread(io, GREG, true)
    fireEvent.click(await status().findByRole('button', { name: 'Change what we owe' }))
    fireEvent.click(above().getByRole('button', { name: 'Mark it done, with a team note' }))
    expect(owedStore.get().contactId).toBe('greg')
    cleanup()
    expect(owedStore.get().contactId).toBeNull()
  })

  it('offers no done with a team note while no reply box is there to take it', async () => {
    renderThread(fakeIo({}, { ...rows(), owed: [OWED_ROW] }))
    fireEvent.click(await status().findByRole('button', { name: 'Change what we owe' }))
    expect(above().queryByRole('button', { name: 'Mark it done, with a team note' })).toBeNull()
  })

  it('Put it off snoozes the row to Monday, and what we owe stays marked', async () => {
    const io = fakeIo({}, { ...rows(), owed: [OWED_ROW] })
    renderThread(io)
    fireEvent.click(await status().findByRole('button', { name: 'Change what we owe' }))
    fireEvent.click(above().getByRole('button', { name: 'Put it off' }))
    expect(await screen.findByText('Greg Paulk comes back to Follow up on Monday.')).toBeTruthy()
    expect(io.setState).toHaveBeenCalledWith('greg', 'snoozed')
    expect(io.markOwed).not.toHaveBeenCalled()
  })
})

describe('the quiet call ask under a text we sent (v2.5596)', () => {
  it('asks under a customer’s text sent today, and Add to my calls makes the task for tomorrow', async () => {
    open.contactId = 'priya'
    const io = fakeIo()
    renderThread(io, PRIYA, false, sentText())
    await waitFor(() => expect(within(screen.getByTestId('under')).getByText('Call Priya to talk it through?')).toBeTruthy())
    fireEvent.click(within(screen.getByTestId('under')).getByRole('button', { name: 'Add to my calls' }))
    await waitFor(() => expect(io.callAdd).toHaveBeenCalledWith(expect.objectContaining({ contactId: 'priya', stepKey: null, jobKey: null, what: 'to follow up', script: null })))
  })

  it('stays quiet under their text, under a text from another day, for a trade partner, and once a call to them waits', async () => {
    open.contactId = 'priya'
    renderThread(fakeIo(), PRIYA, false, sentText({ direction: 'in' }))
    await waitFor(() => expect(screen.getByTestId('header').textContent).not.toBe(''))
    // Their own text carries the word press (v2.5649) and no call ask.
    expect(screen.getByTestId('under').textContent).toBe('Write down their word')
    cleanup()
    renderThread(fakeIo(), PRIYA, false, sentText({ at: '2026-09-01T15:00:00.000Z' }))
    await waitFor(() => expect(screen.getByTestId('header').textContent).not.toBe(''))
    expect(screen.getByTestId('under').textContent).toBe('')
    cleanup()
    open.contactId = 'greg'
    renderThread(fakeIo(), GREG, false, sentText({ contactId: 'greg' }))
    await waitFor(() => expect(screen.getByTestId('header').textContent).not.toBe(''))
    expect(screen.getByTestId('under').textContent).toBe('')
    cleanup()
    const waiting = fakeIo({}, { ...rows(), calls: [{ id: 'c1', contact_id: 'priya', step_key: 'estimate', bid_id: null, project_id: null, jobs_ledger_id: null, due_on: '2026-10-03', what: 'about the estimate', script: null, made_by: 'u-rosa', made_at: '2026-10-02T15:00:00.000Z', done_at: null }] })
    open.contactId = 'priya'
    renderThread(waiting, PRIYA, false, sentText())
    await waitFor(() => expect(screen.getByTestId('header').textContent).not.toBe(''))
    expect(screen.getByTestId('under').textContent).toBe('')
  })
})

describe('how they hear from us (v2.5597)', () => {
  it('offers the three ways on a customer’s ⋯, ticks the one that stands, and sets it through the io', async () => {
    open.contactId = 'priya'
    const io = fakeIo({}, { ...rows(), contact: { state: 'waiting', snoozed_until: null, has_user_id: 'u-rosa', has_since: '2026-10-01T15:00:00.000Z', has_how: 'took', prefers: 'text' } })
    renderThread(io, PRIYA)
    expect(await more().findByRole('button', { name: '✓ Reach them by text' })).toBeTruthy()
    fireEvent.click(more().getByRole('button', { name: 'Reach them by email' }))
    await waitFor(() => expect(io.setPrefers).toHaveBeenCalledWith('priya', 'email'))
    expect(await screen.findByText('We reach Priya by email.')).toBeTruthy()
  })

  it('ticks either way when nothing was ever picked (v2.6535)', async () => {
    open.contactId = 'priya'
    renderThread(fakeIo({}, { ...rows(), contact: { state: 'waiting', snoozed_until: null, has_user_id: 'u-rosa', has_since: '2026-10-01T15:00:00.000Z', has_how: 'took', prefers: null } }), PRIYA)
    const either = (await more().findByRole('button', { name: '✓ Reach them either way' })) as HTMLButtonElement
    expect(either.disabled).toBe(true)
    expect((more().getByRole('button', { name: 'Reach them by text' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('offers none on a trade partner', async () => {
    open.contactId = 'greg'
    renderThread(fakeIo(), GREG)
    await more().findByRole('button', { name: 'Remind me Monday' })
    expect(more().queryByRole('button', { name: /Reach them/ })).toBeNull()
  })
})

describe('Write down their word under their line (v2.5649)', () => {
  const DANA: Contact = { ...PRIYA, id: 'dana', name: 'Dana Whitfield', company: '', customerId: 'c-dana' }
  const money = (id: string, number: string, open: number | null): BidMoneyLine => ({
    bidId: null,
    job: { id, number, name: `Job ${number}`, status: 'billed', customerId: 'c-dana', customerName: 'Dana Whitfield', customerPhone: null, customerEmail: null, createdAt: null },
    stage: 'Billed',
    open,
    bills: [],
    payUrl: null,
    promise: null,
    pastDays: null,
  staleDays: null,
  payments: [],
  words: [],
    tone: 'quiet',
  })
  const theirText = (patch: Partial<ThreadMessage> = {}): ThreadMessage => sentText({ id: 'm-in', contactId: 'dana', direction: 'in', who: 'Dana Whitfield', body: 'Check goes out the 25th.', ...patch })

  it('opens the sheet on the line’s own job, with their name and the text filled in', async () => {
    open.contactId = 'dana'
    const loadLines = vi.fn(async () => [money('j1', '1032', 4200), money('j2', '1040', 900)])
    renderThread(fakeIo(), DANA, false, theirText({ jobId: 'pipeline:j2' }), loadLines)
    fireEvent.click(await within(screen.getByTestId('under')).findByRole('button', { name: 'Write down their word' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    expect(loadLines).toHaveBeenCalledWith('c-dana')
    expect(screen.getByText('#1040 · Job 1040')).toBeTruthy()
    expect((screen.getByLabelText('Who said it') as HTMLInputElement).value).toBe('Dana Whitfield')
    expect(screen.getByRole('radio', { name: 'Text' }).getAttribute('aria-checked')).toBe('true')
  })

  it('a line on no job with two jobs open asks which, and the pick opens the sheet', async () => {
    open.contactId = 'dana'
    const loadLines = vi.fn(async () => [money('j1', '1032', 4200), money('j2', '1040', 900), money('j3', '1050', 0)])
    renderThread(fakeIo(), DANA, false, theirText({ channel: 'call' }), loadLines)
    fireEvent.click(await within(screen.getByTestId('under')).findByRole('button', { name: 'Write down their word' }))
    await within(screen.getByTestId('under')).findByText('Which job is it about?')
    expect(within(screen.getByTestId('under')).queryByRole('button', { name: '#1050 · Job 1050' })).toBeNull()
    fireEvent.click(within(screen.getByTestId('under')).getByRole('button', { name: '#1032 · Job 1032' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    expect(screen.getByRole('radio', { name: 'Phone' }).getAttribute('aria-checked')).toBe('true')
  })

  it('with no job of theirs to write on, the press says so and opens nothing', async () => {
    open.contactId = 'dana'
    renderThread(fakeIo(), DANA, false, theirText(), async () => [])
    fireEvent.click(await within(screen.getByTestId('under')).findByRole('button', { name: 'Write down their word' }))
    expect(await screen.findByText('None of their jobs is yours to write on.')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // The day they said (v2.8255). The hook reads the real clock, so the text is from now and names tomorrow.
  it('a day said in their text is drawn beside the press, and the sheet opens with it filled in', async () => {
    open.contactId = 'dana'
    const at = new Date().toISOString()
    const tomorrow = dayAfter(todayYmdInAppTz(new Date(at)))
    const standing = { ...money('j2', '1040', 900), promise: { kind: 'promise', promisedYmd: '2020-01-06' } } as unknown as BidMoneyLine
    renderThread(fakeIo(), DANA, false, theirText({ jobId: 'pipeline:j2', at, body: 'We will pay tomorrow.' }), async () => [standing])
    const under = within(screen.getByTestId('under'))
    await under.findByRole('button', { name: 'Write down their word' })
    const heard = screen.getByTestId('under').querySelector('[data-heard-day]') as HTMLElement
    expect(heard.getAttribute('data-heard-day')).toBe(tomorrow)
    expect(heard.textContent).toBe(`They said ${dayLabel(tomorrow)}.`)
    expect(heard.querySelector('[data-value="worked-out"]')?.textContent).toBe(dayLabel(tomorrow))
    fireEvent.click(under.getByRole('button', { name: 'Write down their word' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    // The date box holds the day they said; the board's own date still answers Clear date.
    expect((screen.getByLabelText('Promised payment date') as HTMLInputElement).value).toBe(tomorrow)
    expect(screen.getByText(`${dayLabel(tomorrow)} is read from their text. Change it if they meant another day.`)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Clear date' })).toBeTruthy()
  })

  it('no day is drawn under a call or an email, or under a text that names none, and the sheet opens as before', async () => {
    open.contactId = 'dana'
    for (const patch of [{ channel: 'call' as const, body: 'We will pay tomorrow.' }, { channel: 'email' as const, body: 'We will pay tomorrow.' }, { body: 'Thanks, got it.' }]) {
      renderThread(fakeIo(), DANA, false, theirText({ jobId: 'pipeline:j2', ...patch }), async () => [money('j2', '1040', 900)])
      await within(screen.getByTestId('under')).findByRole('button', { name: 'Write down their word' })
      expect(screen.getByTestId('under').querySelector('[data-heard-day]')).toBeNull()
      cleanup()
    }
    renderThread(fakeIo(), DANA, false, theirText({ jobId: 'pipeline:j2', body: 'Thanks, got it.' }), async () => [money('j2', '1040', 900)])
    fireEvent.click(await within(screen.getByTestId('under')).findByRole('button', { name: 'Write down their word' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    expect((screen.getByLabelText('Promised payment date') as HTMLInputElement).value).toBe('')
    expect(document.querySelector('[data-promise-sheet-context]')).toBeNull()
  })

  // The mark on the line (v2.8271): the sheet saved the job's promise, and the line it opened under takes the day.
  const openSheet = async (io: FollowUpThreadIo, body = 'We will pay tomorrow.', lines: BidMoneyLine[] = [money('j2', '1040', 900)]) => {
    open.contactId = 'dana'
    const at = new Date().toISOString()
    renderThread(io, DANA, false, theirText({ jobId: 'pipeline:j2', at, body }), async () => lines)
    fireEvent.click(await within(screen.getByTestId('under')).findByRole('button', { name: 'Write down their word' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    return dayAfter(todayYmdInAppTz(new Date(at)))
  }
  const mark = (message_id: string, kind: string | null, day: string, job_id: string | null = null) => ({ id: `p-${message_id}`, message_id, kind, state: 'written', day, day_words: null, writes: null, job_id, decided_by: 'u-rosa', decided_at: '2026-10-01T15:00:00.000Z', message: { contact_id: 'dana', at: '2026-10-01T14:00:00.000Z' } })

  it('a promise saved from a line marks that line with the day saved, and reads the thread again', async () => {
    const io = fakeIo({ writeDownPayment: vi.fn(async () => undefined) })
    const tomorrow = await openSheet(io)
    const readsBefore = (io.loadThread as ReturnType<typeof vi.fn>).mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Save promise' }))
    await waitFor(() => expect(io.writeDownPayment).toHaveBeenCalledWith('m-in', tomorrow, 'j2'))
    await waitFor(() => expect((io.loadThread as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(readsBefore))
    expect(await screen.findByText('Promise saved.')).toBeTruthy()
    expect(screen.queryByText(/Their line was not marked/)).toBeNull()
  })

  it('Never said that takes the day off every line that carries it as a payment, and a paid claim takes off none', async () => {
    const read = { ...rows(), promises: [mark('m-in', 'payment', '2026-10-09'), mark('m-older', 'payment', '2026-10-09'), mark('m-other', 'payment', '2026-10-16'), mark('m-bid', 'decision', '2026-10-09')] }
    const io = fakeIo({ writeDownPayment: vi.fn(async () => undefined) }, read)
    await openSheet(io, 'Thanks, got it.')
    neverSaid.ymd = '2026-10-09'
    neverSaid.claim = true
    fireEvent.click(screen.getByTestId('say-never'))
    await settleTick()
    expect(io.writeDownPayment).not.toHaveBeenCalled()
    neverSaid.claim = false
    fireEvent.click(screen.getByTestId('say-never'))
    await waitFor(() => expect((io.writeDownPayment as ReturnType<typeof vi.fn>).mock.calls).toEqual([['m-in', null], ['m-older', null]]))
  })

  // A mark names its job (punch list #421 PR 5): the word came off job 1040, so a mark naming job 1032 stays.
  it('Never said that leaves a mark that names another of their jobs, and takes off its own and one from before', async () => {
    const read = { ...rows(), promises: [mark('m-in', 'payment', '2026-10-09', 'j2'), mark('m-old', 'payment', '2026-10-09'), mark('m-1032', 'payment', '2026-10-09', 'j1')] }
    const io = fakeIo({ writeDownPayment: vi.fn(async () => undefined) }, read)
    await openSheet(io, 'Thanks, got it.')
    neverSaid.ymd = '2026-10-09'
    neverSaid.claim = false
    fireEvent.click(screen.getByTestId('say-never'))
    await waitFor(() => expect((io.writeDownPayment as ReturnType<typeof vi.fn>).mock.calls).toEqual([['m-in', null], ['m-old', null]]))
  })

  it('a line tied to a Pipeline job opens on it, and one tied to a bid opens on the job that bid became', async () => {
    open.contactId = 'dana'
    const lines = [money('j1', '1032', 4200), { ...money('j2', '1040', 900), bidId: 'b9' }]
    renderThread(fakeIo(), DANA, false, theirText({ jobId: 'bid:b9', channel: 'call' }), async () => lines)
    fireEvent.click(await within(screen.getByTestId('under')).findByRole('button', { name: 'Write down their word' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    expect(screen.getByText('#1040 · Job 1040')).toBeTruthy()
  })

  // One thread, every job (v2.8307): the word came off job 1040, and job 1032 still has a promise for the same day.
  it('Never said that leaves the day on the thread while another job of theirs still has a promise for it, and says so', async () => {
    const read = { ...rows(), promises: [mark('m-in', 'payment', '2026-10-09'), mark('m-older', 'payment', '2026-10-09')] }
    const io = fakeIo({ writeDownPayment: vi.fn(async () => undefined) }, read)
    const other = { ...money('j1', '1032', 4200), words: [{ kind: 'promise', promisedYmd: '2026-10-09' }] } as unknown as BidMoneyLine
    await openSheet(io, 'Thanks, got it.', [money('j2', '1040', 900), other])
    neverSaid.ymd = '2026-10-09'
    neverSaid.claim = false
    fireEvent.click(screen.getByTestId('say-never'))
    expect(await screen.findByText('Their line still shows Fri Oct 9. Another promise of theirs names that day.')).toBeTruthy()
    expect(io.writeDownPayment).not.toHaveBeenCalled()
  })

  it('a read of their jobs that fails leaves the marks and says the line still shows the day', async () => {
    const read = { ...rows(), promises: [mark('m-in', 'payment', '2026-10-09')] }
    const io = fakeIo({ writeDownPayment: vi.fn(async () => undefined) }, read)
    open.contactId = 'dana'
    const loadLines = vi.fn(async () => [money('j2', '1040', 900)])
    renderThread(io, DANA, false, theirText({ jobId: 'pipeline:j2', body: 'Thanks, got it.' }), loadLines)
    fireEvent.click(await within(screen.getByTestId('under')).findByRole('button', { name: 'Write down their word' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    loadLines.mockRejectedValueOnce(new Error('The read timed out.'))
    neverSaid.ymd = '2026-10-09'
    neverSaid.claim = false
    fireEvent.click(screen.getByTestId('say-never'))
    expect(await screen.findByText(/^The word is off the job\. Their line still shows the day\./)).toBeTruthy()
    expect(io.writeDownPayment).not.toHaveBeenCalled()
  })

  it('a refused mark says the job took the word and why, and a client ahead of the push says nothing', async () => {
    const refused = new DatabaseError('Failed to mark the line with their promise: Someone has said what that day is already.', 'P0001', null, {
      serverMessage: 'Someone has said what that day is already.',
      operationName: 'mark the line with their promise',
    })
    await openSheet(fakeIo({ writeDownPayment: vi.fn(async () => Promise.reject(refused)) }))
    fireEvent.click(screen.getByRole('button', { name: 'Save promise' }))
    expect(await screen.findByText('The promise is saved on the job. Their line was not marked. Someone has said what that day is already.')).toBeTruthy()
    expect(screen.getByText('Promise saved.')).toBeTruthy()
    cleanup()
    const ahead = fakeIo({ writeDownPayment: vi.fn(async () => Promise.reject(new Error('Could not find the function public.write_down_payment(p_day, p_message_id) in the schema cache'))) })
    await openSheet(ahead)
    fireEvent.click(screen.getByRole('button', { name: 'Save promise' }))
    await waitFor(() => expect(ahead.writeDownPayment).toHaveBeenCalled())
    await settleTick()
    expect(screen.queryByText(/Their line was not marked/)).toBeNull()
  })
})

/**
 * A day was heard, say what it is (punch list #421): under their own text or voicemail naming a day still ahead, one
 * press says what the day is a promise of. The hook reads the real clock, so each line is from now and names tomorrow.
 */
describe('A day was heard under their line (punch list #421)', () => {
  const IVY: Contact = { ...GREG, id: 'ivy', kind: 'arch', name: 'Ivy Stone', company: 'ZZ Test Studio', trade: undefined }
  const DANA: Contact = { ...PRIYA, id: 'dana', name: 'Dana Whitfield', company: '', customerId: 'c-dana' }
  const theirs = (contactId: string, body: string, patch: Partial<ThreadMessage> = {}): ThreadMessage =>
    sentText({ id: 'm-in', contactId, direction: 'in', who: 'Them', at: new Date().toISOString(), body, ...patch })
  const tomorrow = () => dayAfter(todayYmdInAppTz())
  const heardRow = (kind: string | null, state: string, day: string, writes: string | null = null) => ({
    id: 'p-m-in', message_id: 'm-in', kind, state, day, day_words: null, writes, decided_by: 'u-rosa', decided_at: state === 'offered' ? null : '2026-10-01T15:00:00.000Z', message: { contact_id: 'greg', at: '2026-10-01T14:00:00.000Z' },
  })
  const under = () => within(screen.getByTestId('under'))
  /** The first element under the line that matches, once it draws. */
  const drawn = (selector: string) =>
    waitFor(() => {
      const el = screen.getByTestId('under').querySelector(selector)
      if (!el) throw new Error(`${selector} not drawn yet`)
      return el as HTMLElement
    })

  it('a trade partner’s text: the day as a value, their three kinds and just talk, and no Another day on a text', async () => {
    open.contactId = 'greg'
    renderThread(fakeIo({ writeDownHeard: vi.fn(async () => undefined) }), GREG, false, theirs('greg', 'We can get you the quote by tomorrow.'))
    const line = await drawn('[data-heard-choice]')
    expect(line.getAttribute('data-heard-choice')).toBe(tomorrow())
    expect(line.querySelector('[data-value="worked-out"]')?.textContent).toBe(dayLabel(tomorrow()))
    expect(line.textContent).toContain(`${dayLabel(tomorrow())} is a promise of`)
    expect(under().getAllByRole('button').map((b) => b.textContent)).toEqual(['Their quote', 'A start or delivery', 'Insurance or W-9', 'just talk'])
    expect(under().getByRole('button', { name: 'Their quote' }).getAttribute('title')).toBe('Goes on their ask on the Board')
  })

  it('Their quote writes the line in one press, says so, and reads the thread again', async () => {
    open.contactId = 'greg'
    const io = fakeIo({ writeDownHeard: vi.fn(async () => undefined) })
    renderThread(io, GREG, false, theirs('greg', 'We can get you the quote by tomorrow.'))
    reread.mockClear()
    fireEvent.click(await under().findByRole('button', { name: 'Their quote' }))
    await waitFor(() => expect(io.writeDownHeard).toHaveBeenCalledWith('m-in', 'quote', tomorrow(), null))
    expect(await screen.findByText(`Written down. Their quote by ${dayLabel(tomorrow())}.`)).toBeTruthy()
    expect(reread).toHaveBeenCalled()
  })

  it('then the write-throughs (PR 4): they get the line, the person and the words, and their words are the toast', async () => {
    open.contactId = 'greg'
    const through = vi.fn(async () => ({ words: 'Written down. Their quote by then. It went on their ask on the Board.', tone: 'success' as const }))
    const io = fakeIo({ writeDownHeard: vi.fn(async () => undefined), writeHeardThrough: through })
    renderThread(io, { ...GREG, gcCompanyId: 'hillside' }, false, theirs('greg', 'Quote by tomorrow.', { jobId: 'project:p1' }))
    fireEvent.click(await under().findByRole('button', { name: 'Their quote' }))
    expect(await screen.findByText('Written down. Their quote by then. It went on their ask on the Board.')).toBeTruthy()
    expect(through).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.objectContaining({ id: 'm-in', channel: 'text', jobId: 'project:p1' }),
        contact: expect.objectContaining({ id: 'greg', gcCompanyId: 'hillside' }),
        kind: 'quote',
        writes: null,
        ymd: tomorrow(),
        written: `Written down. Their quote by ${dayLabel(tomorrow())}.`,
        by: { userId: SMOKE_AUTH_USER_ID, name: 'Robert' },
      }),
    )
    // Just talk writes nothing else, so nothing goes through.
    fireEvent.click(under().getByRole('button', { name: 'just talk' }))
    expect(await screen.findByText('Kept as just talk. Nothing else was written.')).toBeTruthy()
    expect(through).toHaveBeenCalledTimes(1)
  })

  it('a start or delivery writes a start, and just talk writes no kind', async () => {
    open.contactId = 'greg'
    const io = fakeIo({ writeDownHeard: vi.fn(async () => undefined) })
    renderThread(io, GREG, false, theirs('greg', 'Crew can start tomorrow.'))
    fireEvent.click(await under().findByRole('button', { name: 'A start or delivery' }))
    await waitFor(() => expect(io.writeDownHeard).toHaveBeenCalledWith('m-in', 'start', tomorrow(), 'start'))
    fireEvent.click(under().getByRole('button', { name: 'just talk' }))
    await waitFor(() => expect(io.writeDownHeard).toHaveBeenLastCalledWith('m-in', null, tomorrow(), null))
    expect(await screen.findByText('Kept as just talk. Nothing else was written.')).toBeTruthy()
  })

  it('an architect’s voicemail offers Another day, and the day picked is the one written', async () => {
    open.contactId = 'ivy'
    const io = fakeIo({ writeDownHeard: vi.fn(async () => undefined) })
    renderThread(io, IVY, false, theirs('ivy', 'You will have our answer tomorrow.', { channel: 'voicemail' }))
    expect((await under().findAllByRole('button')).map((b) => b.textContent)).toEqual(['Their answer', 'The certificate', 'just talk', 'Another day'])
    fireEvent.click(under().getByRole('button', { name: 'Another day' }))
    const picker = within(screen.getByTestId('under').querySelector('[data-heard-another-day]') as HTMLElement)
    const chips = picker.getAllByRole('button')
    const later = chips[2]!
    const laterLabel = later.getAttribute('aria-label')!
    fireEvent.click(later)
    await waitFor(() => expect(screen.getByTestId('under').querySelector('[data-heard-another-day]')).toBeNull())
    expect(screen.getByTestId('under').textContent).toContain(`${laterLabel} is a promise of`)
    fireEvent.click(under().getByRole('button', { name: 'The certificate' }))
    await waitFor(() => expect((io.writeDownHeard as ReturnType<typeof vi.fn>).mock.calls[0]![0]).toBe('m-in'))
    const [, kind, day] = (io.writeDownHeard as ReturnType<typeof vi.fn>).mock.calls[0]!
    expect([kind, dayLabel(day as string)]).toEqual(['cert', laterLabel])
  })

  it('a line already said draws its words in place of the choice, and just talk draws nothing', async () => {
    open.contactId = 'greg'
    const day = tomorrow()
    renderThread(fakeIo({ writeDownHeard: vi.fn(async () => undefined) }, { ...rows(), heard: [heardRow('papers', 'written', day, 'w9')] }), GREG, false, theirs('greg', 'W-9 by tomorrow.'))
    const said = await drawn('[data-heard-written]')
    expect(said.textContent).toBe(`Written down as their W-9 by ${dayLabel(day)}.`)
    expect(under().queryAllByRole('button')).toEqual([])
    cleanup()
    renderThread(fakeIo({ writeDownHeard: vi.fn(async () => undefined) }, { ...rows(), heard: [heardRow(null, 'no', day)] }), GREG, false, theirs('greg', 'W-9 by tomorrow.'))
    await settleTick()
    await waitFor(() => expect(screen.getByTestId('header').textContent).not.toBe(''))
    expect(screen.getByTestId('under').textContent).toBe('')
  })

  it('an offered day still offers the choice', async () => {
    open.contactId = 'greg'
    renderThread(fakeIo({ writeDownHeard: vi.fn(async () => undefined) }, { ...rows(), heard: [heardRow(null, 'offered', tomorrow())] }), GREG, false, theirs('greg', 'Quote tomorrow.'))
    expect(await under().findByRole('button', { name: 'Their quote' })).toBeTruthy()
  })

  it('a refusal says the database’s own words', async () => {
    open.contactId = 'greg'
    const io = fakeIo({ writeDownHeard: vi.fn(async () => Promise.reject(new DatabaseError('Someone has said what that day is already.', 'P0001'))) })
    renderThread(io, GREG, false, theirs('greg', 'Quote by tomorrow.'))
    fireEvent.click(await under().findByRole('button', { name: 'Their quote' }))
    expect(await screen.findByText(/Someone has said what that day is already/)).toBeTruthy()
  })

  it('a customer’s text: A payment opens #129’s sheet on the day, beside their other two kinds', async () => {
    open.contactId = 'dana'
    const money: BidMoneyLine = {
      bidId: null,
      job: { id: 'j2', number: '1040', name: 'Job 1040', status: 'billed', customerId: 'c-dana', customerName: 'Dana Whitfield', customerPhone: null, customerEmail: null, createdAt: null },
      stage: 'Billed', open: 900, bills: [], payUrl: null, promise: null, pastDays: null, staleDays: null, payments: [], words: [], tone: 'quiet',
    }
    const io = fakeIo({ writeDownHeard: vi.fn(async () => undefined) })
    renderThread(io, DANA, false, theirs('dana', 'We will pay tomorrow.', { jobId: 'pipeline:j2' }), async () => [money])
    expect((await under().findAllByRole('button')).map((b) => b.textContent)).toEqual(['A payment', 'Their answer on our bid', 'A day we can be on site', 'just talk'])
    expect(under().queryByRole('button', { name: 'Write down their word' })).toBeNull()
    fireEvent.click(under().getByRole('button', { name: 'A payment' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    expect((screen.getByLabelText('Promised payment date') as HTMLInputElement).value).toBe(tomorrow())
    expect(io.writeDownHeard).not.toHaveBeenCalled()
  })

  it('a customer’s line called just talk keeps Write down their word, as before #421', async () => {
    open.contactId = 'dana'
    const read = { ...rows(), heard: [{ ...heardRow(null, 'no', tomorrow()), message: { contact_id: 'dana', at: '2026-10-01T14:00:00.000Z' } }] }
    renderThread(fakeIo({ writeDownHeard: vi.fn(async () => undefined) }, read), DANA, false, theirs('dana', 'We will pay tomorrow.'), async () => [])
    expect(await under().findByRole('button', { name: 'Write down their word' })).toBeTruthy()
    expect(under().queryByRole('button', { name: 'A payment' })).toBeNull()
  })
})

/**
 * Who is off (v2.6060, punch list #141 PR 4): the hook reads the team's Push me hours with the team and hands them to
 * the header's pill. The hook reads the real clock, so the hours here are on a day that is never today, one hour long:
 * off whenever the test runs, back inside the week.
 */
const notToday = (): OfficeHours => ({ ...OFFICE_HOURS, days: [(new Date().getDay() + 3) % 7], opens: '06:00', closes: '07:00', always: false })

describe('useFollowUpThreadSlots: the pill in a folded header (punch list #348)', () => {
  const renderLook = (folded: boolean) =>
    renderWithProviders(
      <MessagesRereadContext.Provider value={reread}>
        <Harness io={fakeIo()} contact={GREG} folded={folded} />
      </MessagesRereadContext.Provider>,
    )

  it('a folded header gets the face alone, with the words as its name', async () => {
    renderLook(true)
    const face = await header().findByRole('button', { name: 'Rosa has this' })
    expect(face.textContent).toBe('Ros') // Robert is on the team too, so each face takes the letters that part them
    expect(face.hasAttribute('data-who-face')).toBe(true)
  })

  it('a wide header, and a window that hands no look, get the whole pill', async () => {
    renderLook(false)
    const wide = await header().findByRole('button', { name: 'Rosa has this' })
    expect(wide.textContent).toBe('RosRosa has this')
    expect(wide.hasAttribute('data-who-face')).toBe(false)
    cleanup()
    renderThread(fakeIo())
    expect((await header().findByRole('button', { name: 'Rosa has this' })).textContent).toBe('RosRosa has this')
  })
})

describe('useFollowUpThreadSlots: who is off (v2.6060)', () => {
  beforeEach(() => {
    open.contactId = 'greg'
  })

  it('the header’s pill says the holder is off until their hours open', async () => {
    const loadPushHours = vi.fn(async () => new Map([['u-rosa', notToday()]]))
    renderThread(fakeIo({ loadPushHours }))
    const pill = await header().findByRole('button', { name: /^Rosa has this · off until / })
    expect(pill.title).toMatch(/^Rosa has the replies and is off until .+\. The office hears at once\./)
    expect(loadPushHours).toHaveBeenCalledWith([SMOKE_AUTH_USER_ID, 'u-rosa'])
  })

  it('with nobody holding it and the whole team off, the pill says the office is off', async () => {
    const loadPushHours = vi.fn(async () => new Map([[SMOKE_AUTH_USER_ID, notToday()], ['u-rosa', notToday()]]))
    renderThread(fakeIo({ loadPushHours }, rows({ has_user_id: null, has_since: null, has_how: null })))
    expect(await header().findByRole('button', { name: /^Nobody has it · the office is off until / })).toBeTruthy()
  })

  it('an io without the read, or a read that fails, leaves the pill as it was', async () => {
    renderThread(fakeIo())
    expect(await header().findByRole('button', { name: 'Rosa has this' })).toBeTruthy()
    cleanup()
    renderThread(fakeIo({ loadPushHours: vi.fn(async () => Promise.reject(new Error('no'))) }))
    expect(await header().findByRole('button', { name: 'Rosa has this' })).toBeTruthy()
  })
})
