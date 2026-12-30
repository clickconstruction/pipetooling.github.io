import { expect, it } from 'vitest'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AstraFleet } from './astraFleet'
import { questionForBid } from './teamQuestions'

const bid = {
  id: 'b',
  estimator_id: 'a',
  robot_way: 'beside',
} as BidWithBuilder
const fleet = {
  teamQuestions: [{ id: 'b', owner: 'a', question: 'Which detail?' }],
  rows: [],
} as unknown as AstraFleet

it('reads only matching released questions, even with no personal queue', () => {
  expect(questionForBid(fleet, bid)).toBe('Which detail?')
  expect(questionForBid(undefined, bid)).toBeNull()
  expect(questionForBid({ ...fleet, teamQuestions: undefined }, bid)).toBeNull()
  for (const change of [
    { id: 'other' },
    { estimator_id: 'other' },
    { robot_way: 'blind' },
    { robot_opt_out: true },
    { astra_end_only: true },
    { bid_date_sent: '2026-12-30' },
    { working_board_archived_at: 'today' },
    { twin_source_bid_id: 'other' },
    { adopted_into_bid_id: 'other' },
  ]) {
    expect(questionForBid(fleet, { ...bid, ...change })).toBeNull()
  }
  for (const change of [
    { state: 'waiting', hidden: true },
    { state: 'stale' },
    { state: 'queued' },
  ]) {
    expect(
      questionForBid(
        { ...fleet, rows: [{ id: 'b', ...change }] } as AstraFleet,
        bid,
      ),
    ).toBeNull()
  }
})
