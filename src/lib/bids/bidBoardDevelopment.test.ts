import { describe, expect, it } from 'vitest'
import {
  BID_BOARD_DEVELOPMENT_FILTER_NONE,
  bidDevelopmentName,
  bidMatchesDevelopmentQuery,
  bidsDrawnOnTheBoard,
  developmentFilterLabel,
  filterBidsByDevelopment,
} from './bidBoardDevelopment'

const harlow = { id: 'dev-h', name: 'Harlow Ranch' }
const ash = { id: 'dev-a', name: 'ash creek' }

const bids = [
  { id: 'b1', development: harlow },
  { id: 'b2', development: ash },
  { id: 'b3', development: harlow },
  { id: 'b4', development: null },
  { id: 'b5' },
]

describe('bidDevelopmentName', () => {
  it('prints the trimmed name, an em dash for a blank one, null for none', () => {
    expect(bidDevelopmentName({ development: { id: 'd', name: '  Harlow Ranch ' } })).toBe('Harlow Ranch')
    expect(bidDevelopmentName({ development: { id: 'd', name: '   ' } })).toBe('—')
    expect(bidDevelopmentName({ development: null })).toBeNull()
    expect(bidDevelopmentName({})).toBeNull()
  })
})

describe('bidsDrawnOnTheBoard', () => {
  const row = (id: string, over: { outcome?: string | null; bid_date_sent?: string | null; working_board_archived_at?: string | null } = {}) => ({ id, outcome: null, bid_date_sent: null, working_board_archived_at: null, ...over })

  it('keeps every bid a section draws, and leaves out an unsent bid archived off the working board', () => {
    const board = [
      row('unsent'),
      row('unsent-archived', { working_board_archived_at: '2026-05-15T11:07:30Z' }),
      row('pending', { bid_date_sent: '2026-08-27' }),
      row('pending-archived', { bid_date_sent: '2026-08-27', working_board_archived_at: '2026-09-01T00:00:00Z' }),
      row('won', { outcome: 'won' }),
      row('started', { outcome: 'started_or_complete', working_board_archived_at: '2026-09-01T00:00:00Z' }),
      row('lost', { outcome: 'lost' }),
    ]
    expect(bidsDrawnOnTheBoard(board).map((b) => b.id)).toEqual(['unsent', 'pending', 'pending-archived', 'won', 'started', 'lost'])
  })

  it('is empty for an empty board', () => {
    expect(bidsDrawnOnTheBoard([])).toEqual([])
  })
})

describe('filterBidsByDevelopment', () => {
  it('no filter keeps every bid', () => {
    expect(filterBidsByDevelopment(bids, null).map((b) => b.id)).toEqual(['b1', 'b2', 'b3', 'b4', 'b5'])
    expect(filterBidsByDevelopment(bids, '').map((b) => b.id)).toEqual(['b1', 'b2', 'b3', 'b4', 'b5'])
  })

  it('one development keeps its bids', () => {
    expect(filterBidsByDevelopment(bids, 'dev-h').map((b) => b.id)).toEqual(['b1', 'b3'])
  })

  it('No development set keeps the bids still needing one', () => {
    expect(filterBidsByDevelopment(bids, BID_BOARD_DEVELOPMENT_FILTER_NONE).map((b) => b.id)).toEqual(['b4', 'b5'])
  })
})

describe('bidMatchesDevelopmentQuery', () => {
  it('matches part of the name without regard to case, never a blank query or a bid with none', () => {
    expect(bidMatchesDevelopmentQuery({ development: harlow }, 'harlow')).toBe(true)
    expect(bidMatchesDevelopmentQuery({ development: harlow }, '  RANCH ')).toBe(true)
    expect(bidMatchesDevelopmentQuery({ development: harlow }, 'gray fox')).toBe(false)
    expect(bidMatchesDevelopmentQuery({ development: harlow }, '')).toBe(false)
    expect(bidMatchesDevelopmentQuery({ development: null }, 'harlow')).toBe(false)
  })
})

describe('developmentFilterLabel', () => {
  it('names the development, the no-development words, or a plain fallback', () => {
    const options = [
      { id: 'dev-a', name: 'ash creek' },
      { id: 'dev-h', name: 'Harlow Ranch' },
    ]
    expect(developmentFilterLabel('dev-h', options)).toBe('Harlow Ranch')
    expect(developmentFilterLabel(BID_BOARD_DEVELOPMENT_FILTER_NONE, options)).toBe('No development set')
    expect(developmentFilterLabel('gone', options)).toBe('Development')
  })
})
