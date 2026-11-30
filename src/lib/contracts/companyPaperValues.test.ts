import { describe, expect, it } from 'vitest'
import {
  COMPANY_PAPER_BLANK_KEYS,
  COMPANY_PAPER_LIMITS,
  COMPANY_PAPER_SETTING_KEYS,
  EMPTY_COMPANY_PAPER_VALUES,
  canReadCompanyPaperValues,
  canSetCompanyPaperValues,
  companyPaperValueLine,
  companyBlankValues,
  companyPaperSettingKeys,
  companyPaperValueProblem,
  companyPaperValueToSave,
  companyPaperValuesFromRows,
  companyPaperValuesMissing,
  withCompanyPaperValue,
} from './companyPaperValues'
import { plainBlank } from './plainPaperBlanks'

const rows = [
  { key: 'secrecy_company_legal_name_v1', value_text: '  ZZ Test   Plumbing, LLC ' },
  { key: 'secrecy_outside_paper_goes_to_v1', value_text: 'The office manager' },
]

describe('the company’s two values for a secrecy paper (punch list #457, step 2)', () => {
  it('reads both from their rows, tidied, whatever the order and whatever else the read returned', () => {
    expect(companyPaperValuesFromRows([{ key: 'office_address_v1', value_text: '{}' }, ...[...rows].reverse()])).toEqual({ legalName: 'ZZ Test Plumbing, LLC', outsidePaperGoesTo: 'The office manager' })
  })

  it('reads a missing row, an empty one and a row with no words as not set', () => {
    expect(companyPaperValuesFromRows(null)).toEqual(EMPTY_COMPANY_PAPER_VALUES)
    expect(companyPaperValuesFromRows([])).toEqual(EMPTY_COMPANY_PAPER_VALUES)
    expect(companyPaperValuesFromRows([{ key: 'secrecy_company_legal_name_v1', value_text: '   ' }, { key: 'secrecy_outside_paper_goes_to_v1', value_text: null }])).toEqual(EMPTY_COMPANY_PAPER_VALUES)
  })

  it('asks for exactly its two keys', () => {
    expect(companyPaperSettingKeys()).toEqual(['secrecy_company_legal_name_v1', 'secrecy_outside_paper_goes_to_v1'])
    expect(new Set(Object.values(COMPANY_PAPER_SETTING_KEYS)).size).toBe(2)
  })

  it('saves a value tidied under its own key, and an empty one as cleared', () => {
    expect(companyPaperValueToSave('legalName', ' ZZ  Test Plumbing, LLC ')).toEqual({ key: 'secrecy_company_legal_name_v1', value_text: 'ZZ Test Plumbing, LLC' })
    expect(companyPaperValueToSave('outsidePaperGoesTo', '   ')).toEqual({ key: 'secrecy_outside_paper_goes_to_v1', value_text: '' })
  })

  it('changes one value and keeps the other', () => {
    const before = companyPaperValuesFromRows(rows)
    expect(withCompanyPaperValue(before, 'outsidePaperGoesTo', ' ZZ Test Pat ')).toEqual({ legalName: 'ZZ Test Plumbing, LLC', outsidePaperGoesTo: 'ZZ Test Pat' })
    expect(before.outsidePaperGoesTo).toBe('The office manager')
  })

  it('says a value is too long before a write, by its name and its limit', () => {
    expect(companyPaperValueProblem('legalName', 'x'.repeat(COMPANY_PAPER_LIMITS.legalName))).toBeNull()
    expect(companyPaperValueProblem('legalName', 'x'.repeat(COMPANY_PAPER_LIMITS.legalName + 1))).toBe('Our company’s legal name holds 160 characters at most.')
    expect(companyPaperValueProblem('outsidePaperGoesTo', 'x'.repeat(121))).toBe('An outside secrecy paper goes to holds 120 characters at most.')
    // Spaces that a keep takes off do not count.
    expect(companyPaperValueProblem('outsidePaperGoesTo', `${'x'.repeat(120)}   `)).toBeNull()
  })

  it('hands a paper’s blanks their values by key, and leaves an unset one out', () => {
    expect(companyBlankValues(companyPaperValuesFromRows(rows))).toEqual({ company_name: 'ZZ Test Plumbing, LLC', outside_paper_goes_to: 'The office manager' })
    expect(companyBlankValues({ legalName: 'ZZ Test Plumbing, LLC', outsidePaperGoesTo: '' })).toEqual({ company_name: 'ZZ Test Plumbing, LLC' })
    expect(companyBlankValues(EMPTY_COMPANY_PAPER_VALUES)).toEqual({})
  })

  it('fills the blank the app already knows as the company’s name', () => {
    expect(plainBlank(COMPANY_PAPER_BLANK_KEYS.legalName)?.source).toBe('company')
  })

  it('lets the owner and a dev set them, the office read them, and nobody else see the card', () => {
    for (const role of ['dev', 'master_technician']) expect([canSetCompanyPaperValues(role), canReadCompanyPaperValues(role)]).toEqual([true, true])
    for (const role of ['assistant', 'controller']) expect([canSetCompanyPaperValues(role), canReadCompanyPaperValues(role)]).toEqual([false, true])
    for (const role of ['estimator', 'primary', 'helper', 'subcontractor', null, undefined]) expect([canSetCompanyPaperValues(role), canReadCompanyPaperValues(role)]).toEqual([false, false])
  })

  it('says on the folded card what is set and what is not', () => {
    expect(companyPaperValueLine(EMPTY_COMPANY_PAPER_VALUES)).toBe('neither is set yet')
    expect(companyPaperValueLine({ legalName: 'ZZ Test Plumbing, LLC', outsidePaperGoesTo: '' })).toBe('ZZ Test Plumbing, LLC · An outside secrecy paper goes to is not set')
    expect(companyPaperValueLine({ legalName: '', outsidePaperGoesTo: 'The office manager' })).toBe('The office manager · Our company’s legal name is not set')
    expect(companyPaperValueLine(companyPaperValuesFromRows(rows))).toBe('ZZ Test Plumbing, LLC · The office manager')
  })

  it('names what is still missing', () => {
    expect(companyPaperValuesMissing(EMPTY_COMPANY_PAPER_VALUES)).toEqual(['Our company’s legal name', 'An outside secrecy paper goes to'])
    expect(companyPaperValuesMissing({ legalName: 'ZZ Test Plumbing, LLC', outsidePaperGoesTo: '' })).toEqual(['An outside secrecy paper goes to'])
    expect(companyPaperValuesMissing(companyPaperValuesFromRows(rows))).toEqual([])
  })
})
