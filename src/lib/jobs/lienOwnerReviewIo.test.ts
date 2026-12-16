import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readOwnerReviews, reviewLienOwner } from './lienOwnerReviewIo'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../supabase', () => ({ supabase: { rpc } }))

const snapshot = {
  property: 'site', site: 'Sample site', job: 'Sample job', county: 'Cedar',
  parcel: 'P1', legal: 'Lot 7', source: 'Sample roll', override: true,
  company: 'Birch LLC', mailing: 'Box 5', property_revision: 'before',
}
beforeEach(() => { rpc.mockReset() })

describe('explicit property review', () => {
  it('requires a complete review and a positive answer before stamping', async () => {
    rpc.mockResolvedValueOnce({ data: { complete: false }, error: null })
    const ask = vi.fn().mockResolvedValue(false)
    await expect(reviewLienOwner('job', ask)).rejects.toThrow(/parcel/)
    expect(ask).not.toHaveBeenCalled()
    rpc.mockResolvedValueOnce({ data: { complete: true, snapshot }, error: null })
    expect(await reviewLienOwner('job', ask)).toBe(false)
    expect(rpc).toHaveBeenCalledTimes(2)
  })
  it('submits only the snapshot shown, including a job override and the revision', async () => {
    rpc.mockResolvedValueOnce({ data: { complete: true, snapshot }, error: null })
      .mockResolvedValueOnce({ data: null, error: null })
    expect(await reviewLienOwner('job', async ({ message }) => {
      for (const value of ['Sample site', 'Sample job', 'P1', 'Lot 7', 'Job override', 'Birch LLC', 'Box 5']) expect(message).toContain(value)
      return true
    })).toBe(true)
    expect(rpc).toHaveBeenLastCalledWith('confirm_lien_owner', { p_job_id: 'job', p_snapshot: snapshot })
  })
  it('drops prior state when a job is missing from a batch', async () => {
    rpc.mockResolvedValueOnce({ data: {}, error: null })
    const jobs = [{ id: 'job' }]
    await readOwnerReviews(jobs)
    expect(jobs[0]).toEqual({ id: 'job', ownerReview: null })
  })
})
