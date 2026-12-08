// @vitest-environment jsdom
/**
 * Render smokes for the GC desk's change orders on a job (punch list #491, PR 6): read for the GC office team
 * alone, drawn read only under the job's own change orders, each row a door that leaves the job window.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { GcDeskChangeOrdersRead } from '../../lib/changeOrders/gcDeskChangeOrdersIo'
import { JobGcDeskChangeOrders } from './JobGcDeskChangeOrders'

const reads: Array<{ jobIds: readonly string[]; money: boolean }> = []
const served: { got: GcDeskChangeOrdersRead } = { got: { projects: [], rows: [], error: null } }
vi.mock('../../lib/changeOrders/gcDeskChangeOrdersIo', () => ({
  readGcDeskChangeOrders: async (jobIds: readonly string[], money: boolean) => {
    reads.push({ jobIds, money })
    return served.got
  },
}))

const ONE: GcDeskChangeOrdersRead = {
  projects: [{ id: 'p-a', billing_job_id: 'job-a' }],
  rows: [{ id: 'g1', project_id: 'p-a', number: 2, description: 'Owner adds a dog wash station', status: 'signed', sent_on: '2026-11-20', answered_on: '2026-11-24', days: 6, price: 18400 }],
  error: null,
}

beforeEach(() => {
  reads.length = 0
  served.got = { projects: [], rows: [], error: null }
})
afterEach(cleanup)

describe('JobGcDeskChangeOrders', () => {
  it('draws the group in a frame of its own for the money team, with the price, and leaves the window by its door', async () => {
    served.got = ONE
    const onLeave = vi.fn()
    renderWithProviders(<JobGcDeskChangeOrders jobId="job-a" role="master_technician" onLeave={onLeave} />)
    const row = await screen.findByTestId('co-gc-row-gc:g1')
    expect(reads).toEqual([{ jobIds: ['job-a'], money: true }])
    expect(row.textContent).toContain('+$18,400.00')
    expect(row.textContent).toContain('Nov 24 · +6 days')
    expect(screen.getByTestId('co-gc-desk').style.borderRadius).toBe('8px')
    fireEvent.click(screen.getByRole('button', { name: 'Change order 2 on the GC desk' }))
    expect(onLeave.mock.calls).toEqual([['/gc?changes=p-a']])
  })

  it('reads the office’s half for the rest of the GC office, and draws no amount', async () => {
    served.got = { ...ONE, rows: ONE.rows.map(({ price: _price, ...row }) => row) }
    renderWithProviders(<JobGcDeskChangeOrders jobId="job-a" role="assistant" onLeave={() => {}} />)
    const row = await screen.findByTestId('co-gc-row-gc:g1')
    expect(reads).toEqual([{ jobIds: ['job-a'], money: false }])
    expect(row.textContent).not.toContain('$')
  })

  it('reads nothing for a role outside the GC office, and for a job that is not saved', async () => {
    served.got = ONE
    renderWithProviders(<JobGcDeskChangeOrders jobId="job-a" role="subcontractor" onLeave={() => {}} />)
    renderWithProviders(<JobGcDeskChangeOrders jobId={null} role="dev" onLeave={() => {}} />)
    await Promise.resolve()
    expect(reads).toEqual([])
    expect(screen.queryByTestId('co-gc-desk')).toBeNull()
  })

  it('draws nothing on a job no GC project bills, and says why when the read failed', async () => {
    renderWithProviders(<JobGcDeskChangeOrders jobId="job-a" role="dev" onLeave={() => {}} />)
    await waitFor(() => expect(reads).toHaveLength(1))
    expect(screen.queryByTestId('co-gc-desk')).toBeNull()
    expect(screen.queryByTestId('job-gc-desk-failed')).toBeNull()
    cleanup()
    served.got = { projects: [], rows: [], error: 'No signal.' }
    renderWithProviders(<JobGcDeskChangeOrders jobId="job-a" role="dev" onLeave={() => {}} />)
    expect((await screen.findByTestId('job-gc-desk-failed')).textContent).toContain('did not come: No signal.')
  })
})
