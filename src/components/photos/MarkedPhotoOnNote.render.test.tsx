// @vitest-environment jsdom
/**
 * A marked copy on its note of the job's thread (punch list #497, PR 2): the picture, *marked* and **See it as
 * taken**. The picture opens the marked copy full size, and **See it as taken** opens the photo with no drawing.
 */
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { UploadedPhotoRow } from '../../lib/photos/uploadedPhotos'
import type { UploadedPhotosIo } from '../../lib/photos/uploadedPhotosIo'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// The viewer's own press reads the photo's point; this test is about the note.
vi.mock('./PhotoTakenHere', () => ({ PhotoTakenHere: () => null }))

import { MarkedPhotoOnNote } from './MarkedPhotoOnNote'
import { MARK_WORDS } from '../../lib/photos/photoMarks'

function row(id: string, caption: string): UploadedPhotoRow {
  return { source: 'job', id, job_id: 'job-1', bid_id: null, project_id: null, report_id: null, container_id: null, question_id: null, message_id: null, contact_id: null, caption, stage_name: '', by_user_id: 'u1', by_name: 'ZZ Test Tech', direction: null, channel: null, taken_at: '2026-12-08T20:41:00Z', bytes: 310_000, original_bytes: 4_200_000, bucket: 'job-photo-notes', storage_path: `job-1/${id}.jpg`, drive_file_id: null, filed_at: null, fail_why: null, status: null, job_hcp_number: '1077', job_click_number: null, job_name: 'ZZ Test Townhomes', customer_name: 'ZZ Test Customer', bid_number: null }
}

const io: UploadedPhotosIo = { list: () => Promise.resolve({ rows: [], more: false }), waiting: () => Promise.resolve(0), thumb: (r) => Promise.resolve(`https://signed.test/thumb/${r.id}`), full: (r) => Promise.resolve(`https://signed.test/full/${r.id}`) }
const copy = row('copy-1', 'Leak at the tee marked')
const taken = row('photo-1', 'Leak at the tee')

afterEach(cleanup)

describe('MarkedPhotoOnNote', () => {
  it('draws the marked picture with marked and See it as taken', async () => {
    renderWithProviders(<MarkedPhotoOnNote photo={{ copy, taken }} io={io} />)
    expect(document.querySelector('[data-marked-photo-note="copy-1"]')).toBeTruthy()
    expect(screen.getByText(MARK_WORDS.marked)).toBeTruthy()
    expect(screen.getByRole('button', { name: MARK_WORDS.asTaken })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Leak at the tee marked: open the marked photo' })).toBeTruthy()
  })

  it('opens the marked copy from the picture, and the photo as taken from its press', async () => {
    renderWithProviders(<MarkedPhotoOnNote photo={{ copy, taken }} io={io} />)
    fireEvent.click(screen.getByRole('button', { name: 'Leak at the tee marked: open the marked photo' }))
    expect(document.querySelector('[data-uploaded-photo-open="copy-1"]')).toBeTruthy()
    expect(screen.getByText('1 of 2')).toBeTruthy()
    // No list to narrow from a note: the viewer offers no Only this person's photos.
    expect(screen.queryByRole('button', { name: /Only .* photos/ })).toBeNull()
    // The window's own close and the viewer's Close press: the press is the last.
    const closes = screen.getAllByRole('button', { name: 'Close' })
    fireEvent.click(closes[closes.length - 1] as HTMLElement)
    expect(document.querySelector('[data-uploaded-photo-open]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: MARK_WORDS.asTaken }))
    expect(document.querySelector('[data-uploaded-photo-open="photo-1"]')).toBeTruthy()
    expect(await screen.findByAltText('Leak at the tee')).toBeTruthy()
  })

  it('offers no See it as taken when the photo as taken cannot be read', () => {
    renderWithProviders(<MarkedPhotoOnNote photo={{ copy, taken: null }} io={io} />)
    expect(screen.getByText(MARK_WORDS.marked)).toBeTruthy()
    expect(screen.queryByRole('button', { name: MARK_WORDS.asTaken })).toBeNull()
  })
})
