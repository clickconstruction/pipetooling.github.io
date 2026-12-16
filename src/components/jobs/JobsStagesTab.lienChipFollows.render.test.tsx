// @vitest-environment jsdom
/**
 * Finding 878 (punch list #486): the Pipeline's rows draw their lien chips from a light copy of the Lien desk's lists.
 * Edit Job opened from most places reloaded the jobs and never asked for that copy again, so a row kept the old last
 * day until the page loaded again. These cases pin the mend through the real board: a reload of the jobs that moved a
 * fact the desk's lists are built on reads the copy again, and a reload that moved none does not. Made-up jobs.
 */
import { createRef } from 'react'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../contexts/JobsListCacheContext', async () => {
  const actual = await vi.importActual<typeof import('../../contexts/JobsListCacheContext')>('../../contexts/JobsListCacheContext')
  return {
    ...actual,
    useJobsListCache: () => ({ mergedScopes: new Set(['waiting', 'working', 'ready_to_bill', 'billed_all', 'paid']), scopeLoading: new Set(), fetchScopeIfNeeded: async () => {}, headerStats: null }),
  }
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
const desk = vi.hoisted(() => ({ refetch: vi.fn() }))
vi.mock('../../hooks/useLienDeskData', async () => {
  const actual = await vi.importActual<typeof import('../../hooks/useLienDeskData')>('../../hooks/useLienDeskData')
  return { ...actual, useLienDeskData: () => ({ data: null, loading: false, refetch: desk.refetch }) }
})

import JobsStagesTab, { type JobsStagesTabHandle, type JobsStagesTabProps } from './JobsStagesTab'
import { makeJob, makeUseAuthValue, renderWithProviders, settle } from '../../test/renderSmokeMocks'

const authValue = makeUseAuthValue()

function makeProps(overrides: Partial<JobsStagesTabProps> = {}): JobsStagesTabProps {
  return {
    active: true,
    error: null,
    setError: vi.fn(),
    jobs: [],
    jobsListLoading: false,
    jobsListRefreshing: false,
    jobsListError: null,
    paidJobsLoading: false,
    jobsListDataKey: 'k1',
    paidJobsMergedForKey: null,
    loadJobs: vi.fn(async () => []),
    runFetchJobs: vi.fn(async () => []),
    fetchPaidJobsIfNeeded: vi.fn(async () => {}),
    customerFilterForFetch: null,
    scheduleLoadJobsAfterMutation: vi.fn(),
    authUser: authValue.user as JobsStagesTabProps['authUser'],
    authRole: 'dev',
    authProfileName: 'Smoke Dev',
    myRole: 'dev',
    users: [],
    customers: [],
    showToast: vi.fn(),
    shortNewJobButtonLabel: false,
    openNew: vi.fn(),
    openEdit: vi.fn(),
    openEditJobAndCreateCustomerFlow: vi.fn(),
    tryOpenEditJob: vi.fn(),
    openStagesDetailJobModal: vi.fn(),
    refreshCustomersAfterJobFormSave: vi.fn(),
    billCustomer: { openBillCustomer: vi.fn() } as unknown as JobsStagesTabProps['billCustomer'],
    stagesStatusUpdatingId: null,
    stagesInvoiceUpdatingId: null,
    updateJobStatus: vi.fn(async () => {}),
    moveJobToReadyToBillWithStripePrep: vi.fn(async () => {}),
    revertBilledInvoiceToReadyToBill: vi.fn(async () => {}),
    deleteInvoice: vi.fn(async () => {}),
    invoiceEstimatedBillDateSavingId: null,
    setInvoiceEstimatedBillDate: vi.fn(async () => {}),
    bumpInvoiceEstimatedBillDate: vi.fn(async () => {}),
    pctCompleteSavingId: null,
    updateJobPctComplete: vi.fn(async () => {}),
    commitStagesPctWithNote: vi.fn(async () => {}),
    expandedJobThreadId: null,
    setExpandedJobThreadId: vi.fn(),
    jobThreadActivityByJobId: {},
    jobThreadNotesLoadingId: null,
    jobThreadSubmittingId: null,
    jobThreadDraft: '',
    setJobThreadDraft: vi.fn(),
    submitJobThreadNote: vi.fn(async () => {}),
    jobThreadStatsByJobId: {},
    refreshJobThreadStatsForJobIds: vi.fn(async () => {}),
    ...overrides,
  } as JobsStagesTabProps
}

const jobs = (over: Record<string, unknown> = {}) => [
  makeJob({ id: 'lf-1', job_name: 'Retainage Duplex', status: 'working', revenue: 9000, gc_customer_id: 'gc-1', lien_contract_ended_on: '2026-11-20', lien_contract_ended_how: 'complete', lien_retainage_held: 1250, ...over }),
  makeJob({ id: 'lf-2', job_name: 'Plain Villa', status: 'waiting', revenue: 4000 }),
]
const tab = (list: ReturnType<typeof jobs>) => <JobsStagesTab ref={createRef<JobsStagesTabHandle>()} {...makeProps({ jobs: list })} />

describe('JobsStagesTab — the rows’ lien chips follow a saved job (finding 878)', () => {
  beforeEach(() => {
    localStorage.setItem('pipetooling_stages_sections_v2', JSON.stringify({ waiting: true, working: true, readyToBill: false, billed: false, collections: false, paid: false }))
    desk.refetch.mockClear()
  })
  afterEach(() => {
    cleanup()
    window.history.replaceState(null, '', '/')
  })

  it('a reload that changed the day our contract ended reads the Lien desk’s copy again', async () => {
    const view = renderWithProviders(tab(jobs()))
    await settle()
    expect(desk.refetch).not.toHaveBeenCalled()
    view.rerender(tab(jobs({ lien_contract_ended_on: '2026-11-25' })))
    await settle()
    expect(desk.refetch).toHaveBeenCalledTimes(1)
  })

  it('so does a reload that changed the retainage held or took the GC off', async () => {
    const view = renderWithProviders(tab(jobs()))
    await settle()
    view.rerender(tab(jobs({ lien_retainage_held: 0 })))
    await settle()
    expect(desk.refetch).toHaveBeenCalledTimes(1)
    view.rerender(tab(jobs({ lien_retainage_held: 0, gc_customer_id: null })))
    await settle()
    expect(desk.refetch).toHaveBeenCalledTimes(2)
  })

  it('a reload that moved none of those facts reads nothing again', async () => {
    const view = renderWithProviders(tab(jobs()))
    await settle()
    view.rerender(tab(jobs({ job_name: 'Retainage Duplex, renamed', revenue: 9500 })))
    await settle()
    view.rerender(tab([...jobs(), makeJob({ id: 'lf-3', job_name: 'New Row', status: 'working', lien_contract_ended_on: '2026-10-01' })]))
    await settle()
    expect(desk.refetch).not.toHaveBeenCalled()
  })
})
