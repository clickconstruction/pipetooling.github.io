import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { PAPER_CONSENT_RECORD_TYPE, SIGNED_IN_PERSON_WORDS, signedInPersonLine, paperIsOfAForm, SIGNED_RECORD_FORM_DELETED, SIGNED_RECORD_LAYOUT_DID_NOT_READ, SIGNED_RECORD_PDF_RULE, SIGNED_RECORD_SIGNATURE_DID_NOT_OPEN, signedRecordRecordedDay, signedRecordSignedWhen, signedRecordSiteLine, SIGNED_RECORD_TYPED_ON_CODE_LABEL, signedRecordTypedOnCodeName, signedRecordWitnessLine } from './signedRecordWords'
import { plainSentence } from '../valuesInPlace'

describe('the Signed contract window’s words about its reads', () => {
  it('says a layout that did not read, and where the answers still are', () => {
    expect(SIGNED_RECORD_LAYOUT_DID_NOT_READ).toBe('The form’s layout did not read, so its answers are not listed here. The PDF holds them.')
  })

  it('no longer says the signature’s image is kept for the office: an estimator reads an outside company’s', () => {
    expect(SIGNED_RECORD_SIGNATURE_DID_NOT_OPEN).not.toContain('kept for the office')
    expect(SIGNED_RECORD_SIGNATURE_DID_NOT_OPEN).toContain('an estimator on an outside company’s paper')
  })

  it('says who opens the signed PDF, a training estimator among those who do not', () => {
    expect(SIGNED_RECORD_PDF_RULE).toContain('An estimator opens an outside company’s.')
    expect(SIGNED_RECORD_PDF_RULE.endsWith('A training estimator opens none.')).toBe(true)
  })

  it('each is plain words', () => {
    for (const words of [SIGNED_RECORD_LAYOUT_DID_NOT_READ, SIGNED_RECORD_SIGNATURE_DID_NOT_OPEN, SIGNED_RECORD_PDF_RULE]) {
      expect(plainWordsFailures(words)).toEqual([])
    }
  })
})

describe('the record’s line for the site its paper names (punch list #439, finding 517)', () => {
  it('says an address, with the print when the signer read it', () => {
    expect(plainSentence(signedRecordSiteLine({ site_address: '118 Old Quarry Trl, Sampleton, TX' }))).toBe('For the site at 118 Old Quarry Trl, Sampleton, TX.')
    expect(plainSentence(signedRecordSiteLine({ site_address: '118 Old Quarry Trl, Sampleton, TX', site_prints_address: true }))).toBe('For the site at 118 Old Quarry Trl, Sampleton, TX, printed on the paper.')
  })
  it('says a development by its name, once the name is read', () => {
    expect(plainSentence(signedRecordSiteLine({ site_development_id: 'd1' }, new Map([['d1', 'Larkspur Row']])))).toBe('For the site Larkspur Row.')
    expect(signedRecordSiteLine({ site_development_id: 'd1' })).toBe('')
  })
  it('says nothing for a paper that names no site', () => {
    expect(signedRecordSiteLine({})).toBe('')
    expect(signedRecordSiteLine({ site_address: '  ', site_development_id: null })).toBe('')
  })
})

describe('the record’s line for a paper signed in person (finding 725)', () => {
  it('says so for the method the signing function keeps for a handed-over device, and for no other', () => {
    expect(signedInPersonLine('in_person')).toBe('Signed in person, on our own device.')
    for (const method of ['type', 'draw', '', 'In_Person', null, undefined]) expect(signedInPersonLine(method), String(method)).toBe('')
  })

  it('is plain, and reads the consent row under the kind a paper’s row is kept as', () => {
    expect(plainWordsFailures(SIGNED_IN_PERSON_WORDS)).toEqual([])
    expect(PAPER_CONSENT_RECORD_TYPE).toBe('person_contract_document')
  })
})

describe('the record says who saw the paper signed (finding 748)', () => {
  // 20:18 UTC on Nov 30 is 2:18 PM in the company's zone.
  const AT = '2026-11-30T20:18:00Z'

  it('names the person, with the day, its year and the time, each marked', () => {
    const line = signedRecordWitnessLine({ witnessedAt: AT, witnessName: 'Dana Ruiz' })
    expect(plainSentence(line)).toBe('Dana Ruiz saw it signed, Nov 30, 2026 at 2:18 PM.')
    expect(line).not.toBe(plainSentence(line))
  })

  it('says when alone, when the name does not read', () => {
    for (const witnessName of [null, undefined, '', '   ']) expect(plainSentence(signedRecordWitnessLine({ witnessedAt: AT, witnessName }))).toBe('Seen signed, Nov 30, 2026 at 2:18 PM.')
  })

  it('says nothing for a paper nobody marked, or a time that does not read', () => {
    expect(signedRecordWitnessLine({ witnessedAt: null, witnessName: 'Dana Ruiz' })).toBe('')
    expect(signedRecordWitnessLine({ witnessName: 'Dana Ruiz' })).toBe('')
    expect(signedRecordWitnessLine({ witnessedAt: 'soon', witnessName: 'Dana Ruiz' })).toBe('')
  })
})

describe('the signed record’s Signed and Recorded (finding 788)', () => {
  it('writes when the signer agreed as the day in words and the time to the minute, on the company’s clock', () => {
    expect(signedRecordSignedWhen('2026-11-30T20:16:42Z')).toBe('Nov 30, 2026 at 2:16 PM')
    expect(signedRecordSignedWhen('2026-07-04T15:05:00Z')).toBe('Jul 4, 2026 at 10:05 AM')
  })

  it('keeps the company’s day when the moment is past midnight in London', () => {
    expect(signedRecordSignedWhen('2026-12-01T03:30:00Z')).toBe('Nov 30, 2026 at 9:30 PM')
  })

  it('writes no slashes and no seconds', () => {
    const words = signedRecordSignedWhen('2026-11-30T20:16:42Z')
    expect(words).not.toContain('/')
    expect(words).not.toMatch(/:\d{2}:\d{2}/)
  })

  it('writes nothing for a time that does not read', () => {
    expect(signedRecordSignedWhen(null)).toBe('')
    expect(signedRecordSignedWhen(undefined)).toBe('')
    expect(signedRecordSignedWhen('')).toBe('')
    expect(signedRecordSignedWhen('some time ago')).toBe('')
  })

  it('writes a recorded day from its own parts, with no time and never the day before', () => {
    expect(signedRecordRecordedDay('2026-11-30')).toBe('Nov 30, 2026')
    expect(signedRecordRecordedDay('2026-01-01')).toBe('Jan 1, 2026')
    expect(signedRecordRecordedDay(' 2028-02-29 ')).toBe('Feb 29, 2028')
  })

  it('gives a full moment its day on the company’s clock', () => {
    expect(signedRecordRecordedDay('2026-12-01T03:30:00Z')).toBe('Nov 30, 2026')
  })

  it('writes nothing for a day that does not read or that no month has', () => {
    expect(signedRecordRecordedDay(null)).toBe('')
    expect(signedRecordRecordedDay('')).toBe('')
    expect(signedRecordRecordedDay('2026-13-01')).toBe('')
    expect(signedRecordRecordedDay('2026-02-30')).toBe('')
    expect(signedRecordRecordedDay('last week')).toBe('')
  })
})

describe('the name typed on a signing code’s page (finding 792)', () => {
  const CODE = '33333333-3333-4333-8333-333333333333'

  it('is given when the paper came off a code and the signature’s name differs', () => {
    expect(signedRecordTypedOnCodeName({ signing_code_id: CODE, signer_name: 'Lena Park', signer_printed_name: 'Lena M. Park' })).toBe('Lena Park')
    // Spaces are closed up, as the code's window closes them.
    expect(signedRecordTypedOnCodeName({ signing_code_id: CODE, signer_name: '  Lena   Park ', signer_printed_name: 'Lena M. Park' })).toBe('Lena Park')
  })

  it('is not given when the two names are the same, whatever the case or the spacing', () => {
    expect(signedRecordTypedOnCodeName({ signing_code_id: CODE, signer_name: 'Lena Park', signer_printed_name: 'Lena Park' })).toBe('')
    expect(signedRecordTypedOnCodeName({ signing_code_id: CODE, signer_name: 'Lena Park', signer_printed_name: ' lena  PARK ' })).toBe('')
  })

  it('is not given when the paper keeps one of the two names alone', () => {
    expect(signedRecordTypedOnCodeName({ signing_code_id: CODE, signer_name: null, signer_printed_name: 'Lena M. Park' })).toBe('')
    expect(signedRecordTypedOnCodeName({ signing_code_id: CODE, signer_name: 'Lena Park', signer_printed_name: '  ' })).toBe('')
  })

  it('is never given for a paper that did not come off a code: its signer’s name is one the office wrote', () => {
    expect(signedRecordTypedOnCodeName({ signing_code_id: null, signer_name: 'Lena Park', signer_printed_name: 'Lena M. Park' })).toBe('')
    expect(signedRecordTypedOnCodeName({ signer_name: 'Lena Park', signer_printed_name: 'Lena M. Park' })).toBe('')
    expect(signedRecordTypedOnCodeName({ signing_code_id: '  ', signer_name: 'Lena Park', signer_printed_name: 'Lena M. Park' })).toBe('')
  })

  it('has a label in plain words that says where the name was typed', () => {
    expect(SIGNED_RECORD_TYPED_ON_CODE_LABEL).toBe('Typed on the signing code’s page:')
    expect(plainWordsFailures(SIGNED_RECORD_TYPED_ON_CODE_LABEL)).toEqual([])
  })
})

describe('a paper of a form whose form was deleted since (finding 982)', () => {
  it('is a form’s paper by its own row, with or without the form’s id', () => {
    expect(paperIsOfAForm({ form_template_id: 'tpl-1' })).toBe(true)
    expect(paperIsOfAForm({ form_template_id: null, form_pdf_storage_path: 'pcd-7/form.pdf' })).toBe(true)
    expect(paperIsOfAForm({ form_template_id: null, form_scan_storage_path: 'pcd-7/scan.pdf' })).toBe(true)
    expect(paperIsOfAForm({ form_template_id: null, form_values: { legal_name: 'Harbor Line Supply' } })).toBe(true)
  })

  it('is not one when the row holds nothing of a form', () => {
    expect(paperIsOfAForm(null)).toBe(false)
    expect(paperIsOfAForm({})).toBe(false)
    expect(paperIsOfAForm({ form_template_id: null, form_pdf_storage_path: null, form_values: null })).toBe(false)
    expect(paperIsOfAForm({ form_template_id: null, form_values: {} })).toBe(false)
  })

  it('says in plain words why the answers are not listed, and where they still are', () => {
    expect(SIGNED_RECORD_FORM_DELETED).toBe('The form this paper was made from has since been deleted, so its answers are not listed here. The PDF holds them.')
    expect(plainWordsFailures(SIGNED_RECORD_FORM_DELETED)).toEqual([])
  })
})
