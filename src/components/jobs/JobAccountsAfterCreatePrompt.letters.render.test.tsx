// @vitest-environment jsdom
/**
 * Render smoke for the job's number on the new-job question (punch list #491, the live walk's
 * third note): the trade's letters when the job's own row is read, the number alone when the
 * read is refused, and the letters of another job at the same property on its offer.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import JobAccountsAfterCreatePrompt from './JobAccountsAfterCreatePrompt'

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' }, role: 'estimator' }) }))
vi.mock('../../contexts/LedgerDisplayPrefixContext', () => ({
  useLedgerPrefixMap: () => ({ plumbing: { job: 'JP', bid: 'BP' }, electric: { job: 'JE', bid: 'BE' } }),
}))

const stripRow = (jobId: string, status: string | null) => ({
  job_id: jobId,
  supply_house_id: 'ferguson',
  house_name: 'ZZ Ferguson',
  policy: 'expects',
  account_id: status ? 'a1' : null,
  status,
  account_ref: status ? 'ZZ-REF-1' : null,
  opened_via: null,
  opened_at: null,
  requested_at: null,
  requested_from_counter: null,
  account_note: null,
  rep_contact_id: null,
  rep_name: null,
  rep_phone: null,
})

const state = vi.hoisted(() => ({ trade: null as { service_type_id: string | null } | null, tradeReads: [] as string[] }))
vi.mock('../../lib/supabase', () => ({
  supabase: {
    rpc: (name: string, args: { p_job_ids?: string[] }) =>
      Promise.resolve(
        name === 'job_account_job_identity'
          ? { data: [{ id: 'j1', hcp_number: '9302', click_number: null, job_name: 'ZZ Test job', job_address: '1 ZZ Test Rd, Testville', bid_id: null }], error: null }
          : { data: (args.p_job_ids ?? []).map((id) => stripRow(id, id === 'j1' ? null : 'open')), error: null },
      ),
    from: () => {
      const b: Record<string, unknown> = {}
      const chain = () => b
      b.select = (cols: string) => {
        state.tradeReads.push(cols)
        return b
      }
      b.eq = chain
      b.ilike = chain
      b.neq = chain
      // The other jobs at the same property: one, of another trade.
      b.limit = () =>
        Promise.resolve({
          data: [{ id: 'j2', hcp_number: '9100', click_number: null, job_name: 'ZZ Test older job', job_address: '1 ZZ Test Rd, Testville', service_type_id: 'electric' }],
          error: null,
        })
      b.maybeSingle = () => Promise.resolve({ data: state.trade, error: null })
      return b
    },
  },
}))

afterEach(() => {
  state.trade = null
  state.tradeReads = []
})

describe("JobAccountsAfterCreatePrompt, the job's number", () => {
  it("writes the trade's letters when the job's row is read", async () => {
    state.trade = { service_type_id: 'plumbing' }
    renderWithProviders(<JobAccountsAfterCreatePrompt jobId="j1" onClose={vi.fn()} />)
    expect(await screen.findByText('Job accounts for JP9302 · ZZ Test job?')).toBeTruthy()
    expect(state.tradeReads).toContain('service_type_id')
  })

  it('writes the number alone when the read of the row is refused, never a guessed letter', async () => {
    state.trade = null
    renderWithProviders(<JobAccountsAfterCreatePrompt jobId="j1" onClose={vi.fn()} />)
    expect(await screen.findByText('Job accounts for 9302 · ZZ Test job?')).toBeTruthy()
  })

  it("writes another job's own letters on its same-property offer", async () => {
    state.trade = { service_type_id: 'plumbing' }
    renderWithProviders(<JobAccountsAfterCreatePrompt jobId="j1" onClose={vi.fn()} />)
    await screen.findByText('Job accounts for JP9302 · ZZ Test job?')
    expect(document.body.textContent).toContain('JE9100')
  })
})
