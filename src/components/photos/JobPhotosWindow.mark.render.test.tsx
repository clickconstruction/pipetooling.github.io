// @vitest-environment jsdom
/**
 * Draw on a photo, in the Job photos window (punch list #497, PR 1): **Mark it** sits under a new photo beside Keep
 * this spot on the job. A finger draws, **Keep it and tell the job** makes a marked copy that rides in the photo's
 * tile with *marked* and **See it as taken**, and the press adds the photo and its copy together as one photo, the
 * copy named after the photo with *marked*. **Skip** keeps nothing.
 *
 * PR 2: the tile says the job is told when the photo is added, and the add writes the copy's note on the job's thread
 * under the copy's own id, in place of the plain line.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, useAuthModuleMock } from '../../test/renderSmokeMocks'
import type { SendShotInput } from '../../lib/photos/jobPhotoNotesIo'
import { MARKED_TOLD_AT_ADD, type JobPhotoAddWrite } from '../../lib/photos/jobPhotoNotes'

vi.mock('../../hooks/useAuth', () => useAuthModuleMock({ role: 'assistant', profileName: 'Carla Nguyen' }))
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => false }))
vi.mock('../../hooks/useJobLineProgress', () => ({ useJobLineProgress: () => ({ lines: [{ fixtureId: 'f1', name: 'Rough In', drawPaid: false }] }) }))
vi.mock('../../lib/photos/reportPhotosIo', () => ({
  loadReportPhotoSize: () => Promise.resolve('medium'),
  jobHasDriveFolder: () => Promise.resolve(true),
}))
vi.mock('../../lib/photos/shrink', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/photos/shrink')>()
  return { ...real, shrinkReportPhoto: (file: File) => Promise.resolve({ blob: new Blob([new Uint8Array(310_000)], { type: 'image/jpeg' }), width: 1600, height: 1200, shrunk: true, original: file }) }
})
// The phone's canvas and its read of the photo: jsdom has neither.
vi.mock('../../lib/photos/photoMarksIo', () => ({
  photoBlobFromPreview: () => Promise.resolve(new Blob(['photo'], { type: 'image/jpeg' })),
  flattenMarkedCopy: () => Promise.resolve({ blob: new Blob([new Uint8Array(420_000)], { type: 'image/jpeg' }), width: 1600, height: 1200 }),
}))

import { JobPhotosWindow, type JobPhotosWindowIo } from './JobPhotosWindow'
import { MARK_WORDS } from '../../lib/photos/photoMarks'

const job = { id: 'job-1', hcp_number: '1077', job_name: 'ZZ Test Townhomes', job_address: '12 Made Up Ln', google_drive_link: 'https://drive.google.com/drive/folders/1JobFolderIdAbCdEfGhIj', job_pictures_link: null }

function makeIo() {
  const sent: SendShotInput[] = []
  const added: JobPhotoAddWrite[] = []
  const threads: Array<[string, string | undefined]> = []
  const io = {
    rows: () => Promise.resolve([]),
    drive: { list: () => Promise.resolve({ folder: { kind: 'none', url: null }, photos: [], capped: false, waiting: 0 }), thumb: () => Promise.resolve(null), full: () => Promise.resolve(null) },
    photos: { list: () => Promise.resolve({ rows: [], more: false }), waiting: () => Promise.resolve(0), thumb: () => Promise.resolve(null), full: () => Promise.resolve(null) },
    shots: {
      send: (input: SendShotInput) => {
        sent.push(input)
        return Promise.resolve({ storagePath: `job-1/${input.id}.jpg` })
      },
      discard: () => Promise.resolve(),
    },
    add: (writes: ReadonlyArray<JobPhotoAddWrite>) => {
      added.push(...writes)
      return Promise.resolve({ added: writes.length, failed: [], failedIds: [] })
    },
    editWords: () => Promise.resolve(),
    links: () => Promise.resolve({ google_drive_link: job.google_drive_link, job_pictures_link: null }),
    thread: (_jobId: string, _by: string, body: string, noteId?: string) => {
      threads.push([body, noteId])
      return Promise.resolve(true)
    },
  } as unknown as JobPhotosWindowIo
  return { io, sent, added, threads }
}

const markPress = () => document.querySelector('[data-mark-it]') as HTMLButtonElement
const tileImg = () => document.querySelector('[data-shot-tile] img') as HTMLImageElement

async function openWithOnePhoto() {
  const made = makeIo()
  renderWithProviders(<JobPhotosWindow job={job} onClose={() => {}} io={made.io} />)
  await screen.findByRole('button', { name: 'Add a photo' })
  fireEvent.change(screen.getByTestId('shot-input'), { target: { files: [new File([new Uint8Array(4_200_000)], 'a.jpg', { type: 'image/jpeg' })] } })
  await waitFor(() => expect(screen.getByText('Add 1 photo to the job')).toBeTruthy())
  return made
}

/** One touch of the finger on the photo, then the big press. */
async function drawAndKeep() {
  fireEvent.click(markPress())
  expect(await screen.findByText(MARK_WORDS.title)).toBeTruthy()
  const layer = document.querySelector('[data-mark-layer]') as HTMLCanvasElement
  fireEvent.pointerDown(layer, { pointerId: 1, clientX: 30, clientY: 30 })
  fireEvent.pointerUp(layer, { pointerId: 1, clientX: 30, clientY: 30 })
  fireEvent.click(screen.getByRole('button', { name: MARK_WORDS.keep }))
  await waitFor(() => expect(screen.queryByText(MARK_WORDS.title)).toBeNull())
}

describe('JobPhotosWindow, Mark it', () => {
  beforeEach(() => {
    let urls = 0
    URL.createObjectURL = () => `blob:test-${++urls}`
    URL.revokeObjectURL = () => undefined
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('offers Mark it under a new photo, beside Keep this spot on the job, 48 px tall', async () => {
    await openWithOnePhoto()
    const press = markPress()
    expect(press.textContent).toBe(MARK_WORDS.markIt)
    expect(press.disabled).toBe(false)
    expect(press.style.minHeight).toBe('48px')
    expect(press.parentElement?.querySelector('[data-keep-spot]')).toBeTruthy()
  })

  it('keeps a marked copy in the photo’s tile, tied to the photo, and adds the two together', async () => {
    const { sent, added, threads } = await openWithOnePhoto()
    const asTaken = tileImg().getAttribute('src')
    expect(screen.queryByText(MARKED_TOLD_AT_ADD)).toBeNull()
    await drawAndKeep()
    await waitFor(() => expect(sent).toHaveLength(2))
    // A photo and its marked copy are one photo: the line over the tiles and the press both say one.
    await waitFor(() => expect(screen.getByText('Add 1 photo to the job')).toBeTruthy())
    expect(screen.getByText(/^New photo · shrunk to 1600 px/)).toBeTruthy()
    // One tile still: the copy rides in its photo's tile, which now shows the copy.
    expect(document.querySelectorAll('[data-shot-tile]')).toHaveLength(1)
    expect(document.querySelectorAll('textarea[data-shot-words]')).toHaveLength(1)
    expect(screen.getByText(MARK_WORDS.marked)).toBeTruthy()
    // The press said tell the job: the tile says when, and nothing is on the thread yet.
    expect(screen.getByText(MARKED_TOLD_AT_ADD)).toBeTruthy()
    expect(threads).toEqual([])
    expect(markPress().textContent).toBe(MARK_WORDS.markAgain)
    const marked = tileImg().getAttribute('src')
    expect(marked).not.toBe(asTaken)
    fireEvent.click(screen.getByRole('button', { name: MARK_WORDS.asTaken }))
    expect(tileImg().getAttribute('src')).toBe(asTaken)
    fireEvent.click(screen.getByRole('button', { name: MARK_WORDS.asMarked }))
    expect(tileImg().getAttribute('src')).toBe(marked)
    // The copy went to the bucket as a shot of its own, naming its photo and carrying the photo's time.
    expect(sent).toHaveLength(2)
    expect(sent[1]?.markedOf).toBe(sent[0]?.id)
    expect(sent[1]?.takenAt).toBe(sent[0]?.takenAt)
    // The press writes the photo's words on both, and the copy is named after the photo with marked.
    fireEvent.change(document.querySelector('textarea[data-shot-words]') as HTMLTextAreaElement, { target: { value: 'Leak at the tee' } })
    fireEvent.click(screen.getByText('Add 1 photo to the job'))
    await waitFor(() => expect(added).toHaveLength(2))
    expect(await screen.findByText(/1 photo added to the job/)).toBeTruthy()
    expect(added.map((w) => [w.description, w.caption])).toEqual([
      ['Leak at the tee', 'Leak at the tee'],
      ['Leak at the tee', 'Leak at the tee marked'],
    ])
    // The job is told: one note, under the copy's id, and no plain line for a photo its copy has told.
    await waitFor(() => expect(threads).toEqual([['Added a marked photo: Leak at the tee', sent[1]?.id]]))
  })

  it('keeps nothing on Skip, and offers the same press again', async () => {
    const { sent } = await openWithOnePhoto()
    fireEvent.click(markPress())
    expect(await screen.findByText(MARK_WORDS.title)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: MARK_WORDS.skip }))
    await waitFor(() => expect(screen.queryByText(MARK_WORDS.title)).toBeNull())
    expect(markPress().textContent).toBe(MARK_WORDS.markIt)
    expect(screen.getByText('Add 1 photo to the job')).toBeTruthy()
    expect(screen.queryByText(MARK_WORDS.marked)).toBeNull()
    expect(screen.queryByText(MARKED_TOLD_AT_ADD)).toBeNull()
    expect(sent).toHaveLength(1)
  })
})
