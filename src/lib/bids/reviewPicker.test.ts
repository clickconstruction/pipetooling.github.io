import { expect, it } from 'vitest'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { astraLine, type AstraFleet, type AstraRow } from './astraFleet'
import { reviewSummary, type PickerReview } from './reviewPicker'

const bid = { id: 'a', estimator_id: 'me', robot_way: 'beside' } as BidWithBuilder
const row: AstraRow = {
  id: 'a',
  mine: true,
  state: 'waiting',
  step: 'takeoff',
  updated: null,
  position: null,
  queuedAt: null,
  answered: false,
}
const fleet: AstraFleet = {
  checker: 'enabled',
  checkedAt: null,
  asOf: '2026-12-30T12:00:00Z',
  busy: false,
  queued: 0,
  blocked: 1,
  review: 0,
  recovery: 0,
  rows: [row],
  teamQuestions: [
    { id: 'a', owner: 'me', question: 'Verify drain?' },
    { id: 'b', owner: 'me', question: 'Different bid?' },
  ],
}
const source: PickerReview = {
  userId: 'me',
  restricted: false,
  trainingIds: [],
  capped: false,
  lineFor: () => astraLine(fleet, row),
  reads: { questions: 'read', work: 'read', astra: 'read' },
  refresh: () => {},
  questions: new Map([
    [
      'a',
      ['Verify drain? ', 'Which plans?'].map((question, i) => ({
        id: String(i),
        question,
        topic: null,
        created_at: '',
      })),
    ],
  ]),
}
it('uses the board bar and counts each visible follow-up once on its own bid', () => {
  const summary = reviewSummary(bid, source, fleet, row)
  expect(summary).toMatchObject({
    label: 'Takeoff paused',
    questions: ['Verify drain?', 'Which plans?'],
    bar: astraLine(fleet, row).bar,
  })
  expect(reviewSummary(bid, { ...source, userId: 'peer' }, { ...fleet, rows: [] })).toMatchObject({
    label: 'Awaiting answer',
    bar: null,
    questions: ['Verify drain?'],
  })
  expect(reviewSummary({ ...bid, estimator_id: 'new' }, source, fleet, row).questions).toBeNull()
})
it('closes the preview for blind, end-only, opted out, training, read-only and hidden work', () => {
  for (const change of [
    { robot_way: 'blind' },
    { astra_end_only: true },
    { robot_opt_out: true },
    { twin_source_bid_id: 'other' },
  ]) {
    expect(reviewSummary({ ...bid, ...change }, source, fleet, row)).toMatchObject({
      bar: null,
      questions: null,
    })
  }
  for (const change of [
    { restricted: true },
    { trainingIds: ['me'] },
    { trainingIds: null },
    { userId: undefined },
  ]) {
    expect(reviewSummary(bid, { ...source, ...change }, fleet, row)).toMatchObject({
      bar: null,
      questions: null,
    })
  }
  expect(reviewSummary(bid, source, fleet, { ...row, hidden: true })).toMatchObject({
    bar: null,
    questions: null,
  })
})
it('keeps a missing, partial or unread count distinct from a confirmed zero', () => {
  const empty = { ...source, questions: new Map(), reads: { ...source.reads } }
  expect(reviewSummary(bid, empty, undefined, row).questions).toBeNull()
  expect(reviewSummary(bid, empty, undefined, { ...row, state: 'running' }).questions).toEqual([])
  expect(
    reviewSummary(bid, { ...empty, capped: true }, undefined, { ...row, state: 'running' }).questions,
  ).toBeNull()
  expect(
    reviewSummary(bid, { ...source, reads: { ...source.reads, questions: 'reading' } }, fleet, row).questions,
  ).toEqual(['Verify drain?'])
  expect(
    reviewSummary(bid, { ...source, reads: { ...source.reads, astra: 'reading' } }, fleet, row),
  ).toMatchObject({ questions: null, bar: null })
})
it('separates a draft, count check, stale plans, active pricing and approval', () => {
  for (const [state, priced, label, ready] of [
    ['review', true, 'Ready to review', true],
    ['review', false, 'Review counts', true],
    ['stale', true, 'Check plans', false],
    ['running', false, 'Pricing', false],
    ['approved', true, 'Bid approved', false],
  ] as const) {
    const current = { ...row, state, priced, step: 'pricing' }
    const view = reviewSummary(
      bid,
      { ...source, lineFor: () => astraLine(fleet, current) },
      undefined,
      current,
    )
    expect(view.label).toBe(label)
    expect(view.tone === 'ready').toBe(ready)
    expect(view.bar).toEqual(astraLine(fleet, current).bar)
  }
})
