import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { canPutOnBid, notOnJobWords, putOnBidConfirmWords, putOnBidHeldWords, putOnJobConfirmWords, putOnJobDoneWords, putOnJobPayload, putOnJobPlan } from './changeOrderOnJob'

describe('where Put on job can go without a search', () => {
  it('is the one job made from the bid', () => {
    expect(putOnJobPlan([{ id: 'job-1' }])).toEqual({ kind: 'one', job: { id: 'job-1' } })
  })

  it('is nowhere when the bid has no job, and a pick when it has several', () => {
    expect(putOnJobPlan([])).toEqual({ kind: 'none' })
    expect(putOnJobPlan([{ id: 'a' }, { id: 'b' }])).toEqual({ kind: 'several', count: 2 })
  })
})

describe('what the apply sends', () => {
  const LINES = [
    { line_item: 'Reroute main', description: 'at the footing', quantity: 1, unit_price_cents: 1250000, amount_cents: 1250000 },
    { line_item: 'Credit', description: 'hose bibbs', quantity: 1, unit_price_cents: -62500, amount_cents: -62500 },
  ]

  it('is the lines as Specific Work, credits kept, and their net', () => {
    const payload = putOnJobPayload({ line_items_snapshot: LINES, total_cents: 1187500 })
    expect(payload.fixtures.map((f) => f.name)).toEqual(['Reroute main', 'Credit'])
    expect(payload.fixtures[1]?.line_unit_price).toBe(-625)
    expect(payload.netCents).toBe(1187500)
  })

  it('is the estimate’s total when it has no lines, as the database function reads it', () => {
    expect(putOnJobPayload({ line_items_snapshot: [], total_cents: 40000 })).toEqual({ fixtures: [], netCents: 40000 })
    expect(putOnJobPayload({ line_items_snapshot: null, total_cents: null })).toEqual({ fixtures: [], netCents: 0 })
  })
})

describe('the confirm before a change order goes on a job', () => {
  it('names the change order, the job, the lines and what the price moves by, and its press names the act', () => {
    const words = putOnJobConfirmWords({ number: 2, jobWords: 'JP2231', lineCount: 3, netCents: 1187500 })
    expect(words.title).toBe('Put change order 2 on JP2231?')
    expect(words.message).toBe('Its 3 lines join the job’s Specific Work. The job price goes up by $11,875.00. A change order goes on one job, once.')
    expect(words.confirmLabel).toBe('Put on job JP2231')
  })

  it('counts one line as one, none as none, and a credit as a credit', () => {
    expect(putOnJobConfirmWords({ number: 1, jobWords: 'JP1', lineCount: 1, netCents: -139000 }).message).toContain('Its 1 line joins the job’s Specific Work. The job price goes down by $1,390.00.')
    expect(putOnJobConfirmWords({ number: null, jobWords: 'JP1', lineCount: 0, netCents: 0 }).message).toContain('It has no lines to add. The job price does not move.')
    expect(putOnJobConfirmWords({ number: null, jobWords: 'JP1', lineCount: 0, netCents: 0 }).title).toBe('Put this change order on JP1?')
  })

  it('says where it went afterwards', () => {
    expect(putOnJobDoneWords(2, 'JP2231')).toBe('Change order 2 is on JP2231.')
    expect(putOnJobDoneWords(null, 'JP2231')).toBe('The change order is on JP2231.')
  })

  it('names the job a signed row is not on yet, or says the job when none is known', () => {
    expect(plainSentence(notOnJobWords('JP2231'))).toBe('not on JP2231 yet')
    expect(notOnJobWords('JP2231')).toContain('⟪job|JP2231⟫')
    expect(notOnJobWords(null)).toBe('not on the job yet')
    expect(notOnJobWords('  ')).toBe('not on the job yet')
  })
})

describe('putting a change order on a bid', () => {
  it('is offered on a draft and a signed one, which the database lets a person change', () => {
    expect(canPutOnBid('draft')).toBe(true)
    expect(canPutOnBid('customer_accepted')).toBe(true)
    expect(canPutOnBid('sent')).toBe(false)
    expect(canPutOnBid('declined')).toBe(false)
    expect(canPutOnBid(null)).toBe(false)
  })

  it('says when a sent one can take a bid, and nothing on one that can now', () => {
    expect(putOnBidHeldWords('sent')).toBe('It can go on a bid once the customer signs it.')
    expect(putOnBidHeldWords('draft')).toBe('')
    expect(putOnBidHeldWords('declined')).toBe('')
  })

  it('confirms with the bid named, and says the job follows when the change order is on one', () => {
    const off = putOnBidConfirmWords({ bidWords: 'BP412 Cedar Hollow', onJob: false })
    expect(off.title).toBe('Put this change order on BP412 Cedar Hollow?')
    expect(off.message).toContain('takes its number on the contract')
    expect(off.confirmLabel).toBe('Put on this bid')
    expect(putOnBidConfirmWords({ bidWords: 'BP412', onJob: true }).message).toContain('The job it is on takes this bid too, when the job names none.')
  })
})
