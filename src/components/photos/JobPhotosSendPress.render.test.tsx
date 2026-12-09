// @vitest-environment jsdom
/**
 * The office's press in the Job photos window (punch list #501, steps 6a and 6b): **Send 2 photos to a contact…**
 * opens Messages' send window to the job's customer. Every read and every send here is a stand-in: nothing is sent.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { Contact } from '../../lib/contacts/kernel'
import type { ReplyIo } from '../../lib/messages/replyIo'
import type { JobPhotoLinkIo } from '../../lib/photos/jobPhotoLinkIo'
import type { JobPhotoSendIo } from '../../lib/photos/jobPhotoSendIo'
import { EMAIL_FILES_NOT_TAKEN, type SendKeptRow } from '../../lib/photos/jobPhotoSend'
import type { AddedShot } from '../../lib/photos/jobPhotoShare'

vi.mock('../gc/messages/reply/useTextsOn', () => ({ useTextsOn: () => true }))

import { JobPhotosSendPress } from './JobPhotosSendPress'

afterEach(cleanup)

const WINDOW = 'Before it goes, this is what they see'
const LINK = 'https://example.test/ph/BwcHBwcHBwcHBwcHBwcHBw'

const shot = (id: string, description: string, shrunk = true): AddedShot => ({ id, description, shrunk })
const SHOTS = [shot('p1', 'Cleanout by the back fence'), shot('p2', 'Main shutoff'), shot('p3', 'As the camera made it', false)]

const PHONE = { id: 'ch-phone', kind: 'phone' as const, value: '(210) 555-0142', optedOutAt: null }
const EMAIL = { id: 'ch-email', kind: 'email' as const, value: 'zz.customer@example.com', optedOutAt: null }
const customer = (channels: Contact['channels'] = [PHONE, EMAIL]): Contact => ({ id: 'c-zz', kind: 'customer', name: 'ZZ Test Customer', goesBy: null, company: '', record: { table: 'customers', id: 'cust-1' }, channels, jobIds: [], defaultJobId: null })

/** A photo added a moment ago: its picture is in the photo's own bucket and the sweep has not filed it. */
const justAdded = (id: string, over: Partial<SendKeptRow> = {}): SendKeptRow => ({ id, storage_path: `job-1/${id}.jpg`, drive_file_id: null, bytes: 310_000, ...over })
/** A photo with no picture the app can attach. */
const noPicture = (id: string): SendKeptRow => justAdded(id, { storage_path: null })
/** A customer with a number and no address: the window opens on Text. */
const byPhone = () => sendIoWith({ contact: vi.fn(async () => customer([PHONE])) })

function linkIoWith(over: Partial<JobPhotoLinkIo> = {}): JobPhotoLinkIo {
  return {
    randomBytes: (n) => new Uint8Array(n).fill(7),
    sha256: async () => new Uint8Array([171, 205]).buffer,
    origin: () => 'https://example.test',
    secret: async () => false,
    make: vi.fn(async () => {}),
    list: async () => [],
    cut: async () => {},
    canShareText: () => false,
    shareText: vi.fn(async () => true),
    copy: vi.fn(async () => {}),
    ...over,
  }
}

function sendIoWith(over: Partial<JobPhotoSendIo> = {}): JobPhotoSendIo {
  return {
    customer: vi.fn(async () => 'cust-1'),
    contact: vi.fn(async () => customer()),
    kept: vi.fn(async (ids: ReadonlyArray<string>) => ids.map((id) => justAdded(id))),
    boxes: vi.fn(async () => null),
    ...over,
  }
}

function replyIoWith(over: Partial<ReplyIo> = {}): ReplyIo {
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

function draw(over: Partial<Parameters<typeof JobPhotosSendPress>[0]> = {}) {
  const linkIo = over.linkIo ?? linkIoWith()
  const io = over.io ?? sendIoWith()
  const replyIo = over.replyIo ?? replyIoWith()
  const onMade = vi.fn()
  renderWithProviders(<JobPhotosSendPress shots={SHOTS} jobId="job-1" jobLabel="ZZ Test Job 2417" userId="u1" role="assistant" site="open" onMade={onMade} {...over} linkIo={linkIo} io={io} replyIo={replyIo} />)
  return { linkIo, io, replyIo, onMade }
}

describe('JobPhotosSendPress', () => {
  it('is offered to the office with its count, and reads nothing until it is pressed', () => {
    const { io, linkIo } = draw()
    // The photo the phone could not shrink is left out, as it is from a link and a share.
    expect((screen.getByRole('button', { name: 'Send 2 photos to a contact…' }) as HTMLButtonElement).disabled).toBe(false)
    expect(io.customer).not.toHaveBeenCalled()
    expect(io.contact).not.toHaveBeenCalled()
    expect(linkIo.make).not.toHaveBeenCalled()
  })

  it('is not offered to a tech, a helper or a subcontractor', () => {
    for (const role of ['primary', 'helpers', 'subcontractor'] as const) {
      const view = renderWithProviders(<JobPhotosSendPress shots={SHOTS} jobId="job-1" jobLabel="ZZ Test Job 2417" userId="u1" role={role} site="open" linkIo={linkIoWith()} io={sendIoWith()} replyIo={replyIoWith()} onMade={() => {}} />)
      expect(screen.queryByRole('button')).toBeNull()
      expect(view.container.querySelector('[data-job-photos-send]')).toBeNull()
      view.unmount()
    }
  })

  it('is held at a secret site and when the site could not be checked, and is dead while it is checked', () => {
    for (const site of ['secret', 'unread'] as const) {
      const view = renderWithProviders(<JobPhotosSendPress shots={SHOTS} jobId="job-1" jobLabel="ZZ Test Job 2417" userId="u1" role="assistant" site={site} linkIo={linkIoWith()} io={sendIoWith()} replyIo={replyIoWith()} onMade={() => {}} />)
      expect(screen.queryByRole('button')).toBeNull()
      view.unmount()
    }
    draw({ site: 'reading' })
    expect((screen.getByRole('button', { name: 'Send 2 photos to a contact…' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a text makes the link’s row inside the send press and hands the link over as the text’s link line', async () => {
    const { io, linkIo, replyIo, onMade } = draw({ io: byPhone() })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    // They have no address, so the window opens on Text, which carries every photo by the link.
    const win = await screen.findByRole('dialog', { name: WINDOW })
    expect(win.getAttribute('data-send-window')).toBe('text')
    expect(io.kept).toHaveBeenCalledWith(['p1', 'p2'])
    expect(win.querySelector('[data-send-bubble]')?.textContent).toBe(`Here are 2 photos from ZZ Test Job 2417. Cleanout by the back fence. Main shutoff.\nOpen them here: ${LINK}`)
    expect(win.querySelector('[data-send-link-note]')?.textContent).toContain('one link to these 2 photos')
    // The window only opened: nothing is written yet.
    expect(linkIo.make).not.toHaveBeenCalled()
    expect(onMade).not.toHaveBeenCalled()

    fireEvent.click(within(win).getByRole('button', { name: 'Send as text' }))
    await waitFor(() => expect(replyIo.sendText).toHaveBeenCalledTimes(1))
    // The row keeps the link's hash, never the link.
    expect(linkIo.make).toHaveBeenCalledWith({ token_hash: 'abcd', job_id: 'job-1', photo_ids: ['p1', 'p2'], made_by: 'u1' })
    expect(JSON.stringify(vi.mocked(linkIo.make).mock.calls)).not.toContain('BwcHBwcH')
    expect(vi.mocked(linkIo.make).mock.invocationCallOrder[0]!).toBeLessThan(vi.mocked(replyIo.sendText).mock.invocationCallOrder[0]!)
    expect(replyIo.sendText).toHaveBeenCalledWith({
      contactId: 'c-zz',
      channelId: 'ch-phone',
      jobKey: 'pipeline:job-1',
      body: 'Here are 2 photos from ZZ Test Job 2417. Cleanout by the back fence. Main shutoff.',
      held: false,
      links: [{ text: 'Open them here: ', link: LINK }],
    })
    expect(onMade).toHaveBeenCalledWith([SHOTS[0], SHOTS[1]])
    expect(replyIo.sendEmail).not.toHaveBeenCalled()
    expect(await screen.findByText('The text went to ZZ Test Customer with a link to 2 photos. It is on the job’s thread.')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: WINDOW })).toBeNull()
  })

  it('a text that is refused and sent again makes the link once', async () => {
    const sendText = vi.fn<ReplyIo['sendText']>().mockRejectedValueOnce(new Error('The text did not go. Try again.')).mockResolvedValue('m-text')
    const { linkIo, onMade } = draw({ io: byPhone(), replyIo: replyIoWith({ sendText }) })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    const win = await screen.findByRole('dialog', { name: WINDOW })
    fireEvent.click(within(win).getByRole('button', { name: 'Send as text' }))
    expect(await within(win).findByRole('alert')).toBeTruthy()
    fireEvent.click(within(win).getByRole('button', { name: 'Send as text' }))
    await waitFor(() => expect(sendText).toHaveBeenCalledTimes(2))
    expect(linkIo.make).toHaveBeenCalledTimes(1)
    expect(onMade).toHaveBeenCalledTimes(1)
    expect(sendText.mock.calls[1]![0].links).toEqual([{ text: 'Open them here: ', link: LINK }])
  })

  it('a link that is refused stops the text and says why', async () => {
    const linkIo = linkIoWith({ make: vi.fn(async () => Promise.reject({ message: 'new row violates row-level security policy' })) })
    const { replyIo, onMade } = draw({ io: byPhone(), linkIo })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    const win = await screen.findByRole('dialog', { name: WINDOW })
    fireEvent.click(within(win).getByRole('button', { name: 'Send as text' }))
    expect((await within(win).findByRole('alert')).textContent).toMatch(/row-level security/)
    expect(replyIo.sendText).not.toHaveBeenCalled()
    expect(onMade).not.toHaveBeenCalled()
  })

  it('an email carries photos added a moment ago by their rows under plain names, with nothing left off', async () => {
    const { linkIo, replyIo, onMade } = draw()
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    const win = await screen.findByRole('dialog', { name: WINDOW })
    // They have an address and the photos are ready for an email, filed or not, so the window opens on Email.
    expect(win.getAttribute('data-send-window')).toBe('email')
    expect(win.querySelectorAll('[data-send-left]')).toHaveLength(0)
    expect(win.querySelector('[data-send-stop]')).toBeNull()
    expect(win.querySelector('[data-send-files]')?.textContent).toContain('zz-test-job-2417-photo-1.jpg')
    expect(win.querySelector('[data-send-files]')?.textContent).toContain('zz-test-job-2417-photo-2.jpg')

    const send = within(win).getByRole('button', { name: 'Send as email' }) as HTMLButtonElement
    await waitFor(() => expect(send.disabled).toBe(false))
    fireEvent.click(send)
    await waitFor(() => expect(replyIo.sendEmail).toHaveBeenCalledTimes(1))
    const sent = vi.mocked(replyIo.sendEmail).mock.calls[0]![0]
    expect(sent.contactId).toBe('c-zz')
    expect(sent.channelId).toBe('ch-email')
    expect(sent.jobKey).toBe('pipeline:job-1')
    expect(sent.draft.body).toBe('Here are 2 photos from ZZ Test Job 2417. Cleanout by the back fence. Main shutoff.')
    // Each photo by its row: the plain name, no Drive id and no bytes from this device.
    expect(sent.files).toEqual([
      { key: 'jobphoto:p1', name: 'zz-test-job-2417-photo-1.jpg', way: 'file', page: null, source: 'jobPhoto', ref: 'p1', path: null, mime: '' },
      { key: 'jobphoto:p2', name: 'zz-test-job-2417-photo-2.jpg', way: 'file', page: null, source: 'jobPhoto', ref: 'p2', path: null, mime: '' },
    ])
    // An email makes no link and sends no text.
    expect(linkIo.make).not.toHaveBeenCalled()
    expect(onMade).not.toHaveBeenCalled()
    expect(replyIo.sendText).not.toHaveBeenCalled()
    expect(await screen.findByText('The email went to ZZ Test Customer with 2 photos. It is on the job’s thread.')).toBeTruthy()
  })

  it('an email leaves off a photo with no picture kept, says why, and carries the rest', async () => {
    // p1 is filed and the sweep let its bucket copy go; p2 has no picture anywhere.
    const io = sendIoWith({ kept: vi.fn(async () => [justAdded('p1', { storage_path: null, drive_file_id: '1DriveFileOfp1AbCdEf' }), noPicture('p2')]) })
    const { replyIo } = draw({ io })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    const win = await screen.findByRole('dialog', { name: WINDOW })
    expect(win.getAttribute('data-send-window')).toBe('email')
    expect([...win.querySelectorAll('[data-send-left]')].map((n) => n.textContent)).toEqual(['1 photo is left off this email, since the app has no picture of it to attach. A text carries it by the link.'])
    const send = within(win).getByRole('button', { name: 'Send as email' }) as HTMLButtonElement
    await waitFor(() => expect(send.disabled).toBe(false))
    fireEvent.click(send)
    await waitFor(() => expect(replyIo.sendEmail).toHaveBeenCalledTimes(1))
    // The filed photo goes by its row too, never by its Drive id: the function reads where the row says.
    expect(vi.mocked(replyIo.sendEmail).mock.calls[0]![0].files).toEqual([{ key: 'jobphoto:p1', name: 'zz-test-job-2417-photo.jpg', way: 'file', page: null, source: 'jobPhoto', ref: 'p1', path: null, mime: '' }])
    expect(await screen.findByText('The email went to ZZ Test Customer with 1 photo. It is on the job’s thread.')).toBeTruthy()
  })

  it('an email with no picture to carry is not sent, and says so with the reason', async () => {
    const io = sendIoWith({ kept: vi.fn(async (ids: ReadonlyArray<string>) => ids.map(noPicture)) })
    const { replyIo } = draw({ io })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    const win = await screen.findByRole('dialog', { name: WINDOW })
    // Nothing is ready for an email, so the window opens on Text.
    expect(win.getAttribute('data-send-window')).toBe('text')
    fireEvent.click(within(win).getByRole('tab', { name: 'Email' }))
    expect(win.querySelector('[data-send-stop]')?.textContent).toBe('No photo can go on this email, so it is not sent. Send a text, which carries every photo by the link.')
    expect([...win.querySelectorAll('[data-send-left]')].map((n) => n.textContent)).toEqual(['2 photos are left off this email, since the app has no picture of them to attach. A text carries them by the link.'])
    await waitFor(() => expect(replyIo.loadSender).toHaveBeenCalled())
    expect((within(win).getByRole('button', { name: 'Send as email' }) as HTMLButtonElement).disabled).toBe(true)
    // Back on Text the hold is gone: it is the email's alone.
    fireEvent.click(within(win).getByRole('tab', { name: 'Text' }))
    expect(win.querySelector('[data-send-stop]')).toBeNull()
    expect((within(win).getByRole('button', { name: 'Send as text' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('an email the function refuses says why in the window and stays open, with nothing sent', async () => {
    // The function as it ran before step 6b's deploy does not know a job photo, and its words name a press this
    // window does not have. The window says the next press instead.
    const sendEmail = vi.fn<ReplyIo['sendEmail']>().mockRejectedValueOnce(new Error(EMAIL_FILES_NOT_TAKEN)).mockRejectedValueOnce(new Error('That address is not one of theirs.'))
    const { replyIo, linkIo } = draw({ replyIo: replyIoWith({ sendEmail }) })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    const win = await screen.findByRole('dialog', { name: WINDOW })
    const send = within(win).getByRole('button', { name: 'Send as email' }) as HTMLButtonElement
    await waitFor(() => expect(send.disabled).toBe(false))
    fireEvent.click(send)
    expect((await within(win).findByRole('alert')).textContent).toBe('The email could not take the photos just now, so nothing went. Send a text, which carries every photo by the link, or try the email again in a few minutes.')
    expect(screen.getByRole('dialog', { name: WINDOW })).toBeTruthy()
    expect(screen.queryByText(/The email went to/)).toBeNull()
    // Any other refusal is said as the function said it.
    await waitFor(() => expect(send.disabled).toBe(false))
    fireEvent.click(send)
    await waitFor(() => expect(within(win).getByRole('alert').textContent).toBe('That address is not one of theirs.'))
    expect(sendEmail).toHaveBeenCalledTimes(2)
    expect(replyIo.sendText).not.toHaveBeenCalled()
    expect(linkIo.make).not.toHaveBeenCalled()
  })

  it('a job with no customer says so, names the next press and opens nothing', async () => {
    const io = sendIoWith({ customer: vi.fn(async () => null) })
    draw({ io })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    expect(await screen.findByText('This job has no customer yet. Add one in Edit Job to send them photos.')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: WINDOW })).toBeNull()
    expect(io.contact).not.toHaveBeenCalled()
  })

  it('a read that fails says its reason and opens nothing', async () => {
    const io = sendIoWith({ contact: vi.fn(async () => Promise.reject({ message: 'permission denied for function contact_for_customer' })) })
    draw({ io })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    expect(await screen.findByText(/permission denied/)).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: WINDOW })).toBeNull()
  })

  it('Change it comes back to the words, which go as they were changed, and an empty box holds the press', async () => {
    const { io, replyIo } = draw({ io: byPhone() })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    const first = await screen.findByRole('dialog', { name: WINDOW })
    fireEvent.click(within(first).getByRole('button', { name: 'Change it' }))
    expect(screen.queryByRole('dialog', { name: WINDOW })).toBeNull()
    const box = screen.getByLabelText('The words that go with the photos') as HTMLTextAreaElement
    expect(box.value).toBe('Here are 2 photos from ZZ Test Job 2417. Cleanout by the back fence. Main shutoff.')
    expect(screen.getByText('ZZ Test Customer')).toBeTruthy()

    fireEvent.change(box, { target: { value: '  ' } })
    expect(screen.getByText('Type a line to go with the photos.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Send 2 photos to a contact…' }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(box, { target: { value: 'The cleanout and the shutoff, as promised.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 photos to a contact…' }))
    const second = await screen.findByRole('dialog', { name: WINDOW })
    // Their thread is opened once. Where the photos' pictures are kept is read again at each press.
    expect(io.contact).toHaveBeenCalledTimes(1)
    expect(io.kept).toHaveBeenCalledTimes(2)
    fireEvent.click(within(second).getByRole('button', { name: 'Send as text' }))
    await waitFor(() => expect(replyIo.sendText).toHaveBeenCalledWith(expect.objectContaining({ body: 'The cleanout and the shutoff, as promised.', links: [{ text: 'Open them here: ', link: LINK }] })))
  })

  it('draws nothing with no photo it can carry', () => {
    const view = renderWithProviders(<JobPhotosSendPress shots={[shot('p3', 'As the camera made it', false)]} jobId="job-1" jobLabel="ZZ Test Job 2417" userId="u1" role="assistant" site="open" linkIo={linkIoWith()} io={sendIoWith()} replyIo={replyIoWith()} onMade={() => {}} />)
    expect(view.container.querySelector('[data-job-photos-send]')).toBeNull()
  })
})
