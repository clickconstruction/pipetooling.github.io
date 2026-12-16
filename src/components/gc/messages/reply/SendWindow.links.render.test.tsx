// @vitest-environment jsdom
/**
 * The send window's two props that Messages never passes (punch list #501, step 6a): `textLinks`, a text's link lines
 * made as the text goes, and `holds`, what the caller leaves off a kind. With neither the window is as it was: a text
 * goes with its five facts and no `links`. Every send here is a stand-in.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders, settle } from '../../../../test/renderSmokeMocks'
import type { Contact } from '../../../../lib/contacts/kernel'
import type { ReplyIo } from '../../../../lib/messages/replyIo'

vi.mock('./useTextsOn', () => ({ useTextsOn: () => true }))

import { SendWindow, type SendHolds, type SendTextLinks } from './SendWindow'

afterEach(cleanup)

const WINDOW = 'Before it goes, this is what they see'
const BODY = 'Here are 2 photos from ZZ Test Job 2417.'
const LINK = 'https://example.test/ph/BwcHBwcHBwcHBwcHBwcHBw'
const COMPANY = { name: 'ZZ Test Plumbing', phone: '(210) 555-0100', mailbox: 'office@example.com', address: '' }
const contact: Contact = {
  id: 'c-zz',
  kind: 'customer',
  name: 'ZZ Test Customer',
  goesBy: null,
  company: '',
  record: { table: 'customers', id: 'cust-1' },
  channels: [
    { id: 'ch-phone', kind: 'phone', value: '(210) 555-0142', optedOutAt: null },
    { id: 'ch-email', kind: 'email', value: 'zz.customer@example.com', optedOutAt: null },
  ],
  jobIds: [],
  defaultJobId: null,
}

function fakeIo(over: Partial<ReplyIo> = {}): ReplyIo {
  return {
    loadSender: vi.fn(() => Promise.resolve({ name: 'ZZ Test Office', title: 'Office', cell: null })),
    addNote: vi.fn(() => Promise.resolve('m-note')),
    sendEmail: vi.fn(() => Promise.resolve('m-email')),
    sendText: vi.fn(() => Promise.resolve('m-text')),
    logCall: vi.fn(() => Promise.resolve('m-call')),
    makeUsual: vi.fn(() => Promise.resolve()),
    ...over,
  }
}

function open(props: { kind?: 'text' | 'email'; textLinks?: SendTextLinks; holds?: SendHolds; io?: ReplyIo } = {}) {
  const io = props.io ?? fakeIo()
  const onSent = vi.fn()
  renderWithProviders(<SendWindow contact={contact} kind={props.kind ?? 'text'} body={BODY} jobKey="pipeline:job-1" company={COMPANY} io={io} textLinks={props.textLinks} holds={props.holds} onKind={() => {}} onClose={() => {}} onSent={onSent} />)
  return { io, onSent, win: screen.getByRole('dialog', { name: WINDOW }) }
}

describe('SendWindow with neither new prop, as Messages opens it', () => {
  it('sends a text with its five facts and no links, and draws the words alone', async () => {
    const { io, onSent, win } = open()
    expect(win.querySelector('[data-send-bubble]')?.textContent).toBe(BODY)
    expect(win.querySelector('[data-send-link-note]')).toBeNull()
    expect(win.querySelector('[data-send-left]')).toBeNull()
    expect(win.querySelector('[data-send-stop]')).toBeNull()
    fireEvent.click(within(win).getByRole('button', { name: 'Send as text' }))
    await waitFor(() => expect(io.sendText).toHaveBeenCalledTimes(1))
    const sent = vi.mocked(io.sendText).mock.calls[0]![0]
    expect(Object.keys(sent).sort()).toEqual(['body', 'channelId', 'contactId', 'held', 'jobKey'])
    expect(sent).toEqual({ contactId: 'c-zz', channelId: 'ch-phone', jobKey: 'pipeline:job-1', body: BODY, held: false })
    await waitFor(() => expect(onSent).toHaveBeenCalledWith('text', null))
  })

  it('sends an email of words alone, with no files', async () => {
    const { io, win } = open({ kind: 'email' })
    const send = within(win).getByRole('button', { name: 'Send as email' }) as HTMLButtonElement
    await waitFor(() => expect(send.disabled).toBe(false))
    fireEvent.click(send)
    await waitFor(() => expect(io.sendEmail).toHaveBeenCalledTimes(1))
    expect(Object.keys(vi.mocked(io.sendEmail).mock.calls[0]![0]).sort()).toEqual(['channelId', 'contactId', 'draft', 'jobKey'])
  })
})

describe('SendWindow with a text’s link lines', () => {
  const links = (before: SendTextLinks['before']): SendTextLinks => ({ lines: [{ text: 'Open them here: ', link: LINK }], note: 'This text carries one link.', before })

  it('draws each line under the words, counts it, and runs `before` ahead of the send', async () => {
    const before = vi.fn(() => Promise.resolve())
    const { io, win } = open({ textLinks: links(before) })
    const whole = `${BODY}\nOpen them here: ${LINK}`
    expect(win.querySelector('[data-send-bubble]')?.textContent).toBe(whole)
    expect(win.querySelector('[data-send-link-note]')?.textContent).toBe('This text carries one link.')
    // Their first text from us carries the opt-out line too, and the count reads all of it.
    const counted = `${whole}\n\nZZ Test Plumbing. Reply STOP to opt out.`.length
    expect(win.textContent).toContain(`${counted} characters`)
    // The window only opened: nothing is made.
    expect(before).not.toHaveBeenCalled()
    fireEvent.click(within(win).getByRole('button', { name: 'Send as text' }))
    await waitFor(() => expect(io.sendText).toHaveBeenCalledTimes(1))
    expect(before).toHaveBeenCalledTimes(1)
    expect(before.mock.invocationCallOrder[0]!).toBeLessThan(vi.mocked(io.sendText).mock.invocationCallOrder[0]!)
    expect(io.sendText).toHaveBeenCalledWith({ contactId: 'c-zz', channelId: 'ch-phone', jobKey: 'pipeline:job-1', body: BODY, held: false, links: [{ text: 'Open them here: ', link: LINK }] })
  })

  it('a refusal in `before` stops the text and is said', async () => {
    const { io, onSent, win } = open({ textLinks: links(() => Promise.reject(new Error('The link was not made.'))) })
    fireEvent.click(within(win).getByRole('button', { name: 'Send as text' }))
    expect((await within(win).findByRole('alert')).textContent).toBe('The link was not made.')
    expect(io.sendText).not.toHaveBeenCalled()
    expect(onSent).not.toHaveBeenCalled()
  })

  it('an email runs no `before` and carries no links', async () => {
    const before = vi.fn(() => Promise.resolve())
    const { io, win } = open({ kind: 'email', textLinks: links(before) })
    const send = within(win).getByRole('button', { name: 'Send as email' }) as HTMLButtonElement
    await waitFor(() => expect(send.disabled).toBe(false))
    fireEvent.click(send)
    await waitFor(() => expect(io.sendEmail).toHaveBeenCalledTimes(1))
    expect(before).not.toHaveBeenCalled()
    expect(win.querySelector('[data-send-link-note]')).toBeNull()
  })
})

describe('SendWindow with what the caller holds', () => {
  it('lists what a kind leaves off and still sends the rest', async () => {
    const { io, win } = open({ kind: 'email', holds: { email: { left: ['1 photo is left off this email.'] } } })
    expect([...win.querySelectorAll('[data-send-left]')].map((n) => n.textContent)).toEqual(['1 photo is left off this email.'])
    const send = within(win).getByRole('button', { name: 'Send as email' }) as HTMLButtonElement
    await waitFor(() => expect(send.disabled).toBe(false))
    fireEvent.click(send)
    await waitFor(() => expect(io.sendEmail).toHaveBeenCalledTimes(1))
  })

  it('a stop keeps that kind’s send press dead, says why, and leaves the other kind alone', async () => {
    const holds: SendHolds = { email: { stop: 'No photo can go on this email.' } }
    const email = open({ kind: 'email', holds })
    expect(email.win.querySelector('[data-send-stop]')?.textContent).toBe('No photo can go on this email.')
    await waitFor(() => expect(email.io.loadSender).toHaveBeenCalled())
    await waitFor(() => expect(email.win.querySelector('[data-send-head]')?.textContent).toContain('ZZ Test Office'))
    expect((within(email.win).getByRole('button', { name: 'Send as email' }) as HTMLButtonElement).disabled).toBe(true)
    cleanup()
    const text = open({ kind: 'text', holds })
    expect(text.win.querySelector('[data-send-stop]')).toBeNull()
    expect((within(text.win).getByRole('button', { name: 'Send as text' }) as HTMLButtonElement).disabled).toBe(false)
    await settle()
  })
})
