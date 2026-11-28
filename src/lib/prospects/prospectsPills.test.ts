import { describe, expect, it } from 'vitest'
import { prospectsPillRow } from './prospectsPills'

const row = (doors: Parameters<typeof prospectsPillRow>[0]) => prospectsPillRow(doors).map((i) => (i.kind === 'label' ? `[${i.text}]` : i.pill))

describe('prospectsPillRow (punch list #450)', () => {
  it('runs each funnel from its first step to its last, under its label', () => {
    expect(row({ deck: true, permits: true, hiring: true, roll: true })).toEqual(['overview', '[Jobs]', 'permits', 'customers', 'gc-leads', '[People]', 'roll', 'hiring', 'subs'])
  })

  it('an estimator with Permits alone gets Overview and Permits', () => {
    expect(row({ deck: false, permits: true, hiring: false, roll: false })).toEqual(['overview', '[Jobs]', 'permits'])
  })

  it('a shared Hiring column shows Hiring without the State roll', () => {
    expect(row({ deck: true, permits: true, hiring: true, roll: false })).toEqual(['overview', '[Jobs]', 'permits', 'customers', 'gc-leads', '[People]', 'hiring', 'subs'])
  })

  it('draws no label with nothing under it', () => {
    expect(row({ deck: false, permits: false, hiring: true, roll: true })).toEqual(['overview', '[People]', 'roll', 'hiring'])
    expect(row({ deck: false, permits: false, hiring: false, roll: false })).toEqual(['overview'])
  })
})
