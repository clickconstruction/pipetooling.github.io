import { describe, expect, it } from 'vitest'
import { makeInvoice, makeJob } from '../../test/renderSmokeMocks'
import type { JobWithDetails } from '../../types/jobWithDetails'
import type { CustomerAddressRow } from '../jobs/lienProperty'
import type { JobDemandLetterRow } from '../jobs/demandLetterTracking'
import type { JobContractRowLike } from '../jobs/jobContractCoverage'
import { legalAskWorkerTitle,
  legalLargestOpenLine,
  legalLienClockWords,
  buildLegalPacket,
  daysBetweenYmd,
  groupCollectionsByPayer,
  invoiceReachedCustomer,
  jobAgingYmd,
  jobOpenBalance,
  payerForJob,
  quickNet,
  sortAccountsByNet,
  type LegalAccountSummary,
  type LegalPacketInput,
  legalGapJobWords,
  legalStatementsWords,
} from './legalPacket'
import { buildLegalPacketPrintHtml } from './legalPacketPrint'

const TODAY = '2026-09-11'

function billedInvoice(id: string, amount: number, billedAt: string, over: Record<string, unknown> = {}) {
  return makeInvoice({ id, amount, status: 'billed', billed_at: `${billedAt}T12:00:00Z`, external_send_channel: 'stripe', stripe_invoice_status: 'open', sequence_order: 1, ...over })
}

function collectionsJob(p: Partial<Record<string, unknown>>): JobWithDetails {
  return makeJob({ status: 'billed', collections_at: '2026-08-20T15:00:00Z', ...p })
}

function baseInput(account: LegalAccountSummary, over: Partial<LegalPacketInput> = {}): LegalPacketInput {
  return {
    todayYmd: TODAY,
    account,
    customer: null,
    contacts: [],
    contactEntries: [],
    addresses: [],
    contracts: [],
    signedEstimates: [],
    demandLetters: [],
    lienFilings: [],
    promises: [],
    promiseOutcomes: [],
    chaseTouches: [],
    reports: [],
    clockSessions: [],
    threadNotes: [],
    users: [],
    ...over,
  }
}

const gpsSession = (jobId: string, day: string) => ({ jobId, workDate: day, clockedInAt: `${day}T13:00:00Z`, clockedOutAt: `${day}T17:00:00Z`, hasGps: true, approved: true, disqualified: false })

describe('payerForJob', () => {
  it('prefers the GC as the payer when the job has one', () => {
    const job = makeJob({ customer_id: 'cust-1', customer_name: 'Owner', gc_customer_id: 'gc-1', gcCustomer: { id: 'gc-1', name: 'Big GC' } })
    expect(payerForJob(job)).toEqual({ key: 'c:gc-1', customerId: 'gc-1', name: 'Big GC', viaGc: true })
  })
  it('falls back to a name key when the job has no customer record', () => {
    expect(payerForJob(makeJob({ customer_id: null, customer_name: 'Bryan Helbrow' }))).toEqual({ key: 'n:bryan helbrow', customerId: null, name: 'Bryan Helbrow', viaGc: false })
  })
})

describe('jobOpenBalance / invoiceReachedCustomer', () => {
  it('sums open billed lines net of the payments applied to them', () => {
    const job = collectionsJob({ revenue: 9000, payments_made: 500, invoices: [billedInvoice('inv-a', 7502, '2026-04-17'), billedInvoice('inv-b', 1480, '2026-04-17')], payments: [{ id: 'p1', invoice_id: 'inv-b', amount: 500, paid_on: '2026-05-01' }] })
    expect(jobOpenBalance(job)).toBe(8482)
  })
  it('uses the job-level remainder when the billed job has no bill line', () => {
    expect(jobOpenBalance(collectionsJob({ revenue: 1239, payments_made: 0, invoices: [] }))).toBe(1239)
  })
  it('a draft Stripe invoice never sent did not reach the customer', () => {
    expect(invoiceReachedCustomer({ sent_to_customer_at: null, stripe_invoice_status: 'draft', external_send_channel: null })).toBe(false)
    expect(invoiceReachedCustomer({ sent_to_customer_at: null, stripe_invoice_status: 'open', external_send_channel: null })).toBe(true)
    expect(invoiceReachedCustomer({ sent_to_customer_at: '2026-05-01T00:00:00Z', stripe_invoice_status: null, external_send_channel: null })).toBe(true)
  })
})

describe('groupCollectionsByPayer + sortAccountsByNet', () => {
  it('folds two jobs for one customer into one account and ages from the first bill or the flag', () => {
    const j1 = collectionsJob({ customer_id: 'tle', customer_name: 'The Rowan Corner', invoices: [billedInvoice('i1', 7502, '2026-04-17')] })
    const j2 = collectionsJob({ customer_id: 'tle', customer_name: 'The Rowan Corner', invoices: [billedInvoice('i2', 1480, '2026-04-17')] })
    const j3 = collectionsJob({ customer_id: null, customer_name: 'Bryan Helbrow', revenue: 1239, invoices: [] })
    const accounts = groupCollectionsByPayer([j3, j1, j2], new Map(), TODAY)
    expect(accounts.map((a) => [a.name, a.jobs.length, a.balance])).toEqual([
      ['The Rowan Corner', 2, 8982],
      ['Bryan Helbrow', 1, 1239],
    ])
    expect(accounts[0]?.oldestDays).toBe(daysBetweenYmd('2026-04-17', TODAY))
    expect(accounts[1]?.oldestDays).toBe(daysBetweenYmd('2026-08-20', TODAY))
    expect(accounts[0]?.reviewDays).toBe(daysBetweenYmd('2026-08-20', TODAY))
    const byNet = sortAccountsByNet(accounts, (a) => quickNet(a.balance))
    expect(byNet[0]?.name).toBe('The Rowan Corner')
    expect(quickNet(1239)).toBeCloseTo(1239 - 1239 * 0.33 - 350, 2)
  })
})

describe('buildLegalPacket', () => {
  const tleJobA = collectionsJob({
    id: 'job-a', hcp_number: '717', job_name: 'The Rowan Corner', customer_id: 'tle', customer_name: 'The Rowan Corner', customer_email: 'aaron@tle.test',
    collections_note: 'Customer is engaging in theft of service.', collections_by: 'u-taunya',
    invoices: [billedInvoice('inv-a', 7502, '2026-04-17')],
  })
  const tleJobB = collectionsJob({
    id: 'job-b', hcp_number: '718', job_name: 'The Rowan Corner', customer_id: 'tle', customer_name: 'The Rowan Corner', collections_note: null,
    invoices: [billedInvoice('inv-b', 1480, '2026-04-17')],
    payments: [{ id: 'p1', invoice_id: 'inv-b', amount: 200, paid_on: '2026-06-02', payment_type: 'check', reference_number: '1044' }],
  })
  const account = groupCollectionsByPayer([tleJobA, tleJobB], new Map(), TODAY)[0] as LegalAccountSummary
  const addr = (over: Partial<CustomerAddressRow>): CustomerAddressRow =>
      ({ id: 'a1', customer_id: 'tle', address: '71490 State Hwy 71, Bee Cave, TX', county: 'Travis', county_source: 'manual', legal_description: 'Lot 4, Block B', owner_mode: 'company', owner_name: '', owner_company: 'TLE Holdings', owner_mailing_address: 'PO Box 1', parcel_id: 'R123', parcel_source: 'cad', parcel_tax_year: '2026', parcel_looked_up_at: null, homestead: false, property_kind: 'non_residential', is_primary: true, note: null, sequence_order: 0, created_at: null, updated_at: null, ...over }) as CustomerAddressRow
  // TLE's Hwy 71 site is commercial: linked to its record the jobs run the 4th-month clock. A job with no property
  // record reads a kind not set — residential, a month earlier (v2.5031).
  const onCommercialSite = { ...account, jobs: account.jobs.map((j) => ({ ...j, customer_address_id: 'a1' })) }
  const withEvidence = { clockSessions: [gpsSession('job-a', '2026-04-09'), gpsSession('job-b', '2026-04-10')] }

  it('assembles the account: contacts, ledger in date order, totals, aging, primary invoice', () => {
    const packet = buildLegalPacket(
      baseInput(account, {
        customer: { id: 'tle', name: 'The Rowan Corner', address: '71490 State Hwy 71, Bee Cave, TX', contact_info: { phone: '512-555-0100' }, customer_type: 'commercial', payment_terms: 'no_new_work_past_promise', payment_terms_note: null },
        contacts: [{ name: 'Aaron', email: 'aaron@tle.test', phone: null, note: null }],
        users: [{ id: 'u-taunya', name: 'Taunya' }],
      }),
    )
    expect(packet.account.emails).toEqual(['aaron@tle.test'])
    expect(packet.account.phones).toEqual(['512-555-0100'])
    expect(packet.account.paymentTerms).toBe('No new work past a broken promise')
    expect(packet.account.totals).toEqual({ billed: 8982, paid: 200, writtenDown: 0, balance: 8782, oldestDays: daysBetweenYmd('2026-04-17', TODAY) })
    expect(packet.account.ledger.map((e) => [e.kind, e.ymd, e.amount])).toEqual([
      ['invoice', '2026-04-17', 7502],
      ['invoice', '2026-04-17', 1480],
      ['payment', '2026-06-02', -200],
    ])
    expect(packet.account.jobs.find((j) => j.jobId === 'job-a')?.primaryInvoiceId).toBe('inv-a')
    // The account's largest open line (v2.4570): the header's Write down… opens on it, whichever job holds it.
    const lines = packet.account.jobs
    expect(lines.find((j) => j.jobId === 'job-a')?.primaryInvoiceOpen).toBeGreaterThan(0)
    expect(legalLargestOpenLine(lines)?.invoiceId).toBe([...lines].sort((x, y) => y.primaryInvoiceOpen - x.primaryInvoiceOpen)[0]!.primaryInvoiceId)
    expect(legalLargestOpenLine([{ jobId: 'j1', primaryInvoiceId: null, primaryInvoiceOpen: 0 }, { jobId: 'j2', primaryInvoiceId: 'inv-2', primaryInvoiceOpen: 300 }, { jobId: 'j3', primaryInvoiceId: 'inv-3', primaryInvoiceOpen: 900 }])).toEqual({ jobId: 'j3', invoiceId: 'inv-3' })
    expect(legalLargestOpenLine([{ jobId: 'j1', primaryInvoiceId: null, primaryInvoiceOpen: 0 }])).toBeNull()
    expect(packet.theirWord.firstBillYmd).toBe('2026-04-17')
    expect(packet.theirWord.timeline.find((e) => e.kind === 'note')).toEqual(expect.objectContaining({ key: 'note:job-a', by: 'Taunya', shared: true }))
  })

  it('theory: no contract and no evidence is a red stop with "none yet"; GPS evidence makes it a sworn account (amber)', () => {
    const bare = buildLegalPacket(baseInput(account))
    expect(bare.theory.key).toBe('none')
    expect(bare.gaps.filter((g) => g.key.startsWith('contract:')).map((g) => g.severity)).toEqual(['stop', 'stop'])
    expect(bare.gaps.find((g) => g.key === 'contract:job-a')?.detail).toMatch(/field evidence on the property/)
    expect(bare.readiness.stops).toBe(2)
    const sworn = buildLegalPacket(baseInput(account, withEvidence))
    expect(sworn.theory.key).toBe('sworn')
    expect(sworn.gaps.filter((g) => g.key.startsWith('contract:')).map((g) => g.severity)).toEqual(['warn', 'warn'])
    expect(sworn.readiness.stops).toBe(0)
    // Evidence on one job only: the theory holds on that job; the other stays a red gap.
    const partial = buildLegalPacket(baseInput(account, { clockSessions: [gpsSession('job-b', '2026-04-10')] }))
    expect(partial.theory).toEqual(expect.objectContaining({ key: 'sworn', basis: expect.stringContaining('on 1 of 2 jobs') }))
    expect(partial.gaps.find((g) => g.key === 'contract:job-a')?.severity).toBe('stop')
    expect(partial.gaps.find((g) => g.key === 'contract:job-b')?.severity).toBe('warn')
    expect(partial.worth.verdict).toBe('worth it')
    // The facts behind the theory travel as data for the firm's words (punch list #85, item 4).
    expect(partial.account.jobs.map((j) => [j.jobId, j.record.field])).toEqual(expect.arrayContaining([['job-a', 'none'], ['job-b', 'gps']]))
    expect(partial.account.jobs.every((j) => j.record.dispute === false)).toBe(true)
  })

  it('their paper (punch list #173): signed by us only is a flagged basis beside the sworn account; relied on, it is the theory, the gap goes and the steps carry it', () => {
    const usOnly: JobContractRowLike = { id: 'c-their', job_id: 'job-a', status: 'signed', revision: 1, recipient_email: null, sent_at: null, last_sent_at: null, view_count: 0, signed_at: null, signer_printed_name: null, signer_mode: null, voided_at: null, kind: 'their_paper', created_at: '2026-02-09T18:00:00Z', paper_title: 'Harrow subcontract, their form', our_signer_name: 'D. Vasquez', our_signed_on: '2026-02-09', our_signed_how: 'their e-sign', key_terms: [{ key: 'termination', clause: '§14.2', words: 'for convenience' }] }
    const flagged = buildLegalPacket(baseInput(account, { ...withEvidence, contracts: [usOnly] }))
    const lineA = flagged.account.jobs.find((j) => j.jobId === 'job-a')!
    expect(lineA.contract.kind).toBe('their_paper')
    expect(flagged.theory.key).toBe('sworn')
    const gapA = flagged.gaps.find((g) => g.key === 'contract:job-a')
    expect(gapA).toEqual(expect.objectContaining({ severity: 'warn', fix: 'contract', label: `Their paper on ${lineA.label} is signed by us only and not yet relied on — proceeds as a sworn account` }))
    expect(gapA?.detail).toMatch(/Record the day they relied on it/)
    // Without the sworn account, the same paper is a stop that says what fixes it.
    const bare = buildLegalPacket(baseInput(account, { contracts: [usOnly] }))
    expect(bare.theory.key).toBe('none')
    expect(bare.gaps.find((g) => g.key === 'contract:job-a')?.severity).toBe('stop')
    // The paper is listed under Agreements and its signing is a step, with its terms.
    expect(flagged.paper.agreements.map((a) => a.jobId)).toContain('job-a')
    expect(flagged.feesAndSteps.steps.find((s) => s.kind === 'contract')).toEqual(expect.objectContaining({ ymd: '2026-02-09', text: 'Harrow subcontract, their form signed for us by D. Vasquez, not countersigned · Termination §14.2 — for convenience', jobLabel: lineA.label }))
    expect(flagged.exhibits.map((e) => e.title)).not.toContain('Signed agreements')
    // Relied on (the owner's call of 2026-11-08): the theory is the contract, the basis names the paper, the gap goes, a second step dates the reliance.
    const relied = buildLegalPacket(baseInput(account, { ...withEvidence, contracts: [{ ...usOnly, relied_on_on: '2026-10-02', relied_on_what: 'their notice of termination' }] }))
    expect(relied.theory).toEqual({ key: 'contract', label: 'Signed contract', basis: 'their paper, signed by us only, relied on (their notice of termination, Oct 2, 2026); backup: sworn account' })
    expect(relied.gaps.map((g) => g.key)).not.toContain('contract:job-a')
    expect(relied.feesAndSteps.steps.filter((s) => s.kind === 'contract').map((s) => [s.ymd, s.text])).toEqual([
      ['2026-02-09', 'Harrow subcontract, their form signed for us by D. Vasquez, not countersigned · Termination §14.2 — for convenience'],
      ['2026-10-02', 'They relied on their paper: their notice of termination'],
    ])
    expect(relied.exhibits.find((e) => e.title === 'Signed agreements')?.count).toBe(1)
    // The print reads the paper as it is, never as signed by the customer.
    const html = buildLegalPacketPrintHtml(relied, { preparedOn: TODAY, companyName: 'Click Plumbing and Electrical' })
    expect(html).toContain('their paper, relied on')
    expect(html).toContain('signed for us by D. Vasquez on Feb 9, 2026 (their e-sign), not countersigned. They rely on it: their notice of termination (Oct 2, 2026).')
    expect(html).not.toContain('Signed 2026-02-09')
  })

  it('the printed packet dates a signed or sent agreement on the company calendar', () => {
    // Signed 7:30 pm CDT on Apr 2 (Apr 3 in UTC); the other job's agreement went out 6:30 pm CST on Dec 1.
    const signed: JobContractRowLike = { id: 'c1', job_id: 'job-a', status: 'signed', revision: 1, recipient_email: null, sent_at: null, last_sent_at: null, view_count: 0, signed_at: '2026-04-03T00:30:00+00:00', signer_printed_name: 'Aaron Smith', signer_mode: 'typed', voided_at: null }
    const sent: JobContractRowLike = { id: 'c2', job_id: 'job-b', status: 'sent', revision: 1, recipient_email: 'aaron@tle.test', sent_at: '2026-12-02T00:30:00Z', last_sent_at: null, view_count: 2, signed_at: null, signer_printed_name: null, signer_mode: null, voided_at: null }
    const html = buildLegalPacketPrintHtml(buildLegalPacket(baseInput(account, { contracts: [signed, sent] })), { preparedOn: TODAY, companyName: 'Click Plumbing and Electrical' })
    expect(html).toContain('Signed 2026-04-02 by Aaron Smith')
    expect(html).toContain('Sent 2026-12-01 · viewed 2×')
  })

  it('a dispute on record breaks the sworn account; a signed paper contract restores the theory and letters the exhibit', () => {
    const disputed = buildLegalPacket(
      baseInput(account, { ...withEvidence, chaseTouches: [{ id: 't1', customerId: 'tle', jobId: null, outcome: 'dispute', note: 'says GC owes it', promisedYmd: null, snoozeDays: null, resolvedAt: null, createdAt: '2026-06-18T10:00:00Z', createdByName: 'Taunya' }] }),
    )
    expect(disputed.theory.key).toBe('none')
    expect(disputed.worth.flags).toContain('dispute on record')
    expect(disputed.account.jobs.every((j) => j.record.dispute)).toBe(true)
    const contract: JobContractRowLike = { id: 'c1', job_id: 'job-a', status: 'signed', revision: 1, recipient_email: null, sent_at: null, last_sent_at: null, view_count: 0, signed_at: '2026-04-01T10:00:00Z', signer_printed_name: 'Aaron Smith', signer_mode: 'paper', voided_at: null }
    const signed = buildLegalPacket(baseInput(account, { ...withEvidence, contracts: [contract] }))
    expect(signed.theory.key).toBe('contract')
    expect(signed.gaps.map((g) => g.key)).not.toContain('contract:job-a')
    expect(signed.exhibits.map((e) => [e.letter, e.title])).toEqual([
      ['A', 'Invoices and payments'],
      ['B', 'Signed agreements'],
      ['C', 'What was said — contacts, promises, calls'],
      ['D', 'Field reports and clock sessions'],
    ])
  })

  it('signed hours statements (v2.6413): the workers who clocked, the statements under the job, a lettered exhibit for the signed ones, and a gap job', () => {
    const sessions = [
      { ...gpsSession('job-a', '2026-04-02'), userId: 'u-marcus', userName: 'Marcus Reyes' },
      { ...gpsSession('job-a', '2026-04-03'), userId: 'u-marcus', userName: 'Marcus Reyes' },
      { ...gpsSession('job-a', '2026-04-03'), userId: 'u-lena', userName: 'Lena Ortiz' },
      { ...gpsSession('job-a', '2026-04-04'), userId: 'u-lena', userName: 'Lena Ortiz', approved: false },
    ]
    const statements = [
      { id: 'hs-1', jobId: 'job-a', userId: 'u-marcus', workerName: 'Marcus Reyes', recordId: 'HS-717-0001', state: 'signed', periodStart: '2026-04-01', periodEnd: '2026-04-30', withPay: true, hours: 118.5, statedDays: 0, signedOn: '2026-05-02', contractDocumentId: 'doc-1', matterDocumentId: null },
      { id: 'hs-2', jobId: 'job-a', userId: 'u-lena', workerName: 'Lena Ortiz', recordId: 'HS-717-0002', state: 'sent', periodStart: '2025-09-15', periodEnd: '2026-04-30', withPay: false, hours: 40, statedDays: 2, signedOn: null, contractDocumentId: 'doc-2', matterDocumentId: null },
    ]
    // v2.6660: a sub on the job's sheets is asked too, after who clocked, by their sheets; Lena, who also clocked, stays a clock worker.
    const sheetSubs = [
      { jobId: 'job-a', userId: 'u-dale', name: 'Dale Whitfield', sheetId: 'sh-1' },
      { jobId: 'job-a', userId: 'u-dale', name: 'Dale Whitfield', sheetId: 'sh-2' },
      { jobId: 'job-a', userId: 'u-lena', name: 'Lena Ortiz', sheetId: 'sh-3' },
    ]
    const p = buildLegalPacket(baseInput(account, { ...withEvidence, clockSessions: sessions, hoursStatements: statements, firstRecordedDay: '2026-03-12', sheetSubs }))
    const a = p.evidence.find((e) => e.jobId === 'job-a')!
    expect(a.workers).toEqual([
      { userId: 'u-marcus', name: 'Marcus Reyes', sessions: 2, kind: 'clock', sheets: 0 },
      { userId: 'u-lena', name: 'Lena Ortiz', sessions: 1, kind: 'clock', sheets: 0 },
      { userId: 'u-dale', name: 'Dale Whitfield', sessions: 0, kind: 'sheet', sheets: 2 },
    ])
    expect(legalAskWorkerTitle('717', a.workers[2]!)).toBe('Opens the Hours statement window on 717 with Dale Whitfield picked: 2 sheets here, read as the sheets’ lines')
    expect(legalAskWorkerTitle('717', a.workers[1]!)).toBe('Opens the Hours statement window on 717 with Lena Ortiz picked: 1 approved session here')
    expect(a.statements.map((x) => [x.recordId, x.signed, x.periodLabel])).toEqual([
      ['HS-717-0002', false, 'September 15, 2025 – April 30, 2026'],
      ['HS-717-0001', true, 'April 1 – April 30, 2026'],
    ])
    expect(a.beforeTheApp).toBe(false)
    expect(legalStatementsWords(a.statements)).toBe('1 signed · 1 waiting for a signature')
    expect(legalStatementsWords([])).toBe('Nothing signed here yet.')
    // A role the policy answers nothing is told the gate, not an empty job (v2.6633); with rows it reads them as anyone.
    expect(legalStatementsWords([], { canRead: false })).toBe('Only a dev or the controller can read the signed statements here.')
    expect(legalStatementsWords(a.statements, { canRead: false })).toBe('1 signed · 1 waiting for a signature')
    expect(legalStatementsWords([], { canRead: true })).toBe('Nothing signed here yet.')
    const titles = p.exhibits.map((e) => e.title)
    expect(titles.indexOf('Signed hours statements')).toBe(titles.indexOf('Field reports and clock sessions') + 1)
    expect(p.exhibits.find((e) => e.title === 'Signed hours statements')?.count).toBe(1)
    // A gap job: nothing clocked and the work before the app's first day.
    const old = makeJob({ id: 'job-old', hcp_number: '600', customer_id: 'cust-1', customer_name: 'Owner', last_work_date: '2025-08-20', created_at: '2025-08-01T00:00:00Z' })
    const gapAccount = { ...account, jobs: [...account.jobs, old] }
    const q = buildLegalPacket(baseInput(gapAccount, { ...withEvidence, clockSessions: sessions, hoursStatements: [], firstRecordedDay: '2026-03-12' }))
    expect(q.evidence.find((e) => e.jobId === 'job-old')?.beforeTheApp).toBe(true)
    expect(q.evidence.find((e) => e.jobId === 'job-a')?.beforeTheApp).toBe(false)
    expect(legalGapJobWords('2026-03-12')).toBe('Nothing clocked here. The app recorded nothing before March 12, 2026, so a statement for this job would be the worker’s own, not the company’s record.')
    // Without the first day, no job reads as one.
    const r = buildLegalPacket(baseInput(gapAccount, { ...withEvidence, clockSessions: sessions }))
    expect(r.evidence.every((e) => !e.beforeTheApp)).toBe(true)
    expect(r.exhibits.map((e) => e.title)).not.toContain('Signed hours statements')
  })

  it('worth: balance after the cut and cost, flags from the notes, and a "no money" note is never worth it', () => {
    const packet = buildLegalPacket(baseInput(account, withEvidence))
    expect(packet.worth.balance).toBe(8782)
    expect(packet.worth.fee).toBeCloseTo(8782 * 0.33, 2)
    expect(packet.worth.net).toBeCloseTo(8782 - 8782 * 0.33 - 350, 2)
    expect(packet.worth.verdict).toBe('worth it')
    // v2.6105 (punch list #214): the open billed lines, one per bill, foot to the balance; each carries its job and its billed day for the money bars.
    expect(packet.worth.openBills.reduce((s, b) => s + b.open, 0)).toBeCloseTo(8782, 2)
    for (const b of packet.worth.openBills) expect(b).toEqual(expect.objectContaining({ invoiceId: expect.any(String), jobLabel: expect.any(String), ymd: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }))
    expect(packet.worth.retainageOnBillsByJob).toEqual({})
    // v2.5849 (punch list #171 step 2): with nothing held the claim is the balance; retainage held joins it and the cut follows.
    expect(packet.worth).toEqual(expect.objectContaining({ retainageHeld: 0, retainageOnBills: 0, retainageAdded: 0, claim: 8782 }))
    // v2.6103 (punch list #213): a bill sent for the whole amount and paid short by the retainage already carries it in the balance, so the claim adds nothing; a bill sent net adds the held figure.
    const heldJob = (invoice: ReturnType<typeof billedInvoice>, paid: number) => groupCollectionsByPayer([collectionsJob({ id: 'job-r', hcp_number: '891', customer_id: 'gc', customer_name: 'A GC', revenue: 15098, lien_retainage_held: 1509.8, invoices: [invoice], payments: [{ id: 'p', invoice_id: 'inv-r', amount: paid, paid_on: '2026-08-01' }] })], new Map(), TODAY)[0] as LegalAccountSummary
    const app = { jobId: 'job-r', applicationNumber: 1, retainageHeld: 1509.8, currentPaymentDue: 13588.2, invoiceId: 'inv-r' }
    const whole = buildLegalPacket(baseInput(heldJob(billedInvoice('inv-r', 15098, '2026-07-01'), 13588.2), { payApplications: [app] }))
    expect(whole.worth).toEqual(expect.objectContaining({ balance: 1509.8, retainageHeld: 1509.8, retainageOnBills: 1509.8, retainageAdded: 0, claim: 1509.8 }))
    const net = buildLegalPacket(baseInput(heldJob(billedInvoice('inv-r', 13588.2, '2026-07-01'), 10000), { payApplications: [app] }))
    expect(net.worth).toEqual(expect.objectContaining({ balance: 3588.2, retainageHeld: 1509.8, retainageOnBills: 0, retainageAdded: 1509.8, claim: 5098 }))
    // No application and a bill paid short by some other figure: every held dollar is added, as v2.5849 did.
    expect(buildLegalPacket(baseInput(heldJob(billedInvoice('inv-r', 15098, '2026-07-01'), 13000))).worth).toEqual(expect.objectContaining({ balance: 2098, retainageOnBills: 0, retainageAdded: 1509.8, claim: 3607.8 }))
    // The live account of 2026-10-29: no application, a hand-made bill for the whole draw paid 90%, the typed figure its remainder, two more bills open.
    const live = groupCollectionsByPayer([collectionsJob({ id: 'job-l', hcp_number: '891', customer_id: 'gc', customer_name: 'A GC', revenue: 18078.7, lien_retainage_held: 1678.04, invoices: [billedInvoice('inv-d', 16780.4, '2026-07-09'), billedInvoice('inv-t', 350, '2026-08-06', { sequence_order: 2 }), billedInvoice('inv-f', 948.3, '2026-10-27', { sequence_order: 3 })], payments: [{ id: 'p', invoice_id: 'inv-d', amount: 15102.36, paid_on: '2026-09-08' }] })], new Map(), TODAY)[0] as LegalAccountSummary
    expect(buildLegalPacket(baseInput(live)).worth).toEqual(expect.objectContaining({ balance: 2976.34, retainageHeld: 1678.04, retainageOnBills: 1678.04, retainageAdded: 0, claim: 2976.34 }))
    // v2.6679 / v2.6680 (punch list #171): the typed lines ride the worth and, since step 2, sit inside the claim; the fee and the net follow; the held figure is kept by job.
    const typed = [{ id: 'l1', kind: 'materials' as const, title: 'Materials left on site', amount: 500, basis: 'contract ¶ 9', documentId: null, documentTitle: '', settlementOnly: false }, { id: 'l2', kind: 'fees' as const, title: 'Attorney fees', amount: 250.5, basis: '', documentId: 'd1', documentTitle: 'Fee letter', settlementOnly: false }]
    const withLines = buildLegalPacket({ ...baseInput(heldJob(billedInvoice('inv-r', 13588.2, '2026-07-01'), 10000)), payApplications: [app], claimLines: typed }).worth
    expect(withLines).toEqual(expect.objectContaining({ balance: 3588.2, retainageAdded: 1509.8, claimTyped: 750.5, claim: 5848.5, retainageHeldByJob: { 'job-r': 1509.8 } }))
    expect(withLines.claimLines).toEqual(typed)
    expect(withLines.fee).toBeCloseTo(5848.5 * 0.33, 2)
    expect(buildLegalPacket(baseInput(live)).worth).toEqual(expect.objectContaining({ claimTyped: 0, claimLines: [], retainageHeldByJob: { 'job-l': 1678.04 } }))
    const broke = groupCollectionsByPayer([collectionsJob({ id: 'job-h', hcp_number: '981', customer_id: 'herb', customer_name: 'Bryan Helbrow', customer_phone: '830', revenue: 1239, invoices: [], collections_note: 'He does not have the money to pay.' })], new Map(), TODAY)[0] as LegalAccountSummary
    const hp = buildLegalPacket(baseInput(broke))
    expect(hp.worth.flags).toContain('“no money” note')
    expect(hp.worth.verdict).toBe('not worth it')
    expect(hp.gaps.find((g) => g.key === 'worth')).toEqual(expect.objectContaining({ fix: 'write_down' }))
  })

  it('lien clock: an original contractor has no monthly notice; the affidavit window is the 15th of the 4th month after the last work', () => {
    const packet = buildLegalPacket(baseInput(onCommercialSite, { jobAddresses: [addr({})], clockSessions: [gpsSession('job-a', '2026-06-12'), gpsSession('job-b', '2026-04-10')] }))
    const a = packet.paper.lienClock.find((c) => c.jobId === 'job-a')
    expect(a).toEqual(expect.objectContaining({ lastWorkYmd: '2026-06-12', noticeDeadline: '', filingDeadline: '2026-10-15', status: 'affidavit_open' }))
    expect(a?.filingLeft).toBe(daysBetweenYmd(TODAY, '2026-10-15'))
    expect(packet.paper.lienClock.find((c) => c.jobId === 'job-b')?.status).toBe('closed')
    expect(packet.gaps.find((g) => g.key === 'lienfile:job-a')?.label).toMatch(/affidavit possible until 2026-10-15/)
    // v2.6104: the desk reads the deadline as a chip with the few words after it; the label stays for the prints.
    expect(packet.gaps.find((g) => g.key === 'lienfile:job-a')?.chip).toBe(`§ 53.052 affidavit · by 2026-10-15 · ${daysBetweenYmd(TODAY, '2026-10-15')} days`)
    expect(packet.gaps.find((g) => g.key === 'lienfile:job-a')?.brief).toBe('on 717 · no monthly notice for an original contractor · file it before you refer')
    // Subcontractor (GC pays): the monthly notice clock runs.
    const subJob = collectionsJob({ id: 'job-s', hcp_number: '905', customer_id: 'own', customer_name: 'Owner', gc_customer_id: 'gc', gcCustomer: { id: 'gc', name: 'Hilltop' }, invoices: [billedInvoice('inv-s', 6200, '2026-05-30')] })
    const subAcc = groupCollectionsByPayer([subJob], new Map(), TODAY)[0] as LegalAccountSummary
    const sub = buildLegalPacket(baseInput(subAcc, { clockSessions: [gpsSession('job-s', '2026-07-29')] }))
    // No property record on 905: a kind not set dates as residential, the 2nd month after July (v2.5031).
    expect(sub.paper.lienClock[0]).toEqual(expect.objectContaining({ noticeDeadline: '2026-09-15', status: 'notice_open' }))
    expect(sub.gaps.find((g) => g.key === 'lien:job-s')?.label).toMatch(/§ 53.056 notice due 2026-09-15/)
    expect(sub.gaps.find((g) => g.key === 'lien:job-s')?.chip).toMatch(/^§ 53\.056 notice · due 2026-09-15 · \d+ days?$/)
    expect(sub.gaps.find((g) => g.key === 'lien:job-s')?.brief).toBe('on 905 · file it before you refer')
  })

  it('their word reads each instant on the company calendar: a call or promise the evening before the first bill is that evening', () => {
    // The first bill is Apr 17 at noon. Both were logged at 7:30 pm CDT on Apr 16, which is Apr 17 in UTC.
    const packet = buildLegalPacket(
      baseInput(account, {
        promises: [{ id: 'pr0', jobId: 'job-a', customerId: 'tle', promisedYmd: '2026-04-30', saidBy: 'Aaron', heardByName: 'Malachi', channel: 'phone', source: 'office', note: null, createdAt: '2026-04-17T00:30:00+00:00', kind: 'promise', method: null, amount: null }],
        chaseTouches: [{ id: 't0', customerId: 'tle', jobId: null, outcome: 'cant_reach', note: null, promisedYmd: null, snoozeDays: null, resolvedAt: null, createdAt: '2026-04-17T00:30:00Z', createdByName: 'Taunya' }],
      }),
    )
    const byKey = new Map(packet.theirWord.timeline.map((e) => [e.key, e] as const))
    // #85 item 29: before the first bill or after, both go to counsel.
    expect(byKey.get('call:t0')).toEqual(expect.objectContaining({ ymd: '2026-04-16', sharedByDefault: true, shared: true }))
    expect(byKey.get('promise:pr0')).toEqual(expect.objectContaining({ ymd: '2026-04-16', sharedByDefault: true, shared: true }))
    // The same call at noon UTC on Apr 17 is the bill's own day.
    const noon = buildLegalPacket(baseInput(account, { chaseTouches: [{ id: 't0', customerId: 'tle', jobId: null, outcome: 'cant_reach', note: null, promisedYmd: null, snoozeDays: null, resolvedAt: null, createdAt: '2026-04-17T12:00:00Z', createdByName: 'Taunya' }] }))
    expect(noon.theirWord.timeline.find((e) => e.key === 'call:t0')).toEqual(expect.objectContaining({ ymd: '2026-04-17', shared: true }))
  })

  it('the first bill, the aging and the collections flag read their instants on the company calendar', () => {
    // Billed 7:30 pm CDT on Apr 16 (Apr 17 in UTC); flagged for collections 6:30 pm CST on Dec 1.
    const evening = collectionsJob({
      id: 'job-e', hcp_number: '719', customer_id: 'tle', customer_name: 'The Rowan Corner', collections_note: 'Moved after the third call.',
      collections_at: '2026-12-02T00:30:00Z',
      invoices: [billedInvoice('inv-e', 500, '2026-04-17', { billed_at: '2026-04-17T00:30:00+00:00' })],
    })
    expect(jobAgingYmd(evening)).toBe('2026-04-16')
    const acc = groupCollectionsByPayer([evening], new Map(), '2026-12-10')[0] as LegalAccountSummary
    expect(acc.oldestDays).toBe(daysBetweenYmd('2026-04-16', '2026-12-10'))
    expect(acc.reviewDays).toBe(9)
    const packet = buildLegalPacket({ ...baseInput(acc), todayYmd: '2026-12-10' })
    expect(packet.theirWord.firstBillYmd).toBe('2026-04-16')
    expect(packet.account.ledger[0]).toEqual(expect.objectContaining({ kind: 'invoice', ymd: '2026-04-16' }))
    expect(packet.theirWord.timeline.find((e) => e.kind === 'note')?.ymd).toBe('2026-12-01')
  })

  it('their word: one timeline, every entry goes to counsel unless held; an old share override is a no-op (#85 item 29)', () => {
    const packet = buildLegalPacket(
      baseInput(account, {
        contactEntries: [
          { id: 'c1', ymd: '2026-03-28', method: 'Site visit', by: 'Malachi', text: 'Walked the scope.' },
          { id: 'c2', ymd: '2026-05-05', method: 'Phone', by: 'Taunya', text: 'GC holding retainage.' },
        ],
        promises: [{ id: 'pr1', jobId: 'job-a', customerId: 'tle', promisedYmd: '2026-05-30', saidBy: 'Aaron', heardByName: 'Malachi', channel: 'phone', source: 'office', note: null, createdAt: '2026-05-20T10:00:00Z', kind: 'promise', method: null, amount: null }],
        promiseOutcomes: [{ id: 'pr1', jobId: 'job-a', customerId: 'tle', promisedYmd: '2026-05-30', createdAt: '2026-05-20T10:00:00Z', source: 'office', state: 'broken', deadlineYmd: '2026-06-03', paidOffYmd: null, daysLate: null, rePromised: false, promiseIndexOnJob: 0 }],
        chaseTouches: [{ id: 't1', customerId: 'tle', jobId: null, outcome: 'cant_reach', note: 'voicemail', promisedYmd: null, snoozeDays: null, resolvedAt: null, createdAt: '2026-05-10T10:00:00Z', createdByName: 'Taunya' }],
        holdOverrides: { 'contact:c2': true, 'contact:c1': false },
      }),
    )
    expect(packet.theirWord.timeline.map((e) => [e.key, e.sharedByDefault, e.shared])).toEqual([
      ['contact:c1', true, true],
      ['contact:c2', true, false],
      ['call:t1', true, true],
      ['promise:pr1', true, true],
      ['note:job-a', true, true],
    ])
    expect(packet.theirWord.heldCount).toBe(1)
    expect(packet.theirWord).toEqual(expect.objectContaining({ kept: 0, decided: 1, broken: 1 }))
    expect(packet.worth.flags).toContain('1 broken promise')
    expect(packet.feesAndSteps.steps.some((s) => s.text.includes('GC holding retainage'))).toBe(false)
    expect(packet.gaps.map((g) => g.key)).not.toContain('never_asked')
  })

  it('a sent demand with a passed deadline shows on Paper; an open deadline warns; voided letters never count', () => {
    const sent: JobDemandLetterRow = { id: 'd1', job_id: 'job-a', amount: 7502, created_at: '2026-08-12T00:00:00Z', created_by: null, deadline_date: '2026-08-26', fields: {}, invoice_ids: ['inv-a'], exhibits: [], debtor_party: '', recipient_address: '', recipient_email: 'aaron@tle.test', recipient_name: 'The Rowan Corner', sent_at: '2026-08-12T16:00:00Z', sent_method: 'certified_mail', tracking_number: '9407 1118 9922', voided_at: null, job_activity_line_demand_letter: null }
    const packet = buildLegalPacket(baseInput(account, { demandLetters: [sent] }))
    expect(packet.paper.demandLetters).toEqual([expect.objectContaining({ jobLabel: '717', method: 'Certified mail', deadlinePassed: true, sentYmd: '2026-08-12' })])
    expect(packet.gaps.map((g) => g.key)).not.toContain('demand')
    expect(buildLegalPacket(baseInput(account, { demandLetters: [{ ...sent, deadline_date: '2026-09-30' }] })).gaps.map((g) => g.key)).toContain('demand_open')
    expect(buildLegalPacket(baseInput(account, { demandLetters: [{ ...sent, voided_at: '2026-08-13T00:00:00Z' }] })).paper.demandLetters).toHaveLength(0)
  })

  it('property records: incomplete warns with what is missing; complete is silent and lien-ready', () => {
    // Item 6: the property is the record each job names, whoever's record it is; both jobs stand on it.
    const linked = { ...account, jobs: account.jobs.map((j) => ({ ...j, customer_address_id: 'a1' })) }
    const complete = buildLegalPacket(baseInput(linked, { jobAddresses: [addr({})] }))
    expect(complete.account.properties).toHaveLength(1)
    expect(complete.account.properties[0]).toEqual(expect.objectContaining({ lienReady: true, gaps: [], source: 'linked', jobLabels: ['717', '718'] }))
    expect(complete.gaps.some((g) => g.key.startsWith('property'))).toBe(false)
    const partial = buildLegalPacket(baseInput(linked, { jobAddresses: [addr({ county: '', legal_description: '' })] }))
    expect(partial.gaps.find((g) => g.key.startsWith('property:'))?.detail).toMatch(/Missing/)
  })

  it('a filed affidavit carries the § 53.158 date and its words say served, counsel, or that the year ran out', () => {
    const filed = { id: 'aff', job_id: 'job-a', kind: 'affidavit', filed_at: '2026-11-20', served_at: '2026-11-23', serve_due: '2026-11-25', months_covered: ['2026-06'], invoice_ids: [], amount: 5000, fields: {}, sends: [], county: 'Comal', recording_number: '2026-0412', created_by: null, created_at: '2026-11-20T12:00:00Z', voided_at: null } as never
    const packet = buildLegalPacket(baseInput(onCommercialSite, { jobAddresses: [addr({})], clockSessions: [gpsSession('job-a', '2026-06-12')], lienFilings: [filed] }))
    const a = packet.paper.lienClock.find((c) => c.jobId === 'job-a')!
    expect(a).toEqual(expect.objectContaining({ status: 'filed', filingDeadline: '2026-10-15', suitDeadline: '2027-10-15', served: true, released: false }))
    expect(legalLienClockWords({ ...a, suitLeft: 200 })).toEqual({ text: 'filed · served · suit in 200d', tone: 'ok' })
    expect(legalLienClockWords({ ...a, suitLeft: 61 })).toEqual({ text: 'filed · served · suit in 61d · counsel', tone: 'warn' })
    expect(legalLienClockWords({ ...a, suitLeft: -3 })).toEqual({ text: 'filed · served · year to sue ran out', tone: 'bad' })
    expect(legalLienClockWords({ ...a, served: false, suitLeft: 200 })).toEqual({ text: 'filed · not served · suit in 200d', tone: 'warn' })
    expect(legalLienClockWords({ ...a, released: true })).toEqual({ text: 'filed · released', tone: 'ok' })
    // v2.9213, finding 831: a release saved with no county day leaves the lien standing; the county's day releases it.
    const release = { ...(filed as Record<string, unknown>), id: 'rel', kind: 'release_of_record', filed_at: null as string | null, served_at: null, serve_due: null }
    const withRelease = (r: typeof release) => buildLegalPacket(baseInput(onCommercialSite, { jobAddresses: [addr({})], clockSessions: [gpsSession('job-a', '2026-06-12')], lienFilings: [filed, r as never] })).paper.lienClock.find((c) => c.jobId === 'job-a')!
    expect(withRelease(release).released).toBe(false)
    expect(withRelease({ ...release, filed_at: '2027-01-08' }).released).toBe(true)
  })
})
