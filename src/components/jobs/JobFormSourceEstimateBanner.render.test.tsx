// @vitest-environment jsdom
/**
 * The Edit Job banner *Source estimate* on a job that has a change order on it (punch list #491, PR 7). Two rows of
 * `estimates` then point at the job. The banner asked for one row, the read failed on two and the banner vanished.
 * It now reads them all and shows the estimate the job was made from.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'

const db = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>>, askedForOne: 0 }))

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  const stub = makeSupabaseStub() as unknown as Record<string, unknown> & { from: (table: string) => Record<string, unknown> }
  const stubFrom = stub.from.bind(stub)
  return {
    supabase: {
      ...stub,
      from: (table: string) => {
        const b = stubFrom(table)
        if (table === 'estimates') {
          // The database's own answer: every row for a list, and a refusal when one row is asked of two.
          b.then = (ok?: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve({ data: db.rows, error: null }).then(ok, no)
          b.maybeSingle = () => {
            db.askedForOne += 1
            return Promise.resolve(db.rows.length > 1 ? { data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } } : { data: db.rows[0] ?? null, error: null })
          }
        }
        return b
      },
    },
  }
})
vi.mock('../estimates/CustomerAcceptanceRecordModal', () => ({ default: () => null }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobFormSourceEstimateBanner } from './JobFormSourceEstimateBanner'

const estimate = { id: 'e-1', estimate_number: 300, title: 'Bldg C plumbing', doc_kind: 'estimate', created_at: '2026-11-01T15:00:00Z', job_ledger_id: 'job-1' }
const changeOrder = { id: 'c-1', estimate_number: 301, title: 'Change order No. 1', doc_kind: 'change_order', created_at: '2026-11-10T15:00:00Z', job_ledger_id: 'job-1' }

describe('JobFormSourceEstimateBanner', () => {
  afterEach(() => {
    cleanup()
    db.rows = []
    db.askedForOne = 0
  })

  it('shows the estimate the job was made from when a change order is on the job too', async () => {
    db.rows = [changeOrder, estimate]
    renderWithProviders(<JobFormSourceEstimateBanner jobId="job-1" />)
    const link = await screen.findByRole('link', { name: '#300' })
    expect(link.getAttribute('href')).toBe('/estimates/300')
    expect(screen.getByText(/Bldg C plumbing/)).toBeTruthy()
    expect(screen.queryByRole('link', { name: '#301' })).toBeNull()
    // It never asks for one row, which is what two rows refused.
    expect(db.askedForOne).toBe(0)
  })

  it('shows the one estimate of a job with one, as before', async () => {
    db.rows = [estimate]
    renderWithProviders(<JobFormSourceEstimateBanner jobId="job-1" />)
    expect(await screen.findByRole('link', { name: '#300' })).toBeTruthy()
  })

  it('draws nothing on a job made from no estimate that has change orders on it (finding 1079)', async () => {
    const second = { ...changeOrder, id: 'c-2', estimate_number: 318, title: 'Change order No. 2', created_at: '2026-12-01T15:00:00Z' }
    db.rows = [changeOrder, second]
    renderWithProviders(<JobFormSourceEstimateBanner jobId="job-1" />)
    await waitFor(() => expect(screen.queryByText(/Checking for linked estimate/)).toBeNull())
    // A change order is never named as the estimate the job was made from.
    expect(screen.queryByText(/Source estimate/)).toBeNull()
    expect(screen.queryByRole('link', { name: '#301' })).toBeNull()
    expect(screen.queryByRole('button', { name: /View contract/ })).toBeNull()
  })

  it('draws nothing on a job no estimate points at', async () => {
    renderWithProviders(<JobFormSourceEstimateBanner jobId="job-1" />)
    await waitFor(() => expect(screen.queryByText(/Checking for linked estimate/)).toBeNull())
    expect(screen.queryByText(/Source estimate/)).toBeNull()
  })
})
