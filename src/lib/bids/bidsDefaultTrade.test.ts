import { describe, expect, it } from 'vitest'
import { defaultBidsTradeId, seatTradesForRole, tradesForSeat } from './bidsDefaultTrade'

const TYPES = [
  { id: 'hv', name: 'HVAC' },
  { id: 'el', name: 'Electrical' },
  { id: 'pl', name: 'Plumbing' },
]

describe('tradesForSeat', () => {
  it('offers every trade to a seat held to none', () => {
    expect(tradesForSeat(TYPES, {}).map((t) => t.id)).toEqual(['hv', 'el', 'pl'])
    expect(tradesForSeat(TYPES, { estimator: [] }).map((t) => t.id)).toEqual(['hv', 'el', 'pl'])
  })

  it('offers a held seat its own trades, in the trades’ order', () => {
    expect(tradesForSeat(TYPES, { estimator: ['pl', 'hv'] }).map((t) => t.id)).toEqual(['hv', 'pl'])
    expect(tradesForSeat(TYPES, { superintendent: ['el'] }).map((t) => t.id)).toEqual(['el'])
  })

  it('falls back to every trade when the seat’s list matches none', () => {
    expect(tradesForSeat(TYPES, { primary: ['gone'] }).map((t) => t.id)).toEqual(['hv', 'el', 'pl'])
  })
})

describe('defaultBidsTradeId', () => {
  it('starts on the one trade a seat has', () => {
    expect(defaultBidsTradeId([{ id: 'hv', name: 'HVAC' }])).toBe('hv')
  })

  it('starts on Plumbing, then Electrical, then the first', () => {
    expect(defaultBidsTradeId(TYPES)).toBe('pl')
    expect(defaultBidsTradeId(TYPES.slice(0, 2))).toBe('el')
    expect(defaultBidsTradeId([{ id: 'hv', name: 'HVAC' }, { id: 'fp', name: 'Fire' }])).toBe('hv')
  })

  it('has no trade to start on when none is offered', () => {
    expect(defaultBidsTradeId([])).toBeNull()
  })
})

describe('seatTradesForRole', () => {
  const lists = { estimator_service_type_ids: ['pl'], primary_service_type_ids: ['el'], superintendent_service_type_ids: [] }

  it('reads the list of the seat’s own role and no other', () => {
    expect(seatTradesForRole('estimator', lists)).toEqual({ estimator: ['pl'], primary: null, superintendent: null })
    expect(seatTradesForRole('primary', lists)).toEqual({ estimator: null, primary: ['el'], superintendent: null })
    expect(seatTradesForRole('assistant', lists)).toEqual({ estimator: null, primary: null, superintendent: null })
  })

  it('reads an empty list as held to none', () => {
    expect(seatTradesForRole('superintendent', lists).superintendent).toBeNull()
    expect(seatTradesForRole('estimator', null).estimator).toBeNull()
  })
})
