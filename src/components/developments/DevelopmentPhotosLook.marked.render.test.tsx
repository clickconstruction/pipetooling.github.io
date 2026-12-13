// @vitest-environment jsdom
/**
 * The Photos look, marked copies (punch list #497, PR 3): a marked copy's tile says *marked*, the opened copy says
 * it too and offers **See it as taken**, which walks to the photo on the row, or opens it by itself when it was
 * read from off the row. Made-up rows over a fake io; no byte is read.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { installDomShims, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { useSitePhotos } from '../../hooks/useSitePhotos'
import type { SitePhotosIo } from '../../lib/photos/sitePhotosIo'
import type { MarkedOnPageIo } from '../../lib/photos/jobPhotoNotesIo'
import type { UploadedPhotoRow } from '../../lib/photos/uploadedPhotos'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { DevelopmentPhotosLook } from './DevelopmentPhotosLook'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

beforeAll(installDomShims)
afterEach(cleanup)

const J1 = '11111111-1111-4111-8111-111111111111'

function row(over: Partial<UploadedPhotoRow> & { id: string; hour: number }): UploadedPhotoRow {
  const { hour, ...rest } = over
  const at = new Date(`${todayYmdInAppTz()}T12:00:00Z`)
  at.setUTCHours(hour + 6, 0, 0, 0)
  return {
    source: 'job',
    job_id: J1,
    bid_id: null,
    project_id: null,
    report_id: null,
    container_id: null,
    question_id: null,
    message_id: null,
    contact_id: null,
    caption: 'Leak at the tee',
    stage_name: 'Rough in',
    by_user_id: 'u1',
    by_name: 'Malachi Reed',
    direction: null,
    channel: null,
    taken_at: at.toISOString(),
    bytes: 1000,
    original_bytes: 0,
    bucket: 'job-photo-notes',
    storage_path: `p/${over.id}.jpg`,
    drive_file_id: null,
    filed_at: null,
    fail_why: null,
    status: null,
    job_hcp_number: '629',
    job_click_number: null,
    job_name: 'ZZ Test Lot 14',
    customer_name: 'ZZ Test Sample Builders',
    bid_number: null,
    ...rest,
  }
}

// n9 is the marked copy of n1. A report's photo sits between them and carries no tie.
const COPY = row({ id: 'n9', hour: 12 })
const REPORT = row({ id: 'r1', hour: 11, source: 'report', report_id: 'rep-1', caption: 'Top out' })
const TAKEN = row({ id: 'n1', hour: 10 })

function siteIo(rows: UploadedPhotoRow[]): SitePhotosIo {
  return {
    list: async () => ({ rows, more: false }),
    census: async () => rows.map((r) => ({ id: r.id, job_id: r.job_id, bid_id: r.bid_id, taken_at: r.taken_at })),
    photos: { list: async () => ({ rows: [], more: false }), waiting: async () => null, thumb: async () => null, full: async () => null },
  }
}
function fakeMarks(ties: Record<string, string>, away: UploadedPhotoRow[] = []): MarkedOnPageIo {
  return {
    copies: vi.fn(async (ids: ReadonlyArray<string>) => new Map(Object.entries(ties).filter(([id]) => ids.includes(id)))),
    taken: vi.fn(async (ids: ReadonlyArray<string>) => away.filter((r) => ids.includes(r.id))),
  }
}

function Harness({ io, marks }: { io: SitePhotosIo; marks: MarkedOnPageIo }) {
  const state = useSitePhotos({ jobIds: [J1], bidIds: [], enabled: true, io })
  return <DevelopmentPhotosLook state={state} pieces={[{ id: J1, label: 'JP629' }]} role="dev" phone={false} siteName="ZZ Test Site" openJob={() => {}} goToPieces={() => {}} marks={marks} />
}
async function draw(rows: UploadedPhotoRow[], marks: MarkedOnPageIo) {
  renderWithProviders(<Harness io={siteIo(rows)} marks={marks} />)
  await settle()
  await settle()
}

const opened = () => document.querySelector('[data-uploaded-photo-open]')?.getAttribute('data-uploaded-photo-open') ?? null
const asTakenPress = () => screen.queryByRole('button', { name: 'See it as taken' })

describe('DevelopmentPhotosLook: marked copies', () => {
  it('says marked on the copy’s tile alone, in its chip and in its press’s name', async () => {
    const marks = fakeMarks({ n9: 'n1' })
    await draw([COPY, REPORT, TAKEN], marks)
    const tiles = within(await screen.findByTestId('site-photos-row')).getAllByTestId('site-photos-tile')
    await waitFor(() => expect(document.querySelectorAll('[data-site-photo-marked-chip]').length).toBe(1))
    expect(tiles[0]!.querySelector('[data-site-photo-marked-chip]')?.textContent).toBe('marked')
    expect(within(tiles[0]!).getByRole('button').getAttribute('aria-label')).toBe('Open Leak at the tee, marked')
    expect(within(tiles[2]!).getByRole('button').getAttribute('aria-label')).toBe('Open Leak at the tee')
    expect(marks.copies).toHaveBeenCalledWith(['n9', 'n1'])
    expect(marks.taken).not.toHaveBeenCalled()
  })

  it('the opened copy says marked, and See it as taken walks to the photo on the row, which says neither', async () => {
    await draw([COPY, REPORT, TAKEN], fakeMarks({ n9: 'n1' }))
    await waitFor(() => expect(document.querySelector('[data-site-photo-marked-chip]')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Open Leak at the tee, marked' }))
    await waitFor(() => expect(opened()).toBe('n9'))
    expect(document.querySelector('[data-uploaded-photo-marked]')?.textContent).toBe('marked')
    fireEvent.click(asTakenPress()!)
    await waitFor(() => expect(opened()).toBe('n1'))
    expect(document.querySelector('[data-uploaded-photo-marked]')).toBeNull()
    expect(asTakenPress()).toBeNull()
    expect(screen.getByText('3 of 3')).toBeTruthy()
  })

  it('opens a photo read from off the row by itself', async () => {
    const marks = fakeMarks({ n9: 'n1' }, [TAKEN])
    await draw([COPY, REPORT], marks)
    await waitFor(() => expect(marks.taken).toHaveBeenCalledWith(['n1']))
    fireEvent.click(await screen.findByRole('button', { name: 'Open Leak at the tee, marked' }))
    await waitFor(() => expect(opened()).toBe('n9'))
    await waitFor(() => expect(asTakenPress()).toBeTruthy())
    fireEvent.click(asTakenPress()!)
    await waitFor(() => expect(opened()).toBe('n1'))
    expect(screen.getByText('1 of 1')).toBeTruthy()
    expect(asTakenPress()).toBeNull()
  })

  it('a copy whose photo does not read keeps its chip and offers no press', async () => {
    await draw([COPY], fakeMarks({ n9: 'gone' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Open Leak at the tee, marked' }))
    await waitFor(() => expect(opened()).toBe('n9'))
    expect(document.querySelector('[data-uploaded-photo-marked]')).toBeTruthy()
    expect(asTakenPress()).toBeNull()
  })
})
