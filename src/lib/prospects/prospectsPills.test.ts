import { describe, expect, it } from 'vitest'
import { prospectsPillRow } from './prospectsPills'

const row = (doors: Parameters<typeof prospectsPillRow>[0]) => prospectsPillRow(doors).map((i) => (i.kind === 'label' ? `[${i.text}]` : i.pill))

describe('prospectsPillRow (punch list #450)', () => {
  it('runs each funnel from its first step to its last, under its label', () => {
    expect(row({ deck: true, permits: true, hiring: true, roll: true })).toEqual(['overview', 'jobs', '[People]', 'roll', 'hiring', 'subs'])
  })

  it('an estimator with Permits alone gets Overview and Jobs', () => {
    expect(row({ deck: false, permits: true, hiring: false, roll: false })).toEqual(['overview', 'jobs'])
  })

  it('a shared Hiring column shows Hiring without the State roll', () => {
    expect(row({ deck: true, permits: true, hiring: true, roll: false })).toEqual(['overview', 'jobs', '[People]', 'hiring', 'subs'])
  })

  it('draws no label with nothing under it', () => {
    expect(row({ deck: false, permits: false, hiring: true, roll: true })).toEqual(['overview', '[People]', 'roll', 'hiring'])
    expect(row({ deck: false, permits: false, hiring: false, roll: false })).toEqual(['overview'])
  })
})
