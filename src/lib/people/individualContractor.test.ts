import { describe, expect, it } from 'vitest'
import { INDIVIDUAL_CONTRACTOR_WORDS, canBeIndividualContractor, individualContractorPatch, isIndividualContractor } from './individualContractor'

describe('the Individual contractor tick on a sub’s People file (punch list #457, call A)', () => {
  it('is offered on a sub’s file and on no other', () => {
    expect(canBeIndividualContractor('sub')).toBe(true)
    for (const kind of ['assistant', 'master_technician', 'helper', 'estimator', '', null, undefined]) expect(canBeIndividualContractor(kind), String(kind)).toBe(false)
    expect(INDIVIDUAL_CONTRACTOR_WORDS.label).toBe('Individual contractor')
  })

  it('a file holds it only where the column says so, and only a sub’s', () => {
    expect(isIndividualContractor({ kind: 'sub', individual_contractor: true })).toBe(true)
    expect(isIndividualContractor({ kind: 'sub', individual_contractor: false })).toBe(false)
    expect(isIndividualContractor({ kind: 'sub' })).toBe(false)
    expect(isIndividualContractor({ kind: 'sub', individual_contractor: null })).toBe(false)
    expect(isIndividualContractor({ kind: 'helper', individual_contractor: true })).toBe(false)
    expect(isIndividualContractor(null)).toBe(false)
  })

  it('a save names the column only when the tick changed', () => {
    expect(individualContractorPatch('sub', true, false)).toEqual({ individual_contractor: true })
    expect(individualContractorPatch('sub', true, undefined)).toEqual({ individual_contractor: true })
    expect(individualContractorPatch('sub', false, true)).toEqual({ individual_contractor: false })
    expect(individualContractorPatch('sub', true, true)).toEqual({})
    expect(individualContractorPatch('sub', false, false)).toEqual({})
    expect(individualContractorPatch('sub', false, null)).toEqual({})
    expect(individualContractorPatch('sub', false, undefined)).toEqual({})
  })

  it('a save of any other file never names it, and a file that stopped being a sub’s loses it', () => {
    expect(individualContractorPatch('helper', true, false)).toEqual({})
    expect(individualContractorPatch('assistant', false, undefined)).toEqual({})
    expect(individualContractorPatch('helper', true, true)).toEqual({ individual_contractor: false })
  })
})
