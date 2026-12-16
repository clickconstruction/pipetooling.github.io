// @vitest-environment jsdom
/**
 * The job window's Documents tab Photos line over a fake io (punch list #232, PR 3): a job with no folder says so and
 * points at the press above; a folder with photos reads the count line as a door that opens the viewer; an empty folder
 * says what fills it; a read that fails says why with Try again. Made-up names only.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { JobPhoto, JobPhotosRead } from '../../lib/photos/jobPhotos'
import type { JobPhotosIo } from '../../lib/photos/jobPhotosIo'
import type { JobPhotosWindowIo } from '../../lib/photos/jobPhotoNotesIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobDocumentsPhotos } from './JobDocumentsPhotos'
import { loadAhead } from '../../test/loadAhead'

// A host here draws this part lazily: it is read before the tests start, so no wait is on its first read.
loadAhead(() => import('../photos/JobPhotosWindow'))

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => false }))
vi.mock('../../hooks/useJobLineProgress', () => ({ useJobLineProgress: () => ({ lines: [] }) }))
vi.mock('../../lib/photos/reportPhotosIo', () => ({ loadReportPhotoSize: () => Promise.resolve('medium'), jobHasDriveFolder: () => Promise.resolve(true) }))

const FOLDER = 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUv'
const photo = (id: string, modified: string): JobPhoto => ({ id: `1${id.padEnd(12, 'x')}`, name: `${id}.jpg`, mime: 'image/jpeg', bytes: 300000, modified, from: 'pictures' })

function fakeIo(read: Partial<JobPhotosRead> = {}, over: Partial<JobPhotosIo> = {}): JobPhotosIo {
  const full: JobPhotosRead = { folder: { kind: 'pictures', url: FOLDER }, photos: [photo('a', '2026-11-01T20:00:00Z'), photo('b', '2026-10-24T19:00:00Z')], capped: false, waiting: 1, ...read }
  return { list: vi.fn(async () => full), thumb: vi.fn(async () => null), full: vi.fn(async () => null), ...over }
}

afterEach(() => cleanup())

function fakeWindowIo(drive: JobPhotosIo): JobPhotosWindowIo {
  return {
    rows: () => Promise.resolve([]),
    drive,
    photos: { list: () => Promise.resolve({ rows: [], more: false }), waiting: () => Promise.resolve(0), thumb: () => Promise.resolve(null), full: () => Promise.resolve(null) },
    shots: { send: () => Promise.resolve({ storagePath: 'x' }), discard: () => Promise.resolve() },
    add: () => Promise.resolve({ added: 0, failed: [], failedIds: [] }),
    editWords: () => Promise.resolve(),
    links: () => Promise.resolve({ google_drive_link: FOLDER, job_pictures_link: null }),
    thread: () => Promise.resolve(true),
  }
}

describe('JobDocumentsPhotos', () => {
  it('says so on a job with no folder link, reads nothing, and still offers Add a photo (punch list #244)', () => {
    const io = fakeIo()
    renderWithProviders(<JobDocumentsPhotos jobId="job-1" driveLink="" picturesLink={null} io={io} windowIo={fakeWindowIo(io)} />)
    expect(screen.getByText(/No Drive folder is linked to this job yet\./)).toBeTruthy()
    expect(io.list).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Add a photo' })).toBeTruthy()
  })

  it('reads the count line as a door and opens the Job photos window (punch list #244)', async () => {
    const io = fakeIo()
    renderWithProviders(<JobDocumentsPhotos jobId="job-1" driveLink={FOLDER} picturesLink={null} io={io} windowIo={fakeWindowIo(io)} job={{ hcp_number: '1077', job_name: 'Cedar Ridge', job_address: '2208 Live Oak Dr' }} />)
    const door = await screen.findByRole('button', { name: '2 in Drive · 1 on its way · the newest Nov 1: open the job’s photos' })
    fireEvent.click(door)
    await waitFor(() => expect(document.querySelector('[data-job-photos-window]')).toBeTruthy())
    expect(screen.getByText(/1077/)).toBeTruthy()
  })

  it('tells the window under it while the job’s photos are open, so Escape is left to them (finding 1108)', async () => {
    const io = fakeIo()
    const onOverlayOpenChange = vi.fn()
    renderWithProviders(<JobDocumentsPhotos jobId="job-1" driveLink={FOLDER} picturesLink={null} io={io} windowIo={fakeWindowIo(io)} onOverlayOpenChange={onOverlayOpenChange} />)
    const door = await screen.findByRole('button', { name: /open the job’s photos$/ })
    // Nothing is open yet, so nothing is told.
    expect(onOverlayOpenChange).not.toHaveBeenCalled()
    fireEvent.click(door)
    await waitFor(() => expect(document.querySelector('[data-job-photos-window]')).toBeTruthy())
    expect(onOverlayOpenChange.mock.calls).toEqual([[true]])
    // Escape is the photos window's: it closes, and the window under it is told it may take the key again.
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(document.querySelector('[data-job-photos-window]')).toBeNull())
    expect(onOverlayOpenChange.mock.calls).toEqual([[true], [false]])
  })

  it('says what fills an empty folder, and why a read failed with Try again', async () => {
    renderWithProviders(<JobDocumentsPhotos jobId="job-1" driveLink={FOLDER} picturesLink={null} io={fakeIo({ photos: [], waiting: 0 })} windowIo={fakeWindowIo(fakeIo())} />)
    expect(await screen.findByText('No photos in the folder yet. A photo taken in the app saves there.')).toBeTruthy()
    cleanup()
    const io = fakeIo({}, { list: vi.fn().mockRejectedValueOnce(new Error('The job’s photos did not read. This job is not one you can see.')).mockResolvedValue({ folder: { kind: 'pictures', url: FOLDER }, photos: [], capped: false, waiting: 0 }) })
    renderWithProviders(<JobDocumentsPhotos jobId="job-1" driveLink={FOLDER} picturesLink={null} io={io} windowIo={fakeWindowIo(io)} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No photos in the folder yet. A photo taken in the app saves there.')).toBeTruthy()
  })
})
