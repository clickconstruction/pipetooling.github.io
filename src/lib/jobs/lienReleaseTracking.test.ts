import { describe, expect, it } from 'vitest'
import type { JobWithDetails } from '../../types/jobWithDetails'
import {
  appliedByInvoiceIdFromPayments,
  buildLienUnconditionalQueue,
  computeLienUnconditionalOwed,
  isJobScopedLienRelease,
  isLienWaiverFormType,
  lienQueuePaymentLabel,
  lienReleasesOnJobs,
  owedLienReleasesByJob,
  lienReleaseClearance,
  lienReleaseFieldsFromSnapshot,
  lienReleaseFormLabel,
  lienReleasesOwingUnconditional,
  lienReleaseCheckStillClearing,
  liveLienReleases,
  unconditionalFollowUpForm,
  type JobLienReleaseRow,
  type LienQueuePayment,
} from './lienReleaseTracking'

function release(partial: Partial<JobLienReleaseRow>): JobLienReleaseRow {
  return {
    id: 'r1',
    job_id: 'job-1',
    invoice_ids: [],
    form_type: 'conditional_progress',
    amount: 1000,
    through_date: null,
    signed_date: null,
    fields: {},
    created_by: null,
    created_at: '2026-09-01T12:00:00Z',
    voided_at: null,
    ...partial,
  } as JobLienReleaseRow
}

function jobPayments(payments: { invoice_id: string | null; amount: number }[], paymentsMade = 0) {
  return { payments: payments as JobWithDetails['payments'], payments_made: paymentsMade }
}

describe('form type guards and labels', () => {
  it('recognizes the three form types, labels unknown values verbatim', () => {
    expect(isLienWaiverFormType('conditional_progress')).toBe(true)
    expect(isLienWaiverFormType('something_else')).toBe(false)
    expect(lienReleaseFormLabel('unconditional_final')).toBe('Unconditional · final')
    expect(lienReleaseFormLabel('legacy_kind')).toBe('legacy_kind')
  })
})

describe('lienReleaseFieldsFromSnapshot', () => {
  it('extracts known string fields and ignores junk', () => {
    expect(lienReleaseFieldsFromSnapshot({ checkFrom: 'Kestrin', amount: '2200', bogus: 1, signerName: 42 })).toEqual({
      checkFrom: 'Kestrin',
      amount: '2200',
    })
    expect(lienReleaseFieldsFromSnapshot(null)).toEqual({})
    expect(lienReleaseFieldsFromSnapshot([1, 2])).toEqual({})
  })
})

describe('lienReleaseClearance', () => {
  it('unconditional forms have nothing to wait on', () => {
    expect(lienReleaseClearance(release({ form_type: 'unconditional_final' }), jobPayments([]))).toBe('not_applicable')
  })
  it('waits until payments applied to the covered lines reach the amount', () => {
    const r = release({ invoice_ids: ['inv-a'], amount: 1000 })
    expect(lienReleaseClearance(r, jobPayments([{ invoice_id: 'inv-a', amount: 400 }]))).toBe('waiting')
    expect(
      lienReleaseClearance(
        r,
        jobPayments([
          { invoice_id: 'inv-a', amount: 400 },
          { invoice_id: 'inv-a', amount: 600 },
        ]),
      ),
    ).toBe('cleared')
  })
  it('payments on other lines do not count', () => {
    const r = release({ invoice_ids: ['inv-a'], amount: 1000 })
    expect(lienReleaseClearance(r, jobPayments([{ invoice_id: 'inv-b', amount: 5000 }]))).toBe('waiting')
  })
  it('no line snapshot falls back to job payments_made', () => {
    const r = release({ invoice_ids: [], amount: 1000 })
    expect(lienReleaseClearance(r, jobPayments([], 999))).toBe('waiting')
    expect(lienReleaseClearance(r, jobPayments([], 1000))).toBe('cleared')
  })
})

describe('liveLienReleases', () => {
  it('drops voided rows and sorts newest first', () => {
    const rows = [
      release({ id: 'old', created_at: '2026-08-01T00:00:00Z' }),
      release({ id: 'voided', voided_at: '2026-08-02T00:00:00Z' }),
      release({ id: 'new', created_at: '2026-09-01T00:00:00Z' }),
    ]
    expect(liveLienReleases(rows).map((r) => r.id)).toEqual(['new', 'old'])
  })
})

describe('lienReleasesOwingUnconditional', () => {
  const cleared = release({ id: 'c1', invoice_ids: ['inv-a'], amount: 1000, created_at: '2026-08-10T00:00:00Z' })
  const paid = jobPayments([{ invoice_id: 'inv-a', amount: 1000 }])

  it('flags a cleared conditional with no unconditional follow-up', () => {
    expect(lienReleasesOwingUnconditional([cleared], paid).map((r) => r.id)).toEqual(['c1'])
  })
  it('does not flag while the payment is still outstanding', () => {
    expect(lienReleasesOwingUnconditional([cleared], jobPayments([]))).toEqual([])
  })
  it('a later unconditional on the same line settles the debt', () => {
    const uncond = release({
      id: 'u1',
      form_type: 'unconditional_progress',
      invoice_ids: ['inv-a'],
      created_at: '2026-08-20T00:00:00Z',
    })
    expect(lienReleasesOwingUnconditional([cleared, uncond], paid)).toEqual([])
  })
  it('an unconditional on a different line does not settle it', () => {
    const otherLine = release({
      id: 'u2',
      form_type: 'unconditional_progress',
      invoice_ids: ['inv-z'],
      created_at: '2026-08-20T00:00:00Z',
    })
    expect(lienReleasesOwingUnconditional([cleared, otherLine], paid).map((r) => r.id)).toEqual(['c1'])
  })
  it('rolls up owed releases across jobs from a payments map', () => {
    const rows = [
      release({ id: 'a', job_id: 'j1', invoice_ids: ['inv-1'], amount: 500 }),
      release({ id: 'b', job_id: 'j2', invoice_ids: ['inv-2'], amount: 700 }),
      release({ id: 'c', job_id: 'j3', invoice_ids: [], amount: 900 }), // no snapshot → skipped
      release({ id: 'd', job_id: 'j1', form_type: 'unconditional_final', invoice_ids: ['inv-1'], created_at: '2026-09-02T00:00:00Z' }),
    ]
    const applied = new Map([
      ['inv-1', 500],
      ['inv-2', 700],
    ])
    // j1's cleared conditional is settled by the later final; j2 is owed.
    const owed = computeLienUnconditionalOwed(rows, applied)
    expect(owed.count).toBe(1)
    expect(owed.total).toBe(700)
    expect(owed.jobIds).toEqual(['j2'])
  })

  it('an uncleared conditional never rolls up as owed', () => {
    const rows = [release({ id: 'a', job_id: 'j1', invoice_ids: ['inv-1'], amount: 500 })]
    expect(computeLienUnconditionalOwed(rows, new Map([['inv-1', 100]])).count).toBe(0)
  })

  it('a voided unconditional does not settle it', () => {
    const voided = release({
      id: 'u3',
      form_type: 'unconditional_progress',
      invoice_ids: ['inv-a'],
      created_at: '2026-08-20T00:00:00Z',
      voided_at: '2026-08-21T00:00:00Z',
    })
    expect(lienReleasesOwingUnconditional([cleared, voided], paid).map((r) => r.id)).toEqual(['c1'])
  })
})

describe('buildLienUnconditionalQueue (the Dashboard queue)', () => {
  const jobs = new Map([
    ['job-1', { id: 'job-1', hcp_number: '1042', click_number: 'C77', job_name: 'Mission Flats — Bldg C', customer_name: 'Harvey Builders', job_address: '4410 Mission Flats Dr' }],
    ['job-2', { id: 'job-2', hcp_number: '', click_number: 'C88', job_name: 'Lakeline Medical', customer_name: null, job_address: '' }],
  ])
  const payment = (p: Partial<LienQueuePayment> & { invoice_id: string; amount: number }): LienQueuePayment => ({
    id: `p-${p.invoice_id}`,
    paid_on: null,
    payment_type: null,
    reference_number: null,
    created_at: '2026-09-01T12:00:00Z',
    ...p,
  })

  it('one row per owed release with job identity and the clearing payment, oldest cleared first', () => {
    const releases = [
      release({ id: 'r1', job_id: 'job-1', invoice_ids: ['inv-1'], amount: 408, created_at: '2026-08-22T12:00:00Z' }),
      release({ id: 'r2', job_id: 'job-2', invoice_ids: ['inv-2'], amount: 3200, created_at: '2026-08-14T12:00:00Z' }),
    ]
    const payments = [
      payment({ invoice_id: 'inv-1', amount: 408, paid_on: '2026-09-01', payment_type: 'check', reference_number: '4471' }),
      payment({ invoice_id: 'inv-2', amount: 3200, paid_on: '2026-08-29', payment_type: 'ach' }),
    ]
    const rows = buildLienUnconditionalQueue(releases, payments, jobs)
    expect(rows.map((r) => r.releaseId)).toEqual(['r2', 'r1'])
    const r1 = rows[1]!
    expect(r1.jobNumber).toBe('1042')
    expect(r1.jobName).toBe('Mission Flats — Bldg C')
    expect(r1.customerName).toBe('Harvey Builders')
    expect(r1.issuedOn).toBe('2026-08-22')
    expect(r1.clearedOn).toBe('2026-09-01')
    expect(r1.clearedBy).toBe('Check #4471')
    expect(r1.appliedTotal).toBe(408)
    expect(r1.invoiceIds).toEqual(['inv-1'])
    const r2 = rows[0]!
    expect(r2.jobNumber).toBe('C88')
    expect(r2.customerName).toBe('')
    expect(r2.clearedBy).toBe('Ach')
  })

  it('agrees with computeLienUnconditionalOwed: same releases, same total', () => {
    const releases = [
      release({ id: 'r1', job_id: 'job-1', invoice_ids: ['inv-1'], amount: 500 }),
      release({ id: 'r2', job_id: 'job-1', invoice_ids: ['inv-9'], amount: 700 }), // not cleared
      release({ id: 'r3', job_id: 'job-2', invoice_ids: [], amount: 900 }), // no snapshot — skipped
    ]
    const payments = [payment({ invoice_id: 'inv-1', amount: 500 })]
    const rows = buildLienUnconditionalQueue(releases, payments, jobs)
    const owed = computeLienUnconditionalOwed(releases, appliedByInvoiceIdFromPayments(payments))
    expect(rows.map((r) => r.releaseId)).toEqual(['r1'])
    expect(rows.length).toBe(owed.count)
    expect(rows.reduce((s, r) => s + r.amount, 0)).toBe(owed.total)
  })

  it('drops a release once an unconditional follow-up covers its lines', () => {
    const releases = [
      release({ id: 'r1', job_id: 'job-1', invoice_ids: ['inv-1'], amount: 500, created_at: '2026-08-01T00:00:00Z' }),
      release({ id: 'u1', job_id: 'job-1', form_type: 'unconditional_progress', invoice_ids: ['inv-1'], amount: 500, created_at: '2026-08-05T00:00:00Z' }),
    ]
    expect(buildLienUnconditionalQueue(releases, [payment({ invoice_id: 'inv-1', amount: 500 })], jobs)).toEqual([])
  })

  it('falls back to the payment created date and a plain label when the row is bare; unknown jobs get empty identity', () => {
    const releases = [release({ id: 'r1', job_id: 'job-x', invoice_ids: ['inv-1'], amount: 100 })]
    const rows = buildLienUnconditionalQueue(releases, [payment({ invoice_id: 'inv-1', amount: 100, created_at: '2026-09-03T17:00:00Z' })], jobs)
    expect(rows[0]?.clearedOn).toBe('2026-09-03')
    expect(rows[0]?.clearedBy).toBe('Payment')
    expect(rows[0]?.jobNumber).toBe('')
    expect(rows[0]?.jobName).toBe('')
  })

  it('an evening issue and an evening payment with no paid day read their own Central day', () => {
    // Issued 7:30 pm CDT on Oct 2; the payment, with no paid_on, recorded 6:30 pm CST on Dec 1.
    const releases = [release({ id: 'r1', job_id: 'job-1', invoice_ids: ['inv-1'], amount: 100, created_at: '2026-10-03T00:30:00+00:00' })]
    const rows = buildLienUnconditionalQueue(releases, [payment({ invoice_id: 'inv-1', amount: 100, created_at: '2026-12-02T00:30:00Z' })], jobs)
    expect(rows[0]?.issuedOn).toBe('2026-10-02')
    expect(rows[0]?.clearedOn).toBe('2026-12-01')
    // A paid_on is a date and wins as stored.
    expect(buildLienUnconditionalQueue(releases, [payment({ invoice_id: 'inv-1', amount: 100, paid_on: '2026-12-05', created_at: '2026-12-02T00:30:00Z' })], jobs)[0]?.clearedOn).toBe('2026-12-05')
  })

  it('lienQueuePaymentLabel: type + reference, either alone, or "Payment"', () => {
    expect(lienQueuePaymentLabel({ payment_type: 'check', reference_number: '12' })).toBe('Check #12')
    // A payment applied from a bank row: the bank's kind reads Check, and its id for the transaction is never drawn.
    expect(lienQueuePaymentLabel({ payment_type: 'checkDeposit', reference_number: '0a1b2c3d-1111-11f1-8aaa-0123456789ab' })).toBe('Check')
    expect(lienQueuePaymentLabel({ payment_type: 'checkDeposit', reference_number: '4471' })).toBe('Check #4471')
    expect(lienQueuePaymentLabel({ payment_type: null, reference_number: '0a1b2c3d-1111-11f1-8aaa-0123456789ab' })).toBe('Payment')
    expect(lienQueuePaymentLabel({ payment_type: 'wire', reference_number: null })).toBe('Wire')
    expect(lienQueuePaymentLabel({ payment_type: null, reference_number: '9' })).toBe('#9')
    expect(lienQueuePaymentLabel({ payment_type: '  ', reference_number: '' })).toBe('Payment')
  })
})

describe('the unconditional is not offered early or in the wrong form (v2.4564)', () => {
  const cond = release({ id: 'c1', invoice_ids: ['inv-a'], amount: 1000, created_at: '2026-09-01T00:00:00Z' })
  const check = { id: 'p1', invoice_id: 'inv-a', amount: 1000, paid_on: '2026-10-01', payment_type: 'check', reference_number: '4471', created_at: '2026-10-01T15:00:00Z' } as LienQueuePayment
  const ach = { ...check, payment_type: 'ach' } as LienQueuePayment
  const job = (p: LienQueuePayment) => ({ payments: [p] as unknown as JobWithDetails['payments'], payments_made: 0 })

  it('a check on the bill waits its seven days; a bank transfer does not', () => {
    expect(lienReleaseClearance(cond, job(check), '2026-10-05')).toBe('waiting')
    expect(lienReleaseClearance(cond, job(check), '2026-10-08')).toBe('cleared')
    expect(lienReleaseClearance(cond, job(ach), '2026-10-05')).toBe('cleared')
    // Without a day the old answer stands: applied payments reach the amount.
    expect(lienReleaseClearance(cond, job(check))).toBe('cleared')
    expect(lienReleaseCheckStillClearing(cond, [check], '2026-10-05')).toBe(true)
    expect(lienReleaseCheckStillClearing(cond, [check], '2026-10-08')).toBe(false)
  })

  it('the Dashboard count and queue wait with it', () => {
    const applied = appliedByInvoiceIdFromPayments([check])
    expect(computeLienUnconditionalOwed([cond], applied, { payments: [check], todayYmd: '2026-10-05' }).count).toBe(0)
    expect(computeLienUnconditionalOwed([cond], applied, { payments: [check], todayYmd: '2026-10-08' }).count).toBe(1)
    expect(buildLienUnconditionalQueue([cond], [check], new Map(), '2026-10-05')).toEqual([])
    expect(buildLienUnconditionalQueue([cond], [check], new Map(), '2026-10-08').map((r) => r.releaseId)).toEqual(['c1'])
  })

  it('an unconditional still in draft does not settle the debt; an issued or signed one does', () => {
    const paid = jobPayments([{ invoice_id: 'inv-a', amount: 1000 }])
    const uncond = (status: string | null) => release({ id: 'u1', form_type: 'unconditional_progress', invoice_ids: ['inv-a'], created_at: '2026-09-20T00:00:00Z', status } as Partial<JobLienReleaseRow>)
    expect(lienReleasesOwingUnconditional([cond, uncond('draft')], paid).map((r) => r.id)).toEqual(['c1'])
    expect(lienReleasesOwingUnconditional([cond, uncond('issued')], paid)).toEqual([])
    expect(lienReleasesOwingUnconditional([cond, uncond('signed')], paid)).toEqual([])
    expect(lienReleasesOwingUnconditional([cond, uncond(null)], paid)).toEqual([])
  })

  it('a conditional still in draft owes nothing', () => {
    const paid = jobPayments([{ invoice_id: 'inv-a', amount: 1000 }])
    expect(lienReleasesOwingUnconditional([release({ ...cond, status: 'draft' } as Partial<JobLienReleaseRow>)], paid)).toEqual([])
  })

  it('a conditional final is owed an unconditional final', () => {
    expect(unconditionalFollowUpForm('conditional_final')).toBe('unconditional_final')
    expect(unconditionalFollowUpForm('conditional_progress')).toBe('unconditional_progress')
  })
})

describe('a waiver kept on a bid (v2.5958) stays off the job views (v2.6002)', () => {
  const onJob = release({ id: 'j1', job_id: 'job-1', invoice_ids: ['inv-1'], amount: 500 })
  const onBid = release({ id: 'b1', job_id: null, bid_id: 'bid-1', invoice_ids: ['inv-b'], amount: 1000 })

  it('isJobScopedLienRelease / lienReleasesOnJobs: a job row passes, a bid row is left out, order kept', () => {
    expect(isJobScopedLienRelease(onJob)).toBe(true)
    expect(isJobScopedLienRelease(onBid)).toBe(false)
    expect(isJobScopedLienRelease(release({ job_id: '' }))).toBe(false)
    expect(lienReleasesOnJobs([onBid, onJob, onBid]).map((r) => r.id)).toEqual(['j1'])
    const kept: string = lienReleasesOnJobs([onJob])[0]!.job_id // narrowed: no null to cast away
    expect(kept).toBe('job-1')
  })

  it('owes no follow-up on a bid even when its lines look paid; the job beside it still counts', () => {
    const payments = [
      { id: 'p1', invoice_id: 'inv-1', amount: 500, paid_on: '2026-09-02', payment_type: 'ach', reference_number: null, created_at: '2026-09-02T12:00:00Z' },
      { id: 'pb', invoice_id: 'inv-b', amount: 1000, paid_on: '2026-09-02', payment_type: 'ach', reference_number: null, created_at: '2026-09-02T12:00:00Z' },
    ] as LienQueuePayment[]
    const applied = appliedByInvoiceIdFromPayments(payments)
    expect([...owedLienReleasesByJob([onBid, onJob], applied).keys()]).toEqual(['job-1'])
    expect(computeLienUnconditionalOwed([onBid, onJob], applied)).toEqual({ count: 1, total: 500, jobIds: ['job-1'] })
    expect(buildLienUnconditionalQueue([onBid, onJob], payments, new Map()).map((r) => r.releaseId)).toEqual(['j1'])
    expect(computeLienUnconditionalOwed([onBid], applied)).toEqual({ count: 0, total: 0, jobIds: [] })
  })
})
