import { describe, expect, it } from 'vitest'

import { lienDeskFactsMoved, lienDeskFactsOf } from './lienDeskFacts'

const job = (over: Record<string, unknown> = {}) => ({ id: 'j1', gc_customer_id: 'gc-1', lien_contract_ended_on: '2026-11-20', lien_contract_ended_how: 'complete', lien_retainage_held: 1250, lien_last_work_on: null, uncollectible_at: null, ...over })

describe('lienDeskFacts (finding 878)', () => {
  it('the same facts read twice have not moved', () => {
    expect(lienDeskFactsMoved(lienDeskFactsOf([job()]), lienDeskFactsOf([job()]))).toBe(false)
  })

  it('each fact the desk’s lists are built on moves it', () => {
    const before = lienDeskFactsOf([job()])
    for (const over of [{ lien_contract_ended_on: '2026-11-25' }, { lien_contract_ended_on: null }, { lien_contract_ended_how: 'terminated' }, { lien_retainage_held: 0 }, { gc_customer_id: null }, { lien_last_work_on: '2026-11-18' }, { uncollectible_at: '2026-12-01T00:00:00Z' }]) {
      expect(lienDeskFactsMoved(before, lienDeskFactsOf([job(over)]))).toBe(true)
    }
  })

  it('a fact the desk does not read moves nothing, and an amount read as text is the same amount', () => {
    const before = lienDeskFactsOf([job()])
    expect(lienDeskFactsMoved(before, lienDeskFactsOf([job({ job_name: 'Renamed' })]))).toBe(false)
    expect(lienDeskFactsMoved(before, lienDeskFactsOf([job({ lien_retainage_held: '1250.00' })]))).toBe(false)
  })

  it('a job that joins or leaves the list moves nothing', () => {
    const one = lienDeskFactsOf([job()])
    const two = lienDeskFactsOf([job(), job({ id: 'j2', lien_contract_ended_on: '2026-10-01' })])
    expect(lienDeskFactsMoved(one, two)).toBe(false)
    expect(lienDeskFactsMoved(two, one)).toBe(false)
  })

  it('one changed job among many is enough', () => {
    const before = lienDeskFactsOf([job(), job({ id: 'j2' })])
    expect(lienDeskFactsMoved(before, lienDeskFactsOf([job(), job({ id: 'j2', lien_contract_ended_on: '2026-12-01' })]))).toBe(true)
  })
})
