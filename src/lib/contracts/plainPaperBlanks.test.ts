import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { PLAIN_BLANKS_ARE_FILLED } from './plainBlanksLive'
import { BLANK_WORDS, PLAIN_BLANKS, blankMark, blankPieces, blanksIn, fillPlainBlanks, hasBlanks, insertBlank, missingBlanks, otherBraces, plainBlank, sendHoldForBlanks, showsUnfilledBlank } from './plainPaperBlanks'

// Placeholder words only. No agreement wording is in a test.
const BODY = '<p>Placeholder words about {code_name}. Call {site_contact_name} at {site_contact_phone}.</p><p>Signed by {signer_name}. Again, {code_name}.</p>'

describe('the blanks a plain paper may hold', () => {
  it('is one short list of keys, each a key the database would take, each named once', () => {
    expect(PLAIN_BLANKS.map((b) => b.key)).toEqual(['company_name', 'outside_paper_goes_to', 'signer_name', 'signer_title', 'code_name', 'site_address', 'site_contact_name', 'site_contact_phone', 'base_signed_on'])
    for (const b of PLAIN_BLANKS) expect(b.key).toMatch(/^[a-z][a-z0-9_]{0,39}$/)
    expect(new Set(PLAIN_BLANKS.map((b) => b.label)).size).toBe(PLAIN_BLANKS.length)
    expect(blankMark('code_name')).toBe('{code_name}')
    expect(plainBlank('code_name')?.source).toBe('site')
    expect(plainBlank('party')).toBeNull()
  })

  it('finds the blanks a body holds, each once, in the order they appear', () => {
    expect(blanksIn(BODY).map((b) => b.key)).toEqual(['code_name', 'site_contact_name', 'site_contact_phone', 'signer_name'])
    expect(hasBlanks(BODY)).toBe(true)
    expect(hasBlanks('<p>Placeholder words in [brackets].</p>')).toBe(false)
    expect(blanksIn(null)).toEqual([])
  })

  it('leaves braces round any other word as plain words, and names them', () => {
    const body = 'Placeholder {party} and {code_name} and { not a key } and {Party} and {party}.'
    expect(blanksIn(body).map((b) => b.key)).toEqual(['code_name'])
    expect(otherBraces(body)).toEqual(['{party}'])
    expect(fillPlainBlanks(body, { code_name: 'Sample Site A' }, 'text').body).toBe('Placeholder {party} and Sample Site A and { not a key } and {Party} and {party}.')
  })

  it('puts a blank in where the cursor is, over a selection too', () => {
    expect(insertBlank('Call  now.', 'site_contact_name', { start: 5, end: 5 })).toEqual({ body: 'Call {site_contact_name} now.', caret: 24 })
    expect(insertBlank('Call [the contact] now.', 'site_contact_name', { start: 5, end: 18 }).body).toBe('Call {site_contact_name} now.')
    expect(insertBlank('End', 'code_name', { start: 99, end: 99 }).body).toBe('End{code_name}')
  })
})

describe('filling', () => {
  const values = { code_name: 'Sample Site A', site_contact_name: 'Jo Ferris', site_contact_phone: '512-555-0142', signer_name: 'Ridgeway Sample Supply' }

  it('fills every blank it has a value for, every time it appears', () => {
    const got = fillPlainBlanks(BODY, values)
    expect(got.missing).toEqual([])
    expect(got.body).toBe('<p>Placeholder words about Sample Site A. Call Jo Ferris at 512-555-0142.</p><p>Signed by Ridgeway Sample Supply. Again, Sample Site A.</p>')
    expect(hasBlanks(got.body)).toBe(false)
  })

  it('leaves a blank with no value as written, and names it once', () => {
    const got = fillPlainBlanks(BODY, { ...values, code_name: '  ', signer_name: null })
    expect(got.missing.map((b) => b.key)).toEqual(['code_name', 'signer_name'])
    expect(got.body).toContain('{code_name}')
    expect(missingBlanks(BODY, {}).map((b) => b.key)).toEqual(['code_name', 'site_contact_name', 'site_contact_phone', 'signer_name'])
  })

  it('escapes a value for an HTML body, and writes it as it is for any other', () => {
    const v = { signer_name: 'Sample & <Co>' }
    expect(fillPlainBlanks('<p>{signer_name}</p>', v, 'html').body).toBe('<p>Sample &amp; &lt;Co&gt;</p>')
    expect(fillPlainBlanks('{signer_name}', v, 'text').body).toBe('Sample & <Co>')
    expect(fillPlainBlanks('{signer_name}', v, 'markdown').body).toBe('Sample & <Co>')
    expect(fillPlainBlanks('<p>{signer_name}</p>', v).body).toBe('<p>Sample &amp; &lt;Co&gt;</p>')
  })

  it('cuts a plain-text body into words and blanks for a preview', () => {
    expect(blankPieces('For {code_name} only. {party} stays.', { code_name: 'Sample Site A' })).toEqual([
      { kind: 'words', text: 'For ' },
      { kind: 'blank', blank: plainBlank('code_name'), value: 'Sample Site A' },
      { kind: 'words', text: ' only. {party} stays.' },
    ])
    expect(blankPieces('{base_signed_on}')).toEqual([{ kind: 'blank', blank: plainBlank('base_signed_on'), value: null }])
    expect(blankPieces('')).toEqual([])
  })
})

describe('nobody signs a paper that shows braces', () => {
  it('holds every paper with a blank while no page fills blanks', () => {
    // The switch is the app's own (`plainBlanksLive.ts`), on since the three functions were proved on the signing road.
    expect(PLAIN_BLANKS_ARE_FILLED).toBe(true)
    expect(sendHoldForBlanks(BODY, {}, false)).toBe(BLANK_WORDS.holdSend)
    expect(sendHoldForBlanks(BODY, { code_name: 'Sample Site A' }, false)).toBe(BLANK_WORDS.holdSend)
    expect(sendHoldForBlanks('<p>Placeholder words in [brackets] and {party}.</p>', {}, false)).toBeNull()
    expect(sendHoldForBlanks(null, {}, false)).toBeNull()
  })

  it('once blanks are filled, holds only a blank with no value, by name', () => {
    expect(sendHoldForBlanks('{code_name} and {signer_name}', { code_name: 'Sample Site A' }, true)).toBe('Set The signer’s name first. The paper prints it.')
    expect(sendHoldForBlanks('{code_name}', { code_name: 'Sample Site A' }, true)).toBeNull()
  })

  it('says a signer’s words still show a blank, so the page does not offer them', () => {
    expect(showsUnfilledBlank(BODY)).toBe(true)
    expect(showsUnfilledBlank(fillPlainBlanks(BODY, { code_name: 'A', site_contact_name: 'B', site_contact_phone: 'C', signer_name: 'D' }).body)).toBe(false)
    expect(showsUnfilledBlank('<p>Placeholder words with {party} and [brackets].</p>')).toBe(false)
  })

  it('reads plainly', () => {
    for (const words of [BLANK_WORDS.holdSend, BLANK_WORDS.missing(['The code name']), BLANK_WORDS.notSet('The code name'), ...PLAIN_BLANKS.map((b) => b.says)]) expect(plainWordsFailures(words)).toEqual([])
  })
})
