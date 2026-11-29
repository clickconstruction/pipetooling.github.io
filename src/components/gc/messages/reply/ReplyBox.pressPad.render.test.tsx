// @vitest-environment jsdom
/**
 * Finding 352: the reply box's small presses on a phone take the shared pad. The kind chips, **Attach** and the send
 * press stood 31, 34 and 30 px on an SE and no pad reached them. On a screen of 640 px and under the box marks itself
 * and `watchSmallPresses` marks each press under 40 px in the kinds row and the send row, so the stylesheet draws a
 * thumb's square over it and nothing moves. The box's other presses and its own windows are left as they were, since
 * a pad over the whole box lay over the press of the next row. At a desk nothing is marked. Every person is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../../../test/renderSmokeMocks'
import { BOERNE } from '../../../../test/fixtures/jobFilesDemo'
import { jobFiles } from '../../../../lib/documents/jobFiles'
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
  loadJobFiles: vi.fn(() => Promise.resolve({ files: jobFiles(BOERNE), driveFailed: false })),
  hasPortal: vi.fn(() => Promise.resolve(true)),
  readDevice: vi.fn(() => Promise.resolve({ base64: 'JVBERi0=', mime: 'application/pdf' })),
})

const realRect = HTMLElement.prototype.getBoundingClientRect
/** A screen of 640 px and under or a desk, and every drawn box 110 by 30, the send press's size on the SE. */
function screenIs(phone: boolean) {
  window.matchMedia = ((query: string) => ({ matches: phone && query === '(max-width: 640px)', media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
  HTMLElement.prototype.getBoundingClientRect = function () {
    return { width: 110, height: 30, top: 0, left: 0, right: 110, bottom: 30, x: 0, y: 0, toJSON: () => ({}) } as DOMRect
  }
}
afterEach(() => {
  cleanup()
  HTMLElement.prototype.getBoundingClientRect = realRect
  delete (window as unknown as { matchMedia?: unknown }).matchMedia
})

/** The pad walks 50 ms after the last change under the box. */
const walked = () => new Promise<void>((resolve) => setTimeout(resolve, 120))

function box() {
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
        <ReplyBox papersIo={noPapers} contact={contact} io={fakeIo()} attachIo={fakeAttach()} />
      </OpenThreadContext.Provider>
    </MessagesRereadContext.Provider>,
  )
  return document.querySelector('[data-reply-box]') as HTMLElement
}

describe('the reply box’s small presses on a phone (finding 352)', () => {
  it('marks the kind chips, Attach and the send press with their pad, and the box with the mark the stylesheet reads', async () => {
    screenIs(true)
    const el = box()
    fireEvent.click(within(el).getByRole('radio', { name: 'Email' }))
    const attach = await within(el).findByRole('button', { name: 'Attach' })
    await waitFor(() => expect(attach.hasAttribute('data-press-pad')).toBe(true))
    await walked()
    expect(el.getAttribute('data-reply-box-phone')).toBe('')
    // 30 px wants 7 px over and under. A browser adds the press's own border to that; this test page cannot read the
    // border of a press that names it in one `border` word, so the chips below hold the 8.
    expect(parseInt(attach.style.getPropertyValue('--press-pad-y'), 10)).toBeGreaterThanOrEqual(7)
    // 110 px wide is a thumb's width already, so nothing reaches sideways over a neighbour.
    expect(attach.style.getPropertyValue('--press-pad-x')).toBe('0px')
    const send = within(el).getByRole('button', { name: 'Send email…' })
    expect(send.hasAttribute('data-press-pad')).toBe(true)
    for (const kind of within(el).getAllByRole('radio')) {
      expect(kind.hasAttribute('data-press-pad')).toBe(true)
      // The pad adds the chip's 1 px border, since it is drawn from inside it (finding 340).
      expect(kind.style.getPropertyValue('--press-pad-y')).toBe('8px')
    }
  })

  it('leaves the box’s other presses as they were: Tie to, the Quick replies line and the field', async () => {
    screenIs(true)
    const el = box()
    fireEvent.click(within(el).getByRole('radio', { name: 'Email' }))
    const attach = await within(el).findByRole('button', { name: 'Attach' })
    await waitFor(() => expect(attach.hasAttribute('data-press-pad')).toBe(true))
    await walked()
    const padded = [...el.querySelectorAll<HTMLElement>('[data-press-pad]')]
    const named = [...within(el).getAllByRole('radio'), attach, within(el).getByRole('button', { name: 'Send email…' })]
    expect(padded).toHaveLength(named.length)
    for (const press of named) expect(padded).toContain(press)
    // Tie to stands in the send row and is under 40 px here: its pad would reach into the field above it.
    expect(el.querySelector('button[data-reply-tie]')).not.toBeNull()
    expect(el.querySelector('button[data-reply-tie]')!.hasAttribute('data-press-pad')).toBe(false)
  })

  it('leaves the presses of a window the box opens as they were', async () => {
    screenIs(true)
    const el = box()
    fireEvent.click(within(el).getByRole('radio', { name: 'Email' }))
    fireEvent.click(await within(el).findByRole('button', { name: 'Attach' }))
    const win = await screen.findByRole('dialog', { name: 'Attach a file' })
    await waitFor(() => expect(win.querySelector('[data-attach-row]')).toBeTruthy())
    await walked()
    expect(el.contains(win)).toBe(true)
    expect(win.querySelectorAll('button').length).toBeGreaterThan(0)
    expect(win.querySelector('[data-press-pad]')).toBeNull()
    // The box's own rows still carry theirs.
    expect(within(el).getAllByRole('radio')[0]!.hasAttribute('data-press-pad')).toBe(true)
  })

  it('at a desk marks nothing', async () => {
    screenIs(false)
    const el = box()
    fireEvent.click(within(el).getByRole('radio', { name: 'Email' }))
    await within(el).findByRole('button', { name: 'Attach' })
    await walked()
    expect(el.hasAttribute('data-reply-box-phone')).toBe(false)
    expect(document.querySelector('[data-press-pad]')).toBeNull()
  })

  it('the stylesheet draws the pad under the box’s mark, with the offsets the job windows and the Lien desk use', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toMatch(/\[data-reply-box-phone\] \[data-press-pad\] \{ position: relative; \}/)
    const rule = /\[data-reply-box-phone\] \[data-press-pad\]::after \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(rule).toContain("content: ''")
    expect(rule).toContain('position: absolute')
    for (const side of ['top', 'bottom']) expect(rule).toContain(`${side}: calc(-1 * var(--press-pad-y, 0px))`)
    for (const side of ['left', 'right']) expect(rule).toContain(`${side}: calc(-1 * var(--press-pad-x, 0px))`)
    // It is the shared rule word for word: the other callers' rule, under this box's mark.
    const shared = /\[data-site-materials-phone\] \[data-press-pad\]::after \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(rule).toBe(shared)
    // The presses right under the kinds are placed, so they draw over a chip's pad and keep their whole box.
    expect(css).toMatch(/\[data-reply-box-phone\] \[data-qr-strip\], \[data-reply-box-phone\] \[data-send-press\] \{ position: relative; \}/)
  })
})
