import { describe, expect, it } from 'vitest'
import { offsetKindForEdit } from './personOffsetDraft'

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
