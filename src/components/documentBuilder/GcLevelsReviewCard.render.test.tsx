// @vitest-environment jsdom
/**
 * The card that reads one job's GC levels (punch list #456, step 4), over a fake io: it draws the review once the
 * three reads land, reads again after an answer, draws nothing for a job no GC sent levels for, says when the builder
 * is not published, and draws the retry panel when a read fails. Every word is a placeholder.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseSettingsDef, type SettingsDef } from '../../lib/contracts/paperSettings'
import type { PaperDef } from '../../lib/documentBuilder/documentBuilder'
import type { JobGcLevels } from '../../lib/documentBuilder/gcLevels'
import type { GcLevelsIo } from '../../lib/documentBuilder/gcLevelsIo'
import { SECRECY_PAPER_FIXTURE } from '../../lib/documentBuilder/secrecyPaper.fixture'
import type { BookSettingsPaper } from '../../lib/jobs/jobPaperSettingsIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { GcLevelsReviewCard } from './GcLevelsReviewCard'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// The failed read draws the retry panel, which reads who is signed in.
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const BUILDER: PaperDef = {
  ...SECRECY_PAPER_FIXTURE,
  levels: [
    { id: 'std', name: 'Standard', alignedWith: 'Aligned with a placeholder place' },
    { id: 'gov', name: 'Elevated', alignedWith: 'Aligned with another placeholder place' },
  ],
  topics: [{ key: 'photos', label: 'Photos and video', section: 'Photos', inEveryPaper: false, offSays: 'No photo rule.', levels: {} }],
}
const DEF = parseSettingsDef({
  settings: [{ key: 'photos', label: 'Photos and video', choices: [{ key: 'ask', label: 'Ask first', says: 'Ask before a photo.' }, { key: 'none', label: 'None', says: 'No photos at all.' }] }],
  fields: [],
  levels: [
    { key: 'std', label: 'Standard', alignedWith: 'Aligned with a placeholder place', picks: { photos: 'ask' } },
    { key: 'gov', label: 'Elevated', alignedWith: 'Aligned with another placeholder place', picks: { photos: 'none' } },
  ],
}) as SettingsDef
const BOOK: BookSettingsPaper = { id: 'book-1', name: 'Sample secrecy paper', def: DEF, revision: 2, readRevision: null }
const LEVELS: JobGcLevels = {
  jobId: 'job-a',
  state: 'waiting',
  picks: { id: 'picks-1', jobId: 'job-a', builderKey: 'sub-nda', customerName: 'Tumblebrook Construction', revision: 1, settings: { off: false, basis: 'gov', topics: { photos: 'gov' } }, sentAt: '2026-11-28T18:00:00Z' },
  answer: null,
}

function fakeIo(over: Partial<GcLevelsIo> = {}): GcLevelsIo {
  return {
    readByJob: vi.fn(async () => new Map([['job-a', LEVELS]])),
    readBuilder: vi.fn(async () => ({ def: BUILDER, revision: 1 })),
    readBookPaper: vi.fn(async () => BOOK),
    keep: vi.fn(async () => undefined),
    decline: vi.fn(async () => undefined),
    ...over,
  }
}

afterEach(cleanup)

describe('GcLevelsReviewCard', () => {
  it('reads the job’s levels, the builder and the paper, then draws the review', async () => {
    const io = fakeIo()
    renderWithProviders(<GcLevelsReviewCard jobId="job-a" builderKey="sub-nda" bookDocumentId="book-1" io={io} />)
    expect(screen.getByText("Reading the GC's levels…")).toBeTruthy()
    expect(await screen.findByText('Step 2 is done. Tumblebrook Construction set the levels.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Review the paper' })).toBeTruthy()
    expect(io.readByJob).toHaveBeenCalledWith('sub-nda', 'job-a')
    expect(io.readBookPaper).toHaveBeenCalledWith('book-1')
  })

  it('reads again after an answer, and tells the list', async () => {
    const io = fakeIo()
    const onDecided = vi.fn()
    renderWithProviders(<GcLevelsReviewCard jobId="job-a" builderKey="sub-nda" bookDocumentId="book-1" io={io} onDecided={onDecided} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Keep these levels' }))
    await waitFor(() => expect(onDecided).toHaveBeenCalledWith('kept'))
    await waitFor(() => expect(io.readByJob).toHaveBeenCalledTimes(2))
  })

  it('draws nothing for a job no GC sent levels for', async () => {
    const io = fakeIo({ readByJob: vi.fn(async () => new Map()) })
    const { container } = renderWithProviders(<GcLevelsReviewCard jobId="job-a" builderKey="sub-nda" bookDocumentId="book-1" io={io} />)
    await waitFor(() => expect(container.querySelector('[data-gc-levels-card]')).toBeNull())
  })

  it('reads no paper when the library has none, and the review says so', async () => {
    const io = fakeIo()
    renderWithProviders(<GcLevelsReviewCard jobId="job-a" builderKey="sub-nda" bookDocumentId={null} io={io} />)
    expect(await screen.findByText('The Contract library has no paper built from settings for these levels. Write one in Contracts and clauses first.')).toBeTruthy()
    expect(io.readBookPaper).not.toHaveBeenCalled()
  })

  it('says when the builder is not published', async () => {
    renderWithProviders(<GcLevelsReviewCard jobId="job-a" builderKey="sub-nda" bookDocumentId="book-1" io={fakeIo({ readBuilder: vi.fn(async () => null) })} />)
    expect(await screen.findByText('The builder is not published. Its levels cannot be named.')).toBeTruthy()
  })

  it('draws the retry panel when a read fails', async () => {
    renderWithProviders(<GcLevelsReviewCard jobId="job-a" builderKey="sub-nda" bookDocumentId="book-1" io={fakeIo({ readByJob: vi.fn(async () => Promise.reject(new Error('permission denied for table document_builder_picks'))) })} />)
    expect(await screen.findByText(/permission denied/)).toBeTruthy()
  })
})
