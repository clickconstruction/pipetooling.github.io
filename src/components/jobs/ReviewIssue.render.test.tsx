// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ReviewIssue } from './ReviewIssue'
import {
  type IssueEntry,
  type IssueHistoryIo,
} from '../../lib/jobs/jobIssueHistory'
vi.mock('../../lib/supabase', async () => ({
  supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub(),
}))
afterEach(cleanup)
const a = { id: 'job-a', label: 'Willow clinic' }
const b = { id: 'job-b', label: 'Aspen bakery' }
function setup() {
  const log: IssueEntry[] = []
  const io: IssueHistoryIo = {
    list: vi.fn(async (id) => log.filter((e) => e.job_id === id)),
    append: vi.fn(async (draft) => {
      const entry = {
        ...draft,
        author: { name: 'Robin' },
        created_at: '2026-10-12T17:00:00Z',
        entry_no: log.length + 1,
      }
      log.unshift(entry)
      return entry
    }),
  }
  return io
}
const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))
const write = async (text: string) => {
  await waitFor(() => expect(screen.queryByText('Loading history…')).toBeNull())
  fireEvent.change(screen.getByLabelText('Case entry'), {
    target: { value: text },
  })
}
describe('Shared office case', () => {
  it('keeps one record across three openings and waits for a named job for a grouped account', async () => {
    const io = setup()
    const parent = vi.fn()
    const first = renderWithProviders(
      <div onClick={parent}>
        <ReviewIssue jobs={[a]} io={io} />
      </div>,
    )
    expect(io.list).not.toHaveBeenCalled()
    press('Review issue')
    await write('Confirm receipt with billing')
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'decision' },
    })
    press('Save entry')
    await screen.findByText('Entry saved.')
    expect(io.append).toHaveBeenCalledWith(
      expect.objectContaining({ job_id: a.id, kind: 'decision' }),
    )
    expect(parent).not.toHaveBeenCalled()
    press('Close')
    first.unmount()
    const second = renderWithProviders(<ReviewIssue jobs={[a]} io={io} />)
    press('Review issue')
    await screen.findByText('Confirm receipt with billing')
    press('Close')
    second.unmount()
    renderWithProviders(<ReviewIssue jobs={[a, b, a]} io={io} />)
    press('Review issue')
    expect(io.list).toHaveBeenCalledTimes(2)
    press(a.label)
    await screen.findByText('Confirm receipt with billing')
    press('Close')
    press('Review issue')
    press(b.label)
    await screen.findByText(/Start this job/)
    expect(screen.queryByText('Confirm receipt with billing')).toBeNull()
  })
  it('protects an unsaved draft and retries an uncertain save under the same id', async () => {
    const io = setup()
    vi.mocked(io.append).mockRejectedValueOnce(new Error('Connection lost'))
    renderWithProviders(<ReviewIssue jobs={[a]} io={io} />)
    press('Review issue')
    await write('Call back tomorrow')
    press('Close')
    press('Keep writing')
    press('Save entry')
    await screen.findByRole('alert')
    press('Save entry')
    await screen.findByText('Entry saved.')
    const calls = vi.mocked(io.append).mock.calls
    expect(calls).toHaveLength(2)
    expect(calls[0]![0].id).toBe(calls[1]![0].id)
  })
  it('keeps a failed read distinct from a new case', async () => {
    const io = setup()
    vi.mocked(io.list).mockRejectedValueOnce(new Error('Offline'))
    renderWithProviders(<ReviewIssue jobs={[a]} io={io} />)
    press('Review issue')
    await screen.findByRole('alert')
    expect(screen.queryByText(/Start this job/)).toBeNull()
    press('Retry')
    await screen.findByText(/Start this job/)
    expect(io.append).not.toHaveBeenCalled()
  })
})
