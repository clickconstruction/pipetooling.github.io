// @vitest-environment jsdom
/**
 * Finding 415: on a phone a kind pick makes the reply box taller. **Text** adds the *Send them* presses, two lines
 * on a small phone. With the keyboard down the room did not fall and the box did not wake, and a tapped chip takes
 * no focus on an iPhone, so nothing brought the taller box's foot up: the send press stood under the foot of the
 * screen. A pick is the person's own press in the box, so the thread's column now follows the foot after one,
 * whatever holds the focus. Every person is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { renderWithProviders, settle } from '../../../../test/renderSmokeMocks'
import type { AttachIo } from '../../../../lib/messages/attachIo'
import type { JobTile } from '../../../../lib/messages/jobTiles'
import { DEMO_NOW } from '../../../../lib/messages/messagesDemo'
import type { PapersIo } from '../../../../lib/messages/papersIo'
import type { ReplyIo } from '../../../../lib/messages/replyIo'
import { spineMessagesView } from '../../../../lib/messages/spineRows'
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

const realRect = HTMLElement.prototype.getBoundingClientRect
/** The thread's column ends at 300 px and the box's foot at `boxBottom`: jsdom lays nothing out. */
function rooms(boxBottom: number) {
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const bottom = this.hasAttribute('data-thread-column') ? 300 : this.hasAttribute('data-reply-box') ? boxBottom : 0
    return { width: 375, height: bottom, top: 0, left: 0, right: 375, bottom, x: 0, y: 0, toJSON: () => ({}) } as DOMRect
  }
}
afterEach(() => {
  cleanup()
  HTMLElement.prototype.getBoundingClientRect = realRect
})

/** The box at the foot of a thread's column. `scrolls` is a phone, where the lines and the box scroll as one. */
function thread(scrolls: boolean) {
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
          <ReplyBox papersIo={noPapers} contact={contact} io={fakeIo()} attachIo={fakeAttach()} />
        </div>
      </OpenThreadContext.Provider>
    </MessagesRereadContext.Provider>,
  )
  return { column: document.querySelector('[data-thread-column]') as HTMLElement, box: document.querySelector('[data-reply-box]') as HTMLElement }
}

describe('the reply box’s foot after a kind pick (finding 415)', () => {
  it('a pick brings the taller box’s foot into the column, though the tapped chip holds no focus', async () => {
    rooms(380)
    const { column, box } = thread(true)
    await settle()
    // Drawn, and nothing pressed: the column is where the person left it.
    expect(column.scrollTop).toBe(0)
    fireEvent.click(within(box).getByRole('radio', { name: 'Email' }))
    // A tap in a test page moves no focus, as a tapped chip does not on an iPhone.
    expect(box.contains(document.activeElement)).toBe(false)
    await waitFor(() => expect(column.scrollTop).toBe(80))
  })

  it('each pick follows the foot again, and only by what is under', async () => {
    rooms(380)
    const { column, box } = thread(true)
    await settle()
    fireEvent.click(within(box).getByRole('radio', { name: 'Note' }))
    await waitFor(() => expect(column.scrollTop).toBe(80))
    // The foot shows now: the next pick moves nothing.
    rooms(300)
    fireEvent.click(within(box).getByRole('radio', { name: 'Email' }))
    await settle()
    expect(column.scrollTop).toBe(80)
  })

  it('at a desk, where the column does not scroll, a pick moves nothing', async () => {
    rooms(380)
    const { column, box } = thread(false)
    await settle()
    fireEvent.click(within(box).getByRole('radio', { name: 'Email' }))
    await settle()
    expect(column.scrollTop).toBe(0)
  })
})
