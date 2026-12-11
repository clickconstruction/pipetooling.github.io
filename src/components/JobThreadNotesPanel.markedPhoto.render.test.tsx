// @vitest-environment jsdom
/**
 * A marked copy rides on its note (punch list #497, PR 2): the thread asks once for the notes whose words are a
 * marked copy's, by id, and draws the picture under the note it finds one for. A thread with no such note asks
 * nothing, and a note with no copy behind it keeps its words alone.
 */
import { cleanup, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/renderSmokeMocks'
import type { UploadedPhotoRow } from '../lib/photos/uploadedPhotos'
import type { JobThreadNoteRow } from '../lib/jobThreadActivityItem'

const asked = vi.hoisted(() => ({ calls: [] as string[][] }))

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => false }))
vi.mock('../lib/photos/uploadedPhotosIo', () => ({
  supabaseUploadedPhotosIo: () => ({ list: () => Promise.resolve({ rows: [], more: false }), waiting: () => Promise.resolve(0), thumb: () => Promise.resolve(null), full: () => Promise.resolve(null) }),
}))
vi.mock('../lib/photos/markedPhotoNotesIo', () => ({
  loadMarkedPhotosOfNotes: (ids: string[]) => {
    asked.calls.push([...ids])
    const row = (id: string, caption: string): UploadedPhotoRow => ({ source: 'job', id, job_id: 'job-1', bid_id: null, project_id: null, report_id: null, container_id: null, question_id: null, message_id: null, contact_id: null, caption, stage_name: '', by_user_id: 'u1', by_name: 'ZZ Test Tech', direction: null, channel: null, taken_at: '2026-12-08T20:41:00Z', bytes: 1, original_bytes: 1, bucket: 'job-photo-notes', storage_path: `job-1/${id}.jpg`, drive_file_id: null, filed_at: null, fail_why: null, status: null, job_hcp_number: null, job_click_number: null, job_name: 'ZZ Test Townhomes', customer_name: null, bid_number: null })
    // Only the first note has a copy behind it.
    return Promise.resolve(new Map(ids.includes('copy-1') ? [['copy-1', { copy: row('copy-1', 'Leak at the tee marked'), taken: row('photo-1', 'Leak at the tee') }]] : []))
  },
}))

import { JobThreadNotesPanel } from './JobThreadNotesPanel'
import { MARK_WORDS } from '../lib/photos/photoMarks'

const note = (id: string, body: string): JobThreadNoteRow => ({ id, body, created_at: '2026-12-08T20:44:00Z', author: { name: 'ZZ Test Tech' } })

function draw(notes: JobThreadNoteRow[]) {
  return renderWithProviders(<JobThreadNotesPanel notes={notes} viewerRole="assistant" loading={false} canPost={false} draft="" onDraftChange={() => undefined} onSubmit={() => undefined} submitting={false} showSectionTitle={false} />)
}

afterEach(() => {
  cleanup()
  asked.calls = []
})

describe('JobThreadNotesPanel: a marked copy on its note', () => {
  it('draws the picture, marked and See it as taken under the copy’s note, and asks for the marked notes alone', async () => {
    draw([note('copy-1', 'Added a marked photo: Leak at the tee'), note('n2', 'Called the customer'), note('n3', 'Added a marked photo')])
    expect(await screen.findByText('Added a marked photo: Leak at the tee')).toBeTruthy()
    await waitFor(() => expect(document.querySelector('[data-marked-photo-note="copy-1"]')).toBeTruthy())
    expect(screen.getByText(MARK_WORDS.marked)).toBeTruthy()
    expect(screen.getByRole('button', { name: MARK_WORDS.asTaken })).toBeTruthy()
    // One read, for the two notes whose words are a marked copy's; the note with no copy behind it draws no picture.
    expect(asked.calls).toEqual([['copy-1', 'n3']])
    expect(document.querySelectorAll('[data-marked-photo-note]')).toHaveLength(1)
  })

  it('asks nothing on a thread with no marked note', async () => {
    draw([note('n2', 'Called the customer'), note('n4', 'Added 2 photos: Meter location')])
    expect(await screen.findByText('Called the customer')).toBeTruthy()
    expect(asked.calls).toEqual([])
    expect(document.querySelector('[data-marked-photo-note]')).toBeNull()
  })
})
