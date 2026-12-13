// @vitest-environment jsdom
/**
 * Documents → Photos, marked copies (punch list #497, PR 3): a marked copy's row says *marked*, the opened copy says
 * it too and offers **See it as taken**, which walks to the photo when it is among the rows shown and opens it by
 * itself when it was read from off the page. Made-up names only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { UploadedPhotoRow, UploadedPhotosQuery } from '../../lib/photos/uploadedPhotos'
import type { UploadedPhotosIo } from '../../lib/photos/uploadedPhotosIo'
import type { MarkedOnPageIo } from '../../lib/photos/jobPhotoNotesIo'
import { DocumentsPhotosTab } from './DocumentsPhotosTab'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../utils/dateUtils', async (orig) => ({
  ...(await orig<typeof import('../../utils/dateUtils')>()),
  todayYmdInAppTz: () => '2026-11-01',
}))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'assistant', user: { id: 'u-office' } }), useOptionalAuth: () => ({ role: 'assistant', user: { id: 'u-office' } }) }))

function row(over: Partial<UploadedPhotoRow> = {}): UploadedPhotoRow {
  return {
    source: 'job',
    id: 'n1',
    job_id: 'j1',
    bid_id: null,
    project_id: null,
    report_id: null,
    container_id: null,
    question_id: null,
    message_id: null,
    contact_id: null,
    caption: 'Cracked flange',
    stage_name: 'Rough In',
    by_user_id: 'u1',
    by_name: 'Mateo Ruiz',
    direction: null,
    channel: null,
    taken_at: '2026-11-01T20:14:00Z',
    bytes: 310_000,
    original_bytes: 4_200_000,
    bucket: 'job-photo-notes',
    storage_path: 'j1/n1.jpg',
    drive_file_id: null,
    filed_at: null,
    fail_why: null,
    status: null,
    job_hcp_number: '1042',
    job_click_number: null,
    job_name: 'ZZ Test Sample Tower',
    customer_name: 'ZZ Test Sample Builders',
    bid_number: null,
    ...over,
  }
}

const asks: UploadedPhotosQuery[] = []
function fakeIo(rows: UploadedPhotoRow[]): UploadedPhotosIo {
  return {
    list: vi.fn(async (q: UploadedPhotosQuery) => {
      asks.push(q)
      return { rows, more: false }
    }),
    waiting: vi.fn(async () => 0),
    thumb: vi.fn(async () => null),
    full: vi.fn(async () => null),
  }
}
function fakeMarks(ties: Record<string, string>, away: UploadedPhotoRow[] = []): MarkedOnPageIo {
  return {
    copies: vi.fn(async (ids: ReadonlyArray<string>) => new Map(Object.entries(ties).filter(([id]) => ids.includes(id)))),
    taken: vi.fn(async (ids: ReadonlyArray<string>) => away.filter((r) => ids.includes(r.id))),
  }
}

const opened = () => document.querySelector('[data-uploaded-photo-open]')?.getAttribute('data-uploaded-photo-open') ?? null
const asTakenPress = () => screen.queryByRole('button', { name: 'See it as taken' })

afterEach(() => {
  cleanup()
  asks.length = 0
})

describe('DocumentsPhotosTab: marked copies', () => {
  // n9 is the marked copy of n1. A report's photo sits between them and carries no tie.
  const copy = row({ id: 'n9', taken_at: '2026-11-01T20:15:00Z', storage_path: 'j1/n9.jpg' })
  const report = row({ id: 'r1', source: 'report', report_id: 'rep-1', caption: 'Top Out', taken_at: '2026-11-01T20:14:30Z' })
  const taken = row({})

  it('says marked on the copy’s row alone, and asks the ties for the job photos shown', async () => {
    const marks = fakeMarks({ n9: 'n1' })
    renderWithProviders(<DocumentsPhotosTab io={fakeIo([copy, report, taken])} marks={marks} />)
    const rows = await screen.findAllByTestId('documents-photos-row')
    await waitFor(() => expect(document.querySelectorAll('[data-documents-photo-marked]').length).toBe(1))
    expect(rows[0]!.querySelector('[data-documents-photo-marked]')?.textContent).toBe('marked')
    expect(marks.copies).toHaveBeenCalledWith(['n9', 'n1'])
    // The photo as taken is among the rows: nothing is read by id.
    expect(marks.taken).not.toHaveBeenCalled()
  })

  it('the opened copy says marked, and See it as taken walks to the photo, which says neither', async () => {
    renderWithProviders(<DocumentsPhotosTab io={fakeIo([copy, report, taken])} marks={fakeMarks({ n9: 'n1' })} />)
    await screen.findAllByTestId('documents-photos-row')
    await waitFor(() => expect(document.querySelector('[data-documents-photo-marked]')).toBeTruthy())
    fireEvent.click(screen.getAllByRole('button', { name: 'Open Cracked flange' })[0]!)
    await waitFor(() => expect(opened()).toBe('n9'))
    expect(document.querySelector('[data-uploaded-photo-marked]')?.textContent).toBe('marked')
    fireEvent.click(asTakenPress()!)
    await waitFor(() => expect(opened()).toBe('n1'))
    expect(document.querySelector('[data-uploaded-photo-marked]')).toBeNull()
    expect(asTakenPress()).toBeNull()
    // It is a row of the list: the viewer still walks it.
    expect(screen.getByText('3 of 3')).toBeTruthy()
  })

  it('a report’s photo and a photo never marked say neither when opened', async () => {
    renderWithProviders(<DocumentsPhotosTab io={fakeIo([copy, report, taken])} marks={fakeMarks({ n9: 'n1' })} />)
    await screen.findAllByTestId('documents-photos-row')
    fireEvent.click(screen.getByRole('button', { name: 'Open Top Out' }))
    await waitFor(() => expect(opened()).toBe('r1'))
    expect(document.querySelector('[data-uploaded-photo-marked]')).toBeNull()
    expect(asTakenPress()).toBeNull()
  })

  it('opens a photo read from off the page by itself, and clears the search behind it', async () => {
    const marks = fakeMarks({ n9: 'n1' }, [taken])
    renderWithProviders(<DocumentsPhotosTab io={fakeIo([copy])} marks={marks} />)
    await screen.findAllByTestId('documents-photos-row')
    await waitFor(() => expect(marks.taken).toHaveBeenCalledWith(['n1']))
    const box = screen.getByLabelText('Find a photo') as HTMLInputElement
    fireEvent.change(box, { target: { value: 'flange' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Open Cracked flange' })[0]!)
    await waitFor(() => expect(opened()).toBe('n9'))
    await waitFor(() => expect(asTakenPress()).toBeTruthy())
    fireEvent.click(asTakenPress()!)
    await waitFor(() => expect(opened()).toBe('n1'))
    expect(screen.getByText('1 of 1')).toBeTruthy()
    expect(document.querySelector('[data-uploaded-photo-marked]')).toBeNull()
    expect(asTakenPress()).toBeNull()
    expect(box.value).toBe('')
    // The window's own × and the foot's Close both close it.
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).pop()!)
    await waitFor(() => expect(opened()).toBeNull())
  })

  it('a copy whose photo does not read keeps its chip and offers no press', async () => {
    renderWithProviders(<DocumentsPhotosTab io={fakeIo([copy])} marks={fakeMarks({ n9: 'gone' })} />)
    await screen.findAllByTestId('documents-photos-row')
    await waitFor(() => expect(document.querySelector('[data-documents-photo-marked]')).toBeTruthy())
    fireEvent.click(screen.getAllByRole('button', { name: 'Open Cracked flange' })[0]!)
    await waitFor(() => expect(opened()).toBe('n9'))
    expect(document.querySelector('[data-uploaded-photo-marked]')).toBeTruthy()
    expect(asTakenPress()).toBeNull()
  })

  it('draws the list without the chip when the ties do not read', async () => {
    const marks: MarkedOnPageIo = { copies: vi.fn(async () => Promise.reject(new Error('The marked photos did not read.'))), taken: vi.fn(async () => []) }
    renderWithProviders(<DocumentsPhotosTab io={fakeIo([copy, taken])} marks={marks} />)
    expect(await screen.findAllByTestId('documents-photos-row')).toHaveLength(2)
    await waitFor(() => expect(marks.copies).toHaveBeenCalled())
    expect(document.querySelector('[data-documents-photo-marked]')).toBeNull()
  })
})
