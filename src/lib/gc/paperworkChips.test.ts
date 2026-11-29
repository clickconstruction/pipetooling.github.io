import { describe, expect, it } from 'vitest'
import { insuranceChip } from './paperworkChips'

const TODAY = '2026-11-24'

describe('the insurance chip beside a company (punch list #416)', () => {
  it('is red with none on file', () => {
    expect(insuranceChip({ coiExpires: null }, TODAY)).toEqual({ tone: 'red', words: 'No insurance on file' })
  })

  it('is green to its last day, that day included, and names a year that is not this one', () => {
    expect(insuranceChip({ coiExpires: '2026-11-24' }, TODAY)).toEqual({ tone: 'green', words: 'Insured to Nov 24' })
    expect(insuranceChip({ coiExpires: '2026-12-15' }, TODAY)).toEqual({ tone: 'green', words: 'Insured to Dec 15' })
    // Filed today for a year: without the year it would read as running out today.
    expect(insuranceChip({ coiExpires: '2027-11-24' }, TODAY)).toEqual({ tone: 'green', words: 'Insured to Nov 24, 2027' })
  })

  it('is red once it has run out, and names last year', () => {
    expect(insuranceChip({ coiExpires: '2026-11-23' }, TODAY)).toEqual({ tone: 'red', words: 'Insurance expired Nov 23' })
    expect(insuranceChip({ coiExpires: '2025-12-30' }, TODAY)).toEqual({ tone: 'red', words: 'Insurance expired Dec 30, 2025' })
  })
})
