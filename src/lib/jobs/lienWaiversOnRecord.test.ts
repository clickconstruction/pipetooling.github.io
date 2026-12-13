/**
 * A waiver and release kept on a job, read for the Lien desk's Affidavits pane (v2.9737, punch list #513, piece 2a).
 * The kernel is held here; the pins hold the read, the hook and the pane to it.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LIEN_WAIVER_ON_RECORD_COLS, lienWaiverBillLabels, lienWaiverOnRecordLine, lienWaiverOnRecordLines, lienWaiversOnRecordByJob, parseLienWaiverOnRecord } from './lienWaiversOnRecord'
import { lienReleaseStatus } from './lienReleaseLifecycle'

const IO = readFileSync('src/lib/jobs/lienWaiversOnRecordIo.ts', 'utf8')
const HOOK = readFileSync('src/hooks/useLienDeskData.ts', 'utf8')
const PANE = readFileSync('src/components/jobs/LienDeskAffidavitPane.tsx', 'utf8')
const KERNEL = readFileSync('src/lib/jobs/lienWaiversOnRecord.ts', 'utf8')

const JOB = '99999999-1111-4111-8111-111111111111'
const OTHER = '88888888-1111-4111-8111-111111111111'
const BILL_1 = 'b1111111-1111-4111-8111-111111111111'
const BILL_2 = 'b2222222-1111-4111-8111-111111111111'
const BILL_3 = 'b3333333-1111-4111-8111-111111111111'
const row = (over: Record<string, unknown> = {}) => ({
  id: 'w1111111-1111-4111-8111-111111111111', job_id: JOB, bid_id: null, form_type: 'unconditional_progress', status: 'signed', amount: '4200.00', through_date: '2026-10-31',
  signed_date: '2026-11-03', signed_at: '2026-11-03T18:00:00Z', created_at: '2026-11-01T15:00:00Z', invoice_ids: [BILL_2], voided_at: null,
  ...over,
})
const LABELS = { [BILL_1]: 'bill 1', [BILL_2]: 'bill 2', [BILL_3]: 'bill 3' }
const parsed = (over: Record<string, unknown> = {}) => {
  const w = parseLienWaiverOnRecord(row(over))
  if (!w) throw new Error('expected a paper')
  return w
}

describe('parseLienWaiverOnRecord — which rows warn', () => {
  it('reads a signed paper with its form, its day, its through date, its amount and its bills', () => {
    expect(parsed()).toEqual({ id: 'w1111111-1111-4111-8111-111111111111', jobId: JOB, form: 'unconditional_progress', state: 'signed', dayYmd: '2026-11-03', throughYmd: '2026-10-31', amount: 4200, invoiceIds: [BILL_2] })
  })

  it('a draft and a voided row do not warn, and neither does a bid’s waiver or a row that does not read', () => {
    expect(parseLienWaiverOnRecord(row({ status: 'draft' }))).toBeNull()
    expect(parseLienWaiverOnRecord(row({ voided_at: '2026-11-04T00:00:00Z' }))).toBeNull()
    expect(parseLienWaiverOnRecord(row({ job_id: null, bid_id: 'x' }))).toBeNull()
    expect(parseLienWaiverOnRecord(row({ form_type: 'something_else' }))).toBeNull()
    expect(parseLienWaiverOnRecord(null)).toBeNull()
  })

  it('every state past a draft warns, named as the release’s own lifecycle names it', () => {
    expect(parsed({ status: 'issued' }).state).toBe('printed')
    expect(parsed({ status: 'awaiting_signature' }).state).toBe('awaiting_signature')
    expect(parsed({ status: 'out_for_notary' }).state).toBe('out_for_notary')
    expect(parsed({ status: 'signed' }).state).toBe('signed')
    // A status the app does not name reads as issued there, and as printed here.
    expect(lienReleaseStatus({ status: 'something new' })).toBe('issued')
    expect(parsed({ status: 'something new' }).state).toBe('printed')
    expect(parsed({ status: null }).state).toBe('printed')
  })

  it('takes the day on the signature block, then the day signed in the app, then the day made, in the company calendar', () => {
    expect(parsed().dayYmd).toBe('2026-11-03')
    expect(parsed({ signed_date: null, signed_at: '2026-11-05T03:30:00Z' }).dayYmd).toBe('2026-11-04')
    expect(parsed({ signed_date: null, signed_at: null }).dayYmd).toBe('2026-11-01')
    expect(parsed({ signed_date: 'soon', signed_at: null, created_at: null }).dayYmd).toBe('')
  })

  it('a final form has no through date, and an amount that does not read is 0', () => {
    expect(parsed({ form_type: 'unconditional_final' }).throughYmd).toBe('')
    expect(parsed({ form_type: 'conditional_progress', through_date: null }).throughYmd).toBe('')
    expect(parsed({ amount: 'x' }).amount).toBe(0)
    expect(parsed({ invoice_ids: null }).invoiceIds).toEqual([])
  })
})

describe('lienWaiversOnRecordByJob and the bill labels', () => {
  it('groups by job, each job’s oldest paper first, and leaves out what does not warn', () => {
    const by = lienWaiversOnRecordByJob([row({ id: 'w3', signed_date: '2026-11-20' }), row({ id: 'w2', signed_date: '2026-11-03' }), row({ id: 'w9', status: 'draft' }), row({ id: 'w5', job_id: OTHER })])
    expect(by[JOB]?.map((w) => w.id)).toEqual(['w2', 'w3'])
    expect(by[OTHER]?.map((w) => w.id)).toEqual(['w5'])
    expect(lienWaiversOnRecordByJob([])).toEqual({})
  })

  it('names a bill by its place among the job’s bills', () => {
    expect(lienWaiverBillLabels([{ id: BILL_1, sequence_order: 0 }, { id: BILL_3, sequence_order: 2 }, { id: 'x', sequence_order: null }, null])).toEqual({ [BILL_1]: 'bill 1', [BILL_3]: 'bill 3' })
  })
})

describe('lienWaiverOnRecordLine — the words', () => {
  it('a signed paper says its form, the day signed, the amount, the through date and the bills', () => {
    expect(lienWaiverOnRecordLine(parsed(), LABELS)).toBe('This job has a signed waiver and release, unconditional, on a progress payment, signed 2026-11-03. It covers $4,200.00 through 2026-10-31 on bill 2.')
    expect(lienWaiverOnRecordLine(parsed({ form_type: 'conditional_final', invoice_ids: [BILL_3, BILL_1] }), LABELS, (d) => `day ${d.slice(5)}`)).toBe('This job has a signed waiver and release, conditional, on final payment, signed day 11-03. It covers $4,200.00 on bill 1 and bill 3.')
  })

  it('a paper not signed in the app says where it stands', () => {
    expect(lienWaiverOnRecordLine(parsed({ status: 'issued' }), LABELS)).toContain('printed on paper, unconditional, on a progress payment, dated 2026-11-03. The app does not know if it was signed.')
    expect(lienWaiverOnRecordLine(parsed({ status: 'awaiting_signature' }), LABELS)).toContain('sent for a signature')
    expect(lienWaiverOnRecordLine(parsed({ status: 'awaiting_signature' }), LABELS)).toContain('It is not signed in the app yet.')
    expect(lienWaiverOnRecordLine(parsed({ status: 'out_for_notary' }), LABELS)).toContain('printed for a notary')
  })

  it('counts the bills when a place is not known, and names none when the paper names none', () => {
    expect(lienWaiverOnRecordLine(parsed({ invoice_ids: [BILL_1, BILL_2] }), { [BILL_1]: 'bill 1' })).toContain('It covers $4,200.00 through 2026-10-31 on 2 bills.')
    expect(lienWaiverOnRecordLine(parsed({ invoice_ids: [BILL_1] }), {})).toContain('on 1 bill.')
    expect(lienWaiverOnRecordLine(parsed({ invoice_ids: [] }), LABELS)).toContain('It covers $4,200.00 through 2026-10-31.')
    expect(lienWaiverOnRecordLine(parsed({ signed_date: null, signed_at: null, created_at: null }), LABELS)).toContain('unconditional, on a progress payment. It covers')
  })

  it('an empty read draws nothing new', () => {
    expect(lienWaiverOnRecordLines([], LABELS)).toEqual([])
    expect(lienWaiverOnRecordLines(undefined)).toEqual([])
    expect(lienWaiverOnRecordLines([parsed(), parsed({ id: 'w2', status: 'issued' })], LABELS)).toHaveLength(2)
  })

  it('never calls the paper a release of record, the desk’s name for the county’s paper', () => {
    for (const status of ['signed', 'issued', 'awaiting_signature', 'out_for_notary']) expect(lienWaiverOnRecordLine(parsed({ status }), LABELS).toLowerCase()).not.toContain('of record')
    expect(KERNEL).toContain('It is never called a release of')
  })
})

describe('the read, the hook and the pane', () => {
  it('the read asks for live rows past a draft, and for the place of each bill a paper names', () => {
    expect(IO).toContain(".from('job_lien_releases').select(LIEN_WAIVER_ON_RECORD_COLS).in('job_id', jobIds).is('voided_at', null).neq('status', 'draft')")
    expect(IO).toContain(".from('jobs_ledger_invoices').select('id, sequence_order').in('id', billIds)")
    for (const col of ['form_type', 'status', 'amount', 'through_date', 'signed_date', 'signed_at', 'invoice_ids', 'voided_at']) expect(LIEN_WAIVER_ON_RECORD_COLS).toContain(col)
  })

  it('the desk reads it with the affidavit’s other facts and a failed read leaves the desk standing', () => {
    expect(HOOK).toContain('waiversOnRecord = await readLienWaiversOnRecord(jobIds).catch(() => EMPTY_LIEN_WAIVERS_ON_RECORD)')
    expect(HOOK).toContain('waiversOnRecord,')
  })

  it('the pane draws the lines under Ask the attorney before this is filed', () => {
    expect(PANE).toContain('lienWaiverOnRecordLines(data.waiversOnRecord?.byJob[entry.jobId], data.waiversOnRecord?.billLabels, waiverDay)')
    expect(PANE).toContain('const waiverDay = (ymd: string) => `${formatYmdMonthDay(ymd)}, ${ymd.slice(0, 4)}`')
    expect(PANE).toContain('const attorneyLines = [...noticeCheckLines, ...waiverLines]')
    expect(PANE).toContain('{attorneyLines.map((line) => (')
    const box = PANE.slice(PANE.indexOf('data-lien-affidavit-notice-check'))
    expect(box.indexOf('<strong>{LIEN_NOTICE_CHECK_LEAD}</strong>')).toBeLessThan(box.indexOf('{attorneyLines.map((line) => ('))
  })
})
