// @vitest-environment jsdom
/**
 * Finding 445: on a phone an open **Quick replies** strip makes the reply box taller. With the keyboard down the room
 * did not fall and the box did not wake, and a tapped line takes no focus on an iPhone, so nothing brought the taller
 * box's foot up: 4.5 of the send press's 29 points showed at 375 points. A press on the strip's line is the person's
 * own press in the box, so the thread's column now follows the foot after one, and once more when the strip's lines
 * land. Every person is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { renderWithProviders, settle } from '../../../../test/renderSmokeMocks'
import type { AttachIo } from '../../../../lib/messages/attachIo'
import type { JobTile } from '../../../../lib/messages/jobTiles'
import { DEMO_NOW } from '../../../../lib/messages/messagesDemo'
import type { PapersIo } from '../../../../lib/messages/papersIo'
import type { ReplyIo } from '../../../../lib/messages/replyIo'
import { spineMessagesView } from '../../../../lib/messages/spineRows'
import type { QuickReply } from '../../../../lib/quickReplies/kernel'
import type { QuickRepliesIo } from '../../../../lib/quickReplies/quickRepliesIo'
import { OpenThreadContext, type OpenThread } from '../openThread'
import { MessagesRereadContext } from '../useMessagesReread'
import { ReplyBox } from './ReplyBox'

vi.mock('./useTextsOn', () => ({ useTextsOn: () => true }))
vi.mock('../../../../hooks/useFlowNow', () => ({ useFlowNow: () => null, openFlowStep: vi.fn() }))

const noPapers: PapersIo = { load: () => Promise.resolve([]) }
const fakeIo = (): ReplyIo => ({
  loadSender: vi.fn(() => Promise.resolve({ name: 'Robert', title: 'Project manager', cell: '(210) 555-0142' })),
  addNote: vi.fn(() => Promise.resolve('m-note-new')),
  sendEmail: vi.fn(() => Promise.resolve('m-email-new')),
  sendText: vi.fn(() => Promise.resolve('m-text-new')),
  logCall: vi.fn(() => Promise.resolve('m-call-new')),
})
const fakeAttach = (): AttachIo => ({
  loadJobFiles: vi.fn(() => Promise.resolve({ files: [], driveFailed: false })),
  hasPortal: vi.fn(() => Promise.resolve(false)),
  readDevice: vi.fn(() => Promise.resolve({ base64: '', mime: 'text/plain' })),
})

const LINE: QuickReply = {
  id: 'q1',
  text: 'Your quote is in your portal now, thank you.',
  for: 'trade',
  stepId: null,
  scope: 'team',
  addedBy: 'u-rosa',
  addedAt: Date.parse('2026-09-30T13:10:00.000Z'),
  removed: false,
  uses: {},
  lastUsed: null,
  textEs: null,
  phoneOrder: null,
  phoneName: null,
}
/** The strip's lines, held until a test lets them go: on a phone they land a moment after the press. */
function heldQuick(): { io: QuickRepliesIo; land: () => void } {
  let land = () => {}
  const lines = new Promise<QuickReply[]>((resolve) => {
    land = () => resolve([LINE])
  })
  return {
    land: () => land(),
    io: {
      loadLines: vi.fn(() => lines),
      loadVersions: vi.fn(() => Promise.resolve({})),
      press: vi.fn(() => Promise.resolve()),
      add: vi.fn(() => Promise.resolve('q-new')),
      edit: vi.fn(() => Promise.resolve(1)),
      remove: vi.fn(() => Promise.resolve()),
      restore: vi.fn(() => Promise.resolve()),
      setPress: vi.fn(() => Promise.resolve(1)),
      setShortcut: vi.fn(() => Promise.resolve(1)),
    },
  }
}

const realRect = HTMLElement.prototype.getBoundingClientRect
/** The thread's column ends at 300 px and the box's foot at `boxBottom`: jsdom lays nothing out. */
function rooms(boxBottom: number) {
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const bottom = this.hasAttribute('data-thread-column') ? 300 : this.hasAttribute('data-reply-box') ? boxBottom : 0
    return { width: 375, height: bottom, top: 0, left: 0, right: 375, bottom, x: 0, y: 0, toJSON: () => ({}) } as DOMRect
  }
}
beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  HTMLElement.prototype.getBoundingClientRect = realRect
})

/** The box at the foot of a thread's column. `scrolls` is a phone, where the lines and the box scroll as one. */
function thread(scrolls: boolean, quickIo: QuickRepliesIo) {
  const view = spineMessagesView()
  const contact = view.contacts.find((c) => c.id === 'c-greg')!
  const open: OpenThread = {
    contact,
    lines: view.messages.filter((m) => m.contactId === 'c-greg'),
    jobFilter: 'bid:bid-boerne',
    rail: view.rails['c-greg'] ?? [],
    tiles: view.tiles,
    userNames: view.userNames,
    nowIso: DEMO_NOW,
    searchJobs: vi.fn(() => Promise.resolve([] as JobTile[])),
  }
  renderWithProviders(
    <MessagesRereadContext.Provider value={vi.fn()}>
      <OpenThreadContext.Provider value={open}>
        <div data-thread-column style={scrolls ? { overflowY: 'auto' } : undefined}>
          <ReplyBox papersIo={noPapers} contact={contact} io={fakeIo()} attachIo={fakeAttach()} quickIo={quickIo} />
        </div>
      </OpenThreadContext.Provider>
    </MessagesRereadContext.Provider>,
  )
  return { column: document.querySelector('[data-thread-column]') as HTMLElement, box: document.querySelector('[data-reply-box]') as HTMLElement }
}
const foldedLine = (box: HTMLElement) => box.querySelector<HTMLButtonElement>('[data-qr-strip="folded"]')!
const openStrip = (box: HTMLElement) => box.querySelector<HTMLElement>('[data-qr-strip="open"]')
const field = (box: HTMLElement) => box.querySelector('textarea') as HTMLTextAreaElement

describe('the reply box’s foot after Quick replies opens (finding 445)', () => {
  it('a press on the line brings the taller box’s foot into the column, though the tap holds no focus', async () => {
    rooms(380)
    const quick = heldQuick()
    const { column, box } = thread(true, quick.io)
    await settle()
    // Drawn, the strip folded, nothing pressed: the column is where the person left it.
    expect(column.scrollTop).toBe(0)
    fireEvent.click(foldedLine(box))
    // A tap in a test page moves no focus, as a tapped line does not on an iPhone.
    expect(box.contains(document.activeElement)).toBe(false)
    await waitFor(() => expect(column.scrollTop).toBe(80))
    expect(openStrip(box)).toBeTruthy()
  })

  it('follows once more when the strip’s lines land and make it taller, then leaves the column alone', async () => {
    rooms(380)
    const quick = heldQuick()
    const { column, box } = thread(true, quick.io)
    await settle()
    fireEvent.click(foldedLine(box))
    await waitFor(() => expect(column.scrollTop).toBe(80))
    // The lines land: the strip grows by its rows and the foot is under again.
    rooms(360)
    quick.land()
    await waitFor(() => expect(within(box).getByText(/Your quote is in your portal now/)).toBeTruthy())
    await waitFor(() => expect(column.scrollTop).toBe(140))
    // The press is spent. A fold by its own press moves nothing.
    rooms(400)
    fireEvent.click(within(box).getByRole('button', { name: 'Quick replies ▾' }))
    await settle()
    expect(column.scrollTop).toBe(140)
  })

  it('a typed word that folds the strip moves nothing, and neither does the strip coming back with no press', async () => {
    rooms(300)
    const quick = heldQuick()
    quick.land()
    const { column, box } = thread(true, quick.io)
    await settle()
    fireEvent.click(foldedLine(box))
    await waitFor(() => expect(within(box).getByText(/Your quote is in your portal now/)).toBeTruthy())
    expect(column.scrollTop).toBe(0)
    // From here the foot stands under the column, so anything that follows it would show.
    rooms(380)
    fireEvent.change(field(box), { target: { value: 'On my way' } })
    await settle()
    expect(openStrip(box)).toBeNull()
    expect(column.scrollTop).toBe(0)
    // The box is emptied and the strip is back, with no press of its line and the focus elsewhere.
    fireEvent.change(field(box), { target: { value: '' } })
    await settle()
    expect(openStrip(box)).toBeTruthy()
    expect(column.scrollTop).toBe(0)
  })

  it('a strip that comes back while the person is in the box does follow', async () => {
    rooms(300)
    const quick = heldQuick()
    quick.land()
    const { column, box } = thread(true, quick.io)
    await settle()
    fireEvent.click(foldedLine(box))
    await waitFor(() => expect(within(box).getByText(/Your quote is in your portal now/)).toBeTruthy())
    fireEvent.change(field(box), { target: { value: 'On my way' } })
    await settle()
    rooms(380)
    field(box).focus()
    fireEvent.change(field(box), { target: { value: '' } })
    await waitFor(() => expect(column.scrollTop).toBe(80))
  })

  it('at a desk, where the column does not scroll, a press moves nothing', async () => {
    rooms(380)
    const quick = heldQuick()
    const { column, box } = thread(false, quick.io)
    await settle()
    fireEvent.click(foldedLine(box))
    await settle()
    expect(openStrip(box)).toBeTruthy()
    expect(column.scrollTop).toBe(0)
  })
})
