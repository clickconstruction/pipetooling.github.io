// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../../test/renderSmokeMocks'
import { ManageClaimJobs } from './ManageClaimJobs'
import { findClaimJobs, readClaimJobs, reviewClaimJobs } from '../../../lib/legal/claimJobsIo'

vi.mock('../../../lib/legal/claimJobsIo', () => ({ findClaimJobs: vi.fn(), readClaimJobs: vi.fn(), reviewClaimJobs: vi.fn() }))
vi.mock('../../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
afterEach(() => { cleanup(); vi.clearAllMocks() })
const data = {
  payer_key: 'c:a', payer_name: 'Test Builder', matter_id: null, stage: 'review', manual: false,
  start_archive: true, revision: 'v1',
  jobs: ['North', 'South', 'West'].map((name, i) => ({
    name, id: name, status: 'active', number: String(i + 1), address: '', balance: 100 * (i + 1),
    preserved: false, given_up: i === 1, collections: false, role: 'exclude' as const,
  })),
}
describe('Manage jobs', () => {
  it('starts from an unflagged job, previews the amount, permits edits and requires confirmation', async () => {
    vi.mocked(findClaimJobs).mockResolvedValue([{ job_name: 'West', id: 'West', click_number: '3', hcp_number: '', job_address: '', service_type_id: '', service_type_name: '' }])
    vi.mocked(readClaimJobs).mockResolvedValue(data)
    const apply = vi.fn().mockResolvedValue(undefined)
    vi.mocked(reviewClaimJobs).mockResolvedValue({ plan: { claim_ids: ['North'], evidence_ids: ['West'], added_ids: ['North','West'], plan_hash: 'demo', balance: 100 }, apply })
    const saved = vi.fn()
    renderWithProviders(<ManageClaimJobs start="" onClose={vi.fn()} onSaved={saved} />)
    fireEvent.change(screen.getByLabelText('Find a job'), { target: { value: 'West' } })
    fireEvent.click(screen.getByText('Search'))
    fireEvent.click(await screen.findByText('Choose ›'))
    const first = await screen.findByLabelText('Role for 1 · North')
    expect((screen.getByLabelText('Role for 2 · South') as HTMLSelectElement).options[0]?.disabled).toBe(true)
    const review = () => screen.getByText('Review changes')
    expect(review().hasAttribute('disabled')).toBe(true)
    fireEvent.change(first, { target: { value: 'claim' } })
    fireEvent.change(screen.getByLabelText('Role for 3 · West'), { target: { value: 'evidence' } })
    fireEvent.click(review())
    fireEvent.click(await screen.findByText('Edit selection'))
    expect(apply).not.toHaveBeenCalled()
    fireEvent.click(review())
    fireEvent.click(await screen.findByText('Apply to claim'))
    expect(reviewClaimJobs).toHaveBeenCalledWith('West', { claim_ids: ['North'], evidence_ids: ['West'], revision: 'v1' })
    expect(apply).toHaveBeenCalledTimes(1)
    expect(apply).toHaveBeenCalledWith('c:a')
    await waitFor(() => expect(saved).toHaveBeenCalledWith('c:a'))
  })
  it('stops a scope mismatch before a write', async () => {
    vi.mocked(readClaimJobs).mockResolvedValue(data)
    const apply = vi.fn()
    vi.mocked(reviewClaimJobs).mockResolvedValue({ plan: { claim_ids: ['West'], evidence_ids: [], added_ids: [], plan_hash: 'demo', balance: 300 }, apply })
    renderWithProviders(<ManageClaimJobs start="North" onClose={vi.fn()} onSaved={vi.fn()} />)
    fireEvent.change(await screen.findByLabelText('Role for 1 · North'), { target: { value: 'claim' } })
    fireEvent.click(screen.getByText('Review changes'))
    expect(await screen.findByText(/preview differs/)).toBeTruthy()
    expect(screen.queryByText('Apply to claim')).toBeNull()
    expect(apply).not.toHaveBeenCalled()
  })
})
