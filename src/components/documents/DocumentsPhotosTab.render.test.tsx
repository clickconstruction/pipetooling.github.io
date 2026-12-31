// @vitest-environment jsdom
/**
 * Documents → Photos over a fake io (punch list #232, PR 2): the rows by day, newest first, with the source, the
 * person and the Drive line; the chips and the typed words asked of the server; the empty state's two sentences; a
 * read that fails with Retry; a thumbnail opening the viewer with its doors. Made-up names only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { UploadedPhotoRow, UploadedPhotosQuery } from '../../lib/photos/uploadedPhotos'
import type { UploadedPhotosIo } from '../../lib/photos/uploadedPhotosIo'
import { DocumentsPhotosTab } from './DocumentsPhotosTab'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// The day headings read Today and Yesterday against the app's today, so today is pinned to the fixtures' Sunday:
// left on the real clock, this smoke failed every tree from midnight Central on 2026-11-02.
vi.mock('../../utils/dateUtils', async (orig) => ({
  ...(await orig<typeof import('../../utils/dateUtils')>()),
  todayYmdInAppTz: () => '2026-11-01',
}))
const auth = vi.hoisted(() => ({ role: 'assistant' as string }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: auth.role, user: { id: 'u-office' } }), useOptionalAuth: () => ({ role: auth.role, user: { id: 'u-office' } }) }))

const io = vi.hoisted(() => ({ rows: [] as UploadedPhotoRow[], asks: [] as UploadedPhotosQuery[], fail: null as Error | null }))

function row(over: Partial<UploadedPhotoRow> = {}): UploadedPhotoRow {
  return {
    source: 'report',
    id: 'p1',
    job_id: 'j1',
    bid_id: null,
    project_id: null,
    report_id: 'r1',
    container_id: null,
    question_id: null,
    message_id: null,
    contact_id: null,
    caption: 'Rough In',
    stage_name: 'Rough In',
    by_user_id: 'u1',
    by_name: 'Mateo Ruiz',
    direction: null,
    channel: null,
    taken_at: '2026-11-01T20:14:00Z',
    bytes: 310_000,
    original_bytes: 4_200_000,
    bucket: 'report-photos',
    storage_path: 'j1/p1.jpg',
    drive_file_id: null,
    filed_at: null,
    fail_why: null,
    status: null,
    job_hcp_number: '1042',
    job_click_number: null,
    job_name: 'Oak Hollow Apartments Building C',
    customer_name: 'Ridgeway Builders',
    bid_number: null,
    ...over,
  }
}

function fakeIo(): UploadedPhotosIo {
  return {
    list: vi.fn(async (q: UploadedPhotosQuery) => {
      io.asks.push(q)
      if (io.fail) throw io.fail
      return { rows: io.rows, more: io.rows.length >= q.limit }
    }),
    waiting: vi.fn(async () => io.rows.filter((r) => !r.drive_file_id).length),
    thumb: vi.fn(async () => null),
    full: vi.fn(async () => null),
  }
}

const lastAsk = () => io.asks[io.asks.length - 1]

beforeEach(() => {
  io.rows = []
  io.asks = []
  io.fail = null
  auth.role = 'assistant'
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** A phone's width, as `useNarrowViewport640` asks for it. */
const onAPhone = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 640px'), media: q, addEventListener: () => {}, removeEventListener: () => {} }))

describe('DocumentsPhotosTab', () => {
  it('on a phone every Source and Where chip stands a fingertip tall, and at a desk it is drawn as it was (finding 649)', async () => {
    io.rows = [row({})]
    onAPhone()
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    await screen.findAllByTestId('documents-photos-row')
    const chips = () => [...within(screen.getByRole('group', { name: 'Source' })).getAllByRole('button'), ...within(screen.getByRole('group', { name: 'Where' })).getAllByRole('button'), ...within(screen.getByRole('group', { name: 'Time' })).getAllByRole('button')]
    expect(chips().length).toBeGreaterThan(3)
    for (const c of chips()) expect(c.style.minHeight, c.textContent ?? '').toBe('44px')
    cleanup()
    vi.unstubAllGlobals()
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    await screen.findAllByTestId('documents-photos-row')
    for (const c of chips()) expect(c.style.minHeight, c.textContent ?? '').toBe('')
  })

  it('lists every photo by day with its source, its person and where it is', async () => {
    io.rows = [
      row({}),
      row({ id: 'p2', source: 'box', caption: 'A1 after Count', stage_name: 'A1', by_name: 'Jordan Pike', taken_at: '2026-11-01T16:52:00Z', drive_file_id: 'd2', filed_at: '2026-11-01T16:56:00Z', storage_path: null, container_id: 'k1' }),
      row({ id: 'p3', source: 'checklist', caption: 'Did the water test hold', by_name: 'Mateo Ruiz', taken_at: '2026-10-31T21:31:00Z', fail_why: 'That job has no Drive folder yet.', job_hcp_number: '1051', job_name: 'Maple Row Townhomes', customer_name: 'Vista Ridge Homes' }),
    ]
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    const rows = await screen.findAllByTestId('documents-photos-row')
    expect(rows).toHaveLength(3)
    expect(io.asks[0]).toEqual({ source: 'all', where: 'everywhere', typed: '', limit: 100, noTime: false })
    expect(screen.getByText('Today · Sun, Nov 1')).toBeTruthy()
    expect(screen.getByText('Yesterday · Sat, Oct 31')).toBeTruthy()
    expect(rows[0]!.textContent).toContain('Rough In')
    expect(rows[0]!.textContent).toContain('J1042 · Oak Hollow Apartments Building C · Ridgeway Builders')
    expect(rows[0]!.textContent).toContain('On its way to Drive')
    expect(rows[1]!.textContent).toContain('Tally box')
    expect(rows[1]!.textContent).toContain('Jordan Pike')
    expect(rows[1]!.textContent).toContain('In Drive')
    expect(rows[2]!.textContent).toContain('Not in Drive yet')
    expect(rows[2]!.textContent).toContain('That job has no Drive folder yet.')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Not in Drive yet · 2' })).toBeTruthy())
  })

  it('shows the Texts & email chip to the office and not to a primary', async () => {
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    await screen.findByTestId('documents-photos-empty')
    expect(screen.getByRole('button', { name: 'Texts & email' })).toBeTruthy()
    cleanup()
    auth.role = 'primary'
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    await screen.findByTestId('documents-photos-empty')
    expect(screen.queryByRole('button', { name: 'Texts & email' })).toBeNull()
  })

  it('asks again for a chip at once, and for typed words once the typing rests', async () => {
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    await screen.findByTestId('documents-photos-empty')
    expect(screen.getByText('Nothing uploaded yet.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Tally boxes' }))
    await waitFor(() => expect(lastAsk()).toEqual({ source: 'box', where: 'everywhere', typed: '', limit: 100, noTime: false }))
    fireEvent.click(screen.getByRole('button', { name: 'In Drive' }))
    await waitFor(() => expect(lastAsk()).toEqual({ source: 'box', where: 'drive', typed: '', limit: 100, noTime: false }))
    expect(screen.getByText('No photo matches.')).toBeTruthy()

    vi.useFakeTimers()
    fireEvent.change(screen.getByLabelText('Find a photo'), { target: { value: 'Oak' } })
    const before = io.asks.length
    await act(async () => {
      vi.advanceTimersByTime(100)
    })
    expect(io.asks.length).toBe(before)
    await act(async () => {
      vi.advanceTimersByTime(300)
    })
    vi.useRealTimers()
    await waitFor(() => expect(lastAsk()).toEqual({ source: 'box', where: 'drive', typed: 'Oak', limit: 100, noTime: false }))
  })

  it('keeps the time filter through paging and search, then clears all filters and resets the limit', async () => {
    const fake = fakeIo()
    fake.list = async (query) => {
      io.asks.push(query)
      return { rows: [row()], more: query.limit === 100 }
    }
    renderWithProviders(<DocumentsPhotosTab io={fake} />)
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
    await screen.findByText('Show more')
    click('Show more')
    await waitFor(() => expect(lastAsk()).toMatchObject({ limit: 200 }))
    click('No time of its own')
    expect(lastAsk()).toEqual({ source: 'all', where: 'everywhere', noTime: true, typed: '', limit: 100 })
    click('Reports')
    click('In Drive')
    fireEvent.change(screen.getByLabelText('Find a photo'), { target: { value: 'Oak' } })
    const filters = { source: 'report', where: 'drive', typed: 'Oak', noTime: true }
    await waitFor(() => expect(fake.waiting).toHaveBeenCalledWith(filters))
    click('Show more')
    await waitFor(() => expect(lastAsk()).toEqual({ ...filters, limit: 200 }))
    click('Clear filters')
    await screen.findByText('Show more')
    expect(lastAsk()).toEqual(io.asks[0])
    expect((screen.getByLabelText('Find a photo') as HTMLInputElement).value).toBe('')
    expect(screen.getByRole('button', { name: 'No time of its own', pressed: false })).toBeTruthy()
  })

  it('hides an old list and count during a slow time read, on a missing column, and recovers on clear', async () => {
    let refuse!: (reason: Error) => void
    const fake = fakeIo()
    fake.list = async (query) => {
      if (query.noTime) return new Promise<never>((_, reject) => { refuse = reject })
      return { rows: [row({ source: 'box', caption: 'Box only' })], more: false }
    }
    fake.waiting = async () => 8
    renderWithProviders(<DocumentsPhotosTab io={fake} />)
    await screen.findByText('Not in Drive yet · 8')
    expect(screen.getByText('Box only')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'No time of its own' }))
    expect(screen.getByText('Loading…')).toBeTruthy()
    expect(screen.queryByTestId('documents-photos-row')).toBeNull()
    expect(screen.queryByText('Not in Drive yet · 8')).toBeNull()
    await act(async () => refuse(new Error('column uploaded_photos.taken_at_from does not exist')))
    expect(screen.queryByTestId('documents-photos-row')).toBeNull()
    expect(screen.queryByText('Loading…')).toBeNull()
    expect(screen.queryByText('No photo matches.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await screen.findByText('Box only')
  })

  it('says why a read was refused, and offers Retry on a lost signal, reading again', async () => {
    io.fail = new Error('This job is not one you can see.')
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    await screen.findByText(/This job is not one you can see\./)
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    cleanup()

    io.fail = new TypeError('Failed to fetch')
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    const retry = await screen.findByRole('button', { name: 'Retry' })
    io.fail = null
    io.rows = [row({})]
    fireEvent.click(retry)
    await screen.findAllByTestId('documents-photos-row')
  })

  it('draws only the newest ask: an older read that fails late does not put its line over rows that read', async () => {
    // The first screen's read is slow and will fail. The chip's read is quick and reads.
    let failTheFirst: (e: Error) => void = () => {}
    const slowThenQuick: UploadedPhotosIo = {
      ...fakeIo(),
      list: vi.fn(async (q: UploadedPhotosQuery) => {
        io.asks.push(q)
        if (q.source === 'all') return new Promise<never>((_, reject) => (failTheFirst = reject))
        return { rows: [row({ id: 'b1', source: 'bid', caption: 'Meter, north wall', bid_id: 'bid-1', job_id: null })], more: false }
      }),
    }
    renderWithProviders(<DocumentsPhotosTab io={slowThenQuick} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Bid photos' }))
    await screen.findByText('Meter, north wall')
    await act(async () => {
      failTheFirst(new Error('canceling statement due to statement timeout'))
    })
    expect(screen.queryByText(/statement timeout/)).toBeNull()
    expect(screen.getByText('Meter, north wall')).toBeTruthy()
  })

  it('draws only the newest ask: an older read that lands late does not replace the newer rows', async () => {
    let landTheFirst: (r: { rows: UploadedPhotoRow[]; more: boolean }) => void = () => {}
    const slowThenQuick: UploadedPhotosIo = {
      ...fakeIo(),
      list: vi.fn(async (q: UploadedPhotosQuery) => {
        io.asks.push(q)
        if (q.source === 'all') return new Promise<{ rows: UploadedPhotoRow[]; more: boolean }>((resolve) => (landTheFirst = resolve))
        return { rows: [row({ id: 'b1', source: 'bid', caption: 'Meter, north wall', bid_id: 'bid-1', job_id: null })], more: false }
      }),
    }
    renderWithProviders(<DocumentsPhotosTab io={slowThenQuick} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Bid photos' }))
    await screen.findByText('Meter, north wall')
    await act(async () => {
      landTheFirst({ rows: [row({ id: 'r9', caption: 'Top Out, from the slow read' })], more: false })
    })
    expect(screen.queryByText('Top Out, from the slow read')).toBeNull()
    expect(screen.getByText('Meter, north wall')).toBeTruthy()
  })

  it('opens the viewer from a thumbnail, with the doors, and narrows to one person from it', async () => {
    io.rows = [row({ drive_file_id: 'd1', filed_at: '2026-11-01T20:20:00Z', storage_path: null }), row({ id: 'p2', by_name: 'Jordan Pike', taken_at: '2026-11-01T16:52:00Z' })]
    const fake = fakeIo()
    renderWithProviders(<DocumentsPhotosTab io={fake} />)
    await screen.findAllByTestId('documents-photos-row')
    fireEvent.click(screen.getAllByRole('button', { name: 'Open Rough In' })[0]!)
    await waitFor(() => expect(document.querySelector('[data-uploaded-photo-open="p1"]')).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Open in Drive' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open the report' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open the job' })).toBeTruthy()
    expect(fake.full).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Next ›' }))
    await waitFor(() => expect(document.querySelector('[data-uploaded-photo-open="p2"]')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Only Jordan’s photos' }))
    await waitFor(() => expect(document.querySelector('[data-uploaded-photo-open]')).toBeNull())
    expect((screen.getByLabelText('Find a photo') as HTMLInputElement).value).toBe('Jordan Pike')
  })

  // Punch list #273, v2.6635: a task card's shot on the list.
  it('a task card’s shot reads the card’s title and where it stood, its chip opens the checklist, and the Tasks folder press opens Where files go', async () => {
    io.rows = [
      row({ id: 'tp1', source: 'task', job_id: null, report_id: null, caption: 'Put the plumbing tools in a neat home', stage_name: '75%', status: 'progress', bucket: 'task-photos', storage_path: 'inst-1/tp1.jpg', job_hcp_number: null, job_name: null, customer_name: null, fail_why: 'The Tasks folder is not set yet. Set it on Documents → Where files go.' }),
    ]
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    const rows = await screen.findAllByTestId('documents-photos-row')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.textContent).toContain('Put the plumbing tools in a neat home')
    expect(rows[0]!.textContent).toContain('At 75%')
    expect(rows[0]!.textContent).not.toContain('No job tied')
    expect(rows[0]!.textContent).toContain('Not in Drive yet')
    expect(screen.getByRole('link', { name: 'Set the Tasks folder' }).getAttribute('href')).toBe('/documents?tab=where-files-go')
    expect(screen.getByRole('button', { name: 'Task card' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Task cards' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open Put the plumbing tools in a neat home' }))
    await waitFor(() => expect(document.querySelector('[data-uploaded-photo-open="tp1"]')).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Open the checklist' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open the job' })).toBeNull()
  })

  it('closes the viewer when it opens the job, so the job window is not under it', async () => {
    io.rows = [row({})]
    renderWithProviders(<DocumentsPhotosTab io={fakeIo()} />)
    await screen.findAllByTestId('documents-photos-row')
    fireEvent.click(screen.getAllByRole('button', { name: 'Open Rough In' })[0]!)
    await waitFor(() => expect(document.querySelector('[data-uploaded-photo-open="p1"]')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Open the job' }))
    await waitFor(() => expect(document.querySelector('[data-uploaded-photo-open]')).toBeNull())
  })
})
