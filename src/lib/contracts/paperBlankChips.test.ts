// @vitest-environment jsdom
// jsdom, since the signer's view is made safe by the browser's own parser.
import { describe, expect, it } from 'vitest'
import { BLANK_CHIP_WORDS, blankChips, blankSpans, nextPlaceOf, readNoteFor, ruledLinesWithNames, tintPieces } from './paperBlankChips'
import { blanksAsPills } from './addABlank'
import { renderContractBodyToSafeHtml } from '../renderContractBodyToSafeHtml'
import { plainWordsFailures } from '../plainWords'

/** Every word here is a placeholder: a made-up secrecy paper. */
const PAPER = 'Company: [Company legal name]\nProject: {code_name}\nVendor: [Vendor legal name]\nAgain for the project {code_name} and the [company legal name].'

describe('a paper’s blanks as chips', () => {
  it('a paper with no blank has no chip', () => {
    expect(blankChips('The Vendor keeps the Project secret.', 'plain')).toEqual([])
    expect(blankChips('', 'plain')).toEqual([])
    expect(blankChips(null, 'plain')).toEqual([])
  })

  it('makes one chip a blank, in the order each is first typed, with how many places hold it', () => {
    const chips = blankChips(PAPER, 'plain')
    expect(chips.map((c) => [c.kind, c.label, c.places])).toEqual([
      ['ruled', 'Company legal name', 2],
      ['app', 'The code name', 2],
      ['ruled', 'Vendor legal name', 1],
    ])
  })

  it('a chip appears the moment the closing bracket is typed, and not before', () => {
    expect(blankChips('Site: [addres', 'plain')).toEqual([])
    expect(blankChips('Site: [address', 'plain')).toEqual([])
    expect(blankChips('Site: [address]', 'plain').map((c) => c.label)).toEqual(['address'])
    expect(blankChips('Project: {code_name', 'plain')).toEqual([])
    expect(blankChips('Project: {code_name}', 'plain').map((c) => c.label)).toEqual(['The code name'])
  })

  it('says where an app’s blank is filled from, and that nobody fills the other kind', () => {
    const [ruled, app] = blankChips(PAPER, 'plain')
    expect(ruled).toMatchObject({ kind: 'ruled', from: 'filled by pen', says: BLANK_CHIP_WORDS.ruledSays })
    expect(app).toMatchObject({ kind: 'app', filled: true, from: 'from the site', says: 'The site’s code name, from the site.' })
    expect(blankChips('{company_name} {signer_title}', 'plain').map((c) => c.from)).toEqual(['from Settings', 'from the send'])
  })

  it('a key the app knows and nothing fills yet says so', () => {
    expect(blankChips('Signed the base on {base_signed_on}.', 'plain')).toMatchObject([{ kind: 'app', filled: false, from: 'nothing fills it yet', says: BLANK_CHIP_WORDS.notFilledYet }])
  })

  it('braces round any other word, and a bracket that is the paper’s own words, make no chip', () => {
    expect(blankChips('The {party} agrees. Section 4. [Reserved] [x] Agreed [sic]', 'plain')).toEqual([])
  })

  it('reads HTML’s words and never its tags', () => {
    const html = '<p>Site: [address]</p><p><a href="https://example.com/?q=[address]">the site</a> {code_name}</p>'
    const spans = blankSpans(html, 'html')
    expect(spans.map((s) => [s.kind, html.slice(s.start, s.end)])).toEqual([
      ['ruled', '[address]'],
      ['app', '{code_name}'],
    ])
    expect(blankChips(html, 'html').map((c) => [c.label, c.places])).toEqual([
      ['address', 1],
      ['The code name', 1],
    ])
  })

  it('a Markdown link is no blank', () => {
    expect(blankChips('[our site](https://example.com) and [Vendor legal name]', 'markdown').map((c) => c.label)).toEqual(['Vendor legal name'])
  })
})

describe('where each blank stands in the words', () => {
  it('names each place by where it opens and closes, in the order typed', () => {
    const spans = blankSpans('A [one] B {code_name} C [one]', 'plain')
    expect(spans.map((s) => [s.id, s.start, s.end])).toEqual([
      ['ruled:one', 2, 7],
      ['app:code_name', 10, 21],
      ['ruled:one', 24, 29],
    ])
  })

  it('a chip’s press shows its next place after the cursor, and comes round to the first', () => {
    const body = 'A [one] B {code_name} C [one]'
    expect(nextPlaceOf(body, 'plain', 'ruled:one', 0)).toEqual({ start: 2, end: 7 })
    // The cursor stands at the end of the first place, as it does once that place is shown.
    expect(nextPlaceOf(body, 'plain', 'ruled:one', 7)).toEqual({ start: 24, end: 29 })
    expect(nextPlaceOf(body, 'plain', 'ruled:one', 29)).toEqual({ start: 2, end: 7 })
    expect(nextPlaceOf(body, 'plain', 'app:code_name', 0)).toEqual({ start: 10, end: 21 })
    expect(nextPlaceOf(body, 'plain', 'ruled:gone', 0)).toBeNull()
  })
})

describe('the signer’s view in the form', () => {
  it('draws a blank nobody fills as a ruled line with its name on it, beside the app’s pills', () => {
    const html = ruledLinesWithNames(blanksAsPills(renderContractBodyToSafeHtml('Project: {code_name}\nVendor: [Vendor legal name]', 'plain')))
    expect(html).toContain('data-paper-blank="code_name"')
    expect(html).toMatch(/Vendor: <span data-ruled-blank="Vendor legal name" style="[^"]*border-bottom[^"]*">Vendor legal name<\/span>/)
    expect(html).not.toContain('[Vendor legal name]')
  })

  it('writes a name’s ampersand as HTML does', () => {
    expect(ruledLinesWithNames('<p>[A &amp; B Supply]</p>')).toMatch(/data-ruled-blank="A &amp; B Supply"[^>]*>A &amp; B Supply</)
  })

  it('says under the view what a pill and a line are, by what the paper holds', () => {
    expect(readNoteFor(blankChips('No blank.', 'plain'))).toBeNull()
    expect(readNoteFor(blankChips('{code_name}', 'plain'))).toBe(BLANK_CHIP_WORDS.readNote.app)
    expect(readNoteFor(blankChips('[address]', 'plain'))).toBe(BLANK_CHIP_WORDS.readNote.ruled)
    expect(readNoteFor(blankChips('{code_name} [address]', 'plain'))).toBe(BLANK_CHIP_WORDS.readNote.both)
  })

  it('the words read plainly', () => {
    const words = [BLANK_CHIP_WORDS.none, BLANK_CHIP_WORDS.ruledSays, BLANK_CHIP_WORDS.notFilledYet, BLANK_CHIP_WORDS.readNote.app, BLANK_CHIP_WORDS.readNote.ruled, BLANK_CHIP_WORDS.readNote.both, BLANK_CHIP_WORDS.show(1), BLANK_CHIP_WORDS.show(3)]
    for (const w of words) expect(plainWordsFailures(w)).toEqual([])
  })

  it('counts a place for a screen reader', () => {
    expect(BLANK_CHIP_WORDS.show(1)).toBe('Show it in the words.')
    expect(BLANK_CHIP_WORDS.show(3)).toBe('In 3 places. Show the next one in the words.')
  })
})

describe('the box’s tint: each blank coloured where it is typed', () => {
  it('cuts the words into plain runs and blanks, and the pieces joined are the words', () => {
    const body = 'Company: [Company legal name]\nProject {code_name}, signed {base_signed_on}. Section 4. [Reserved]'
    const pieces = tintPieces(body, 'plain')
    expect(pieces.map((p) => p.text).join('')).toBe(body)
    expect(pieces.filter((p) => p.tint).map((p) => [p.text, p.tint, p.id])).toEqual([
      ['[Company legal name]', 'ruled', 'ruled:company legal name'],
      ['{code_name}', 'app', 'app:code_name'],
      ['{base_signed_on}', 'unfilled', 'app:base_signed_on'],
    ])
  })

  it('words with no blank are one plain piece, and no words are none', () => {
    expect(tintPieces('No blank here.', 'plain')).toEqual([{ text: 'No blank here.', tint: null, id: null }])
    expect(tintPieces('', 'plain')).toEqual([])
    expect(tintPieces(null, 'plain')).toEqual([])
  })

  it('a blank at the very start and the very end leaves no empty piece', () => {
    expect(tintPieces('[one]{code_name}', 'plain').map((p) => p.text)).toEqual(['[one]', '{code_name}'])
  })

  it('follows the format: a tag’s own bracket and a Markdown link are plain words', () => {
    const html = '<a href="?q=[address]">x</a> [address]'
    const pieces = tintPieces(html, 'html')
    // One blank: the one in the words, after the link. The one in the link's address is part of a plain piece.
    expect(pieces.map((p) => [p.tint, p.text])).toEqual([
      [null, '<a href="?q=[address]">x</a> '],
      ['ruled', '[address]'],
    ])
    expect(tintPieces(html, 'html').map((p) => p.text).join('')).toBe(html)
    expect(tintPieces('[our site](https://example.com)', 'markdown').every((p) => p.tint === null)).toBe(true)
  })
})
