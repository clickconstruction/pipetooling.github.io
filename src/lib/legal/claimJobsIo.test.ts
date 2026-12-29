import { describe, expect, it, vi } from 'vitest'
import { readClaimJobs, reviewClaimJobs } from './claimJobsIo'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../supabase', () => ({ supabase: { rpc } }))

describe('claim review requests', () => {
  it('binds the confirmation to the reviewed jobs and requires a matching payer', async () => {
    rpc.mockResolvedValueOnce({ data: { jobs: [{ id: 'job' }], revision: 'list' } })
      .mockResolvedValueOnce({ data: { plan_hash: 'review' } })
      .mockResolvedValueOnce({ data: { applied: true, payer_key: 'other' } })
    const list = await readClaimJobs('job')
    const input = { revision: list.revision, claim_ids: ['job'], evidence_ids: [] }
    const preview = await reviewClaimJobs('job', input)
    expect(rpc).toHaveBeenCalledTimes(2)
    await expect(preview.apply('payer')).rejects.toThrow(/Could not confirm/)
    expect(rpc).toHaveBeenLastCalledWith('legal_claim_jobs', { p_action: 'apply', p_input: { ...input, job_id: 'job', plan_hash: 'review' } })
  })
  it('rejects missing jobs and permission failures', async () => {
    rpc.mockResolvedValueOnce({ data: { jobs: [{ id: 'different' }], revision: 'list' } })
      .mockResolvedValueOnce({ error: { message: 'Access denied' } })
    await expect(readClaimJobs('job')).rejects.toThrow(/Reload/)
    await expect(readClaimJobs('job')).rejects.toThrow('Access denied')
  })
})
