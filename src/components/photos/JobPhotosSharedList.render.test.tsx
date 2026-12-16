// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobPhotosSharedList } from './JobPhotosSharedList'
import type { JobPhotoLinkIo } from '../../lib/photos/jobPhotoLinkIo'
import type { JobPhotoLinkRow } from '../../lib/photos/jobPhotoLink'

afterEach(cleanup)

/** The confirm window's press is the last button of that name: the row's own comes first. */
const lastOf = (buttons: HTMLElement[]): HTMLElement => buttons[buttons.length - 1]!

const NOW = new Date('2026-12-08T18:00:00Z')
const row = (over: Partial<JobPhotoLinkRow> = {}): JobPhotoLinkRow => ({ id: 'l1', photo_ids: ['p1', 'p2'], made_by: 'u1', made_at: '2026-12-08T17:00:00Z', ends_at: '2027-01-07T17:00:00Z', cut_at: null, opens: 0, last_opened_at: null, ...over })

function ioWith(over: Partial<JobPhotoLinkIo> = {}): JobPhotoLinkIo {
  return {
    randomBytes: (n) => new Uint8Array(n),
    sha256: async () => new ArrayBuffer(0),
    origin: () => 'https://example.test',
    secret: async () => false,
    make: async () => {},
    list: vi.fn(async () => [row()]),
    cut: vi.fn(async () => {}),
    canShareText: () => false,
    shareText: async () => true,
    copy: async () => {},
    ...over,
  }
}

describe('JobPhotosSharedList', () => {
  it('draws nothing on a job that has given out no link', async () => {
    const io = ioWith({ list: vi.fn(async () => []) })
    renderWithProviders(<JobPhotosSharedList jobId="j1" io={io} tick={0} onCut={() => {}} now={NOW} />)
    await waitFor(() => expect(io.list).toHaveBeenCalledWith('j1'))
    expect(screen.queryByText('Shared from this job')).toBeNull()
  })

  it('lists each link with its count, its day and its opens, and offers the off press only on one that opens', async () => {
    const io = ioWith({ list: vi.fn(async () => [row({ opens: 3 }), row({ id: 'l2', photo_ids: ['p3'], made_at: '2026-12-01T17:00:00Z', cut_at: '2026-12-02T10:00:00Z' })]) })
    renderWithProviders(<JobPhotosSharedList jobId="j1" io={io} tick={0} onCut={() => {}} now={NOW} />)
    expect(await screen.findByText('Shared from this job')).toBeTruthy()
    expect(screen.getByText('2 photos')).toBeTruthy()
    expect(screen.getByText('Dec 8')).toBeTruthy()
    expect(document.querySelector('[data-job-photo-link="live"]')?.textContent).toContain('Opened 3 times.')
    expect(document.querySelector('[data-job-photo-link="cut"]')?.textContent).toContain('Turned off.')
    expect(screen.getAllByRole('button', { name: 'Turn the link off' })).toHaveLength(1)
    // The link itself is never drawn: only its hash is kept.
    expect(document.body.textContent).not.toContain('/ph/')
  })

  it('Turn the link off asks first, then turns it off, tells the job and reads again', async () => {
    const io = ioWith()
    const onCut = vi.fn()
    renderWithProviders(<JobPhotosSharedList jobId="j1" io={io} tick={0} onCut={onCut} now={NOW} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Turn the link off' }))
    expect(await screen.findByText('Anyone who has the link sees a page that says it was turned off. A link turned off stays off.')).toBeTruthy()
    expect(io.cut).not.toHaveBeenCalled()
    fireEvent.click(lastOf(screen.getAllByRole('button', { name: 'Turn the link off' })))
    await waitFor(() => expect(io.cut).toHaveBeenCalledWith('l1'))
    await waitFor(() => expect(onCut).toHaveBeenCalledWith(2))
    await waitFor(() => expect(io.list).toHaveBeenCalledTimes(2))
  })

  it('a refusal to turn it off shows its reason', async () => {
    const io = ioWith({ cut: vi.fn(async () => Promise.reject({ message: 'permission denied for table job_photo_shares' })) })
    renderWithProviders(<JobPhotosSharedList jobId="j1" io={io} tick={0} onCut={() => {}} now={NOW} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Turn the link off' }))
    await screen.findByText(/A link turned off stays off/)
    fireEvent.click(lastOf(screen.getAllByRole('button', { name: 'Turn the link off' })))
    expect(await screen.findByText(/permission denied/)).toBeTruthy()
  })
})
