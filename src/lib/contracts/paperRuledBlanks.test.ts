// @vitest-environment jsdom
// jsdom, since the page's HTML is made safe by the browser's own parser.
import { describe, expect, it } from 'vitest'
import {
  RULED_LINE,
  RULED_LINE_HTML,
  isRuledBlankName,
  ruleBlanksInHtml,
  ruleBlanksInText,
  ruledBlankNames,
  ruledBlanksInText,
} from '../../../supabase/functions/_shared/paperRuledBlanks'
import { contractBodyToPlainText } from '../../../supabase/functions/_shared/jobContractPdf'
import { fillPlainBlanks } from './plainPaperBlanks'
import { renderContractBodyToSafeHtml } from '../renderContractBodyToSafeHtml'

/** Every name here is a placeholder: the words of a made-up secrecy paper. */
const L = RULED_LINE

describe('a blank nobody filled is a ruled line', () => {
  it('the line is the one the owner typed: eighteen underscores', () => {
    expect(RULED_LINE).toBe('__________________')
    expect(RULED_LINE).toHaveLength(18)
  })

  it('rules the four blanks of a secrecy paper, and keeps the words before each', () => {
    const paper = ['Company: [Company legal name]', 'Vendor: [Vendor legal name]', 'Project: [code name]', 'Site: [address]'].join('\n')
    expect(ruleBlanksInText(paper)).toBe([`Company: ${L}`, `Vendor: ${L}`, `Project: ${L}`, `Site: ${L}`].join('\n'))
    expect(ruledBlankNames(paper)).toEqual(['Company legal name', 'Vendor legal name', 'code name', 'address'])
  })

  it('leaves words with no blank exactly as they are', () => {
    const paper = 'The Vendor keeps the Project secret for two years.\n\nSigned at the site.'
    expect(ruleBlanksInText(paper)).toBe(paper)
    expect(ruleBlanksInText('')).toBe('')
    expect(ruleBlanksInText(null)).toBe('')
    expect(ruledBlankNames(paper)).toEqual([])
  })

  it('rules a blank in the middle of a sentence, and two in one line', () => {
    expect(ruleBlanksInText('This agreement is between [Company legal name] and [Vendor legal name], as of [date].')).toBe(`This agreement is between ${L} and ${L}, as of ${L}.`)
  })

  it('says where each blank stands', () => {
    expect(ruledBlanksInText('Site: [address]')).toEqual([{ name: 'address', start: 6, end: 15 }])
  })

  it('names a blank once however often it is written, case aside', () => {
    expect(ruledBlankNames('[Code name] and again [code name], then [address]')).toEqual(['Code name', 'address'])
  })
})

describe('a bracket that is the paper’s own words is not ruled', () => {
  const own = [
    'The parties [sic] agree.',
    '[Signature page follows]',
    '[Signature Page to Follow]',
    '[Remainder of page intentionally left blank]',
    '[This page intentionally left blank]',
    '[Intentionally omitted]',
    'Section 4. [Reserved]',
    'as the court held [emphasis added]',
    '[citation omitted]',
    '[alteration in original]',
    '[Seal]',
    '[L.S.]',
    'Fee: [N/A]',
    '[Redacted]',
    '[Continued on next page]',
    '[End of agreement]',
  ]
  it.each(own)('%s', (words) => {
    expect(ruleBlanksInText(words)).toBe(words)
  })

  it('a tick box, a footnote and a list mark keep their brackets', () => {
    for (const words of ['[x] Agreed', '[X] Agreed', '[ ] Not agreed', 'as shown[1]', 'see note [12]', 'see note [^3]', '[a] the first, [b] the second', '[i] one, [ii] two, [iv] four', '[...]', '[…]']) {
      expect(ruleBlanksInText(words)).toBe(words)
    }
  })

  it('a quote’s alterations keep their brackets: a bracket that touches a letter', () => {
    for (const words of ['"[T]he Vendor shall"', 'each employee[s]', 'the vendor[s’] duty', 'clause 4[b]']) {
      expect(ruleBlanksInText(words)).toBe(words)
    }
  })

  it('a bracket that holds a sentence’s marks is words, not a name', () => {
    for (const words of ['[the "Company"]', '[see Exhibit A: the site plan]', '[$500 per day]', '[as amended; see above]', '[Is this right?]', '[50% of the fee]']) {
      expect(ruleBlanksInText(words)).toBe(words)
    }
  })

  it('a run too long to be a name is words', () => {
    const long = `[${'the vendor shall keep every drawing and every word of it secret '.repeat(1).trim()}]`
    expect(long.length).toBeGreaterThan(62)
    expect(ruleBlanksInText(long)).toBe(long)
    expect(isRuledBlankName('a'.repeat(60))).toBe(true)
    expect(isRuledBlankName('a'.repeat(61))).toBe(false)
  })

  it('a bracket that runs over two lines is words', () => {
    const words = 'between [Company\nlegal name] and the Vendor'
    expect(ruleBlanksInText(words)).toBe(words)
  })

  it('names with the marks a name carries are blanks', () => {
    for (const name of ['Vendor’s legal name', "Owner's rep", 'City, State', 'P.O. box', 'Suite #', 'Day/Month/Year', 'A & B Supply', 'co-signer', 'TBD', 'Date 2']) {
      expect(isRuledBlankName(name)).toBe(true)
    }
  })
})

describe('the app’s own blanks are another kind and are left alone', () => {
  it('a key in braces is never ruled', () => {
    const paper = 'Project: {code_name}. Company: [Company legal name].'
    expect(ruleBlanksInText(paper)).toBe(`Project: {code_name}. Company: ${L}.`)
  })

  it('a paper is filled first and ruled after, and a filled value is untouched', () => {
    const filled = fillPlainBlanks('Project: {code_name}. Vendor: [Vendor legal name].', { code_name: 'Sample Site A' }, 'plain').body
    expect(ruleBlanksInText(filled)).toBe(`Project: Sample Site A. Vendor: ${L}.`)
  })
})

describe('Markdown', () => {
  it('a link, a picture and a link’s reference keep their brackets in Markdown source', () => {
    const md = { markdown: true }
    for (const words of ['[our site](https://example.com)', '![the logo](logo.png)', '[the terms][terms]', '[terms]: https://example.com/terms']) {
      expect(ruleBlanksInText(words, md)).toBe(words)
    }
    expect(ruleBlanksInText('Company: [Company legal name]', md)).toBe(`Company: ${L}`)
    // A colon after a blank in the middle of a line is a sentence's own.
    expect(ruleBlanksInText('For [Company legal name]: the terms below.', md)).toBe(`For ${L}: the terms below.`)
  })

  it('the PDF’s words are made plain first and ruled after, so Markdown never reads the line as a mark', () => {
    const source = '## Parties\n\n**Company:** [Company legal name]\n\n[Vendor legal name] and [code name]'
    const plain = contractBodyToPlainText(source, 'markdown')
    expect(ruleBlanksInText(plain, { markdown: true })).toBe(`Parties\n\nCompany: ${L}\n\n${L} and ${L}`)
  })

  it('the page’s words are made HTML first and ruled after, so the line is never a rule across the page', () => {
    const html = ruleBlanksInHtml(renderContractBodyToSafeHtml('**Company:** [Company legal name]\n\n[address]\n\n[our site](https://example.com)', 'markdown'))
    expect(html).toContain(`<strong>Company:</strong> ${RULED_LINE_HTML}`)
    expect(html).toContain(`<p>${RULED_LINE_HTML}</p>`)
    expect(html).not.toContain('<hr')
    expect(html).toContain('>our site</a>')
  })
})

describe('a page’s HTML', () => {
  it('rules the words between tags and never a tag’s own', () => {
    const html = '<p>Company: [Company legal name]</p><p><a href="https://example.com/?q=[address]">the [sic] site</a></p>'
    expect(ruleBlanksInHtml(html)).toBe(`<p>Company: ${RULED_LINE_HTML}</p><p><a href="https://example.com/?q=[address]">the [sic] site</a></p>`)
  })

  it('reads a name with an ampersand as HTML writes it', () => {
    expect(ruleBlanksInHtml('<p>[A &amp; B Supply legal name]</p>')).toBe(`<p>${RULED_LINE_HTML}</p>`)
  })

  it('a plain paper, drawn for the page, is ruled where its blanks stand', () => {
    const html = ruleBlanksInHtml(renderContractBodyToSafeHtml('Company: [Company legal name]\nSite: [address]', 'plain'))
    expect(html).toContain(`Company: ${RULED_LINE_HTML}\nSite: ${RULED_LINE_HTML}`)
  })

  it('HTML with no bracket comes back as it is', () => {
    expect(ruleBlanksInHtml('<p>No blank here.</p>')).toBe('<p>No blank here.</p>')
    expect(ruleBlanksInHtml(null)).toBe('')
  })

  it('the office’s own window may draw the line with the blank’s name on it', () => {
    expect(ruleBlanksInHtml('<p>Site: [address]</p>', (b) => `<u data-name="${b.name}">${RULED_LINE}</u>`)).toBe(`<p>Site: <u data-name="address">${RULED_LINE}</u></p>`)
  })
})
