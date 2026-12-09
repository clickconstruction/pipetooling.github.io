import { describe, expect, it } from 'vitest'
import type { ChangeOrderBilling } from './changeOrderBilling'
import { changeOrderIsOnJob, fieldWriteUpJobId, jobChangeOrders, jobHasMoneyLine, jobMoneyLines, type JobChangeOrderReadRow } from './jobChangeOrders'

const NOW = new Date('2026-12-08T18:00:00Z')
const JOB = { id: 'job-1', bidId: 'bid-1' }

function row(over: Partial<JobChangeOrderReadRow>): JobChangeOrderReadRow {
  return {
    id: 'co',
    estimate_number: 300,
    title: 'Change order',
    status: 'draft',
    total_cents: 0,
    created_at: '2026-11-10T16:00:00Z',
    sent_at: null,
    acceptor_consented_at: null,
    acceptor_printed_name: null,
    customer_email: null,
    job_ledger_id: null,
    bid_id: null,
    field_write_up: null,
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

const marker = (jobId: string) => ({ started_at: '2026-12-02T15:00:00Z', job: { id: jobId, hcp: '', name: 'ZZ Test job', address: '', customer_id: null } })

/** One of each way a row names the job, and one of each state. */
const ROWS = [
  // On the job: found by job_ledger_id. Written from Bids, so it is on the bid too.
  row({ id: 'a', estimate_number: 301, status: 'customer_accepted', total_cents: 624000, created_at: '2026-11-10T16:00:00Z', sent_at: '2026-11-10T17:00:00Z', acceptor_consented_at: '2026-11-12T15:00:00Z', job_ledger_id: 'job-1', bid_id: 'bid-1', change_order_fields: { description_of_change: 'Add floor drains, mech room' } }),
  // Declined, on the bid.
  row({ id: 'b', estimate_number: 309, status: 'declined', total_cents: 930000, created_at: '2026-11-14T16:00:00Z', sent_at: '2026-11-14T18:00:00Z', bid_id: 'bid-1', change_order_fields: { description_of_change: 'Upgrade to tankless heaters' } }),
  // Sent, on the bid.
  row({ id: 'c', estimate_number: 318, status: 'sent', total_cents: 1187500, created_at: '2026-12-01T16:00:00Z', sent_at: '2026-12-01T17:00:00Z', bid_id: 'bid-1', customer_email: 'marla@example.com', change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing' } }),
  // Signed and not on the job: the field wizard wrote it for this job, and it names no bid.
  row({ id: 'd', estimate_number: 320, status: 'customer_accepted', total_cents: 465000, created_at: '2026-12-02T16:00:00Z', sent_at: '2026-12-02T17:00:00Z', acceptor_consented_at: '2026-12-04T15:00:00Z', field_write_up: marker('job-1'), change_order_fields: { description_of_change: "Lav faucets to the owner's pick" } }),
  // A draft on the bid.
  row({ id: 'e', estimate_number: 322, status: 'draft', total_cents: -139000, created_at: '2026-12-06T16:00:00Z', bid_id: 'bid-1', change_order_fields: { description_of_change: 'Delete rooftop hose bibbs' } }),
]

describe('fieldWriteUpJobId', () => {
  it('reads the job off the wizard marker', () => {
    expect(fieldWriteUpJobId(marker('job-9'))).toBe('job-9')
  })
  it('is null for no marker, a marker with no job and a marker that is not an object', () => {
    expect(fieldWriteUpJobId(null)).toBeNull()
    expect(fieldWriteUpJobId({ started_at: 'x', job: null })).toBeNull()
    expect(fieldWriteUpJobId('job-1')).toBeNull()
    expect(fieldWriteUpJobId({ job: { id: '' } })).toBeNull()
  })
})

describe('changeOrderIsOnJob', () => {
  it('takes a row each of the three ways it names the job', () => {
    expect(changeOrderIsOnJob(row({ job_ledger_id: 'job-1' }), JOB)).toBe(true)
    expect(changeOrderIsOnJob(row({ bid_id: 'bid-1' }), JOB)).toBe(true)
    expect(changeOrderIsOnJob(row({ field_write_up: marker('job-1') }), JOB)).toBe(true)
  })
  it("leaves out a row that is on another job, though it is on this job's bid", () => {
    expect(changeOrderIsOnJob(row({ job_ledger_id: 'job-2', bid_id: 'bid-1' }), JOB)).toBe(false)
  })
  it("leaves out a row the wizard wrote for another job, though it is on this job's bid", () => {
    expect(changeOrderIsOnJob(row({ field_write_up: marker('job-2'), bid_id: 'bid-1' }), JOB)).toBe(false)
  })
  it('leaves out a row that names nothing, and a bid row on a job with no bid', () => {
    expect(changeOrderIsOnJob(row({}), JOB)).toBe(false)
    expect(changeOrderIsOnJob(row({ bid_id: 'bid-1' }), { id: 'job-1', bidId: null })).toBe(false)
  })
})

describe('jobChangeOrders', () => {
  it('lists the rows found all three ways, once each', () => {
    // Row a comes back from two reads: on the job and on the bid.
    const { list } = jobChangeOrders({ job: JOB, rows: [...ROWS, ROWS[0]!], jobTotalCents: 19074000, now: NOW })
    expect(list.lines.map((l) => l.key)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(list.savedCount).toBe(5)
  })

  it('puts what needs you first, then what waits on the customer, then what is done', () => {
    const { list } = jobChangeOrders({ job: JOB, rows: ROWS, jobTotalCents: 19074000, now: NOW })
    expect(list.groups.map((g) => [g.group, g.lines.map((l) => l.key)])).toEqual([
      ['you', ['d', 'e']],
      ['customer', ['c']],
      ['done', ['a', 'b']],
    ])
  })

  it("keeps each row's number on the contract when another job's row sits between them", () => {
    const other = row({ id: 'x', estimate_number: 305, status: 'customer_accepted', total_cents: 100000, created_at: '2026-11-12T16:00:00Z', job_ledger_id: 'job-2', bid_id: 'bid-1' })
    const { list } = jobChangeOrders({ job: JOB, rows: [...ROWS, other], jobTotalCents: 19074000, now: NOW })
    expect(list.lines.map((l) => [l.key, l.number])).toEqual([
      ['a', 1],
      ['b', 3],
      ['c', 4],
      ['d', 5],
      ['e', 6],
    ])
  })

  it('starts the sum from the job total: Now is the total, Contract is the total less what is on the job', () => {
    const { money } = jobChangeOrders({ job: JOB, rows: ROWS, jobTotalCents: 19074000, now: NOW })
    expect(money).toEqual({
      contractCents: 18450000,
      onJobCents: 624000,
      onJobCount: 1,
      notBilledCents: 0,
      notBilledCount: 0,
      partBilledCount: 0,
      nowCents: 19074000,
      signedCents: 465000,
      signedCount: 1,
      waitingCents: 1187500,
      waitingCount: 1,
    })
  })

  it('counts no draft and no declined change order in any figure', () => {
    const { money } = jobChangeOrders({ job: JOB, rows: [ROWS[1]!, ROWS[4]!], jobTotalCents: 5000000, now: NOW })
    expect(money.contractCents).toBe(5000000)
    expect(money.onJobCount + money.signedCount + money.waitingCount).toBe(0)
    expect(jobHasMoneyLine(money)).toBe(false)
  })

  it("does not count another job's change order", () => {
    const other = row({ id: 'x', status: 'customer_accepted', total_cents: 100000, job_ledger_id: 'job-2', bid_id: 'bid-1' })
    const { money, list } = jobChangeOrders({ job: JOB, rows: [other], jobTotalCents: 5000000, now: NOW })
    expect(list.savedCount).toBe(0)
    expect(money.onJobCents).toBe(0)
  })

  it('leaves the contract and Now unknown while the job total is', () => {
    const { money } = jobChangeOrders({ job: JOB, rows: ROWS, jobTotalCents: null, now: NOW })
    expect(money.contractCents).toBeNull()
    expect(money.nowCents).toBeNull()
    expect(money.onJobCents).toBe(624000)
  })

  it('offers no Write it again on a declined row, since the job has no form to write in', () => {
    const { list } = jobChangeOrders({ job: JOB, rows: ROWS, jobTotalCents: 19074000, now: NOW })
    expect(list.lines.find((l) => l.key === 'b')?.press).toBeNull()
    expect(list.lines.find((l) => l.key === 'd')?.press?.kind).toBe('put_on_job')
    expect(list.lines.find((l) => l.key === 'c')?.press?.kind).toBe('remind')
    expect(list.lines.find((l) => l.key === 'e')?.press?.kind).toBe('finish_and_send')
  })
})

describe('jobMoneyLines', () => {
  it('writes the sum one fact a line, with the signed and the waiting under it', () => {
    const { money } = jobChangeOrders({ job: JOB, rows: ROWS, jobTotalCents: 19074000, now: NOW })
    expect(jobHasMoneyLine(money)).toBe(true)
    expect(jobMoneyLines(money).map((l) => [l.label, l.cents, l.tone ?? null])).toEqual([
      ['Contract', 18450000, null],
      ['Change orders on the job (1)', 624000, null],
      ['Now', 19074000, null],
      ['Signed, not on the job (1)', 465000, 'ours'],
      ['Waiting on the customer (1)', 1187500, 'quiet'],
    ])
  })

  it('leaves out the signed and the waiting lines when nothing is there', () => {
    const { money } = jobChangeOrders({ job: JOB, rows: [ROWS[0]!], jobTotalCents: 19074000, now: NOW })
    expect(jobMoneyLines(money).map((l) => l.key)).toEqual(['contract', 'on_job', 'now'])
  })
})

describe('jobChangeOrders with the bills read (punch list #511)', () => {
  const bill = (n: number, over: Partial<{ draft: boolean; paid: boolean }> = {}) => ({ id: `inv-${n}`, name: `bill ${n}`, draft: false, paid: false, ...over })
  const OPEN: ChangeOrderBilling = { kind: 'open', lineCount: 2, openLineIds: ['f-1', 'f-2'] }
  const PART: ChangeOrderBilling = { kind: 'part', lineCount: 3, openLineIds: ['f-3'], bills: [bill(2)] }
  const DRAFT: ChangeOrderBilling = { kind: 'draft', lineCount: 1, bills: [bill(3, { draft: true })] }
  const BILLED: ChangeOrderBilling = { kind: 'billed', lineCount: 2, bills: [bill(2)], paid: false }
  const withBilling = (billing: Record<string, ChangeOrderBilling> | null | undefined) => jobChangeOrders({ job: JOB, rows: ROWS, jobTotalCents: 19074000, billing, now: NOW })
  const lineOf = (r: ReturnType<typeof withBilling>, id: string) => r.list.lines.find((l) => l.row?.id === id)!

  it('moves a row whose lines are on no bill up to Needs you, with Bill it', () => {
    const r = withBilling({ a: OPEN })
    const a = lineOf(r, 'a')
    expect(a.state).toBe('on_job')
    expect(a.group).toBe('you')
    expect(a.detail).toContain('not billed yet')
    expect(a.press).toEqual({ kind: 'bill_it', label: 'Bill it' })
    expect(a.billing).toEqual(OPEN)
  })

  it('reads a billed row as Billed under Done, with the door to its bill', () => {
    const a = lineOf(withBilling({ a: BILLED }), 'a')
    expect(a.state).toBe('billed')
    expect(a.stateWord).toBe('Billed')
    expect(a.group).toBe('done')
    expect(a.press).toEqual({ kind: 'open_bill', label: 'Open bill 2' })
  })

  it('keeps a billed change order in the job’s sum: it is still on the job', () => {
    const r = withBilling({ a: BILLED })
    expect(r.money.onJobCount).toBe(1)
    expect(r.money.onJobCents).toBe(624000)
    expect(r.money.contractCents).toBe(19074000 - 624000)
    expect(r.money.notBilledCount).toBe(0)
    expect(jobMoneyLines(r.money).map((l) => l.key)).toEqual(['contract', 'on_job', 'now', 'signed', 'waiting'])
  })

  it('counts a row not billed, part billed and on a draft nobody sent in the amber figure, each at its whole amount', () => {
    const open = withBilling({ a: OPEN })
    expect(open.money).toMatchObject({ notBilledCount: 1, notBilledCents: 624000, partBilledCount: 0, onJobCount: 1 })
    expect(jobMoneyLines(open.money).find((l) => l.key === 'not_billed')).toEqual({ key: 'not_billed', label: 'On the job, not billed yet (1)', cents: 624000, signed: true, tone: 'ours' })
    const part = withBilling({ a: PART })
    expect(part.money).toMatchObject({ notBilledCount: 1, notBilledCents: 624000, partBilledCount: 1 })
    expect(jobMoneyLines(part.money).find((l) => l.key === 'not_billed')?.label).toBe('On the job, not all billed yet (1)')
    expect(withBilling({ a: DRAFT }).money).toMatchObject({ notBilledCount: 1, notBilledCents: 624000, partBilledCount: 0 })
    // The amber line sits under Now and above what is signed and not on the job.
    expect(jobMoneyLines(open.money).map((l) => l.key)).toEqual(['contract', 'on_job', 'now', 'not_billed', 'signed', 'waiting'])
  })

  it('says nothing about a bill on a row no line remembers: no press, no amber figure', () => {
    const r = withBilling({})
    const a = lineOf(r, 'a')
    expect(a.state).toBe('on_job')
    expect(a.group).toBe('done')
    expect(a.press).toBeNull()
    expect(a.billing).toEqual({ kind: 'unknown' })
    expect(r.money.notBilledCount).toBe(0)
    expect(jobMoneyLines(r.money).some((l) => l.key === 'not_billed')).toBe(false)
  })

  it('reads every row as before when the bills could not be read', () => {
    for (const billing of [null, undefined]) {
      const r = withBilling(billing)
      expect(r).toEqual(jobChangeOrders({ job: JOB, rows: ROWS, jobTotalCents: 19074000, now: NOW }))
      expect(lineOf(r, 'a').billing).toBeNull()
      expect(r.money.onJobCount).toBe(1)
    }
  })

  it('gives a bill to no row that is not on the job', () => {
    const r = withBilling({ d: OPEN, c: BILLED })
    expect(lineOf(r, 'd').state).toBe('signed')
    expect(lineOf(r, 'd').press?.kind).toBe('put_on_job')
    expect(lineOf(r, 'c').state).toBe('sent')
    expect(r.money.notBilledCount).toBe(0)
  })
})
