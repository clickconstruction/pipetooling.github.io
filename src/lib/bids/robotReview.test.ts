import { expect, it } from 'vitest'
import type { AstraBid, AstraEstimate, AstraDraft } from './astraBid'
import { roomLabels, noteAsk, quoteLine, releasedResult, robotReview, reviewStart, setupSteps } from './robotReview'

const result = {
  kind: 'draft' as const,
  lines: [],
  assumptions: 'Existing water meter',
  exclusions: 'No impact fees included',
  uncertainty: 'P1 conflicts with P2',
}
const bid = {
  plans_link: null,
  estimator_id: null,
  plans_robot_readable: null,
  robot_opt_out: false,
  distance_from_office: null,
  bid_date_sent: null,
  outcome: null,
  working_board_archived_at: null,
  adopted_into_bid_id: null,
}

it('requires released current work, even when a hidden response has a payload', () => {
  const view: AstraBid = { event: 'x', enabled: true, state: 'review', result }
  for (const change of [
    { training: true },
    { visibility: 'later' },
    { visibility: 'end' },
    { state: 'stale' },
    { state: 'held' },
    { state: 'running' },
    { state: 'reassigned' },
    { state: 'cancelled' },
  ] as const)
    expect(releasedResult({ ...view, ...change })).toBeNull()
  expect(releasedResult(null)).toBeNull()
  expect(releasedResult({ ...view, closed: true })).toBe(result)
  expect(releasedResult({ ...view, visibility: 'beside' })).toBe(result)
})

it('keeps both passes and negative fee references without deciding responsibility', () => {
  const estimate = {
    items: [
      {
        item: 'Sink',
        qty: 4,
        unit: 'ea',
        page: 2,
        method: 'modeled',
        match: 'proxy',
        rate: 99,
        source: 'P2 Room 3',
      },
    ],
    sheets: ['P1', 'P2'],
    uncertainty: 'Verify room 3',
    exclusions: result.exclusions,
    assumptions: 'New service',
  } as AstraEstimate
  const review = robotReview({ ...result, estimate }, ['Which tap size?'])
  expect(review.fees.map((n) => n.text)).toEqual([result.exclusions])
  expect(review.conflicts.map((n) => n.text)).toEqual([result.uncertainty])
  expect(review.notes.map((n) => n.text)).toEqual([
    'Which tap size?',
    'Verify room 3',
    result.uncertainty,
    result.exclusions,
    'New service',
    result.assumptions,
  ])
  expect(review.flagged).toBe(1)
  expect(quoteLine(review.lines[0]!)).toBe('Sink · 4 ea · PDF page 2 · verify quantity and specification')
  expect(noteAsk(review.conflicts[0]!)).toContain('P1 / P2')
  expect(noteAsk({ label: 'Verify', text: 'Our rate is $99. What margin should we use?' })).not.toMatch(
    /99|margin/,
  )
  expect(robotReview(null).fees).toEqual([])
})

it('distinguishes missing plans from access, assignment and other trades', () => {
  expect(setupSteps(bid, 'Plumbing').join()).toMatch(/plans link.*Assign.*mileage/)
  expect(
    setupSteps({ ...bid, plans_link: 'file', plans_robot_readable: false }, 'Plumbing').join(),
  ).toContain('sharing')
  expect(setupSteps(bid, 'Electrical')).toEqual(['Astra currently estimates plumbing bids only.'])
})

it('puts unpriced fixtures first and keeps internal amounts out of supplier requests', () => {
  const fixture = { name: 'Lav', page: 1, source: 'P1', book: null, count: 1 }
  const review = robotReview({ ...result, lines: [
    { ...fixture, amount: 850, rate: 850 },
    { ...fixture, name: 'Sink $250 margin', amount: null, rate: null },
  ] })
  expect(review.lines[0]?.flag).toBe('Unpriced')
  expect(quoteLine(review.lines[0]!)).not.toMatch(/250|margin/)
  expect(quoteLine(review.lines[1]!)).not.toContain('850')
  expect(setupSteps({ ...bid, distance_from_office: '9999' }, 'Plumbing').join()).toContain('job site')
})

it('filters only explicitly identified rooms and preserves shared scope', () => {
  expect(roomLabels('P1 Room 12A and RM. #22, Room 12a')).toEqual(['12A','22'])
  expect(roomLabels('P1 detail 5, sheet A-4, fixture 203')).toEqual([])
})

it('distinguishes missing evidence from a discrepancy, verified pricing matches and old work', () => {
  const base = { name: 'Sink', count: 2, page: 1, source: 'P1', rate: 5, amount: 10, book: null }
  const check = { ...base, planCheck: { comparison: 'P1 shows two sinks.' } }
  const review = robotReview({ ...result, uncertainty: '', lines: [base,check] })
  expect(review.flagged).toBe(1)
  expect(review.lines[0]?.census).toBe(check)
  expect(review.conflicts).toEqual([])
  expect(review.lines[1]?.flag).toBe('')
})

it('points the estimator at the most important available check', () => {
  const fixture = { name:'Sink', page:1, source:'P1', count:1, amount:12, rate:12, book:null }
  const draft = { ...result, uncertainty:'', lines:[fixture] }
  const start = (d: AstraDraft) => reviewStart(d, robotReview(d))
  expect(start(draft).target).toBe('fixtures')
  expect(start({ ...draft, lines:[] }).target).toBe('plans')
  expect(start({ ...draft, uncertainty:'P1 conflicts with P2' }).target).toBe('conflicts')
  expect(start({ ...draft, lines:[{ ...fixture, rate:null }] }).title).toMatch(/unpriced/)
  expect(start({ ...draft, lines:[{ ...fixture, rate:null, planCheck:{
    discrepancy:'Counts differ', priority:{ discrepancy:'resolve' },
  } }] }).title).toMatch(/before pricing/)
  const estimate = { items:[{ method:'counted', match:'direct', item:'Sink', source:'P1' }], sheets:[] } as unknown as AstraEstimate
  expect(start({ ...draft, estimate }).target).toBe('estimate')
  expect(start({ ...draft, estimate:{...estimate, items:[{ ...estimate.items[0]!, method:'modeled' }]}}).target).toBe('flags')
})
