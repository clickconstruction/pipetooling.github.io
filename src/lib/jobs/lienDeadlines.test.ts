import { describe, expect, it } from 'vitest'
import {
  suitDeadlineFor,
  assessLienWatch,
  computeJobLienClock,
  filingDeadlineForMonth,
  isRecordedRelease,
  noticeDeadlineForMonth,
  serveDueForFiling,
  statutoryFifteenth,
  type JobLienFilingRow,
  type LienWatchJob,
} from './lienDeadlines'

function filing(partial: Partial<JobLienFilingRow>): JobLienFilingRow {
  return {
    id: 'f1',
    job_id: 'j1',
    kind: 'notice_53_056',
    invoice_ids: [],
    amount: 1000,
    months_covered: [],
    fields: {},
    sends: [],
    filed_at: null,
    county: '',
    recording_number: '',
    serve_due: null,
    served_at: null,
    created_by: null,
    created_at: '2026-09-02T12:00:00Z',
    voided_at: null,
    ...partial,
  } as JobLienFilingRow
}

function job(partial: Partial<LienWatchJob>): LienWatchJob {
  return { id: 'j1', isSub: true, lastWorkYmd: '2026-07-20', openBalance: 2711.5, propertyKind: 'non_residential', ...partial }
}

describe('statutory dates', () => {
  it('notice: 15th of 2nd (res) / 3rd (non-res) month after, weekend-rolled', () => {
    expect(noticeDeadlineForMonth('2026-07-20', 'non_residential')).toBe('2026-10-15')
    expect(noticeDeadlineForMonth('2026-07-20', 'residential')).toBe('2026-09-15')
    // Aug res notice: 2026-10-15 is a Thursday.
    expect(noticeDeadlineForMonth('2026-08-01', 'residential')).toBe('2026-10-15')
    // 2026-08-15 is a Saturday: June res notice rolls to Monday Aug 17.
    expect(noticeDeadlineForMonth('2026-06-10', 'residential')).toBe('2026-08-17')
  })
  it('filing: 15th of 3rd/4th month; serve: 5th calendar day, weekend-rolled', () => {
    expect(filingDeadlineForMonth('2026-07-20', 'non_residential')).toBe('2026-11-16') // Nov 15 is a Sunday
    expect(filingDeadlineForMonth('2026-07-20', 'residential')).toBe('2026-10-15')
    expect(serveDueForFiling('2026-09-04')).toBe('2026-09-09') // Fri +5 = Wed
    expect(serveDueForFiling('2026-09-07')).toBe('2026-09-14') // Mon +5 = Sat → Mon
    expect(serveDueForFiling('')).toBe('')
  })
  it('statutoryFifteenth tolerates YYYY-MM input and rejects junk', () => {
    expect(statutoryFifteenth('2026-07', 3)).toBe('2026-10-15')
    expect(statutoryFifteenth('July', 3)).toBe('')
  })
})

describe('computeJobLienClock', () => {
  it('subs get both deadlines; originals skip the notice', () => {
    const sub = computeJobLienClock({ lastWorkYmd: '2026-07-20', propertyKind: 'non_residential', isSub: true })
    expect(sub).toEqual({ workMonth: '2026-07', noticeDeadline: '2026-10-15', filingDeadline: '2026-11-16' })
    const orig = computeJobLienClock({ lastWorkYmd: '2026-07-20', propertyKind: 'non_residential', isSub: false })
    expect(orig.noticeDeadline).toBe('')
    expect(orig.filingDeadline).toBe('2026-11-16')
  })
  it('no work date → empty clock', () => {
    expect(computeJobLienClock({ lastWorkYmd: null, propertyKind: '', isSub: true }).workMonth).toBe('')
  })
})

describe('assessLienWatch', () => {
  it('notice watch: sub job, open ≥ $500, window inside 14 days, no covering notice', () => {
    const r = assessLienWatch([job({})], [], '2026-10-05')
    expect(r.noticeDue).toEqual([{ jobId: 'j1', deadline: '2026-10-15', openBalance: 2711.5 }])
    // Too far out (window opens 14 days before Oct 15).
    expect(assessLienWatch([job({})], [], '2026-09-10').noticeDue).toEqual([])
    // Missed window → dropped (can't fix).
    expect(assessLienWatch([job({})], [], '2026-10-16').noticeDue).toEqual([])
    // Covered by a recorded notice for the month → quiet.
    const covered = filing({ months_covered: ['2026-07'] })
    expect(assessLienWatch([job({})], [covered], '2026-10-05').noticeDue).toEqual([])
    // Below the money floor → quiet.
    expect(assessLienWatch([job({ openBalance: 300 })], [], '2026-10-05').noticeDue).toEqual([])
  })
  it('filing watch needs the notice satisfied (or original contractor) and no affidavit yet', () => {
    const covered = filing({ months_covered: ['2026-07'] })
    const r = assessLienWatch([job({})], [covered], '2026-11-01')
    expect(r.filingDue).toEqual([{ jobId: 'j1', deadline: '2026-11-16', openBalance: 2711.5 }])
    // Sub with no notice → no filing nag (the gate blocks the affidavit anyway).
    expect(assessLienWatch([job({})], [], '2026-11-01').filingDue).toEqual([])
    // Original contractor needs no notice.
    expect(assessLienWatch([job({ isSub: false })], [], '2026-11-01').filingDue.length).toBe(1)
    // Affidavit already recorded → quiet.
    const affidavit = filing({ id: 'f2', kind: 'affidavit' })
    expect(assessLienWatch([job({})], [covered, affidavit], '2026-11-01').filingDue).toEqual([])
  })
  it('serve watch: filed, unserved, due within 3 days or overdue — and it never drops until served', () => {
    const filed = filing({ id: 'f3', kind: 'affidavit', filed_at: '2026-09-04', serve_due: '2026-09-09' })
    expect(assessLienWatch([], [filed], '2026-09-07').serveDue.length).toBe(1)
    expect(assessLienWatch([], [filed], '2026-09-20').serveDue.length).toBe(1)
    expect(assessLienWatch([], [filed], '2026-09-01').serveDue).toEqual([])
    const served = filing({ id: 'f4', kind: 'affidavit', filed_at: '2026-09-04', serve_due: '2026-09-09', served_at: '2026-09-08' })
    expect(assessLienWatch([], [served], '2026-09-20').serveDue).toEqual([])
  })
})

describe('assessLienWatch — the suit watch (v2.3781)', () => {
  const TODAY = '2027-05-01'
  const filed = filing({ id: 'aff', job_id: 'j1', kind: 'affidavit', filed_at: '2026-11-20', served_at: '2026-11-23', serve_due: '2026-11-25', months_covered: ['2026-07'] })
  it('a filed, unreleased, unpaid lien inside 90 days of the year’s end is watched, with the days left', () => {
    // last work Jul 2026, commercial → filing deadline 2026-11-16 → suit 2027-11-16; 199 days out on May 1 → not yet
    expect(assessLienWatch([job({})], [filed], TODAY).suitDue).toEqual([])
    const r = assessLienWatch([job({})], [filed], '2027-09-01').suitDue
    expect(r).toEqual([{ jobId: 'j1', filingId: 'aff', suitDate: '2027-11-16', daysLeft: 76, openBalance: 2711.5 }])
  })
  it('stays once the year has run out, and goes when the release of record is filed or the balance is under the floor', () => {
    expect(assessLienWatch([job({})], [filed], '2027-12-01').suitDue[0]).toEqual(expect.objectContaining({ suitDate: '2027-11-16', daysLeft: -15 }))
    expect(assessLienWatch([job({})], [filed, filing({ id: 'rel', job_id: 'j1', kind: 'release_of_record', filed_at: '2027-10-01' })], '2027-09-01').suitDue).toEqual([])
    expect(assessLienWatch([job({ openBalance: 200 })], [filed], '2027-09-01').suitDue).toEqual([])
    expect(assessLienWatch([job({})], [filing({ id: 'draft', job_id: 'j1', kind: 'affidavit', filed_at: null })], '2027-09-01').suitDue).toEqual([])
  })
  it('a release saved with no county day leaves the suit day running (v2.9213, finding 831)', () => {
    const saved = filing({ id: 'rel', job_id: 'j1', kind: 'release_of_record', filed_at: null })
    expect(assessLienWatch([job({})], [filed, saved], '2027-09-01').suitDue).toEqual([{ jobId: 'j1', filingId: 'aff', suitDate: '2027-11-16', daysLeft: 76, openBalance: 2711.5 }])
    expect(isRecordedRelease(saved)).toBe(false)
    expect(isRecordedRelease({ kind: 'release_of_record', filed_at: '2027-10-01' })).toBe(true)
    expect(isRecordedRelease({ kind: 'affidavit', filed_at: '2026-11-20' })).toBe(false)
  })
  it('suitDeadlineFor: one year after the filing deadline, weekend-rolled', () => {
    expect(suitDeadlineFor('2026-11-16')).toBe('2027-11-16')
    expect(suitDeadlineFor('2026-01-16')).toBe('2027-01-18')
    expect(suitDeadlineFor('')).toBe('')
  })
})

describe('trackingOwed (v2.4119): recorded notices whose certified send has no number', () => {
  it('names the filing and the recipients still owed; email and hand sends never count', () => {
    const f1 = filing({ id: 'f1', job_id: 'j1', kind: 'notice_53_056', sends: [{ recipient: 'owner', method: 'certified_mail', tracking: '', sent_on: '2026-09-29' }, { recipient: 'original_contractor', method: 'certified_mail', tracking: '9407 1118 9876 5432 1098', sent_on: '2026-09-29' }] as never })
    const f2 = filing({ id: 'f2', job_id: 'j2', kind: 'notice_53_056', sends: [{ recipient: 'owner', method: 'email', tracking: 'resend:x' }, { recipient: 'original_contractor', method: 'hand', tracking: '' }] as never })
    const f3 = filing({ id: 'f3', job_id: 'j3', kind: 'affidavit', sends: [{ recipient: 'owner', method: 'certified_mail', tracking: '' }] as never })
    const r = assessLienWatch([], [f1, f2, f3], '2026-10-01')
    expect(r.trackingOwed).toEqual([{ jobId: 'j1', filingId: 'f1', recipients: ['owner'], sentOn: '2026-09-29' }])
  })
})
