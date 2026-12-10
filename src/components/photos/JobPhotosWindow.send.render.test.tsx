// @vitest-environment jsdom
/**
 * The Job photos window's send press (punch list #501, step 6a), as the window wires it: the office's bar of picked
 * photos carries **Send 2 photos to a contact…** under the link press, a text from it writes the job's *Made a link*
 * line as the link press does, a secret site offers it to nobody, and a tech's window is as it was. Stand-ins only.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import type { Contact } from '../../lib/contacts/kernel'
import type { ReplyIo } from '../../lib/messages/replyIo'
import type { UploadedPhotoRow } from '../../lib/photos/uploadedPhotos'

const auth = vi.hoisted(() => ({ role: 'assistant' }))
vi.mock('../../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../../test/renderSmokeMocks')
  const value = () => makeUseAuthValue({ role: auth.role, profileName: 'ZZ Test Office' })
  return { useAuth: value, useOptionalAuth: value }
})
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => false }))
vi.mock('../../hooks/useJobLineProgress', () => ({ useJobLineProgress: () => ({ lines: [] }) }))
vi.mock('../../lib/photos/reportPhotosIo', () => ({
  loadReportPhotoSize: () => Promise.resolve('medium'),
  jobHasDriveFolder: () => Promise.resolve(true),
}))
vi.mock('../../lib/offline/pressThroughOutbox', () => ({ pressThroughOutbox: () => Promise.resolve({ kind: 'queued', press: { id: 'p1' } }) }))
vi.mock('../gc/messages/reply/useTextsOn', () => ({ useTextsOn: () => true }))

import { JobPhotosWindow, type JobPhotosWindowIo } from './JobPhotosWindow'
import type { JobPhotoLinkIo } from '../../lib/photos/jobPhotoLinkIo'
import type { JobPhotoSendIo } from '../../lib/photos/jobPhotoSendIo'
import type { JobPhotoShareIo } from '../../lib/photos/jobPhotoShareIo'

const job = { id: 'job-1', hcp_number: '1077', job_name: 'ZZ Test Job 2417', job_address: '2208 Live Oak Dr', google_drive_link: 'https://drive.google.com/drive/folders/1JobFolderIdAbCdEfGhIj', job_pictures_link: null }

const base: UploadedPhotoRow = {
  source: 'job', id: 'n1', job_id: 'job-1', bid_id: null, project_id: null, report_id: null, container_id: null, question_id: null, message_id: null, contact_id: null,
  caption: 'Cleanout by the back fence', stage_name: 'Rough In', by_user_id: 'someone-else', by_name: 'ZZ Test Tech', direction: null, channel: null,
  taken_at: new Date().toISOString(), bytes: 310_000, original_bytes: 4_200_000, bucket: 'job-photo-notes', storage_path: 'job-1/n1.jpg', drive_file_id: null, filed_at: null, fail_why: null, status: null,
  job_hcp_number: '1077', job_click_number: null, job_name: 'ZZ Test Job 2417', customer_name: 'ZZ Test Customer', bid_number: null,
}
const second: UploadedPhotoRow = { ...base, id: 'n2', caption: 'Main shutoff, garage wall', storage_path: 'job-1/n2.jpg', taken_at: new Date(Date.now() - 60_000).toISOString() }

function makeIo(rows: UploadedPhotoRow[]): JobPhotosWindowIo & { threads: string[] } {
  const threads: string[] = []
  return {
    threads,
    rows: () => Promise.resolve(rows),
    drive: { list: () => Promise.resolve({ folder: { kind: 'pictures' as const, url: 'https://drive.google.com/drive/folders/1Pics' }, photos: [], capped: false, waiting: 0 }), thumb: () => Promise.resolve(null), full: () => Promise.resolve(null) } as unknown as JobPhotosWindowIo['drive'],
    photos: { list: () => Promise.resolve({ rows: [], more: false }), waiting: () => Promise.resolve(0), thumb: () => Promise.resolve(null), full: (row) => Promise.resolve(`https://signed.test/${row.id}`) },
    shots: { send: (input) => Promise.resolve({ storagePath: `job-1/${input.id}.jpg` }), discard: () => Promise.resolve() },
    add: () => Promise.resolve({ added: 0, failed: [], failedIds: [] }),
    editWords: () => Promise.resolve(),
    links: () => Promise.resolve({ google_drive_link: job.google_drive_link, job_pictures_link: null }),
    thread: (_jobId, _by, body) => {
      threads.push(body)
      return Promise.resolve(true)
    },
  }
}

const shareIo: JobPhotoShareIo = { fileOf: (_url, name) => Promise.resolve(new File(['x'], name, { type: 'image/jpeg' })), canShare: () => false, share: () => Promise.resolve(true), download: () => undefined }

function makeLinkIo(over: Partial<JobPhotoLinkIo> = {}): JobPhotoLinkIo {
  return {
    randomBytes: (n) => new Uint8Array(n).fill(7),
    sha256: async () => new Uint8Array([171, 205]).buffer,
    origin: () => 'https://example.test',
    secret: async () => false,
    make: vi.fn(async () => {}),
    list: vi.fn(async () => []),
    cut: async () => {},
    canShareText: () => false,
    shareText: async () => true,
    copy: async () => {},
    ...over,
  }
}

const customer: Contact = { id: 'c-zz', kind: 'customer', name: 'ZZ Test Customer', goesBy: null, company: '', record: { table: 'customers', id: 'cust-1' }, channels: [{ id: 'ch-phone', kind: 'phone', value: '(210) 555-0142', optedOutAt: null }], jobIds: [], defaultJobId: null }

const sendIo = (): JobPhotoSendIo => ({
  customer: vi.fn(async () => 'cust-1'),
  contact: vi.fn(async () => customer),
  kept: vi.fn(async (ids: ReadonlyArray<string>) => ids.map((id) => ({ id, storage_path: `job-1/${id}.jpg`, drive_file_id: null, bytes: 310_000 }))),
  boxes: vi.fn(async () => null),
})

const replyIo = (): ReplyIo => ({
  loadSender: vi.fn(() => Promise.resolve({ name: 'ZZ Test Office', title: 'Office', cell: null })),
  addNote: vi.fn(() => Promise.resolve('m-note')),
  sendEmail: vi.fn(() => Promise.resolve('m-email')),
  sendText: vi.fn(() => Promise.resolve('m-text')),
  logCall: vi.fn(() => Promise.resolve('m-call')),
  makeUsual: vi.fn(() => Promise.resolve()),
})

const tile = (id: string) => document.querySelector<HTMLButtonElement>(`[data-job-photo-tile="${id}"]`)!

describe('JobPhotosWindow, the office’s send press', () => {
  beforeEach(() => {
    auth.role = 'assistant'
    URL.createObjectURL = () => 'blob:test'
    URL.revokeObjectURL = () => undefined
  })

  it('the bar carries Send 2 photos to a contact…, and a text from it tells the job a link was made', async () => {
    const io = makeIo([base, second])
    const linkIo = makeLinkIo()
    const reply = replyIo()
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={io} shareIo={shareIo} linkIo={linkIo} sendIo={sendIo()} replyIo={reply} />)
    await screen.findByText('Cleanout by the back fence')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(tile('n1'))
    fireEvent.click(tile('n2'))
    const bar = await screen.findByLabelText('Photos picked')
    const listReads = vi.mocked(linkIo.list).mock.calls.length
    fireEvent.click(await within(bar).findByRole('button', { name: 'Send 2 photos to a contact…' }))
    const win = await screen.findByRole('dialog', { name: 'Before it goes, this is what they see' })
    // The words name the job by its name, never by its address.
    expect(win.querySelector('[data-send-bubble]')?.textContent).toBe('Here are 2 photos from ZZ Test Job 2417. Cleanout by the back fence. Main shutoff, garage wall.\nOpen them here: https://example.test/ph/BwcHBwcHBwcHBwcHBwcHBw')
    expect(win.textContent).not.toContain('Live Oak')
    expect(linkIo.make).not.toHaveBeenCalled()
    fireEvent.click(within(win).getByRole('button', { name: 'Send as text' }))
    await waitFor(() => expect(reply.sendText).toHaveBeenCalledTimes(1))
    expect(linkIo.make).toHaveBeenCalledWith({ token_hash: 'abcd', job_id: 'job-1', photo_ids: ['n1', 'n2'], made_by: expect.any(String) })
    expect(vi.mocked(reply.sendText).mock.calls[0]![0].links).toEqual([{ text: 'Open them here: ', link: 'https://example.test/ph/BwcHBwcHBwcHBwcHBwcHBw' }])
    // The thread line is the link press's own, and Shared from this job reads again.
    await waitFor(() => expect(io.threads).toContain('Made a link to 2 photos: Cleanout by the back fence; Main shutoff, garage wall'))
    await waitFor(() => expect(vi.mocked(linkIo.list).mock.calls.length).toBeGreaterThan(listReads))
    expect(await screen.findByText('The text went to ZZ Test Customer with a link to 2 photos. It is on the job’s thread.')).toBeTruthy()
  })

  it('at a secret site the send press is offered to nobody, and the line says why once', async () => {
    const io = makeIo([base])
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={io} shareIo={shareIo} linkIo={makeLinkIo({ secret: async () => true })} sendIo={sendIo()} replyIo={replyIo()} />)
    await screen.findByText('Cleanout by the back fence')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(tile('n1'))
    expect(await screen.findAllByText('This job’s site is kept secret, so its photos do not leave by a link or a share.')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /to a contact/ })).toBeNull()
  })

  it('a tech’s window is as it was: both presses, and no send press', async () => {
    auth.role = 'primary'
    const io = makeIo([base])
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={io} shareIo={shareIo} linkIo={makeLinkIo()} sendIo={sendIo()} replyIo={replyIo()} />)
    await screen.findByText('Cleanout by the back fence')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(tile('n1'))
    expect(await screen.findByRole('button', { name: 'Download 1 photo' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Make a link to 1 photo' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /to a contact/ })).toBeNull()
    expect(document.querySelector('[data-job-photos-send]')).toBeNull()
  })
})
