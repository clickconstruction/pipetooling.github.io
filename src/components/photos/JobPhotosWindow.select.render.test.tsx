// @vitest-environment jsdom
/**
 * The Job photos window's Select press (punch list #501, step 4): the ticks go on, a tile that takes none is dead with
 * its reason, the foot becomes the bar with the share press and the link press on the picked photos, a picture that
 * does not read is left out of the share, a secret site offers neither press, and an open photo's Share this photo
 * turns the ticks on with that photo picked.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, settle, useAuthModuleMock } from '../../test/renderSmokeMocks'
import type { UploadedPhotoRow } from '../../lib/photos/uploadedPhotos'

vi.mock('../../hooks/useAuth', () => useAuthModuleMock({ role: 'assistant', profileName: 'Carla Nguyen' }))
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => false }))
vi.mock('../../hooks/useJobLineProgress', () => ({ useJobLineProgress: () => ({ lines: [] }) }))
vi.mock('../../lib/photos/reportPhotosIo', () => ({
  loadReportPhotoSize: () => Promise.resolve('medium'),
  jobHasDriveFolder: () => Promise.resolve(true),
}))
vi.mock('../../lib/offline/pressThroughOutbox', () => ({ pressThroughOutbox: () => Promise.resolve({ kind: 'queued', press: { id: 'p1' } }) }))

import { JobPhotosWindow, type JobPhotosWindowIo } from './JobPhotosWindow'
import type { JobPhotoLinkIo } from '../../lib/photos/jobPhotoLinkIo'
import type { JobPhotoShareIo } from '../../lib/photos/jobPhotoShareIo'

const job = { id: 'job-1', hcp_number: '1077', job_name: 'ZZ Test Job 2417', job_address: '2208 Live Oak Dr', google_drive_link: 'https://drive.google.com/drive/folders/1JobFolderIdAbCdEfGhIj', job_pictures_link: null }

const base: UploadedPhotoRow = {
  source: 'job', id: 'n1', job_id: 'job-1', bid_id: null, project_id: null, report_id: null, container_id: null, question_id: null, message_id: null, contact_id: null,
  caption: 'Cleanout by the back fence', stage_name: 'Rough In', by_user_id: 'someone-else', by_name: 'Carla Nguyen', direction: null, channel: null,
  taken_at: new Date().toISOString(), bytes: 310_000, original_bytes: 4_200_000, bucket: 'job-photo-notes', storage_path: 'job-1/n1.jpg', drive_file_id: null, filed_at: null, fail_why: null, status: null,
  job_hcp_number: '1077', job_click_number: null, job_name: 'ZZ Test Job 2417', customer_name: 'ZZ Test Customer', bid_number: null,
}
const second: UploadedPhotoRow = { ...base, id: 'n2', caption: 'Main shutoff, garage wall', storage_path: 'job-1/n2.jpg', taken_at: new Date(Date.now() - 60_000).toISOString() }
const report: UploadedPhotoRow = { ...base, source: 'report', id: 'r1', caption: 'Rough In', by_name: 'Mateo Ruiz', taken_at: new Date(Date.now() - 120_000).toISOString(), report_id: 'rep-1' }
const raw: UploadedPhotoRow = { ...base, id: 'n9', caption: 'Meter before we started', bytes: 4_200_000, original_bytes: 4_200_000, storage_path: 'job-1/n9.jpg', taken_at: new Date(Date.now() - 180_000).toISOString() }

function makeIo(rows: UploadedPhotoRow[], full: (row: UploadedPhotoRow) => Promise<string | null> = (row) => Promise.resolve(`https://signed.test/${row.id}`)): JobPhotosWindowIo & { threads: string[] } {
  const threads: string[] = []
  return {
    threads,
    rows: () => Promise.resolve(rows),
    drive: { list: () => Promise.resolve({ folder: { kind: 'pictures' as const, url: 'https://drive.google.com/drive/folders/1Pics' }, photos: [], capped: false, waiting: 0 }), thumb: () => Promise.resolve(null), full: () => Promise.resolve(null) } as unknown as JobPhotosWindowIo['drive'],
    photos: { list: () => Promise.resolve({ rows: [], more: false }), waiting: () => Promise.resolve(0), thumb: () => Promise.resolve(null), full },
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

function makeShareIo(over: Partial<JobPhotoShareIo> = {}): JobPhotoShareIo & { shared: Array<{ names: string[]; text: string }>; read: string[] } {
  const shared: Array<{ names: string[]; text: string }> = []
  const read: string[] = []
  return {
    shared,
    read,
    fileOf: (url, name) => {
      read.push(url)
      return Promise.resolve(new File(['x'], name, { type: 'image/jpeg' }))
    },
    canShare: () => true,
    share: (files, text) => {
      shared.push({ names: files.map((f) => f.name), text })
      return Promise.resolve(true)
    },
    download: () => undefined,
    ...over,
  }
}

function makeLinkIo(over: Partial<JobPhotoLinkIo> = {}): JobPhotoLinkIo {
  return {
    randomBytes: (n) => new Uint8Array(n).fill(7),
    sha256: async () => new Uint8Array([171, 205]).buffer,
    origin: () => 'https://example.test',
    secret: async () => false,
    make: async () => {},
    list: async () => [],
    cut: async () => {},
    canShareText: () => false,
    shareText: async () => true,
    copy: async () => {},
    ...over,
  }
}

const tile = (id: string) => document.querySelector<HTMLButtonElement>(`[data-job-photo-tile="${id}"]`)!

describe('JobPhotosWindow, Select', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:test'
    URL.revokeObjectURL = () => undefined
  })

  it('Select turns the ticks on, a picked photo is read at once, and Share 2 photos hands the files to the phone and tells the job', async () => {
    const io = makeIo([base, second, report])
    const shareIo = makeShareIo()
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={io} shareIo={shareIo} linkIo={makeLinkIo()} />)
    await screen.findByText('Cleanout by the back fence')
    await settle()
    expect(screen.queryByLabelText('Photos picked')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    const bar = await screen.findByLabelText('Photos picked')
    expect(within(bar).getByText('Tick the photos to share. Up to 10 go at once.')).toBeTruthy()
    // The Add tile is put away while the ticks are on, and a report's photo takes no tick, with the reason.
    expect(document.querySelector('[data-job-photos-add-tile]')).toBeNull()
    expect(tile('r1').disabled).toBe(true)
    expect(tile('r1').getAttribute('aria-label')).toBe('Rough In · Mateo Ruiz · Report: cannot be picked')
    expect(screen.getByText('1 photo cannot be picked. It came from a report, a text, a bid or the Drive folder.')).toBeTruthy()

    // Two presses with no draw between them: each reads the other's tick.
    act(() => {
      tile('n2').click()
      tile('n1').click()
    })
    expect(tile('n1').getAttribute('aria-pressed')).toBe('true')
    // The bar is the window's foot, so it is short: the presses stand without the lines that say what each does.
    expect(screen.queryByText(/Your phone asks who gets them/)).toBeNull()
    expect(screen.queryByText(/One link opens/)).toBeNull()
    expect(await screen.findByText('2 photos picked. Up to 10 go at once.')).toBeTruthy()
    // A press on a tile opens no viewer while the ticks are on.
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await waitFor(() => expect(shareIo.read).toEqual(['https://signed.test/n2', 'https://signed.test/n1']))

    fireEvent.click(await screen.findByRole('button', { name: 'Share 2 photos' }))
    await waitFor(() => expect(shareIo.shared).toHaveLength(1))
    // The files are named by the job and their place, in the order picked; the words never carry the address.
    expect(shareIo.shared[0]!.names).toEqual(['zz-test-job-2417-photo-1.jpg', 'zz-test-job-2417-photo-2.jpg'])
    expect(shareIo.shared[0]!.text).toBe('ZZ Test Job 2417: Main shutoff, garage wall. Cleanout by the back fence.')
    expect(await screen.findByText('2 photos handed to your phone. The job’s activity says so.')).toBeTruthy()
    await waitFor(() => expect(io.threads).toContain('Shared 2 photos from the phone: Main shutoff, garage wall; Cleanout by the back fence'))

    // A tick taken off is a new set, and Done picking gives the grid back.
    fireEvent.click(tile('n2'))
    expect(await screen.findByText('1 photo picked. Up to 10 go at once.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Share 1 photo' })).toBeTruthy()
    fireEvent.click(within(screen.getByLabelText('Photos picked')).getByRole('button', { name: 'Done picking' }))
    await waitFor(() => expect(screen.queryByLabelText('Photos picked')).toBeNull())
    expect(tile('r1').disabled).toBe(false)
    expect(tile('n1').getAttribute('aria-pressed')).toBeNull()
  })

  it('Make a link to 2 photos writes the picked photos in the order picked, and tells the job', async () => {
    const io = makeIo([base, second])
    const made: Array<{ photo_ids: string[]; token_hash: string }> = []
    const linkIo = makeLinkIo({
      make: async (row) => {
        made.push(row)
      },
    })
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={io} shareIo={makeShareIo({ canShare: () => false })} linkIo={linkIo} />)
    await screen.findByText('Cleanout by the back fence')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(tile('n1'))
    fireEvent.click(tile('n2'))
    // At a desk the first press downloads, and the link press stands under it.
    expect(await screen.findByRole('button', { name: 'Download 2 photos' })).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Make a link to 2 photos' }))
    await waitFor(() => expect(made).toHaveLength(1))
    expect(made[0]!.photo_ids).toEqual(['n1', 'n2'])
    expect(made[0]!.token_hash).toBe('abcd')
    expect(await screen.findByRole('button', { name: 'Copy the link' })).toBeTruthy()
    await waitFor(() => expect(io.threads).toContain('Made a link to 2 photos: Cleanout by the back fence; Main shutoff, garage wall'))
  })

  it('a photo that went as the camera made it takes no tick, and a picture that does not read is left out of the share alone', async () => {
    const io = makeIo([base, second, raw], (row) => (row.id === 'n2' ? Promise.reject(new Error('gone')) : Promise.resolve(`https://signed.test/${row.id}`)))
    const shareIo = makeShareIo()
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={io} shareIo={shareIo} linkIo={makeLinkIo()} />)
    await screen.findByText('Cleanout by the back fence')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    expect(tile('n9').disabled).toBe(true)
    expect(screen.getByText('1 photo cannot be picked. The phone could not shrink it, so it may carry where it was taken.')).toBeTruthy()
    fireEvent.click(tile('n1'))
    fireEvent.click(tile('n2'))
    // The share press counts what is in hand; the link needs no picture, so it carries both, and the words say so (finding 1077).
    expect(await screen.findByText('1 photo did not read here, so only a link can send it. It is on the job.')).toBeTruthy()
    expect(screen.queryByText(/left out of the share/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Share 1 photo' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Make a link to 2 photos' })).toBeTruthy()
  })

  it('at a secret site the bar offers neither the share nor a link, and says why (punch list #439)', async () => {
    const io = makeIo([base])
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={io} shareIo={makeShareIo()} linkIo={makeLinkIo({ secret: async () => true })} />)
    await screen.findByText('Cleanout by the back fence')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(tile('n1'))
    expect(await screen.findByText('This job’s site is kept secret, so its photos do not leave by a link or a share.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Share 1 photo|Download 1 photo/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Make a link/ })).toBeNull()
    expect(within(screen.getByLabelText('Photos picked')).getByRole('button', { name: 'Done picking' })).toBeTruthy()
  })

  it('an open photo offers Share this photo, which turns the ticks on with that photo picked; a report’s photo offers none', async () => {
    const io = makeIo([base, report])
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={io} shareIo={makeShareIo()} linkIo={makeLinkIo()} />)
    await screen.findByText('Cleanout by the back fence')
    await settle()
    fireEvent.click(tile('r1'))
    let dialogs = await screen.findAllByRole('dialog')
    expect(within(dialogs[dialogs.length - 1]!).queryByRole('button', { name: 'Share this photo' })).toBeNull()
    const closes = within(dialogs[dialogs.length - 1]!).getAllByRole('button', { name: 'Close' })
    fireEvent.click(closes[closes.length - 1]!)
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))

    fireEvent.click(tile('n1'))
    dialogs = await screen.findAllByRole('dialog')
    fireEvent.click(within(dialogs[dialogs.length - 1]!).getByRole('button', { name: 'Share this photo' }))
    expect(await screen.findByText('1 photo picked. Up to 10 go at once.')).toBeTruthy()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(tile('n1').getAttribute('aria-pressed')).toBe('true')
    expect(await screen.findByRole('button', { name: 'Share 1 photo' })).toBeTruthy()
  })

  it('a job with no photo that takes a tick offers no Select', async () => {
    const io = makeIo([report])
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={io} shareIo={makeShareIo()} linkIo={makeLinkIo()} />)
    await screen.findByText(/Mateo Ruiz · Report/)
    await settle()
    expect(screen.queryByRole('button', { name: 'Select' })).toBeNull()
  })
})
