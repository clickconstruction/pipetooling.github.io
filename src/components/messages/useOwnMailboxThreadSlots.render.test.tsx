// @vitest-environment jsdom
/**
 * Punch list #207 (v2.6745): the *Answered them from your own mailbox?* strip above the reply box, over a fake io. It
 * shows while the court is ours by their last word alone, not on their move, not while we owe them something, and not
 * for someone off the office team. Find my sent mail asks My email for the person's Sent to their addresses, offers Tag
 * it on a mail not yet on a thread and says so on one that is, tags onto the job in view and reads the thread again; a
 * search refusal shows the function's words and keeps the hand record open; I answered, write it down records the words
 * through the RPC and reads again. The people are made up; nothing here is a real row.
 */
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Contact } from '../../lib/contacts/kernel'
import { owedStore } from '../../lib/followUp/owedStore'
import { MY_MAIL_REFUSAL_WORDS, type MyMailRow, type MyMailTagOk, type MyMailTagPlanOk } from '../../lib/myMail/contract'
import { MY_MAIL_NOT_SIGN_IN_WORDS } from '../../lib/myMail/imitation'
import type { JobTile } from '../../lib/messages/jobTiles'
import { supabaseOwnMailboxAnswerIo, type OwnMailboxAnswerIo } from '../../lib/messages/ownMailboxAnswerIo'
import { courtOf, type ThreadMessage } from '../../lib/messages/thread'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { OpenThreadContext, type OpenThread } from '../gc/messages/openThread'
import { MessagesRereadContext } from '../gc/messages/useMessagesReread'
import { ThreadWindow } from '../gc/messages/ThreadWindow'

// ThreadWindow still calls its default slots hook before using the supplied slots.
vi.mock('../gc/messages/threadSlots', () => ({ useThreadSlots: () => ({}) }))
vi.mock('../gc/messages/MessageWindow', () => ({ MessageWindow: () => null }))
vi.mock('../gc/messages/LineFiles', () => ({ FiledLines: () => null, LineFileChips: () => null }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
const auth = vi.hoisted(() => ({ role: 'estimator' }))
vi.mock('../../hooks/useAuth', async () => {
  const { makeUseAuthValue, useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  const value = () => makeUseAuthValue({ role: auth.role, profileName: 'Wendi Doll' })
  return { ...useAuthModuleMock(), useAuth: value, useOptionalAuth: value }
})

const { useOwnMailboxThreadSlots } = await import('./useOwnMailboxThreadSlots')

afterEach(() => {
  cleanup()
  owedStore.unpublish('c-rusty')
})
beforeEach(() => {
  auth.role = 'estimator'
})

const RUSTY: Contact = {
  id: 'c-rusty',
  kind: 'customer',
  name: 'Rusty Cotterby',
  goesBy: null,
  company: 'Cotterby Builders',
  record: { table: 'customers', id: 'cust-cotterby' },
  channels: [{ id: 'ch-1', kind: 'email', value: 'rusty@cotterbybuilders.example', optedOutAt: null }],
  jobIds: ['bid:b-oak'],
  defaultJobId: null,
  customerId: 'cust-cotterby',
}
const OAK: JobTile = { key: 'bid:b-oak', kind: 'bid', num: 'B512', name: 'Oak Hill Clinic', day: { words: 'bid due Thu Nov 12 · 4 days', tone: 'soon' } }

const line = (id: string, direction: 'in' | 'out', at: string): ThreadMessage => ({
  id,
  contactId: 'c-rusty',
  jobId: 'bid:b-oak',
  channel: 'email',
  direction,
  at,
  who: direction === 'in' ? 'Rusty Cotterby' : 'Wendi Doll',
  subject: 'Bid request',
  body: direction === 'in' ? 'Can you price the plumbing on Oak Hill?' : 'Numbers attached.',
})
const THEIRS_LAST = [line('m-1', 'out', '2026-11-06T15:00:00Z'), line('m-2', 'in', '2026-11-07T15:00:00Z')]
const OURS_LAST = [line('m-1', 'in', '2026-11-06T15:00:00Z'), line('m-2', 'out', '2026-11-07T15:00:00Z')]

const sentRow = (over: Partial<MyMailRow> = {}): MyMailRow => ({
  gmailId: 'g-1',
  threadId: 't-1',
  direction: 'out',
  who: { name: 'Rusty Cotterby', address: 'rusty@cotterbybuilders.example' },
  subject: 'Re: Bid request',
  snippet: 'Numbers attached.',
  at: '2026-11-07T20:00:00.000Z',
  files: 1,
  folded: null,
  tagged: null,
  guess: null,
  inMessages: null,
  ...over,
})

function fakeIo(over: Partial<OwnMailboxAnswerIo> = {}) {
  return {
    listSent: vi.fn(async () => ({ ok: true as const, address: 'wendi@clickconstruction.example', rows: [sentRow(), sentRow({ gmailId: 'g-2', threadId: 't-2', subject: 'Re: Addendum 2', inMessages: { messageId: 'm-9', jobKey: 'bid:b-oak' } })], nextPageToken: null, folded: 0 })),
    tag: vi.fn(async () => ({ ok: true as const, jobKey: 'bid:b-oak', lines: 1, tied: 0, files: 1, contactId: 'c-rusty', unknownSender: null })),
    record: vi.fn(async () => 'm-new'),
    ...over,
  }
}

function Harness({ io, contact }: { io: OwnMailboxAnswerIo; contact: Contact }) {
  const slots = useOwnMailboxThreadSlots(io)
  return <div data-testid="above">{slots.aboveBox?.(contact)}</div>
}

function mount(io: OwnMailboxAnswerIo, lines: readonly ThreadMessage[], over: Partial<OpenThread> = {}) {
  const reread = vi.fn()
  const open: OpenThread = {
    contact: RUSTY,
    lines,
    jobFilter: 'bid:b-oak',
    rail: ['bid:b-oak'],
    tiles: { 'bid:b-oak': OAK },
    userNames: {},
    nowIso: '2026-11-08T15:00:00Z',
    searchJobs: async () => [],
    ...over,
  }
  const view = (thread: OpenThread) => (
    <MessagesRereadContext.Provider value={reread}>
      <OpenThreadContext.Provider value={thread}>
        <Harness io={io} contact={RUSTY} />
      </OpenThreadContext.Provider>
    </MessagesRereadContext.Provider>
  )
  const { rerender } = renderWithProviders(view(open))
  return { reread, above: screen.getByTestId('above'), updateLines: (next: readonly ThreadMessage[]) => rerender(view({ ...open, lines: next })) }
}

describe('useOwnMailboxThreadSlots: the strip above the box (punch list #207, v2.6745)', () => {
  it('shows on our move with its two doors, and not on theirs, not while we owe them, not off the office team', () => {
    const { above } = mount(fakeIo(), THEIRS_LAST)
    expect(within(above).getByText('Answered them from your own mailbox?')).toBeTruthy()
    expect(within(above).getByRole('button', { name: 'Find my sent mail' })).toBeTruthy()
    expect(within(above).getByRole('button', { name: 'I answered, write it down' })).toBeTruthy()
    cleanup()

    expect(mount(fakeIo(), OURS_LAST).above.querySelector('[data-own-mailbox]')).toBeNull()
    cleanup()

    owedStore.publish('c-rusty', { what: 'the revised number', byYmd: '2026-11-10', byWords: null, markedBy: 'Wendi', markedAt: '2026-11-07T16:00:00Z' })
    expect(mount(fakeIo(), THEIRS_LAST).above.querySelector('[data-own-mailbox]')).toBeNull()
    owedStore.unpublish('c-rusty')
    cleanup()

    auth.role = 'technician'
    expect(mount(fakeIo(), THEIRS_LAST).above.querySelector('[data-own-mailbox]')).toBeNull()
  })

  it('finds the sent mail to their address, offers Tag it on one not yet on a thread, tags onto the job in view and reads again', async () => {
    const io = fakeIo()
    const { above, reread } = mount(io, THEIRS_LAST)
    fireEvent.click(within(above).getByRole('button', { name: 'Find my sent mail' }))
    await waitFor(() => expect(io.listSent).toHaveBeenCalledWith('to:rusty@cotterbybuilders.example newer_than:30d'))
    const list = await within(above).findByRole('list')
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.textContent).toContain('Re: Bid request')
    expect(within(rows[0]!).getByRole('button', { name: 'Save it' })).toBeTruthy()
    expect(rows[1]!.textContent).toContain('already on the thread')
    expect(within(rows[1]!).queryByRole('button', { name: 'Save it' })).toBeNull()

    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Save it' }))
    await waitFor(() => expect(io.tag).toHaveBeenCalledWith('t-1', { kind: 'bid', id: 'b-oak' }))
    await waitFor(() => expect(reread).toHaveBeenCalledTimes(1))
    expect(within(above).getByRole('status').textContent).toBe('Saved to the job.')
    expect(within(above).queryByRole('button', { name: 'Save it' })).toBeNull()
  })

  it('shows the function\'s refusal in its own words and keeps the hand record, and says so when nothing was found', async () => {
    const io = fakeIo({ listSent: vi.fn(async () => ({ ok: false as const, error: 'off' as const, words: 'Your mail is not shown here. Turn on Show my mail on the My email tab in Settings, under Your account.' })) })
    const { above } = mount(io, THEIRS_LAST)
    fireEvent.click(within(above).getByRole('button', { name: 'Find my sent mail' }))
    await waitFor(() => expect(within(above).getByRole('status').textContent).toContain('Turn on Show my mail'))
    expect(within(above).getByRole('button', { name: 'I answered, write it down' })).toBeTruthy()
    cleanup()

    const none = fakeIo({ listSent: vi.fn(async () => ({ ok: true as const, address: 'wendi@clickconstruction.example', rows: [], nextPageToken: null, folded: 0 })) })
    const second = mount(none, THEIRS_LAST)
    fireEvent.click(within(second.above).getByRole('button', { name: 'Find my sent mail' }))
    await waitFor(() => expect(within(second.above).getByRole('status').textContent).toBe('No sent mail to them in the last 30 days. Write the answer down instead.'))
    cleanup()

    // No address on the thread: nothing is asked of My email.
    const noAddress = fakeIo()
    const third = mount(noAddress, THEIRS_LAST, { contact: { ...RUSTY, channels: [] } })
    // The slot is drawn for the contact handed in, so the harness's contact must lack the address too.
    cleanup()
    renderWithProviders(
      <MessagesRereadContext.Provider value={vi.fn()}>
        <OpenThreadContext.Provider value={{ contact: { ...RUSTY, channels: [] }, lines: THEIRS_LAST, jobFilter: null, rail: [], tiles: {}, userNames: {}, nowIso: '2026-11-08T15:00:00Z', searchJobs: async () => [] }}>
          <Harness io={noAddress} contact={{ ...RUSTY, channels: [] }} />
        </OpenThreadContext.Provider>
      </MessagesRereadContext.Provider>,
    )
    void third
    fireEvent.click(screen.getByRole('button', { name: 'Find my sent mail' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('They have no email address here. Write the answer down instead.'))
    expect(noAddress.listSent).not.toHaveBeenCalled()
  })

  it('writes the answer down with the words typed, on the job in view, and reads again; Not now puts the doors back', async () => {
    const io = fakeIo()
    const { above, reread } = mount(io, THEIRS_LAST)
    fireEvent.click(within(above).getByRole('button', { name: 'I answered, write it down' }))
    const box = within(above).getByRole('textbox', { name: 'What you told them, in a line. You can leave it blank.' })
    fireEvent.change(box, { target: { value: '  Sent the revised number Friday. ' } })
    fireEvent.click(within(above).getByRole('button', { name: 'Write it down' }))
    await waitFor(() => expect(io.record).toHaveBeenCalledWith('c-rusty', 'Sent the revised number Friday.', { kind: 'bid', id: 'b-oak' }))
    await waitFor(() => expect(reread).toHaveBeenCalledTimes(1))
    expect(within(above).getByRole('status').textContent).toBe('Written down. Their move now.')
    expect(within(above).getByRole('button', { name: 'Find my sent mail' })).toBeTruthy()
    cleanup()

    // Blank words go as null, so the function writes its own line; no job in view and no star sends none.
    const bare = fakeIo()
    const second = mount(bare, THEIRS_LAST, { jobFilter: null })
    fireEvent.click(within(second.above).getByRole('button', { name: 'I answered, write it down' }))
    fireEvent.click(within(second.above).getByRole('button', { name: 'Write it down' }))
    await waitFor(() => expect(bare.record).toHaveBeenCalledWith('c-rusty', null, null))
    cleanup()

    const third = mount(fakeIo(), THEIRS_LAST)
    fireEvent.click(within(third.above).getByRole('button', { name: 'I answered, write it down' }))
    fireEvent.click(within(third.above).getByRole('button', { name: 'Not now' }))
    expect(within(third.above).queryByRole('textbox')).toBeNull()
    expect(within(third.above).getByRole('button', { name: 'Find my sent mail' })).toBeTruthy()
  })

  it.each([
    { newerQuestion: true, move: 'Our move' },
    { newerQuestion: false, move: 'Their move' },
  ])('confirms just the save when the refreshed thread says $move', async ({ newerQuestion, move }) => {
    const io = fakeIo()
    const reread = vi.fn()
    const nowIso = '2026-11-08T15:00:00Z'
    const later = newerQuestion ? [line('m-4', 'in', '2026-11-07T21:00:00Z')] : []
    const view = (lines: readonly ThreadMessage[]) => (
      <MessagesRereadContext.Provider value={reread}>
        <OpenThreadContext.Provider value={{ contact: RUSTY, lines, jobFilter: OAK.key, rail: [OAK.key], tiles: { [OAK.key]: OAK }, userNames: {}, nowIso, searchJobs: async () => [] }}>
          <Harness io={io} contact={RUSTY} />
        </OpenThreadContext.Provider>
      </MessagesRereadContext.Provider>
    )
    const { rerender } = renderWithProviders(view([...THEIRS_LAST, ...later]))
    fireEvent.click(screen.getByRole('button', { name: 'Find my sent mail' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save it' }))
    await waitFor(() => expect(reread).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('status').textContent).toBe('Saved to the job.')

    const refreshed = [...THEIRS_LAST, line('m-3', 'out', sentRow().at), ...later]
    rerender(view(refreshed))
    expect(courtOf(refreshed, RUSTY.id, nowIso).word.split(' · ')[0]).toBe(move)
    expect(screen.queryByRole('status')?.textContent).toBe(newerQuestion ? 'Saved to the job.' : undefined)
  })
})

describe('saving Sent mail through the mailbox adapter', () => {
  // A repeat save may legitimately add nothing, even when there is no new contact to report.
  const confirmed: MyMailTagOk = { ok: true, jobKey: OAK.key, lines: 0, tied: 0, files: 0, contactId: null, unknownSender: null }
  const sent = (rows: MyMailRow[]) => ({ data: { ok: true, address: 'wendi@example.test', rows, nextPageToken: null, folded: 0 }, error: null })
  const refusal = (words: string, error = 'badRequest') => ({ ok: false, error, words })
  const stock = MY_MAIL_REFUSAL_WORDS
  const preview: MyMailTagPlanOk = {
    ok: true, plan: true, threadId: 't-1', account: 'zz@demo.test',
    job: { key: OAK.key, kind: 'bid', id: 'b-oak', name: 'ZZ Job', num: 'ZZ123' },
    counts: { lines: 0, files: 0, tied: 0, skipped: 0, filed: 0 }, mails: [], movingFrom: null,
  }
  const checkFirst = 'Could not confirm the save. Check the job before trying Save it again.'
  it.each([
    { reason: 'bare success', data: { ok: true }, error: null },
    { reason: 'malformed count', data: { ...confirmed, lines: '?' }, error: null },
    { reason: 'another job', data: { ...confirmed, jobKey: 'bid:b-other' }, error: null },
    ...[true, 'true', 1].map((plan) => ({ reason: `a preview with marker ${JSON.stringify(plan)}`, data: { ...preview, plan }, error: null })),
    { reason: 'a contradictory completion', data: { ...confirmed, error: 'error' }, error: null },
    { reason: 'a preview', data: { ...confirmed, plan: true }, error: null },
    ...['true', 1, 'false', 0, '', null, {}, []].map((plan) => ({
      reason: `an invalid preview flag (${JSON.stringify(plan)})`, data: { ...confirmed, plan }, error: null,
    })),
    { reason: 'success alongside an error', data: confirmed, error: new Error('Interrupted') },
    { reason: 'success in an HTTP error body', data: null, error: new FunctionsHttpError(new Response(JSON.stringify(confirmed), { status: 502 })) },
    { reason: 'a rejected request', data: null, error: null, thrown: new Error('Save interrupted.') },
    { reason: 'a lost acknowledgment', data: null, error: new FunctionsFetchError(new TypeError('Failed to fetch')) },
    { reason: 'a network error', data: null, error: new TypeError('Failed to fetch') },
    { reason: 'success text without a result', data: { words: 'Saved to the job.' }, error: null },
    { reason: 'success text in an unknown refusal', data: refusal('Saved to the job.', 'other'), error: null },
    // A recognized reason alone does not make arbitrary server text reliable.
    ...[
      '', '   ', 'Saved to the job.', '  SAVED   to the job. Their move now.  ', 'Successfully saved to the job.',
      'Your email was saved to the job.', 'Filed on this job.', 'Success.', 'Save complete', 'Arbitrary server detail.',
      'Job saved!', 'Success: recorded.', 'Save complete.', 'Saved — all done.', 'I saved it.',
      'That email is already on the thread.', 'Not saved.', 'Your changes were not successfully saved.',
      'Not saved to the job.', 'Your email could not be saved to the job.', 'Not yet saved.',
      'Not filed on this job.', 'Choose from saved addresses.', 'Choose another job.',
    ].map((words) => ({ reason: `custom badRequest text ${JSON.stringify(words)}`, data: refusal(words), error: null })),
    ...Object.entries(stock).map(([code, words]) => ({ reason: `the standard ${code} refusal`, data: refusal(words, code), error: null, words })),
    { reason: 'a mismatched standard reply', data: refusal(stock.notFound), error: null },
    { reason: 'a custom access refusal', data: refusal('Save complete.', 'off'), error: null },
    { reason: 'custom workspace text', data: refusal('Save complete.', 'offWorkspace'), error: null },
    { reason: 'an address mismatch under another code', data: refusal(MY_MAIL_NOT_SIGN_IN_WORDS, 'notFound'), error: null },
    { reason: 'a blank access refusal', data: refusal('', 'off'), error: null },
    { reason: 'a partial operation', data: refusal('The tag stopped partway. What was done stays. Try again in a minute.', 'google'), error: null },
    { reason: 'extra provider text', data: refusal(`${stock.google} Gmail said: synthetic detail.`, 'google'), error: null },
    { reason: 'an address mismatch', data: refusal(MY_MAIL_NOT_SIGN_IN_WORDS, 'offWorkspace'), error: null, words: MY_MAIL_NOT_SIGN_IN_WORDS },
    { reason: 'a workspace refusal with details', data: refusal(`${stock.offWorkspace} Google said: synthetic detail.`, 'offWorkspace'), error: null, words: stock.offWorkspace },
    { reason: 'a refusal in an HTTP body', data: null, error: new FunctionsHttpError(new Response(JSON.stringify(refusal('Save complete.')), { status: 400 })) },
  ])('keeps Save it available after $reason and waits for a manual retry', async (result) => {
    const invoke = vi.fn().mockResolvedValueOnce(sent([sentRow()]))
    if ('thrown' in result) invoke.mockRejectedValueOnce(result.thrown)
    else invoke.mockResolvedValueOnce({ data: result.data, error: result.error })
    invoke.mockResolvedValueOnce({ data: confirmed, error: null })
    const { reread } = mount(supabaseOwnMailboxAnswerIo({ functions: { invoke } }), THEIRS_LAST)
    fireEvent.click(screen.getByRole('button', { name: 'Find my sent mail' }))
    const save = await screen.findByRole('button', { name: 'Save it' })
    const pressOnce = () => {
      fireEvent.click(save)
      expect(save.hasAttribute('disabled')).toBe(true)
      fireEvent.click(save)
      expect(screen.queryByRole('status')).toBeNull()
      expect(reread).not.toHaveBeenCalled()
    }

    pressOnce()
    await waitFor(() => expect(save.isConnected && save.hasAttribute('disabled')).toBe(false))
    expect(screen.queryByRole('status')?.textContent).toBe('words' in result ? result.words : checkFirst)
    expect(screen.queryByText('already on the thread')).toBeNull()
    expect(save.isConnected).toBe(true)
    expect(reread).not.toHaveBeenCalled()
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(invoke).toHaveBeenLastCalledWith('gmail-mine', { body: { action: 'tag', threadId: 't-1', job: { kind: 'bid', id: 'b-oak' } } })

    pressOnce()
    expect((await screen.findByRole('status')).textContent).toBe('Saved to the job.')
    expect(screen.getByText('already on the thread')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Save it' })).toBeNull()
    expect(reread).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledTimes(3)
    expect(invoke.mock.calls[2]).toEqual(invoke.mock.calls[1])
  })

  it('accepts an explicit false preview flag on a complete save', async () => {
    const invoke = vi.fn().mockResolvedValueOnce(sent([sentRow()])).mockResolvedValueOnce({ data: { ...confirmed, plan: false }, error: null })
    const { reread } = mount(supabaseOwnMailboxAnswerIo({ functions: { invoke } }), THEIRS_LAST)
    fireEvent.click(screen.getByRole('button', { name: 'Find my sent mail' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save it' }))
    expect((await screen.findByRole('status')).textContent).toBe('Saved to the job.')
    expect(screen.queryByRole('button', { name: 'Save it' })).toBeNull()
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(reread).toHaveBeenCalledTimes(1)
  })

  it('keeps a confirmed save when refreshing the thread throws', async () => {
    const invoke = vi.fn().mockResolvedValueOnce(sent([sentRow()])).mockResolvedValueOnce({ data: confirmed, error: null })
    const { reread } = mount(supabaseOwnMailboxAnswerIo({ functions: { invoke } }), THEIRS_LAST)
    reread.mockImplementationOnce(() => { throw new Error('Refresh interrupted.') })
    fireEvent.click(screen.getByRole('button', { name: 'Find my sent mail' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save it' }))
    expect((await screen.findByRole('status')).textContent).toBe('Saved to the job. Reopen the thread to see the update.')
    expect(screen.queryByRole('button', { name: 'Save it' })).toBeNull()
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(reread).toHaveBeenCalledTimes(1)
  })

  it.each([
    { reason: 'a known refusal', data: refusal('Choose another job.') },
    { reason: 'misleading words', data: refusal('Saved to the job.') },
    { reason: 'an unknown refusal', data: refusal('Saved to the job.', 'unknown') },
    { reason: 'an incomplete answer', data: { ok: true, jobKey: 'bid:unknown' } },
  ])('clears the previous confirmation on cancel and retries only the second message after $reason', async ({ data }) => {
    const rows = [sentRow(), sentRow({ gmailId: 'g-2', threadId: 't-2', subject: 'Another reply' })]
    const invoke = vi.fn().mockResolvedValueOnce(sent(rows)).mockResolvedValueOnce({ data: confirmed, error: null })
    const other = { ...OAK, key: 'bid:b-other', name: 'Other job', num: 'B777' }
    invoke.mockResolvedValueOnce({ data, error: null }).mockResolvedValueOnce({ data: { ...confirmed, jobKey: other.key }, error: null })
    const { reread } = mount(supabaseOwnMailboxAnswerIo({ functions: { invoke } }), THEIRS_LAST, {
      jobFilter: null, rail: [OAK.key, other.key], tiles: { [OAK.key]: OAK, [other.key]: other },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Find my sent mail' }))
    const save = { name: 'Save it' }
    fireEvent.click((await screen.findAllByRole('button', save))[0]!)
    fireEvent.click(screen.getByRole('button', { name: /B512/ }))
    expect((await screen.findByRole('status')).textContent).toBe('Saved to the job.')
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(reread).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', save))
    const picker = screen.getByRole('dialog')
    const during = screen.queryByText('Saved to the job.')?.textContent
    fireEvent.click(within(picker).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    const after = screen.queryByRole('status')?.textContent
    expect({ during, after }).toEqual({ during: undefined, after: undefined })
    expect(screen.getByRole('button', save).hasAttribute('disabled')).toBe(false)
    expect(screen.getAllByText('already on the thread')).toHaveLength(1)
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(reread).toHaveBeenCalledTimes(1)

    const pickOther = () => {
      fireEvent.click(screen.getByRole('button', save))
      expect(screen.queryByRole('status')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /B777/ }))
    }
    pickOther()
    expect((await screen.findByRole('status')).textContent).toBe(checkFirst)
    expect(screen.getAllByText('already on the thread')).toHaveLength(1)
    expect(reread).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledTimes(3)
    fireEvent.click(screen.getByRole('button', save))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(invoke).toHaveBeenCalledTimes(3)
    pickOther()
    expect((await screen.findByRole('status')).textContent).toBe('Saved to the job.')
    expect(screen.getAllByText('already on the thread')).toHaveLength(2)
    expect(reread).toHaveBeenCalledTimes(2)
    expect(invoke).toHaveBeenCalledTimes(4)
    expect(invoke.mock.calls[2]).toEqual(invoke.mock.calls[3])
    expect(invoke).toHaveBeenLastCalledWith('gmail-mine', { body: { action: 'tag', threadId: 't-2', job: { kind: 'bid', id: 'b-other' } } })
  })

  async function secondMessagePicker() {
    const rows = [sentRow(), sentRow({ gmailId: 'g-2', threadId: 't-2', subject: 'Another reply' })]
    const invoke = vi.fn().mockResolvedValueOnce(sent(rows))
    const { reread, updateLines } = mount(supabaseOwnMailboxAnswerIo({ functions: { invoke } }), THEIRS_LAST, { jobFilter: null })
    renderWithProviders(<button>Outside the thread</button>)
    const outside = screen.getByRole('button', { name: 'Outside the thread' })
    fireEvent.click(screen.getByRole('button', { name: 'Find my sent mail' }))
    const items = await screen.findAllByRole('listitem')
    const second = items[1]!
    const save = within(second).getByRole('button', { name: 'Save it' })
    const open = () => {
      save.focus()
      fireEvent.click(save)
      return within(screen.getByRole('dialog'))
    }
    const choose = () => {
      const job = open().getByRole('button', { name: /B512/ })
      job.focus()
      fireEvent.click(job)
    }
    return { invoke, reread, updateLines, outside, first: items[0]!, second, save, open, choose }
  }

  it.each(['Escape', 'Close'])('returns from the picker with %s to the same Save it, then focuses the confirmed row', async (cancel) => {
    const { invoke, reread, second, save, open, choose } = await secondMessagePicker()
    invoke.mockResolvedValueOnce({ data: confirmed, error: null })
    const close = open().getByRole('button', { name: 'Close' })
    expect.soft(document.activeElement).toBe(close)
    close.focus()
    if (cancel === 'Escape') fireEvent.keyDown(close, { key: 'Escape' })
    else fireEvent.click(close)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect.soft(document.activeElement).toBe(save)
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(reread).not.toHaveBeenCalled()

    choose()
    await within(second).findByText('already on the thread')
    expect(save.isConnected).toBe(false)
    expect(document.activeElement).toBe(second)
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(invoke).toHaveBeenLastCalledWith('gmail-mine', { body: { action: 'tag', threadId: 't-2', job: { kind: 'bid', id: 'b-oak' } } })
    expect(reread).toHaveBeenCalledTimes(1)
  })

  it('does not pull focus back when Escape comes from outside the picker', async () => {
    const { invoke, reread, outside, open } = await secondMessagePicker()
    open()
    outside.focus()
    fireEvent.keyDown(outside, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(outside)
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(reread).not.toHaveBeenCalled()
  })

  it('returns to the same enabled Save it after a refusal and a failed retry', async () => {
    const { invoke, reread, save, choose } = await secondMessagePicker()
    invoke.mockResolvedValueOnce({ data: refusal(stock.notFound, 'notFound'), error: null }).mockRejectedValueOnce(new Error('Interrupted'))
    for (const words of [stock.notFound, checkFirst]) {
      choose()
      await screen.findByText(words)
      expect(save.hasAttribute('disabled')).toBe(false)
      expect.soft(document.activeElement).toBe(save)
    }
    expect(invoke).toHaveBeenCalledTimes(3)
    expect(invoke.mock.calls[2]).toEqual(invoke.mock.calls[1])
    expect(reread).not.toHaveBeenCalled()
  })

  it.each(['outside', 'another message', 'hidden strip'])('leaves focus where the user moved it during a save (%s)', async (target) => {
    const { invoke, reread, updateLines, outside, first, second, save, choose } = await secondMessagePicker()
    let finish!: (result: unknown) => void
    invoke.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    choose()
    expect.soft(document.activeElement).toBe(second)
    expect(save.hasAttribute('disabled')).toBe(true)
    fireEvent.click(save)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(invoke).toHaveBeenCalledTimes(2)
    const destination = target === 'another message' ? first : outside
    destination.focus()
    expect(document.activeElement).toBe(destination)
    const refused = target === 'another message'
    await act(async () => { finish({ data: refused ? refusal('Unconfirmed') : confirmed, error: null }) })
    if (target === 'hidden strip') {
      updateLines(OURS_LAST)
      expect(second.isConnected).toBe(false)
    }
    expect(document.activeElement).toBe(destination)
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(reread).toHaveBeenCalledTimes(refused ? 0 : 1)
  })
})

// Use the real thread header and picker with only the Sent slot and a stand-in reply field.
describe('keyboard focus when the refreshed thread no longer needs a reply', () => {
  const answered = [...THEIRS_LAST, line('m-sent', 'out', sentRow().at)]

  async function thread(picker: boolean, io = fakeIo()) {
    const reread = vi.fn()
    const writes = {
      nameContact: async () => null, tieMessage: async () => {}, setDefaultJob: async () => {},
      addJob: async () => {}, removeJob: async () => {}, searchRecords: async () => [], searchJobs: async () => [],
    }
    const person = { ...RUSTY, defaultJobId: picker ? null : OAK.key }
    const other = { ...RUSTY, id: 'c-other', name: 'Another person' }
    function Window({ lines, contact }: { lines: ThreadMessage[]; contact: Contact | null }) {
      const sent = useOwnMailboxThreadSlots(io)
      return (
        <MessagesRereadContext.Provider value={reread}>
          <button>Outside the thread</button>
          {contact && <ThreadWindow contactId={contact.id} onClose={vi.fn()} nowIso="2026-11-08T15:00:00Z" writes={writes}
            slots={{ ...sent, box: () => <textarea aria-label="Reply here" /> }}
            view={{ contacts: [person, other], messages: lines, rails: { [person.id]: [OAK.key] }, tiles: { [OAK.key]: OAK }, userNames: {} }} />}
        </MessagesRereadContext.Provider>
      )
    }
    const { rerender } = renderWithProviders(<Window contact={person} lines={THEIRS_LAST} />)
    const refresh = (lines: ThreadMessage[], contact: Contact | null = person) => rerender(<Window contact={contact} lines={lines} />)
    const more = screen.getByRole('button', { name: 'More' })
    const outside = screen.getByRole('button', { name: 'Outside the thread' })
    const reply = screen.getByRole('textbox', { name: 'Reply here' })
    fireEvent.click(screen.getByRole('button', { name: 'Find my sent mail' }))
    const save = await screen.findByRole('button', { name: 'Save it' })
    save.focus()
    await act(async () => { fireEvent.click(save) })
    const choose = async () => {
      if (picker) {
        const dialog = screen.getByRole('dialog', { name: 'Save the sent mail to a job' })
        const job = within(dialog).getByRole('button', { name: /B512/ })
        job.focus()
        fireEvent.click(job)
      }
      await screen.findByText('Saved to the job.')
      expect(io.tag).toHaveBeenCalledTimes(1)
      expect(io.tag).toHaveBeenCalledWith('t-1', { kind: 'bid', id: 'b-oak' })
      expect(reread).toHaveBeenCalledTimes(1)
    }
    return { io, reread, more, reply, outside, other, save, refresh, choose }
  }

  it.each([
    { picker: false, history: false, turn: 'Their move' },
    { picker: true, history: false, turn: 'Their move' },
    { picker: false, history: true, turn: 'Nothing waits' },
    { picker: true, history: true, turn: 'Nothing waits' },
  ])('returns to More on $turn after a save (picker $picker)', async ({ picker, history, turn }) => {
    const { choose, more, refresh } = await thread(picker)
    await choose()
    const outgoing = { ...line('m-sent', 'out', sentRow().at), history }
    refresh([...THEIRS_LAST, outgoing])
    expect(screen.queryByText('Answered them from your own mailbox?')).toBeNull()
    expect(screen.getByRole('dialog').querySelector('[data-thread-status]')?.textContent).toContain(turn)
    expect(document.activeElement).toBe(more)
  })

  it.each(['reply', 'outside'])('leaves deliberate focus on the %s control after the strip disappears', async (where) => {
    const { choose, reply, outside, refresh } = await thread(true)
    await choose()
    const destination = where === 'reply' ? reply : outside
    destination.focus()
    refresh(answered)
    expect(screen.queryByText('Answered them from your own mailbox?')).toBeNull()
    expect(document.activeElement).toBe(destination)
  })

  it.each(['throw', 'reject'])('keeps direct Save it focused across two identical immediate failures (%s)', async (failure) => {
    const io = fakeIo()
    const tag = vi.mocked(io.tag)
    const interrupted = new Error('Interrupted')
    const fail = () => { throw interrupted }
    if (failure === 'throw') tag.mockImplementationOnce(fail).mockImplementationOnce(fail)
    else tag.mockRejectedValueOnce(interrupted).mockRejectedValueOnce(interrupted)
    const { reread, save, more, refresh } = await thread(false, io)
    for (const presses of [1, 2]) {
      if (presses === 2) await act(async () => { fireEvent.click(save) })
      expect(screen.getByText(/Could not confirm the save/).getAttribute('role')).toBe('status')
      expect.soft(document.activeElement).toBe(save)
      expect(save.hasAttribute('disabled')).toBe(false)
      expect(tag).toHaveBeenCalledTimes(presses)
      expect(reread).not.toHaveBeenCalled()
    }
    fireEvent.click(save)
    await screen.findByText('Saved to the job.')
    expect(tag).toHaveBeenCalledTimes(3)
    expect(tag.mock.calls[1]).toEqual(tag.mock.calls[0])
    expect(tag.mock.calls[2]).toEqual(tag.mock.calls[0])
    expect(reread).toHaveBeenCalledTimes(1)
    refresh(answered)
    expect(document.activeElement).toBe(more)
  })

  it('discards a picker when the strip vanishes before a selection', async () => {
    const { io, reread, more, refresh } = await thread(true)
    const picker = { name: 'Save the sent mail to a job' }
    expect(screen.getByRole('dialog', picker)).toBeTruthy()
    refresh(answered)
    expect(screen.queryByRole('dialog', picker)).toBeNull()
    expect.soft(document.activeElement).toBe(more)
    refresh(THEIRS_LAST)
    expect(screen.queryByRole('dialog', picker)).toBeNull()
    expect(io.tag).not.toHaveBeenCalled()
    expect(reread).not.toHaveBeenCalled()
  })

  it.each(['switch', 'close'])('does not transfer focus to another thread on %s', async (action) => {
    const { choose, other, refresh, more } = await thread(true)
    await choose()
    const moved = vi.spyOn(more, 'focus')
    refresh(answered, action === 'switch' ? other : null)
    expect(moved).not.toHaveBeenCalled()
    moved.mockRestore()
    expect(document.activeElement).not.toBe(screen.queryByRole('button', { name: 'More' }))
    expect(screen.queryByRole('dialog', { name: /Rusty/ })).toBeNull()
  })

  it('returns Escape to the original Save it inside the open thread without filing', async () => {
    const { save, reread, io } = await thread(true)
    const picker = screen.getByRole('dialog', { name: 'Save the sent mail to a job' })
    fireEvent.keyDown(within(picker).getByRole('button', { name: 'Close' }), { key: 'Escape' })
    expect(document.activeElement).toBe(save)
    expect(screen.getByRole('dialog', { name: /Rusty/ })).toBeTruthy()
    expect(io.tag).not.toHaveBeenCalled()
    expect(reread).not.toHaveBeenCalled()
  })
})
