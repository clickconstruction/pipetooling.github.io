import { describe, expect, it } from 'vitest'
import { makeJob, makeInvoice } from '../../test/renderSmokeMocks'
import { activeProcess, canChooseResolution, resolutionBills, type ResolutionPreview } from './collectionsResolution'
import { billedStageRowRemainingAmount, buildJobsStagesBoardLists } from '../jobsStagesBoard'
import { computeStagesHeaderStats } from './stagesHeaderStats'
import { jobOpenBalance } from '../legal/legalPacket'
import { claimAccounts } from '../legal/claimJobs'

const invoices = ['billed', 'billed', 'ready_to_bill', 'paid'].map((status, i) =>
  makeInvoice({ id: 'b' + i, job_id: 'j', status, amount: 500, sequence_order: i + 1 }),
)
const payments = [{ invoice_id: 'b0', job_id: 'j', amount: 150.25 }]
const base: ResolutionPreview = {
  id: 'j',
  name: 'Sample',
  number: '1',
  status: 'working',
  process: null,
  revenue: 2000,
  payments_made: 650.25,
  address: null,
  last_work: null,
  payer: 'c:1',
  lien_blocked: false,
  note: null,
  reason: null,
  invoices,
  payments,
}

describe('Edit Job to Collections', () => {
  it.each(['waiting', 'working', 'ready_to_bill', 'billed'] as const)(
    'keeps actual bills, drafts, and payment history separate from %s',
    (status) => {
      const job = makeJob({ ...base, status, collections_at: '2026-10-15', collections_process: 'dispute' })
      const board = buildJobsStagesBoardLists([job], '')
      expect(board.collectionsJobs).toEqual([job])
      expect([...board.working, ...board.waiting, ...board.paid, ...board.billedActiveRows]).toEqual([])
      expect(board.collectionsRows.map(billedStageRowRemainingAmount)).toEqual([349.75, 500])
      expect(board.readyToBillRows.map((r) => (r.kind === 'job' ? null : r.inv.id))).toEqual(['b2'])
      const review = resolutionBills({ ...base, status })
      expect(review).toMatchObject({ total: 849.75, paid: 1, routine: status === 'billed' })
      expect(review.open.map((r) => r.invoiceId)).toEqual(['b0', 'b1'])
      expect(review.drafts.map((i) => i.id)).toEqual(['b2'])
      expect(claimAccounts(board.collectionsJobs, [], [], []).active).toEqual([job])
      expect(claimAccounts([{ ...job, collections_process: 'lien' }], [], [], []).active).toEqual([])
      expect(job.invoices?.map((i) => i.status)).toEqual(['billed', 'billed', 'ready_to_bill', 'paid'])
      const restored = buildJobsStagesBoardLists([{ ...job, collections_at: null, collections_process: null }], '')
      expect(restored.collectionsRows).toEqual([])
      expect(restored.readyToBillRows.some((r) => r.kind !== 'job' && r.inv.id === 'b2')).toBe(true)
      expect(restored.billedActiveRows.map(billedStageRowRemainingAmount)).toEqual([349.75, 500])
    },
  )
  it.each(['waiting', 'working', 'ready_to_bill', 'paid'] as const)(
    'does not create receivables on %s without bills',
    (status) => {
      const j = makeJob({ status, revenue: 8300, collections_at: '2026-10-15', collections_process: 'lien' })
      const board = buildJobsStagesBoardLists([j], '')
      expect(board.collectionsRows.map(billedStageRowRemainingAmount)).toEqual([0])
      expect(board.paid).toEqual([])
      expect(jobOpenBalance({ ...j, collections_process: 'dispute' })).toBe(0)
      expect(resolutionBills({ ...base, status, invoices: [] })).toMatchObject({ total: 0, routine: false })
    },
  )
  it('counts only a genuine billed balance for routine follow-up', () => {
    expect(resolutionBills({ ...base, status: 'billed', invoices: [] })).toMatchObject({ total: 1349.75, routine: true })
    expect(resolutionBills({ ...base, status: 'billed', invoices: [], payments_made: 2000 })).toMatchObject({
      total: 0,
      routine: false,
    })
    expect(resolutionBills({ ...base, status: 'paid' }).open).toEqual([])
  })
  it('keeps a review searchable with zero due when all progress bills are covered', () => {
    for (const bills of [invoices.slice(3), invoices.slice(0, 1)]) {
      const j = makeJob({
        ...base,
        status: 'billed',
        invoices: bills,
        payments: [{ ...payments[0], amount: 500 }],
        collections_at: '2026-10-15',
        collections_process: 'dispute',
      })
      expect(buildJobsStagesBoardLists([j], '').collectionsRows.map(billedStageRowRemainingAmount)).toEqual([0])
      expect(jobOpenBalance(j)).toBe(0)
      expect(computeStagesHeaderStats([j]).collections).toEqual({ count: 1, total: 0 })
    }
  })
  it('keeps dormant flags dormant and honors read-only access', () => {
    expect(activeProcess({ status: 'working', collections_at: '2026-10-15' })).toBeNull()
    expect(activeProcess({ status: 'billed', collections_at: '2026-10-15' })).toBe('queue')
    expect(canChooseResolution('dev', true)).toBe(false)
    expect(canChooseResolution(null)).toBe(false)
  })
})
