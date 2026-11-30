// @vitest-environment jsdom
/**
 * The review of a GC's levels for one job (punch list #456, step 4), over a fake io. The GC's column stands beside the
 * paper's. A level moved where it sits is marked and counted, and **Keep these levels** sends the levels as they
 * stand with the paper and the basis. A topic whose level the paper lacks holds the keep until it is picked.
 * **Decline their levels** asks why and does not go without it. A reader who cannot answer sees the levels and no
 * press. With no paper built from settings the levels are still read and can still be declined. Every word is a
 * placeholder.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseSettingsDef, type SettingsDef } from '../../lib/contracts/paperSettings'
import type { PaperDef, PaperSettings } from '../../lib/documentBuilder/documentBuilder'
import type { GcLevelsAnswer, JobGcLevels } from '../../lib/documentBuilder/gcLevels'
import type { GcLevelsIo } from '../../lib/documentBuilder/gcLevelsIo'
import { SECRECY_PAPER_FIXTURE } from '../../lib/documentBuilder/secrecyPaper.fixture'
import type { BookSettingsPaper } from '../../lib/jobs/jobPaperSettingsIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { GcLevelsReview } from './GcLevelsReview'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

const BUILDER: PaperDef = {
  ...SECRECY_PAPER_FIXTURE,
  levels: [
    { id: 'std', name: 'Standard', alignedWith: 'Aligned with a placeholder place' },
    { id: 'gov', name: 'Elevated', alignedWith: 'Aligned with another placeholder place' },
    { id: 'lab', name: 'Lab grade', alignedWith: 'Aligned with a third placeholder place' },
  ],
  topics: [
    { key: 'photos', label: 'Photos and video', section: 'Photos', inEveryPaper: false, offSays: 'No photo rule.', levels: {} },
    { key: 'term', label: 'How long secrecy lasts', section: 'Term', inEveryPaper: true, levels: {} },
    { key: 'drones', label: 'Drones', section: 'Drones', inEveryPaper: false, offSays: 'No drone rule.', levels: {} },
  ],
}
const DEF = parseSettingsDef({
  settings: [
    { key: 'photos', label: 'Photos and video', choices: [
      { key: 'off', label: 'Off', says: 'No photo rule.', out: true },
      { key: 'ask', label: 'Ask first', says: 'Ask before a photo.' },
      { key: 'none', label: 'None', says: 'No photos at all.' },
    ] },
    { key: 'term', label: 'How long secrecy lasts', choices: [
      { key: 'short', label: 'One year', says: 'One year.' },
      { key: 'long', label: 'Three years', says: 'Three years.' },
    ] },
  ],
  fields: [],
  levels: [
    { key: 'std', label: 'Standard', alignedWith: 'Aligned with a placeholder place', picks: { photos: 'ask', term: 'short' } },
    { key: 'gov', label: 'Elevated', alignedWith: 'Aligned with another placeholder place', picks: { photos: 'none', term: 'long' } },
  ],
}) as SettingsDef
const BOOK: BookSettingsPaper = { id: 'book-1', name: 'Sample secrecy paper', def: DEF, revision: 2, readRevision: null }

const levels = (settings: Partial<PaperSettings> = {}, answer: GcLevelsAnswer | null = null): JobGcLevels => ({
  jobId: 'job-a',
  state: answer ? answer.answer : 'waiting',
  picks: { id: 'picks-1', jobId: 'job-a', builderKey: 'sub-nda', customerName: 'Tumblebrook Construction', revision: 1, settings: { off: false, basis: 'gov', topics: { photos: 'gov', term: 'std', drones: 'gov' }, ...settings }, sentAt: '2026-11-28T18:00:00Z' },
  answer,
})

function fakeIo(over: Partial<GcLevelsIo> = {}): GcLevelsIo {
  return { readByJob: vi.fn(async () => new Map()), readBuilder: vi.fn(async () => null), readBookPaper: vi.fn(async () => null), keep: vi.fn(async () => undefined), decline: vi.fn(async () => undefined), ...over }
}

const row = (key: string): HTMLElement => document.querySelector(`[data-gc-level-row="${key}"]`) as HTMLElement

/** Move one topic where it sits: open the value, pick, Keep. */
async function move(key: string, label: string, choice: string) {
  fireEvent.click(within(row(key)).getByRole('button'))
  fireEvent.change(await within(row(key)).findByLabelText(`${label} on the paper`), { target: { value: choice } })
  fireEvent.click(within(row(key)).getByRole('button', { name: 'Keep' }))
}

afterEach(cleanup)

describe('GcLevelsReview', () => {
  it('draws the GC’s column beside the paper’s, with nothing changed', () => {
    renderWithProviders(<GcLevelsReview levels={levels()} builder={BUILDER} revision={1} book={BOOK} io={fakeIo()} onDecided={vi.fn()} />)
    expect(screen.getByText('Step 2 is done. Tumblebrook Construction set the levels.')).toBeTruthy()
    for (const head of ['Topic', 'The GC picked', 'On the paper']) expect(screen.getByRole('columnheader', { name: head })).toBeTruthy()
    expect(within(row('photos')).getByText('Elevated')).toBeTruthy()
    expect(within(row('photos')).getByText('None')).toBeTruthy()
    expect(within(row('term')).getByText('Standard')).toBeTruthy()
    expect(within(row('term')).getByText('One year')).toBeTruthy()
    // A topic the paper does not have is said, and has no value to change.
    expect(within(row('drones')).getByText('Not on this paper')).toBeTruthy()
    expect(within(row('drones')).getByText("This job's paper has no such topic. It sets nothing.")).toBeTruthy()
    expect(within(row('drones')).queryByRole('button')).toBeNull()
    expect(screen.getByText("Changed from the GC's picks")).toBeTruthy()
    expect(screen.getByText('None', { selector: '[data-value-lines] *' })).toBeTruthy()
    expect(screen.queryByText('you changed it')).toBeNull()
    expect((screen.getByRole('button', { name: 'Keep these levels' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('marks and counts a level moved where it sits, and keeps the levels as they stand', async () => {
    const io = fakeIo()
    const onDecided = vi.fn()
    renderWithProviders(<GcLevelsReview levels={levels()} builder={BUILDER} revision={1} book={BOOK} io={io} onDecided={onDecided} />)
    await move('term', 'How long secrecy lasts', 'long')
    await waitFor(() => expect(within(row('term')).getByText('you changed it')).toBeTruthy())
    expect(screen.getByText('1 topic')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Keep these levels' }))
    await waitFor(() => expect(io.keep).toHaveBeenCalledWith('picks-1', 'book-1', { photos: 'none', term: 'long' }, 'gov'))
    await waitFor(() => expect(onDecided).toHaveBeenCalledWith('kept'))
  })

  it('holds the keep until a topic whose level the paper lacks is picked', async () => {
    const io = fakeIo()
    renderWithProviders(<GcLevelsReview levels={levels({ topics: { photos: 'lab', term: 'std' } })} builder={BUILDER} revision={1} book={BOOK} io={io} onDecided={vi.fn()} />)
    expect(within(row('photos')).getByText('Lab grade')).toBeTruthy()
    expect(within(row('photos')).getByText('This paper has no level called Lab grade. Pick one.')).toBeTruthy()
    expect(screen.getByText('Pick a level for Photos and video first.')).toBeTruthy()
    const keep = screen.getByRole('button', { name: 'Keep these levels' }) as HTMLButtonElement
    expect(keep.disabled).toBe(true)
    await move('photos', 'Photos and video', 'ask')
    await waitFor(() => expect(keep.disabled).toBe(false))
    expect(screen.queryByText('This paper has no level called Lab grade. Pick one.')).toBeNull()
    fireEvent.click(keep)
    await waitFor(() => expect(io.keep).toHaveBeenCalledWith('picks-1', 'book-1', { photos: 'ask', term: 'short' }, 'gov'))
  })

  it('declines with why, and never without it', async () => {
    const io = fakeIo()
    const onDecided = vi.fn()
    renderWithProviders(<GcLevelsReview levels={levels()} builder={BUILDER} revision={1} book={BOOK} io={io} onDecided={onDecided} />)
    fireEvent.click(screen.getByRole('button', { name: 'Decline their levels' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Decline their levels' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '  Too loose for this site.  ' } })
    await waitFor(() => expect(confirm.disabled).toBe(false))
    fireEvent.click(confirm)
    await waitFor(() => expect(io.decline).toHaveBeenCalledWith('picks-1', 'Too loose for this site.'))
    await waitFor(() => expect(onDecided).toHaveBeenCalledWith('declined'))
    expect(io.keep).not.toHaveBeenCalled()
  })

  it('says why a keep was refused, and keeps what was moved', async () => {
    const io = fakeIo({ keep: vi.fn(async () => Promise.reject(new Error('Those levels are already answered.'))) })
    renderWithProviders(<GcLevelsReview levels={levels()} builder={BUILDER} revision={1} book={BOOK} io={io} onDecided={vi.fn()} />)
    await move('term', 'How long secrecy lasts', 'long')
    fireEvent.click(screen.getByRole('button', { name: 'Keep these levels' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Those levels are already answered.')
    expect(within(row('term')).getByText('Three years')).toBeTruthy()
  })

  it('shows a reader who cannot answer the levels and no press', () => {
    renderWithProviders(<GcLevelsReview levels={levels()} builder={BUILDER} revision={1} book={BOOK} io={fakeIo()} canDecide={false} onDecided={vi.fn()} />)
    expect(within(row('photos')).getByText('None')).toBeTruthy()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByText('These levels wait on a dev or the controller.')).toBeTruthy()
  })

  it('reads kept levels back with who kept them, and offers no press', () => {
    const answer: GcLevelsAnswer = { id: 'a1', picksId: 'picks-1', jobId: 'job-a', answer: 'kept', bookDocumentId: 'book-1', picks: { photos: 'none', term: 'long' }, basis: 'gov', declineWhy: '', decidedByName: 'Dana Example', decidedAt: '2026-11-30T15:12:00Z', undoneAt: null }
    renderWithProviders(<GcLevelsReview levels={levels({}, answer)} builder={BUILDER} revision={1} book={BOOK} io={fakeIo()} onDecided={vi.fn()} />)
    expect(screen.getByText('Kept by Dana Example on Nov 30.')).toBeTruthy()
    expect(within(row('term')).getByText('Three years')).toBeTruthy()
    expect(within(row('term')).getByText('you changed it')).toBeTruthy()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('still reads the levels, and still declines, when the library has no paper built from settings', () => {
    renderWithProviders(<GcLevelsReview levels={levels()} builder={BUILDER} revision={1} book={null} io={fakeIo()} onDecided={vi.fn()} />)
    expect(screen.getByText('The Contract library has no paper built from settings for these levels. Write one in Contracts and clauses first.')).toBeTruthy()
    expect(screen.getByText('Photos and video')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Keep these levels' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Decline their levels' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('has nothing to keep when the GC switched the paper off, and says so', () => {
    renderWithProviders(<GcLevelsReview levels={levels({ off: true })} builder={BUILDER} revision={1} book={BOOK} io={fakeIo()} onDecided={vi.fn()} />)
    expect(screen.getByText('The GC says this job needs no paper. There are no levels to keep.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Keep these levels' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('says picks made on an older revision of the builder', () => {
    renderWithProviders(<GcLevelsReview levels={levels()} builder={BUILDER} revision={3} book={BOOK} io={fakeIo()} onDecided={vi.fn()} />)
    expect(screen.getByText('Picked on revision 1. The builder is on revision 3 now.')).toBeTruthy()
  })
})
