// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MyJobChanges } from '../../hooks/useMyJobChanges'
import type { ChangeReceipt } from '../../lib/jobChanges/changeReceipts'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import DashboardProjectChanges from './DashboardProjectChanges'

/** Dashboard → Changed on your projects (punch list #494). Every name and word is made up. */
const mine = vi.hoisted(() => ({ value: null as MyJobChanges | null, scope: null as unknown }))
vi.mock('../../hooks/useMyJobChanges', () => ({
  useMyJobChanges: (_userId: unknown, scope: unknown) => {
    mine.scope = scope
    return mine.value
  },
}))

const receipt = (over: Partial<ChangeReceipt> & { id: string }): ChangeReceipt => ({ jobId: null, changeKind: 'change_order_signed', changeId: 'co-1', userId: 'sam', title: 'Birch Row Annex · the work changed', body: 'Add a roof drain. Accepted by the office.', toldAt: new Date().toISOString(), push: 'sent', seenAt: null, ...over })
const changes = (receipts: ChangeReceipt[], over: Partial<MyJobChanges> = {}): MyJobChanges => ({ receipts, loaded: true, savingId: null, sawIt: vi.fn(async () => null), reload: vi.fn(), ...over })

describe('DashboardProjectChanges', () => {
  beforeEach(() => {
    mine.value = changes([])
  })

  it('holds a change on a project of the reader’s with its project, its words and I saw it', () => {
    const sawIt = vi.fn(async () => null)
    mine.value = changes([receipt({ id: 'p1' }), receipt({ id: 'j1', jobId: 'job-1', title: 'ZZ Test Job · the work changed' })], { sawIt })
    renderWithProviders(<DashboardProjectChanges userId="sam" />)
    expect(mine.scope).toBe('every job')
    expect(screen.getByRole('heading', { name: 'Changed on your projects' })).toBeTruthy()
    const row = screen.getByTestId('job-change-held-p1')
    expect(row.textContent).toContain('The work changed')
    expect(row.textContent).toContain('Birch Row Annex: Add a roof drain. Accepted by the office.')
    // A change on a job is held in the job's own window, not here.
    expect(screen.queryByTestId('job-change-held-j1')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'I saw it' }))
    expect(sawIt).toHaveBeenCalledWith('p1')
  })

  it('draws nothing for a person with no change on a project', () => {
    mine.value = changes([receipt({ id: 'j1', jobId: 'job-1' }), receipt({ id: 'p2', seenAt: '2026-12-10T15:00:00Z' })])
    const { container } = renderWithProviders(<DashboardProjectChanges userId="sam" />)
    expect(container.querySelector('#project-changes')).toBeNull()
    expect(screen.queryByText('Changed on your projects')).toBeNull()
  })

  it('says why when I saw it does not save', async () => {
    mine.value = changes([receipt({ id: 'p1' })], { sawIt: vi.fn(async () => 'That did not save. Try again.') })
    renderWithProviders(<DashboardProjectChanges userId="sam" />)
    fireEvent.click(screen.getByRole('button', { name: 'I saw it' }))
    await waitFor(() => expect(screen.getByText('That did not save. Try again.')).toBeTruthy())
  })
})
