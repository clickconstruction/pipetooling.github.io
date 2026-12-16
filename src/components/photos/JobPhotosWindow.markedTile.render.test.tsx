// @vitest-environment jsdom
/**
 * A marked copy in the Job photos window's grid (punch list #497, finding 1104). A copy's row carries its photo's
 * words, so before this the two tiles read the same and only the red lines in the thumbnail told them apart. The
 * copy's tile now says *marked* under its words and in its press's name; a read of the ties that fails, or a window
 * handed no such read, draws the grid as before.
 *
 * Opened (punch list #497, PR 3), the copy says *marked* beside its words, and **See it as taken** opens the photo it
 * was drawn on. The photo as taken says neither. A search for *marked* shows the copies alone, so the press clears
 * the search to reach the photo.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, useAuthModuleMock } from '../../test/renderSmokeMocks'
import type { UploadedPhotoRow } from '../../lib/photos/uploadedPhotos'

vi.mock('../../hooks/useAuth', () => useAuthModuleMock({ role: 'assistant', profileName: 'Carla Nguyen' }))
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => false }))
vi.mock('../../hooks/useJobLineProgress', () => ({ useJobLineProgress: () => ({ lines: [] }) }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// The viewer's own press reads the photo's point; these tests are about the marked copy.
vi.mock('./PhotoTakenHere', () => ({ PhotoTakenHere: () => null }))
vi.mock('../../lib/photos/reportPhotosIo', () => ({
  loadReportPhotoSize: () => Promise.resolve('medium'),
  jobHasDriveFolder: () => Promise.resolve(true),
}))

import { JobPhotosWindow, type JobPhotosWindowIo } from './JobPhotosWindow'

const job = { id: 'job-1', hcp_number: '1077', job_name: 'Cedar Ridge Townhomes Phase 2', job_address: '2208 Live Oak Dr', google_drive_link: null, job_pictures_link: null }

const photo: UploadedPhotoRow = {
  source: 'job', id: 'n1', job_id: 'job-1', bid_id: null, project_id: null, report_id: null, container_id: null, question_id: null, message_id: null, contact_id: null,
  caption: 'Leak at the tee behind the water heater', stage_name: 'Rough In', by_user_id: 'u1', by_name: 'Carla Nguyen', direction: null, channel: null,
  taken_at: new Date().toISOString(), bytes: 310_000, original_bytes: 4_200_000, bucket: 'job-photo-notes', storage_path: 'job-1/n1.jpg', drive_file_id: null, filed_at: null, fail_why: null, status: null,
  job_hcp_number: '1077', job_click_number: null, job_name: 'Cedar Ridge Townhomes Phase 2', customer_name: 'Ridgeway Builders', bid_number: null,
}
// The view hands a marked copy its photo's words and its photo's time.
const copy: UploadedPhotoRow = { ...photo, id: 'n2', storage_path: 'job-1/n2.jpg' }

function makeIo(over: Partial<JobPhotosWindowIo> = {}): JobPhotosWindowIo {
  return {
    rows: () => Promise.resolve([photo, copy]),
    markedCopies: () => Promise.resolve(new Map([['n2', 'n1']])),
    drive: { list: () => Promise.resolve(null), thumb: () => Promise.resolve(null), full: () => Promise.resolve(null) } as unknown as JobPhotosWindowIo['drive'],
    photos: { list: () => Promise.resolve({ rows: [], more: false }), waiting: () => Promise.resolve(0), thumb: () => Promise.resolve(null), full: () => Promise.resolve(null) },
    shots: { send: () => Promise.resolve({ storagePath: 'job-1/x.jpg' }), discard: () => Promise.resolve() },
    add: () => Promise.resolve({ added: 0, failed: [], failedIds: [] }),
    editWords: () => Promise.resolve(),
    links: () => Promise.resolve({ google_drive_link: null, job_pictures_link: null }),
    thread: () => Promise.resolve(true),
    ...over,
  }
}

const tile = (id: string) => document.querySelector(`[data-job-photo-tile="${id}"]`) as HTMLButtonElement
const chips = () => Array.from(document.querySelectorAll('[data-job-photo-marked]'))

describe('JobPhotosWindow, a marked copy in the grid', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:test'
    URL.revokeObjectURL = () => undefined
  })

  it('says marked on the copy’s tile and in its press’s name, and not on the photo as taken', async () => {
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={makeIo()} />)
    expect(await screen.findAllByText('Leak at the tee behind the water heater')).toHaveLength(2)
    expect(chips()).toHaveLength(1)
    expect(tile('n2').contains(chips()[0]!)).toBe(true)
    expect(chips()[0]!.textContent).toBe('marked')
    expect(tile('n2').getAttribute('aria-label')).toBe('Leak at the tee behind the water heater marked · Carla Nguyen: open the photo')
    expect(tile('n1').getAttribute('aria-label')).toBe('Leak at the tee behind the water heater · Carla Nguyen: open the photo')
  })

  it('draws the grid without the word when the ties cannot be read', async () => {
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={makeIo({ markedCopies: () => Promise.reject(new Error('no signal')) })} />)
    expect(await screen.findAllByText('Leak at the tee behind the water heater')).toHaveLength(2)
    expect(chips()).toHaveLength(0)
  })

  const opened = () => document.querySelector('[data-uploaded-photo-open]')?.getAttribute('data-uploaded-photo-open') ?? null
  const openedChips = () => document.querySelectorAll('[data-uploaded-photo-marked]').length

  it('an opened copy says marked, and See it as taken opens the photo it was drawn on', async () => {
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={makeIo()} />)
    await screen.findAllByText('Leak at the tee behind the water heater')
    fireEvent.click(tile('n2'))
    await waitFor(() => expect(opened()).toBe('n2'))
    expect(openedChips()).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'See it as taken' }))
    await waitFor(() => expect(opened()).toBe('n1'))
    // The photo as taken says neither.
    expect(openedChips()).toBe(0)
    expect(screen.queryByRole('button', { name: 'See it as taken' })).toBeNull()
  })

  it('See it as taken clears a search for marked to reach the photo', async () => {
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={makeIo()} />)
    await screen.findAllByText('Leak at the tee behind the water heater')
    const search = screen.getByLabelText('Find a photo on this job') as HTMLInputElement
    fireEvent.change(search, { target: { value: 'marked' } })
    await waitFor(() => expect(tile('n1')).toBeNull())
    fireEvent.click(tile('n2'))
    await waitFor(() => expect(opened()).toBe('n2'))
    fireEvent.click(screen.getByRole('button', { name: 'See it as taken' }))
    await waitFor(() => expect(opened()).toBe('n1'))
    expect(search.value).toBe('')
  })

  it('an opened copy says marked with no press when the ties name a photo that is not on the job', async () => {
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={makeIo({ markedCopies: () => Promise.resolve(new Map([['n2', 'gone']])) })} />)
    await screen.findAllByText('Leak at the tee behind the water heater')
    fireEvent.click(tile('n2'))
    await waitFor(() => expect(opened()).toBe('n2'))
    expect(openedChips()).toBe(1)
    expect(screen.queryByRole('button', { name: 'See it as taken' })).toBeNull()
  })

  it('draws the grid as before for a window handed no such read', async () => {
    renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={makeIo({ markedCopies: undefined })} />)
    expect(await screen.findAllByText('Leak at the tee behind the water heater')).toHaveLength(2)
    expect(chips()).toHaveLength(0)
  })
})
