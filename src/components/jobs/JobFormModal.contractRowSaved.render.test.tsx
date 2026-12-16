// @vitest-environment jsdom
/**
 * Finding 879 (punch list #486): *Our contract on this job* writes straight to the job, and it told Edit Job nothing.
 * So a save there never reached the opener: the Lien window did not come back after its door, and the Pipeline did not
 * read the job again. This goes through the real Edit Job and its real fact rows. The row itself is a probe that
 * records what it is handed; its own saves are pinned in `JobFormLienContractRow.render.test.tsx`. Made-up job.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen } from '@testing-library/react'

const db = vi.hoisted(() => ({ job: null as unknown }))
const row = vi.hoisted(() => ({ seen: [] as Array<Record<string, unknown>> }))

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/fetchJobWithDetailsById', () => ({ fetchJobWithDetailsById: async () => db.job }))
vi.mock('./JobFormLienContractRow', () => ({
  JobFormLienContractRow: (p: Record<string, unknown>) => (row.seen.push(p), <div data-testid="contract-row-probe" />),
}))

import { makeJob, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import JobFormModal from './JobFormModal'

afterEach(() => {
  cleanup()
  row.seen = []
})

async function openEditJob(job: Record<string, unknown>, onSaved: () => void) {
  db.job = makeJob({ id: 'the-job', hcp_number: '', click_number: '1031', job_name: 'ZZ Test Job', status: 'working', first_work_date: '2026-09-01', ...job })
  renderWithProviders(
    <JobFormModal mode="edit" editJobId="the-job" initialJob={null} billingCustomerHighlightInitial={false} fixturesSectionHighlightInitial={false} jobPicturesLinkHighlightInitial={false} alsoOpenCreateCustomerModal={false} onClose={() => {}} onSaved={onSaved} />,
  )
  await settle()
  await screen.findByDisplayValue('ZZ Test Job')
}

describe('Edit Job — a save on Our contract on this job reaches the opener (finding 879)', () => {
  it('the row is handed a press that calls Edit Job’s onSaved', async () => {
    const onSaved = vi.fn()
    await openEditJob({ gc_customer_id: 'gc-1', gcCustomer: { id: 'gc-1', name: 'ZZ Test GC' } }, onSaved)
    await screen.findByTestId('contract-row-probe')
    const handed = row.seen[row.seen.length - 1]!
    expect(typeof handed.onSaved).toBe('function')
    expect(onSaved).not.toHaveBeenCalled()
    act(() => {
      ;(handed.onSaved as () => void)()
    })
    expect(onSaved).toHaveBeenCalledTimes(1)
  })
})
