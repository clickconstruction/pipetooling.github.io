import { describe, expect, it } from 'vitest'
import { offsetKindForEdit, offsetLessLineDescription } from './personOffsetDraft'

describe('offsetKindForEdit', () => {
  it('opens each kind the form writes as itself', () => {
    expect(offsetKindForEdit('backcharge')).toBe('backcharge')
    expect(offsetKindForEdit('damage')).toBe('damage')
    expect(offsetKindForEdit('employee_credit')).toBe('employee_credit')
  })

  it('keeps an advance an advance, so Save does not turn it into a backcharge', () => {
    expect(offsetKindForEdit('advance')).toBe('advance')
  })

  it('opens a type the form cannot write as a backcharge', () => {
    expect(offsetKindForEdit('profit_share')).toBe('backcharge')
    expect(offsetKindForEdit('')).toBe('backcharge')
  })
})

describe('offsetLessLineDescription', () => {
  it('names the kind, then the offset\'s own words', () => {
    expect(offsetLessLineDescription('backcharge', 'Cantrell law offices')).toBe('Backcharge: Cantrell law offices')
    expect(offsetLessLineDescription('damage', ' Car mirror ')).toBe('Damage: Car mirror')
  })

  it('says Advance for an advance, not Offset', () => {
    expect(offsetLessLineDescription('advance', 'Pay period 2026-07-12 – 2026-07-18')).toBe('Advance: Pay period 2026-07-12 – 2026-07-18')
    expect(offsetLessLineDescription('advance', null)).toBe('Advance')
  })

  it('falls back to Offset for a kind it does not know, and to the kind alone with no words', () => {
    expect(offsetLessLineDescription('utility_overage', 'June')).toBe('Offset: June')
    expect(offsetLessLineDescription('damage', '  ')).toBe('Damage')
  })
})
