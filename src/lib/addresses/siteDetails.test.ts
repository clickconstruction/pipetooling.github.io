import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { EMPTY_SITE_DETAILS, SITE_DETAIL_WORDS, siteBlankValues, siteDetailProblem, siteDetailsFromRow, withSiteDetail } from './siteDetails'

// Made-up names and a 555-01xx number.
describe('a site’s code name and contact', () => {
  it('reads a row, tidied, and a row from before the columns as nothing set', () => {
    expect(siteDetailsFromRow({ code_name: '  Sample   Site A ', contact_name: 'Jo Ferris', contact_phone: '512-555-0142' })).toEqual({ codeName: 'Sample Site A', contactName: 'Jo Ferris', contactPhone: '512-555-0142' })
    expect(siteDetailsFromRow({ id: 's1' })).toEqual(EMPTY_SITE_DETAILS)
    expect(siteDetailsFromRow({ code_name: null, contact_name: 7 })).toEqual(EMPTY_SITE_DETAILS)
    expect(siteDetailsFromRow(null)).toEqual(EMPTY_SITE_DETAILS)
  })

  it('changes one value and leaves the others, and an empty value clears it', () => {
    const d = { codeName: 'Sample Site A', contactName: 'Jo Ferris', contactPhone: '512-555-0142' }
    expect(withSiteDetail(d, 'contactName', '  Lena   Park ')).toEqual({ ...d, contactName: 'Lena Park' })
    expect(withSiteDetail(d, 'codeName', '   ')).toEqual({ ...d, codeName: '' })
  })

  it('says a value is too long before the press, by the database’s own limits', () => {
    expect(siteDetailProblem('codeName', 'x'.repeat(120))).toBeNull()
    expect(siteDetailProblem('codeName', 'x'.repeat(121))).toBe('Code name holds 120 characters at most.')
    expect(siteDetailProblem('contactPhone', '5'.repeat(41))).toBe('Contact’s phone holds 40 characters at most.')
    expect(siteDetailProblem('contactName', '')).toBeNull()
  })

  it('hands a paper’s blanks their values by the blanks’ own keys, and leaves out what is not set', () => {
    const values = siteBlankValues({ codeName: 'Sample Site A', contactName: 'Jo Ferris', contactPhone: '' })
    expect(values).toEqual({ code_name: 'Sample Site A', site_contact_name: 'Jo Ferris' })
    // The keys are the blanks' own, as `plainPaperBlanks.ts` lists them.
    expect(Object.keys(siteBlankValues({ codeName: 'a', contactName: 'b', contactPhone: 'c' }))).toEqual(['code_name', 'site_contact_name', 'site_contact_phone'])
  })

  it('reads plainly', () => {
    for (const words of [SITE_DETAIL_WORDS.hint, SITE_DETAIL_WORDS.readFailed, SITE_DETAIL_WORDS.saveFailed, SITE_DETAIL_WORDS.tooLong('codeName')]) expect(plainWordsFailures(words)).toEqual([])
  })
})
