import { describe, expect, it } from 'vitest'
import type { MemberBid, MemberJob, Members } from './overview'
import type { PieceRow } from './pieces'
import { gcDeskChangeOrderLines } from '../changeOrders/gcDeskChangeOrders'
import type { ChangeOrderBilling } from '../changeOrders/changeOrderBilling'
import {
  buildSiteChangeOrders,
  changeOrderCountCard,
  changeOrderHistoryLines,
  changeOrderTileWords,
  changeOrdersCardMeta,
  changeOrdersLookWords,
  pieceChangeOrderTags,
  signedMoneyWords,
  siteChangeOrderJobId,
  siteGcDeskLines,
  siteSumLines,
  type SiteChangeOrderRow,
} from './siteChangeOrders'

const NOW = new Date('2026-12-08T18:00:00Z')
const money = (n: number) => `$${n.toLocaleString('en-US')}`

function bid(over: Partial<MemberBid> & { id: string }): MemberBid {
  return {
    bid_number: null, project_name: 'Bldg A plumbing', address: null, customer_id: null, estimator_id: null, account_manager_id: null,
    development_id: 'cedar', outcome: null, outcome_at: null, bid_value: null, agreed_value: null, priced_revenue_usd: null,
    bid_date_sent: null, bid_due_date: null, estimated_job_start_date: null, plans_link: null, design_drawing_plan_date: null,
    gc_contact_name: null, gc_contact_phone: null, gc_contact_email: null, created_at: null, updated_at: null,
    working_board_archived_at: null, service_type_id: null, last_contact: null, ...over,
  }
}

function job(over: Partial<MemberJob> & { id: string }): MemberJob {
  return {
    hcp_number: null, click_number: null, job_name: null, job_address: null, customer_id: null, customer_name: null,
    gc_customer_id: null, development_id: 'cedar', bid_id: null, status: 'working', revenue: null, payments_made: null,
    last_work_date: null, last_bill_date: null, job_plans_link: null, created_at: null, updated_at: null, service_type_id: null, ...over,
  }
}

function row(over: Partial<SiteChangeOrderRow> & { id: string }): SiteChangeOrderRow {
  return {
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
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

// Three buildings: A came from a bid and has a job, B is a job with no bid, C is a bid with no job yet.
const MEMBERS: Members = {
  bids: [bid({ id: 'bid-a', project_name: 'Bldg A plumbing' }), bid({ id: 'bid-c', project_name: 'Bldg C plumbing' })],
  jobs: [job({ id: 'job-a', job_name: 'Bldg A', bid_id: 'bid-a' }), job({ id: 'job-b', job_name: 'Bldg B' })],
}

const ROWS: SiteChangeOrderRow[] = [
  // Bldg A: one on the job, one signed and not on it, both written on the bid.
  row({ id: 'a1', estimate_number: 301, bid_id: 'bid-a', status: 'customer_accepted', total_cents: 215000, created_at: '2026-11-10T16:00:00Z', sent_at: '2026-11-11T16:00:00Z', acceptor_consented_at: '2026-11-26T15:00:00Z', acceptor_printed_name: 'Marla Quist', job_ledger_id: 'job-a', created_by_name: 'Theo Marsh', change_order_fields: { description_of_change: 'Swap two water heaters' } }),
  row({ id: 'a2', estimate_number: 315, bid_id: 'bid-a', status: 'customer_accepted', total_cents: 465000, created_at: '2026-11-28T16:00:00Z', sent_at: '2026-11-29T16:00:00Z', acceptor_consented_at: '2026-12-03T15:00:00Z', acceptor_printed_name: 'Marla Quist', change_order_fields: { description_of_change: 'Lav faucets to the owner’s pick' } }),
  // Bldg B: the field's write-up named the job, so the typed column names it, and nothing else ties it.
  row({ id: 'b1', estimate_number: 321, contract_job_id: 'job-b', status: 'sent', total_cents: 320000, created_at: '2026-12-05T16:00:00Z', sent_at: '2026-12-06T16:00:00Z', customer_email: 'marla@example.com', change_order_fields: { description_of_change: 'Hose bibb at the trash enclosure' } }),
  // Bldg C: a draft and a declined one on a bid with no job.
  row({ id: 'c1', estimate_number: 322, bid_id: 'bid-c', status: 'draft', total_cents: -139000, created_at: '2026-12-06T16:00:00Z', change_order_fields: { description_of_change: 'Delete rooftop hose bibbs' } }),
  row({ id: 'c0', estimate_number: 309, bid_id: 'bid-c', status: 'declined', total_cents: 930000, created_at: '2026-11-14T16:00:00Z', sent_at: '2026-11-14T18:00:00Z', change_order_fields: { description_of_change: 'Upgrade to tankless heaters' } }),
]

const build = (rows: SiteChangeOrderRow[] = ROWS, over: { readOnly?: boolean; billing?: Record<string, ChangeOrderBilling> | null; canBill?: boolean } = {}) =>
  buildSiteChangeOrders({ members: MEMBERS, rows, bidLabel: (b) => `B-${b.id.slice(-1)}`, jobLabel: (j) => `JP-${j.id.slice(-1)}`, now: NOW, ...over })

describe('buildSiteChangeOrders', () => {
  it('is empty on a site with no change order', () => {
    const site = build([])
    expect(site.list.lines).toEqual([])
    expect(site.list.groups).toEqual([])
    expect(site.counts.total).toBe(0)
  })

  it('groups the site by what it waits on, the signed one first', () => {
    const site = build()
    expect(site.list.groups.map((g) => [g.label, g.lines.map((l) => l.key)])).toEqual([
      ['Needs you', ['a2', 'c1']],
      ['Waiting on the customer', ['b1']],
      ['Done', ['a1', 'c0']],
    ])
    expect(site.list.savedCount).toBe(5)
  })

  it('numbers each change order on its own contract', () => {
    const numbers = Object.fromEntries(build().list.lines.map((l) => [l.key, l.number]))
    expect(numbers).toEqual({ a1: 1, a2: 2, b1: 1, c0: 1, c1: 2 })
  })

  it('leads a row with its job, and with its bid when no job carries it', () => {
    const site = build()
    expect(site.places.get('a1')).toMatchObject({ jobId: 'job-a', bidId: 'bid-a', lead: 'JP-a Bldg A', about: { kind: 'job', id: 'job-a' } })
    // Written on the bid with no job of its own: it leads with the one job the bid became.
    expect(site.places.get('a2')).toMatchObject({ jobId: 'job-a', bidId: 'bid-a', lead: 'JP-a Bldg A' })
    expect(site.places.get('b1')).toMatchObject({ jobId: 'job-b', bidId: null, lead: 'JP-b Bldg B' })
    expect(site.places.get('c1')).toMatchObject({ jobId: null, bidId: 'bid-c', lead: 'B-c Bldg C plumbing', about: { kind: 'bid', id: 'bid-c' } })
  })

  it('puts a job’s own change order on the contract of the bid the job came from', () => {
    // Made in Estimates with the job picked and no bid: it is still Bldg A's third.
    const site = build([...ROWS, row({ id: 'a3', estimate_number: 330, job_ledger_id: 'job-a', status: 'draft', created_at: '2026-12-07T16:00:00Z' })])
    expect(site.list.lines.find((l) => l.key === 'a3')?.number).toBe(3)
    expect(site.places.get('a3')).toMatchObject({ bidId: 'bid-a', jobId: 'job-a' })
  })

  it('reads the job a row names off the typed column, and off the job it is on for a row read before the column', () => {
    expect(siteChangeOrderJobId({ contract_job_id: 'job-a', job_ledger_id: null })).toBe('job-a')
    expect(siteChangeOrderJobId({ job_ledger_id: 'job-a' })).toBe('job-a')
    expect(siteChangeOrderJobId({ contract_job_id: null, job_ledger_id: null })).toBeNull()
  })

  it('lands a row the typed column names where the row with no name landed: on its bid’s contract, led by the job', () => {
    // Written on the bid while the bid had one job, so the database named that job. Same contract, same number, same lead.
    const named = ROWS.map((r) => (r.id === 'a2' ? { ...r, contract_job_id: 'job-a' } : r))
    const site = build(named)
    expect(site.places.get('a2')).toMatchObject({ jobId: 'job-a', bidId: 'bid-a', lead: 'JP-a Bldg A' })
    expect(Object.fromEntries(site.list.lines.map((l) => [l.key, l.number]))).toEqual(Object.fromEntries(build().list.lines.map((l) => [l.key, l.number])))
    expect(site.counts).toEqual(build().counts)
  })

  it('shows a row written on a bid off the site once the job it names is on the site', () => {
    // The bid never joined the site and its one job did: the job's window lists the change order, so the site does.
    const site = build([...ROWS, row({ id: 'b2', estimate_number: 340, bid_id: 'bid-elsewhere', contract_job_id: 'job-b', status: 'draft', created_at: '2026-12-07T16:00:00Z' })])
    expect(site.counts.total).toBe(6)
    expect(site.places.get('b2')).toMatchObject({ jobId: 'job-b', bidId: null, lead: 'JP-b Bldg B', about: { kind: 'job', id: 'job-b' } })
    // It is numbered on the job's contract, after the one the field wrote.
    expect(site.list.lines.find((l) => l.key === 'b2')?.number).toBe(2)
  })

  it('leads a row that names a job off the site with its bid: it is that job’s alone and borrows no other job', () => {
    // Bid A became two jobs and one is on another site. A change order for that one stays on the bid's contract here.
    const site = build([...ROWS, row({ id: 'a4', estimate_number: 341, bid_id: 'bid-a', contract_job_id: 'job-elsewhere', job_ledger_id: 'job-elsewhere', status: 'customer_accepted', created_at: '2026-12-07T16:00:00Z' })])
    expect(site.places.get('a4')).toMatchObject({ jobId: null, bidId: 'bid-a', lead: 'B-a Bldg A plumbing', about: { kind: 'bid', id: 'bid-a' } })
    expect(site.list.lines.find((l) => l.key === 'a4')?.number).toBe(3)
    // A row on the same bid that names no job still leads with the bid's one job on the site.
    expect(site.places.get('a2')).toMatchObject({ jobId: 'job-a' })
  })

  it('leaves out a row whose bid and job are off the site, and counts a row once when two reads bring it', () => {
    const site = build([...ROWS, ROWS[0]!, row({ id: 'x', bid_id: 'bid-elsewhere', job_ledger_id: 'job-elsewhere' })])
    expect(site.counts.total).toBe(5)
  })

  it('counts what needs a person, what waits and what is signed', () => {
    expect(build().counts).toEqual({ total: 5, needsYou: 2, drafts: 1, notOnJob: 1, notOnJobCents: 465000, notBilled: 0, notBilledCents: 0, partBilled: 0, waiting: 1, waitingCents: 320000, signed: 2, signedCents: 680000, done: 2 })
  })

  it('keeps Write it again on the bid: a declined row carries no press here', () => {
    const site = build()
    expect(site.list.lines.find((l) => l.key === 'c0')?.press).toBeNull()
    expect(site.list.lines.find((l) => l.key === 'a2')?.press?.kind).toBe('put_on_job')
    expect(site.list.lines.find((l) => l.key === 'b1')?.press?.kind).toBe('remind')
  })

  it('carries no press at all for the window, which reads and never writes', () => {
    expect(build(ROWS, { readOnly: true }).list.lines.every((l) => l.press === null)).toBe(true)
  })
})

describe('the sum, the strip and the card’s words', () => {
  it('draws the sum one fact a line, the signed one not on a job in amber', () => {
    expect(siteSumLines(build().counts)).toEqual([
      { label: 'Signed on this site (2)', cents: 680000, signed: true },
      { label: 'Signed, not on the job yet (1)', cents: 465000, signed: true, warn: true },
      { label: 'Waiting on the customer (1)', cents: 320000, signed: true, quiet: true },
    ])
  })

  it('leaves the amber and the waiting lines out when nothing is there', () => {
    expect(siteSumLines(build([ROWS[0]!]).counts)).toEqual([{ label: 'Signed on this site (1)', cents: 215000, signed: true }])
  })

  it('says the count on the strip, and in amber how many need a person', () => {
    expect(changeOrdersLookWords(build().counts)).toEqual({ n: 5, count: '5', need: '2 need you' })
    expect(changeOrdersLookWords(build([ROWS[1]!]).counts)).toEqual({ n: 1, count: '1', need: '1 needs you' })
    expect(changeOrdersLookWords(build([ROWS[0]!]).counts)).toEqual({ n: 1, count: '1', need: null })
    expect(changeOrdersCardMeta(build().counts)).toBe('5 on this site')
  })
})

describe('pieceChangeOrderTags', () => {
  const piece = (key: string, bidId: string | null, jobId: string | null): PieceRow =>
    ({ key, name: key, bid: bidId ? MEMBERS.bids.find((b) => b.id === bidId)! : null, job: jobId ? MEMBERS.jobs.find((j) => j.id === jobId)! : null, plans: { set: null, older: false }, waiting: null, done: false, archived: false, rank: 1, activityAt: '' }) as PieceRow

  it('tags each piece with its count and how many need a person', () => {
    const tags = pieceChangeOrderTags(build(), [piece('A', 'bid-a', 'job-a'), piece('B', null, 'job-b'), piece('C', 'bid-c', null)])
    expect(tags.get('A')).toEqual({ count: 2, needsYou: 1, words: '2 CO · 1 needs you' })
    expect(tags.get('B')).toEqual({ count: 1, needsYou: 0, words: '1 CO' })
    expect(tags.get('C')).toEqual({ count: 2, needsYou: 1, words: '2 CO · 1 needs you' })
  })

  it('leaves a piece with none untagged', () => {
    expect(pieceChangeOrderTags(build([ROWS[0]!]), [piece('C', 'bid-c', null)]).size).toBe(0)
  })
})

describe('the count tile and its card', () => {
  it('draws no tile while nothing needs a person or waits', () => {
    expect(changeOrderTileWords(build([ROWS[0]!, ROWS[4]!]).counts)).toBeNull()
  })

  it('leads with what needs a person, in amber', () => {
    expect(changeOrderTileWords(build().counts)).toEqual({ cap: 'Change orders', value: '2 need you', sub: '1 signed, not on the job · 1 draft · 1 with the customer', tone: 'amber' })
  })

  it('says what waits on the customer when nothing needs a person', () => {
    expect(changeOrderTileWords(build([ROWS[2]!]).counts)).toEqual({ cap: 'Change orders', value: '1 waiting', sub: 'on the customer' })
  })

  it('lists the open ones in the card, each a door to its change order, and folds the done', () => {
    const card = changeOrderCountCard(build(), money)
    expect(card.head).toBe('2 change orders need you')
    expect(card.groups.map((g) => [g.label, g.state, g.rows.map((r) => r.number)])).toEqual([
      ['Needs you', '2', ['CO 2', 'CO 2']],
      ['Waiting on the customer', '1', ['CO 1']],
    ])
    expect(card.groups[0]!.rows[0]).toMatchObject({ door: { kind: 'changeOrder', estimateNumber: 315 }, name: 'JP-a Bldg A · Lav faucets to the owner’s pick', value: '+$4,650', meta: 'Signed' })
    expect(card.groups[0]!.rows[1]).toMatchObject({ value: '−$1,390', meta: 'Draft' })
    expect(card.folded).toBe('2 done')
    expect(card.foot).toEqual({ door: 'changeOrders', label: 'Go to Change orders ›', note: null })
    expect(card.empty).toBeNull()
  })

  it('carries no amount for a reader who does not read the site’s money', () => {
    const card = changeOrderCountCard(build(), null)
    expect(card.groups.flatMap((g) => g.rows).every((r) => r.value === null)).toBe(true)
  })

  it('says and N more past the cap', () => {
    const many = Array.from({ length: 11 }, (_, i) => row({ id: `d${i}`, estimate_number: 400 + i, bid_id: 'bid-c', status: 'draft', created_at: `2026-12-0${(i % 7) + 1}T1${i % 10}:00:00Z` }))
    const card = changeOrderCountCard(build(many), null)
    expect(card.groups[0]!.rows).toHaveLength(8)
    expect(card.more).toBe(3)
  })
})

describe('changeOrderHistoryLines', () => {
  it('writes a line when a change order is written, sent and signed, about its job', () => {
    const lines = changeOrderHistoryLines(build([ROWS[0]!]), money)
    expect(lines.map((l) => [l.verb, l.at, l.by])).toEqual([
      ['Change order written', '2026-11-10T16:00:00Z', 'Theo Marsh'],
      ['Change order sent', '2026-11-11T16:00:00Z', null],
      ['Change order signed', '2026-11-26T15:00:00Z', 'Marla Quist'],
    ])
    expect(lines.every((l) => l.kind === 'change_order' && l.about.kind === 'job' && l.about.id === 'job-a')).toBe(true)
    expect(lines[0]!.detail).toBe('CO 1 · Swap two water heaters · +$2,150')
    expect(new Set(lines.map((l) => l.id)).size).toBe(3)
  })

  it('writes no signed line for one the customer declined, and no amount without the money', () => {
    const lines = changeOrderHistoryLines(build([ROWS[4]!]), null)
    expect(lines.map((l) => l.verb)).toEqual(['Change order written', 'Change order sent'])
    expect(lines[0]!.detail).toBe('CO 1 · Upgrade to tankless heaters')
    expect(lines[0]!.about).toMatchObject({ kind: 'bid', id: 'bid-c' })
  })
})

describe('signedMoneyWords', () => {
  it('leads an amount with its sign', () => {
    expect(signedMoneyWords(465000, money)).toBe('+$4,650')
    expect(signedMoneyWords(-139000, money)).toBe('−$1,390')
  })
})

describe('the GC desk’s change orders on a site (PR 6)', () => {
  const gcLines = gcDeskChangeOrderLines({
    projects: [
      { id: 'p-b', billing_job_id: 'job-b' },
      { id: 'p-x', billing_job_id: 'job-not-on-site' },
    ],
    rows: [
      { id: 'g1', project_id: 'p-b', number: 2, description: 'Owner adds a dog wash station', status: 'sent', sent_on: '2026-12-05', answered_on: null, days: 6, price: 18400 },
      { id: 'g2', project_id: 'p-x', number: 1, description: 'Elsewhere', status: 'draft', sent_on: null, answered_on: null, days: 0, price: 100 },
    ],
    money: true,
    now: NOW,
  })

  it('leads each line with its job, as the site’s own rows do, and leaves out a job that is not shown', () => {
    const got = siteGcDeskLines({ members: MEMBERS, lines: gcLines, jobLabel: (j) => `JP-${j.id.slice(-1)}` })
    expect(got.lines.map((l) => l.key)).toEqual(['gc:g1'])
    expect([...got.leads]).toEqual([['gc:g1', 'JP-b Bldg B']])
  })

  it('counts them apart in the card’s words and with the rest on the strip, and never in what needs a person', () => {
    expect(changeOrdersCardMeta(build().counts, 2)).toBe('5 on this site · 2 on the GC desk')
    expect(changeOrdersCardMeta(build([]).counts, 1)).toBe('1 on the GC desk')
    expect(changeOrdersCardMeta(build([]).counts)).toBe('0 on this site')
    expect(changeOrdersLookWords(build().counts, 2)).toEqual({ n: 7, count: '7', need: '2 need you' })
    expect(changeOrdersLookWords(build([]).counts, 1)).toEqual({ n: 1, count: '1', need: null })
  })
})

describe('a change order on a job and its bill (PR 8)', () => {
  // a1 is on job-a. A second one on the same job has some lines on a bill.
  const A3 = row({ id: 'a3', estimate_number: 317, bid_id: 'bid-a', status: 'customer_accepted', total_cents: 90000, created_at: '2026-11-12T16:00:00Z', sent_at: '2026-11-13T16:00:00Z', acceptor_consented_at: '2026-11-20T15:00:00Z', job_ledger_id: 'job-a', change_order_fields: { description_of_change: 'Floor drain at the mech room' } })
  const BILL_2 = { id: 'inv-2', name: 'bill 2', draft: false, paid: false }
  const OPEN: ChangeOrderBilling = { kind: 'open', lineCount: 2, openLineIds: ['l1', 'l2'] }
  const PART: ChangeOrderBilling = { kind: 'part', lineCount: 3, openLineIds: ['l5'], bills: [BILL_2] }
  const BILLED: ChangeOrderBilling = { kind: 'billed', lineCount: 2, bills: [BILL_2], paid: false }

  it('leaves an unavailable billing read out of the Done count and flags the site summary', () => {
    const site = build([A3], { billing: null })
    expect(site.list.lines[0]).toMatchObject({ state: 'on_job', press: null, billing: null })
    expect(site.counts).toMatchObject({ done: 0, notBilled: 0, billingUnavailable: true })
    expect(changeOrderTileWords(site.counts)?.sub).toBe('Billing unavailable')
    expect(changeOrdersLookWords(site.counts).need).toBe('Billing unavailable')
    expect(changeOrderCountCard(site, money)).toMatchObject({ head: 'Billing unavailable', folded: null, empty: null })
    expect(build([A3], { billing: {} }).counts.done).toBe(1)
    expect(build([A3]).counts.done).toBe(1)
  })

  it('moves one on a job with lines on no bill up to Needs you, with Bill it, and counts it', () => {
    const site = build(ROWS, { billing: { a1: OPEN } })
    const a1 = site.list.lines.find((l) => l.key === 'a1')!
    expect([a1.state, a1.group, a1.press?.kind]).toEqual(['on_job', 'you', 'bill_it'])
    expect(site.counts).toMatchObject({ needsYou: 3, notBilled: 1, notBilledCents: 215000, partBilled: 0, signed: 2, signedCents: 680000, done: 1 })
  })

  it('reads Billed once every line is on a bill that went out, still counted as signed, and needs nobody', () => {
    const site = build(ROWS, { billing: { a1: BILLED } })
    const a1 = site.list.lines.find((l) => l.key === 'a1')!
    expect([a1.state, a1.group, a1.press?.kind, a1.press?.label]).toEqual(['billed', 'done', 'open_bill', 'Open bill 2'])
    expect(site.counts).toMatchObject({ needsYou: 2, notBilled: 0, signed: 2, signedCents: 680000 })
  })

  it('reads one put on its job before a line remembered it as unknown: no claim, no press, no count', () => {
    const site = build(ROWS, { billing: {} })
    const a1 = site.list.lines.find((l) => l.key === 'a1')!
    expect([a1.state, a1.group, a1.press, a1.billing?.kind]).toEqual(['on_job', 'done', null, 'unknown'])
    expect(site.counts.notBilled).toBe(0)
  })

  it('keeps the words and drops Bill it and the bill’s door for a reader the Job window is closed to', () => {
    const site = build(ROWS, { billing: { a1: OPEN }, canBill: false })
    const a1 = site.list.lines.find((l) => l.key === 'a1')!
    expect([a1.group, a1.press]).toEqual(['you', null])
    expect(site.list.lines.find((l) => l.key === 'a2')?.press?.kind).toBe('put_on_job')
    expect(build(ROWS, { billing: { a1: BILLED }, canBill: false }).list.lines.find((l) => l.key === 'a1')?.press).toBeNull()
  })

  it('turns the amber line into Signed, not billed yet: the one not on a job and the one on a job with no bill', () => {
    expect(siteSumLines(build(ROWS, { billing: { a1: OPEN } }).counts)).toEqual([
      { label: 'Signed on this site (2)', cents: 680000, signed: true },
      { label: 'Signed, not billed yet (2)', cents: 680000, signed: true, warn: true },
      { label: 'Waiting on the customer (1)', cents: 320000, signed: true, quiet: true },
    ])
  })

  it('keeps the narrower name while no line says not billed, and draws no amber line once all is billed', () => {
    expect(siteSumLines(build(ROWS, { billing: {} }).counts)[1]?.label).toBe('Signed, not on the job yet (1)')
    expect(siteSumLines(build([ROWS[0]!], { billing: { a1: BILLED } }).counts)).toEqual([{ label: 'Signed on this site (1)', cents: 215000, signed: true }])
  })

  it('says not all billed when one has lines on a bill already, and counts the whole change order', () => {
    const counts = build([...ROWS, A3], { billing: { a1: OPEN, a3: PART } }).counts
    expect(counts).toMatchObject({ notBilled: 2, notBilledCents: 305000, partBilled: 1 })
    expect(siteSumLines(counts)[1]).toEqual({ label: 'Signed, not all billed yet (3)', cents: 770000, signed: true, warn: true })
  })

  it('names the ones not billed on the tile, and tags the piece with one more that needs a person', () => {
    const site = build(ROWS, { billing: { a1: OPEN } })
    expect(changeOrderTileWords(site.counts)).toEqual({ cap: 'Change orders', value: '3 need you', sub: '1 signed, not on the job · 1 not billed · 1 draft · 1 with the customer', tone: 'amber' })
    const pieceA = { key: 'job:job-a', job: MEMBERS.jobs[0]!, bid: MEMBERS.bids[0]! } as unknown as PieceRow
    expect(pieceChangeOrderTags(site, [pieceA]).get('job:job-a')).toEqual({ count: 2, needsYou: 2, words: '2 CO · 2 need you' })
  })

  it('writes History’s signed line for a billed one too', () => {
    const lines = changeOrderHistoryLines(build(ROWS, { billing: { a1: BILLED } }), money)
    expect(lines.some((l) => l.id === 'co-signed:a1')).toBe(true)
  })
})
