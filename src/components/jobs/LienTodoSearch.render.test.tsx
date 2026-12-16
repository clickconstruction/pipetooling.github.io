// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import LienTodoSearch from './LienTodoSearch'
import type { LienDeskData } from '../../lib/jobs/lienDeskData'

const io = vi.hoisted(() => ({ rows: vi.fn(), preview: vi.fn() }))
vi.mock('../../lib/supabase', () => ({
  supabase: { from(table: string) {
    const query = { select: () => query, order: () => query, or: () => query, range: (from: number) => io.rows(table, from) }
    return query
  } },
}))
vi.mock('../../lib/sent/sentCopiesIo', () => ({ openSentCopy: io.preview, SENT_COPIES_BUCKET: 'copies' }))

afterEach(cleanup)
describe('All jobs and documents on To do', () => {
  it('finds a job on another page, opens its demand draft and separates an authorized saved PDF from the current paper', async () => {
    const demand = vi.fn()
    const job = { id: 'j', job_name: 'ZZ Test Lantern', hcp_number: '4777' }
    const copy = { id: 'saved', title: 'ZZ Test Cedar', job_ids: ['j'], kind: 'lien_notice_packet', copy_path: 'one.pdf', copy_type: 'application/pdf', how: 'print', sent_at: '2026-12-01T19:00:00Z' }
    io.rows.mockImplementation((table: string, from: number) => Promise.resolve({ data: table === 'jobs_ledger'
      ? from === 0 ? Array.from({ length: 500 }, (_, i) => ({ id: String(i), hcp_number: '1000' })) : [job]
      : [copy, { ...copy, id: 'hidden', title: 'Hidden title', job_ids: ['j', 'other'] }], error: null }))
    io.preview.mockResolvedValue(true)
    const props = { demand, hideTest: false, data: null, job: vi.fn(), paper: vi.fn() }
    const view = render(<LienTodoSearch {...props} words={['4777']} />)
    fireEvent.click(await screen.findByRole('button', { name: /Demand letter/ }))
    expect(demand).toHaveBeenCalledWith('j')
    expect(screen.getByText(/Review draft/)).toBeTruthy()
    expect(screen.queryByText(/Hidden title/)).toBeNull()
    view.rerender(<LienTodoSearch {...props} words={['lantern', 'cedar']} />)
    fireEvent.click(screen.getByText('Preview copy'))
    expect(io.preview).toHaveBeenCalledWith({ copyPath: 'one.pdf', copyType: 'application/pdf' }, copy.title)
    expect(screen.getByText('Download PDF')).toBeTruthy()
    const data = { affidavits: { entries: [] }, retainage: { entries: [] }, queue: { entries: [{ jobId: 'j', item: { status: 'approved' } }] } } as unknown as LienDeskData
    view.rerender(<LienTodoSearch {...props} data={data} words={['approved']} />)
    expect(screen.getByText(/Approved version/)).toBeTruthy()
    fireEvent.click(screen.getByText('Review Notice'))
    expect(props.paper).toHaveBeenCalledWith('j', 'Notice')
  })
})
