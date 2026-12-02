import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { renderContractBodyToSafeHtml } from '../renderContractBodyToSafeHtml'
import { ADD_A_BLANK_WORDS, BLANKS_WITH_NO_SOURCE, blankHasSource, blankRowSays, blanksAsPills, blanksNote, blanksOffered } from './addABlank'
import { PLAIN_BLANKS, plainBlank } from './plainPaperBlanks'

// Placeholder words only. No agreement wording is in a test.

describe('the blanks the list offers', () => {
  it('is every blank that has a source, in the kernel’s order', () => {
    expect(blanksOffered().map((b) => b.key)).toEqual(['company_name', 'outside_paper_goes_to', 'signer_name', 'signer_title', 'code_name', 'site_address', 'site_contact_name', 'site_contact_phone'])
  })

  it('leaves out only keys the kernel knows, so a renamed key cannot hide here', () => {
    for (const key of BLANKS_WITH_NO_SOURCE) expect(plainBlank(key)).not.toBeNull()
    expect(blanksOffered().length + BLANKS_WITH_NO_SOURCE.length).toBe(PLAIN_BLANKS.length)
    expect(blankHasSource(plainBlank('code_name')!)).toBe(true)
    // The company's two have a source since the fill reads Settings → Company. The day the base was signed has none yet.
    expect(blankHasSource(plainBlank('company_name')!)).toBe(true)
    expect(blankHasSource(plainBlank('outside_paper_goes_to')!)).toBe(true)
    expect(blankHasSource(plainBlank('base_signed_on')!)).toBe(false)
  })

  it('says of the site’s address when it fills, and of every other blank what the kernel says', () => {
    expect(blankRowSays(plainBlank('site_address')!)).toContain('Print the site’s address on the paper')
    expect(blankRowSays(plainBlank('code_name')!)).toBe(plainBlank('code_name')!.says)
  })
})

describe('what the form says about the braces in a paper', () => {
  it('says nothing of a paper with no braces to speak of', () => {
    expect(blanksNote('Placeholder words in [brackets] and { loose } braces.')).toBeNull()
    expect(blanksNote(null)).toBeNull()
  })

  it('names the blanks a paper holds, each once, in the order they appear', () => {
    const note = blanksNote('Placeholder {code_name}. Signed by {signer_name}. Again {code_name}.')
    expect(note?.held.map((b) => b.label)).toEqual(['The code name', 'The signer’s name'])
    expect(note?.noSource).toBeNull()
    expect(note?.other).toBeNull()
  })

  it('says so of a blank typed by hand that nothing fills, one or several', () => {
    expect(blanksNote('Signed {base_signed_on}.')?.noSource).toBe('Nothing fills The day the base was signed yet. A paper that holds it cannot be signed.')
    expect(blanksNote('By {company_name} on {base_signed_on}.')?.noSource).toBe('Nothing fills The day the base was signed yet. A paper that holds it cannot be signed.')
    expect(blanksNote('By {company_name}. Take it to {outside_paper_goes_to}.')?.noSource).toBeNull()
  })

  it('says braces round any other word print as typed', () => {
    const note = blanksNote('Placeholder {party} words.')
    expect(note?.held).toEqual([])
    expect(note?.other).toBe('The app fills no blank named {party}. It prints as typed.')
  })
})

describe('a blank where the writer reads the paper back', () => {
  it('draws a blank as its plain name in a pill, in a plain paper', () => {
    const html = blanksAsPills(renderContractBodyToSafeHtml('Placeholder words about {code_name}.\nSigned by {signer_name}.', 'plain'))
    expect(html).toContain('<span data-paper-blank="code_name"')
    expect(html).toContain('>The code name</span>')
    expect(html).toContain('>The signer’s name</span>')
    expect(html).not.toContain('{code_name}')
    expect(html).not.toContain('{signer_name}')
  })

  it('does the same in a paper kept as HTML or Markdown', () => {
    // The cleaner needs a page to keep its tags, so the cleaned HTML is written out here.
    expect(blanksAsPills('<p>Placeholder <strong>{code_name}</strong> words.</p>')).toContain('<strong><span data-paper-blank="code_name"')
    expect(blanksAsPills(renderContractBodyToSafeHtml('# Placeholder\n\nSigned by {signer_name}.', 'markdown'))).toContain('>The signer’s name</span>')
  })

  it('reads only the words between tags, so a key in a link’s address stays as written', () => {
    const html = blanksAsPills('<p><a href="https://example.com/{code_name}">Placeholder {code_name}</a></p>')
    expect(html).toContain('href="https://example.com/{code_name}"')
    expect(html).toContain('>Placeholder <span data-paper-blank="code_name"')
  })

  it('leaves braces that name no blank as typed', () => {
    expect(blanksAsPills('<p>Placeholder {party} and { loose }.</p>')).toBe('<p>Placeholder {party} and { loose }.</p>')
  })

  it('draws a blank nothing fills in amber, with not set', () => {
    const html = blanksAsPills('<p>Signed {base_signed_on}.</p>')
    expect(html).toContain('>The day the base was signed, not set</span>')
    expect(html).toContain('var(--bg-amber-tint)')
  })

  it('answers a paper with no blank untouched', () => {
    const safe = renderContractBodyToSafeHtml('Placeholder words.\nA second line.', 'plain')
    expect(blanksAsPills(safe)).toBe(safe)
    expect(blanksAsPills('')).toBe('')
  })
})

describe('the words', () => {
  it('read plainly', () => {
    const words = [ADD_A_BLANK_WORDS.lead, ADD_A_BLANK_WORDS.readNote, ADD_A_BLANK_WORDS.noSource(['Our company’s name']), ADD_A_BLANK_WORDS.noSource(['Our company’s name', 'The day the base was signed']), ...blanksOffered().map(blankRowSays)]
    for (const w of words) expect(plainWordsFailures(w)).toEqual([])
  })
})
