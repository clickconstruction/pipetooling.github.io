import { describe, expect, it } from 'vitest'
import { prospectsPillRow } from './prospectsPills'

describe('prospectsPillRow (punch list #450)', () => {
  it('is Overview and the three funnels, in the order of the work', () => {
    expect(prospectsPillRow({ deck: true, permits: true, hiring: true, roll: true })).toEqual(['overview', 'jobs', 'hires', 'subs'])
  })

  it('an estimator with Permits alone gets Overview and Jobs', () => {
    expect(prospectsPillRow({ deck: false, permits: true, hiring: false, roll: false })).toEqual(['overview', 'jobs'])
  })

  it('a shared Hiring column shows Hires without the State roll', () => {
    expect(prospectsPillRow({ deck: true, permits: true, hiring: true, roll: false })).toEqual(['overview', 'jobs', 'hires', 'subs'])
  })

  it('shows a funnel only when one of its doors is held', () => {
    expect(prospectsPillRow({ deck: false, permits: false, hiring: true, roll: true })).toEqual(['overview', 'hires'])
    expect(prospectsPillRow({ deck: false, permits: false, hiring: false, roll: false })).toEqual(['overview'])
  })
})
