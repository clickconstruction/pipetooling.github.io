import { describe, expect, it } from 'vitest'
import { blankChips } from './paperBlankChips'
import { BLANK_EDIT_WORDS, fillBlankFrom, renameBlank, renameRefusal, takeOutBlank } from './paperBlankEdits'

/** Every name here is a placeholder: the words of a made-up secrecy paper. */
const PAPER = 'Company: [Company legal name]\nVendor: [Vendor legal name]\n\nThe Vendor keeps {code_name} secret at [address].\n\nSection 4. [Reserved]\n\nAgain: [company legal name], for {code_name}.'
const COMPANY = 'ruled:company legal name'
const VENDOR = 'ruled:vendor legal name'
const ADDRESS = 'ruled:address'
const CODE = 'app:code_name'

describe('Fill it from…: a blank nobody fills becomes one the app fills', () => {
  it('writes the key in braces in every place the blank stands, and nowhere else', () => {
    const edit = fillBlankFrom(PAPER, 'plain', COMPANY, 'company_name')
    expect(edit?.places).toBe(2)
    expect(edit?.body).toBe(PAPER.replace('[Company legal name]', '{company_name}').replace('[company legal name]', '{company_name}'))
    expect(edit?.body).toContain('[Vendor legal name]')
    expect(edit?.body).toContain('[Reserved]')
  })

  it('leaves the cursor just past the first place it wrote', () => {
    const edit = fillBlankFrom(PAPER, 'plain', COMPANY, 'company_name')!
    expect(edit.body.slice(0, edit.caret)).toBe('Company: {company_name}')
  })

  it('the chips follow: the grey one is gone and a blue one stands', () => {
    const edit = fillBlankFrom(PAPER, 'plain', VENDOR, 'signer_name')!
    const ids = blankChips(edit.body, 'plain').map((c) => c.id)
    expect(ids).not.toContain(VENDOR)
    expect(ids).toContain('app:signer_name')
  })

  it('Change what fills it…: a blank the app fills takes another of the app’s blanks', () => {
    const edit = fillBlankFrom(PAPER, 'plain', CODE, 'site_address')!
    expect(edit.places).toBe(2)
    expect(edit.body).not.toContain('{code_name}')
    expect(edit.body.match(/\{site_address\}/g)).toHaveLength(2)
  })

  it('a key off the app’s list is refused, and the same blank again changes nothing', () => {
    expect(fillBlankFrom(PAPER, 'plain', COMPANY, 'not_a_blank')).toBeNull()
    expect(fillBlankFrom(PAPER, 'plain', CODE, 'code_name')).toEqual({ body: PAPER, places: 0, caret: PAPER.length })
  })

  it('a chip the words no longer hold changes nothing', () => {
    expect(fillBlankFrom(PAPER, 'plain', 'ruled:gone', 'company_name')).toEqual({ body: PAPER, places: 0, caret: PAPER.length })
  })
})

describe('Rename: every place follows', () => {
  it('writes the new name in every place, whatever its capitals were', () => {
    const edit = renameBlank(PAPER, 'plain', COMPANY, 'Buyer legal name')!
    expect(edit.places).toBe(2)
    expect(edit.body).toContain('Company: [Buyer legal name]')
    expect(edit.body).toContain('Again: [Buyer legal name],')
    expect(edit.body).not.toMatch(/company legal name/i)
  })

  it('takes a name typed with its brackets, and trims it', () => {
    expect(renameBlank('Site: [address]', 'plain', ADDRESS, '  [Site address] ')?.body).toBe('Site: [Site address]')
  })

  it('keeps a change of capitals alone', () => {
    expect(renameRefusal(PAPER, 'plain', ADDRESS, 'Address')).toBeNull()
    expect(renameBlank(PAPER, 'plain', ADDRESS, 'Address')?.body).toContain('secret at [Address].')
  })

  it('refuses an empty name, a long one, and one that is not a blank’s name', () => {
    expect(renameRefusal(PAPER, 'plain', ADDRESS, '  ')).toBe(BLANK_EDIT_WORDS.nameEmpty)
    expect(renameRefusal(PAPER, 'plain', ADDRESS, 'a'.repeat(61))).toBe(BLANK_EDIT_WORDS.nameTooLong)
    for (const bad of ['Reserved', 'sic', '2nd party', 'the "Site"', 'x']) expect(renameRefusal(PAPER, 'plain', ADDRESS, bad)).toBe(BLANK_EDIT_WORDS.nameShape)
    expect(renameBlank(PAPER, 'plain', ADDRESS, 'Reserved')).toBeNull()
  })

  it('refuses a name another blank of the paper carries, so two blanks are never made one by a slip', () => {
    expect(renameRefusal(PAPER, 'plain', ADDRESS, 'vendor legal name')).toBe(BLANK_EDIT_WORDS.nameTaken('vendor legal name'))
    expect(renameBlank(PAPER, 'plain', ADDRESS, 'Vendor legal name')).toBeNull()
  })

  it('a blank the app fills has no name of its own to change', () => {
    expect(renameBlank(PAPER, 'plain', CODE, 'Project name')).toBeNull()
  })

  it('in HTML an ampersand is written as HTML writes it, and the blank is still one blank', () => {
    const edit = renameBlank('<p>Vendor: [Vendor legal name]</p>', 'html', VENDOR, 'A & B Supply')!
    expect(edit.body).toBe('<p>Vendor: [A &amp; B Supply]</p>')
    expect(blankChips(edit.body, 'html').map((c) => c.label)).toEqual(['A & B Supply'])
  })
})

describe('Take it out: the blank goes and the words around it stay', () => {
  it('takes it from every place', () => {
    const edit = takeOutBlank(PAPER, 'plain', COMPANY)
    expect(edit.places).toBe(2)
    expect(edit.body).toContain('Company:\nVendor: [Vendor legal name]')
    expect(edit.body).toContain('Again:, for {code_name}.')
  })

  it('a space before the blank goes with it before a mark or a line’s end, and stays before a word', () => {
    expect(takeOutBlank('Notices go to [address].', 'plain', ADDRESS).body).toBe('Notices go to.')
    expect(takeOutBlank('Site: [address]', 'plain', ADDRESS).body).toBe('Site:')
    expect(takeOutBlank('At [address] the work starts.', 'plain', ADDRESS).body).toBe('At the work starts.')
    expect(takeOutBlank('[address] is the site.', 'plain', ADDRESS).body).toBe(' is the site.')
  })

  it('takes out a blank the app fills', () => {
    const edit = takeOutBlank(PAPER, 'plain', CODE)
    expect(edit.places).toBe(2)
    expect(edit.body).not.toContain('{code_name}')
    expect(edit.body).toContain('The Vendor keeps secret at [address].')
  })

  it('never touches a bracket that is the paper’s own words, or a tag', () => {
    expect(takeOutBlank(PAPER, 'plain', 'ruled:reserved')).toEqual({ body: PAPER, places: 0, caret: PAPER.length })
    const html = '<p data-x="[address]">Site: [address]</p>'
    expect(takeOutBlank(html, 'html', ADDRESS).body).toBe('<p data-x="[address]">Site:</p>')
  })
})

describe('the words', () => {
  it('the confirm says how many places', () => {
    expect(BLANK_EDIT_WORDS.takeOutTitle('Vendor legal name')).toBe('Take Vendor legal name out of the paper?')
    expect(BLANK_EDIT_WORDS.takeOutBody(1)).toBe('It stands in 1 place. The words around it stay.')
    expect(BLANK_EDIT_WORDS.takeOutBody(3)).toBe('It stands in 3 places. The words around them stay.')
  })

  it('the fill’s lead says how many places take the pick', () => {
    expect(BLANK_EDIT_WORDS.fillLead('address', 1)).toBe('Pick what fills address. Its place in the paper takes the pick.')
    expect(BLANK_EDIT_WORDS.fillLead('address', 2)).toBe('Pick what fills address. All 2 of its places in the paper take the pick.')
  })
})
