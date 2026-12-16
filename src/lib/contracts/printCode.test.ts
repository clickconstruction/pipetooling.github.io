/**
 * A printed signing code (punch list #458, step 8): the day it ends, its limit, the sheet's words and the list of the
 * ones that still work. Every name, company and address here is made up. The company's clock is Central: on these
 * days midnight is 06:00 UTC, and 05:00 UTC while daylight time runs.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { plainWordsFailures } from '../plainWords'
import type { PaperSite } from '../addresses/paperSite'
import { SIGNING_CODE_WORDS, signingCodeLife } from '../../../supabase/functions/_shared/signingCode'
import {
  PRINT_CODE_COLUMNS,
  PRINT_CODE_FULL_WORDS,
  PRINT_CODE_NO_SITE,
  PRINT_CODE_PAPER_GONE,
  PRINT_CODE_WORDS,
  madePrintCodeOf,
  printCodeAlreadyWords,
  printCodeDayBounds,
  printCodeDayWords,
  printCodeEndConfirm,
  printCodeEndsAt,
  printCodeLifeBody,
  printCodeLifeHold,
  printCodeLineWords,
  printCodeLines,
  printCodeMadeWords,
  printCodePapers,
  printCodePapersWords,
  printCodeSheet,
  printCodeSiteLabel,
  printCodeWorks,
  type PrintCodeRow,
} from './printCode'

/** Tuesday Dec 1, 2026, 9:00 AM Central. */
const NOW = Date.parse('2026-12-01T15:00:00Z')

describe('the day a printed code ends', () => {
  it('is the last moment of the picked day, company time', () => {
    expect(printCodeEndsAt('2026-12-31')).toBe('2027-01-01T05:59:59.999Z')
    // A summer day ends an hour sooner on the UTC clock.
    expect(printCodeEndsAt('2026-07-04')).toBe('2026-07-05T04:59:59.999Z')
  })

  it('is nothing for what is no day', () => {
    for (const bad of ['', '12/31/2026', '2026-12', 'soon']) expect(printCodeEndsAt(bad)).toBeNull()
  })

  it('offers today through the last day inside the most a printed code may run, and starts 30 days out', () => {
    expect(printCodeDayBounds(NOW)).toEqual({ min: '2026-12-01', max: '2027-02-28', start: '2026-12-31' })
  })

  it('leaves today out in the last minutes before midnight, when its end is too near to take', () => {
    // 11:50 PM Central on Dec 1.
    expect(printCodeDayBounds(Date.parse('2026-12-02T05:50:00Z')).min).toBe('2026-12-02')
    // 11:40 PM: twenty minutes are left, which clears the ten the function asks and the room for a clock that is off.
    expect(printCodeDayBounds(Date.parse('2026-12-02T05:40:00Z')).min).toBe('2026-12-01')
  })

  it('offers only days the function takes, across the year and across both clock changes', () => {
    // Every six hours and seven minutes for a year: each bound, and the start, must pass the function's own rule,
    // even on a clock that runs the room ahead of or behind the function's.
    const step = (6 * 60 + 7) * 60000
    for (let now = Date.parse('2026-01-01T00:00:00Z'); now < Date.parse('2027-01-01T00:00:00Z'); now += step) {
      const { min, max, start } = printCodeDayBounds(now)
      expect(min <= start && start <= max, new Date(now).toISOString()).toBe(true)
      for (const ymd of [min, start, max]) {
        for (const skew of [-4 * 60000, 0, 4 * 60000]) {
          const life = signingCodeLife({ kind: 'print', ends_at: printCodeEndsAt(ymd), paper_cap: 25 }, now + skew)
          expect(life.ok, `${new Date(now).toISOString()} ${ymd} ${skew}`).toBe(true)
        }
      }
    }
  })

  it('reads a day as a value', () => {
    expect(printCodeDayWords('2026-12-31')).toBe('Dec 31, 2026')
  })
})

describe('the limit on papers', () => {
  it('is a whole number as typed, or nothing', () => {
    expect(printCodePapers('25')).toBe(25)
    expect(printCodePapers(' 7 ')).toBe(7)
    expect(printCodePapers(40)).toBe(40)
    for (const bad of ['', '2.5', '-3', 'ten', '1e3', null, undefined]) expect(printCodePapers(bad)).toBeNull()
  })

  it('counts papers in words', () => {
    expect(printCodePapersWords(1)).toBe('1 paper')
    expect(printCodePapersWords(25)).toBe('25 papers')
  })
})

describe('whether a day and a limit make a printed code', () => {
  it('passes what the function takes', () => {
    expect(printCodeLifeHold({ ymd: '2026-12-31', papers: '25', nowMs: NOW })).toBeNull()
    expect(printCodeLifeHold({ ymd: '2026-12-01', papers: 1, nowMs: NOW })).toBeNull()
    expect(printCodeLifeHold({ ymd: '2027-02-28', papers: '500', nowMs: NOW })).toBeNull()
  })

  it('holds a day that is over, too far out or no day, in the function’s words', () => {
    for (const ymd of ['2026-11-30', '2027-03-01', '2027-12-01', '', 'soon']) expect(printCodeLifeHold({ ymd, papers: '25', nowMs: NOW }), ymd).toBe(SIGNING_CODE_WORDS.printEnds)
  })

  it('holds a limit that is none, zero, a fraction or over the most, in the function’s words', () => {
    for (const papers of ['', '0', '501', '2.5', 'many', null]) expect(printCodeLifeHold({ ymd: '2026-12-31', papers, nowMs: NOW }), String(papers)).toBe(SIGNING_CODE_WORDS.printPapers)
  })

  it('posts the kind, the end as an instant and the limit as a number', () => {
    expect(printCodeLifeBody({ ymd: '2026-12-31', papers: '40' })).toEqual({ kind: 'print', ends_at: '2027-01-01T05:59:59.999Z', paper_cap: 40 })
    expect(printCodeLifeBody({ ymd: 'soon', papers: '40' })).toBeNull()
    expect(printCodeLifeBody({ ymd: '2026-12-31', papers: 'many' })).toBeNull()
  })
})

describe('the code once it is made', () => {
  const answer = { ok: true, code_id: 'c1', kind: 'print', url: 'https://example.com/contract/code?c=tok', ends_at: '2027-01-01T05:59:59.999Z', paper_cap: 40, document_name: 'Site secrecy agreement' }

  it('is read from the function’s answer', () => {
    expect(madePrintCodeOf(answer)).toEqual({ codeId: 'c1', url: 'https://example.com/contract/code?c=tok', endsAt: '2027-01-01T05:59:59.999Z', paperCap: 40, paperName: 'Site secrecy agreement' })
  })

  it('is nothing for a window’s code, a refusal or an answer with a piece missing', () => {
    expect(madePrintCodeOf({ ...answer, kind: 'window' })).toBeNull()
    expect(madePrintCodeOf({ ...answer, ok: false })).toBeNull()
    expect(madePrintCodeOf({ ...answer, url: '' })).toBeNull()
    expect(madePrintCodeOf({ ...answer, ends_at: 'soon' })).toBeNull()
    expect(madePrintCodeOf({ ...answer, paper_cap: 0 })).toBeNull()
    expect(madePrintCodeOf(null)).toBeNull()
  })

  it('says its day and its limit, each a value', () => {
    const words = printCodeMadeWords({ endsAt: '2027-01-01T05:59:59.999Z', paperCap: 40 })
    expect(plainSentence(words)).toBe('It works through Dec 31, 2026 and may make 40 papers.')
    expect(words).toContain('⟪day|Dec 31, 2026⟫')
    expect(words).toContain('⟪count|40 papers⟫')
  })
})

describe('the sheet', () => {
  it('names our company, the paper, what to do, the day and who to ask', () => {
    expect(printCodeSheet({ company: 'Sample Plumbing Co', paperName: 'Site secrecy agreement', endsAt: '2027-01-01T05:59:59.999Z', shownBy: ' Sam  Rivers ' })).toEqual({
      company: 'Sample Plumbing Co',
      paper: 'Site secrecy agreement',
      scan: 'Scan to read and sign',
      through: 'This code works through Thursday Dec 31, 2026.',
      ask: 'Questions? Ask Sam Rivers.',
    })
  })

  it('asks nobody when the maker’s name is not known', () => {
    expect(printCodeSheet({ company: 'Sample Plumbing Co', paperName: 'Vendor NDA', endsAt: '2027-01-01T05:59:59.999Z', shownBy: null }).ask).toBe('')
  })

  it('carries no site, limit or count: nothing but those five lines', () => {
    const sheet = printCodeSheet({ company: 'Sample Plumbing Co', paperName: 'Vendor NDA', endsAt: '2027-01-01T05:59:59.999Z', shownBy: 'Sam Rivers' })
    expect(Object.keys(sheet).sort()).toEqual(['ask', 'company', 'paper', 'scan', 'through'])
  })
})

const code = (over: Partial<PrintCodeRow> & { id: string }): PrintCodeRow => ({
  kind: 'print',
  shown_by: 'u-sam',
  book_document_id: 'b-secrecy',
  created_at: '2026-11-30T20:00:00Z',
  ends_at: '2027-01-01T05:59:59.999Z',
  ended_at: null,
  paper_cap: 25,
  papers_made: 3,
  site_development_id: null,
  site_address_key: '118 old quarry trl sampleton tx',
  site_address: '118 Old Quarry Trl, Sampleton, TX',
  ...over,
})

const FACTS = {
  nowMs: NOW,
  userId: 'u-sam',
  papers: new Map([
    ['b-secrecy', 'Site secrecy agreement'],
    ['b-nda', 'Vendor NDA'],
  ]),
  people: new Map([
    ['u-sam', 'Sam Rivers'],
    ['u-lena', 'Lena Park'],
  ]),
  developments: new Map([['d-ranch', 'Old Quarry Ranch']]),
}

describe('the list of printed codes that still work', () => {
  it('reads every column it draws and never the token’s hash', () => {
    for (const column of Object.keys(code({ id: 'x' }))) expect(PRINT_CODE_COLUMNS.split(', ')).toContain(column)
    expect(PRINT_CODE_COLUMNS).not.toContain('token')
  })

  it('holds a printed code that was not ended and whose day is not over', () => {
    expect(printCodeWorks(code({ id: 'a' }), NOW)).toBe(true)
    expect(printCodeWorks(code({ id: 'a', ended_at: '2026-12-01T10:00:00Z' }), NOW)).toBe(false)
    expect(printCodeWorks(code({ id: 'a', ends_at: '2026-12-01T05:59:59.999Z' }), NOW)).toBe(false)
    expect(printCodeWorks(code({ id: 'a', kind: 'window' }), NOW)).toBe(false)
    expect(printCodeWorks(code({ id: 'a', ends_at: 'soon' }), NOW)).toBe(false)
  })

  it('lists them soonest to end first, then by paper, with ended, over and window codes left off', () => {
    const lines = printCodeLines(
      [
        code({ id: 'late', ends_at: '2027-02-01T05:59:59.999Z' }),
        code({ id: 'soon-b', ends_at: '2026-12-05T05:59:59.999Z', book_document_id: 'b-secrecy' }),
        code({ id: 'soon-a', ends_at: '2026-12-05T05:59:59.999Z', book_document_id: 'b-nda' }),
        code({ id: 'ended', ended_at: '2026-12-01T10:00:00Z' }),
        code({ id: 'over', ends_at: '2026-11-30T05:59:59.999Z' }),
        code({ id: 'window', kind: 'window' }),
      ],
      FACTS,
    )
    expect(lines.map((l) => l.id)).toEqual(['soon-b', 'soon-a', 'late'])
  })

  it('says each line’s paper, site, day, count, limit and maker', () => {
    const [line] = printCodeLines([code({ id: 'a', shown_by: 'u-lena', papers_made: 3, paper_cap: 40 })], FACTS)
    expect(line).toEqual({ id: 'a', paper: 'Site secrecy agreement', site: '118 Old Quarry Trl, Sampleton, TX', endsYmd: '2026-12-31', made: 3, cap: 40, full: false, mine: false, madeBy: 'Lena Park' })
    expect(plainSentence(printCodeLineWords(line!))).toBe('Works through Dec 31, 2026. 3 of 40 papers made. Made by Lena Park.')
  })

  it('says you for the reader’s own code, and leaves the maker off when the name did not read', () => {
    const [mine, unknown] = printCodeLines([code({ id: 'a', ends_at: '2026-12-05T05:59:59.999Z' }), code({ id: 'b', shown_by: 'u-gone' })], FACTS)
    expect(mine!.mine).toBe(true)
    expect(plainSentence(printCodeLineWords(mine!))).toBe('Works through Dec 4, 2026. 3 of 25 papers made. Made by you.')
    expect(plainSentence(printCodeLineWords(unknown!))).toBe('Works through Dec 31, 2026. 3 of 25 papers made.')
  })

  it('marks each value in a line', () => {
    const [line] = printCodeLines([code({ id: 'a', paper_cap: 1, papers_made: 0 })], FACTS)
    expect(printCodeLineWords(line!)).toBe('Works through ⟪day|Dec 31, 2026⟫. ⟪count|0⟫ of ⟪count|1⟫ paper made. Made by ⟪who|you⟫.')
  })

  it('marks a code that has made every paper it may, and keeps it on the list', () => {
    const [line] = printCodeLines([code({ id: 'a', papers_made: 25 })], FACTS)
    expect(line!.full).toBe(true)
    expect(plainWordsFailures(PRINT_CODE_FULL_WORDS)).toEqual([])
  })

  it('names a development by its name, no site as No site, and a paper that left the library', () => {
    const lines = printCodeLines(
      [
        code({ id: 'dev', ends_at: '2026-12-03T05:59:59.999Z', site_development_id: 'd-ranch', site_address_key: null, site_address: null }),
        code({ id: 'none', ends_at: '2026-12-04T05:59:59.999Z', site_address_key: null, site_address: null }),
        code({ id: 'gone', ends_at: '2026-12-05T05:59:59.999Z', book_document_id: 'b-deleted' }),
      ],
      FACTS,
    )
    expect(lines.map((l) => l.site)).toEqual(['Old Quarry Ranch', PRINT_CODE_NO_SITE, '118 Old Quarry Trl, Sampleton, TX'])
    expect(lines[2]!.paper).toBe(PRINT_CODE_PAPER_GONE)
    expect(printCodeSiteLabel({ site_development_id: 'd-unread', site_address_key: null, site_address: null }, FACTS.developments)).toBe('A development')
  })

  it('holds to one site when asked: an address, a development, or no site', () => {
    const rows = [
      code({ id: 'here' }),
      code({ id: 'there', site_address_key: '9 elm st sampleton tx', site_address: '9 Elm St, Sampleton, TX' }),
      code({ id: 'dev', site_development_id: 'd-ranch', site_address_key: null, site_address: null }),
      code({ id: 'none', site_address_key: null, site_address: null }),
    ]
    const here: PaperSite = { kind: 'address', key: '118 old quarry trl sampleton tx', address: '118 Old Quarry Trl, Sampleton, TX' }
    const ranch: PaperSite = { kind: 'development', developmentId: 'd-ranch', name: 'Old Quarry Ranch' }
    expect(printCodeLines(rows, { ...FACTS, site: here }).map((l) => l.id)).toEqual(['here'])
    expect(printCodeLines(rows, { ...FACTS, site: ranch }).map((l) => l.id)).toEqual(['dev'])
    expect(printCodeLines(rows, { ...FACTS, site: null }).map((l) => l.id)).toEqual(['none'])
    expect(printCodeLines(rows, FACTS).map((l) => l.id).sort()).toEqual(['dev', 'here', 'none', 'there'])
  })
})

describe('ending a printed code', () => {
  it('names the maker first when the code is someone else’s, and not for your own or a maker with no name (call 28)', () => {
    const line = { paper: 'Vendor NDA', site: PRINT_CODE_NO_SITE }
    expect(printCodeEndConfirm({ ...line, mine: false, madeBy: 'Lena Park' }).message).toMatch(/^Lena Park made this code\. Every printed sheet of this code stops working\./)
    expect(printCodeEndConfirm({ ...line, mine: true, madeBy: 'Sam Rivers' }).message).toMatch(/^Every printed sheet/)
    expect(printCodeEndConfirm({ ...line, mine: false, madeBy: '' }).message).toMatch(/^Every printed sheet/)
  })

  it('confirms with a button that names the act, and says what it stops', () => {
    const confirm = printCodeEndConfirm({ paper: 'Vendor NDA', site: '118 Old Quarry Trl, Sampleton, TX', mine: true, madeBy: 'Sam Rivers' })
    expect(confirm.title).toBe('End the printed code: Vendor NDA')
    expect(confirm.confirmLabel).toBe('End the code')
    expect(confirm.message).toContain('for 118 Old Quarry Trl, Sampleton, TX stops working.')
    expect(confirm.message).toContain('keeps their own signing link')
    expect(printCodeEndConfirm({ paper: 'Vendor NDA', site: PRINT_CODE_NO_SITE, mine: true, madeBy: '' }).message).toMatch(/^Every printed sheet of this code stops working\./)
  })
})

describe('the words', () => {
  it('count the codes a site already has', () => {
    expect(printCodeAlreadyWords(0)).toBe('')
    expect(plainSentence(printCodeAlreadyWords(1))).toBe('This site already has 1 printed code that still works.')
    expect(plainSentence(printCodeAlreadyWords(2))).toBe('This site already has 2 printed codes that still work.')
  })

  it('are plain', () => {
    const W = PRINT_CODE_WORDS
    const sheet = printCodeSheet({ company: 'Sample Plumbing Co', paperName: 'Vendor NDA', endsAt: '2027-01-01T05:59:59.999Z', shownBy: 'Sam Rivers' })
    const lines = [
      W.lead,
      W.once,
      PRINT_CODE_FULL_WORDS,
      sheet.through,
      sheet.ask,
      plainSentence(printCodeAlreadyWords(2)),
      plainSentence(printCodeMadeWords({ endsAt: '2027-01-01T05:59:59.999Z', paperCap: 40 })),
      printCodeEndConfirm({ paper: 'Vendor NDA', site: PRINT_CODE_NO_SITE, mine: false, madeBy: 'Lena Park' }).message,
    ]
    for (const line of lines) expect(plainWordsFailures(line), line).toEqual([])
  })
})
