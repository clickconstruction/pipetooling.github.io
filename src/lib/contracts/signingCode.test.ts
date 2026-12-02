/**
 * A signing code's rules (punch list #458, step 4): who may show one, which paper goes off it, its two kinds, how long
 * it lives, how many papers it makes, who a walk-up is, the one paper each gets and the company a typed one is. Every name, company,
 * address and number here is made up.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { quickSendNoContentWords } from '../contractsQuickSend'
import { SITE_ADDRESS_MAX, SITE_KEY_MAX, paperSiteColumns } from '../addresses/paperSite'
import { PERSON_PAPER_LINK_DAYS } from './personPaperSend'
import { signingCallerRefusal } from '../../../supabase/functions/_shared/contractSigningSend'
import {
  SIGNING_CODE_LINK_DAYS,
  SIGNING_CODE_MINUTES,
  SIGNING_CODE_PAPER_CAP,
  SIGNING_CODE_APP_HOSTS,
  SIGNING_CODE_PATH,
  SIGNING_CODE_SHORT_HOST,
  SIGNING_CODE_SHORT_PATH,
  SIGNING_CODE_TOKEN,
  SIGNING_CODE_TOKEN_LENGTH,
  SIGNING_CODE_TOKEN_LETTERS,
  SIGNING_CODE_PRINT_MAX_DAYS,
  SIGNING_CODE_PRINT_MAX_PAPERS,
  SIGNING_CODE_WORDS,
  cleanCompanyName,
  codeBlanksVerdict,
  companyOnFile,
  companySearchWord,
  mobileDigits,
  signingCodeCallerRefusal,
  signingCodeEndsAt,
  signingCodeIsFull,
  signingCodeLife,
  signingCodeNoWords,
  signingCodePaperRefusal,
  signingCodePublicFacts,
  signingCodeSite,
  signingCodeState,
  signingCodeToken,
  signingCodeTokenFrom,
  signingCodeTokenOf,
  signingCodeUrl,
  walkUpEntry,
  walkUpLinkExpiresAt,
  walkUpPaperRow,
  walkUpPlan,
  type CodeLibraryPaper,
  type CompanyOnFile,
  type SigningCodeRow,
  type WalkUpEntry,
} from '../../../supabase/functions/_shared/signingCode'

const NOW = Date.parse('2026-11-30T20:14:00.000Z')
const DEV = '11111111-2222-4333-8444-555555555555'
const CODE: SigningCodeRow = {
  id: 'code-1',
  shown_by: 'leader-1',
  book_document_id: 'book-1',
  ends_at: '2026-11-30T21:14:00.000Z',
  ended_at: null,
  paper_cap: 25,
  papers_made: 0,
  site_development_id: null,
  site_address_key: '118 old quarry trl sampleton tx',
  site_address: '118 Old Quarry Trl, Sampleton, TX',
}
const PAPER: CodeLibraryPaper = { id: 'book-1', document_name: 'Site secrecy agreement', book_body_html: '<p>The words.</p>', book_body_format: 'html', form_template_id: null, name_es: 'Acuerdo de confidencialidad' }
const entryOf = (body: Parameters<typeof walkUpEntry>[0]): WalkUpEntry => {
  const read = walkUpEntry(body)
  if (!read.ok) throw new Error(read.error)
  return read.entry
}

describe('who may show a code', () => {
  it('is whoever may send a paper, refused in the send’s own words', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) expect(signingCodeCallerRefusal({ role }), role).toBeNull()
    for (const caller of [null, { role: 'estimator' }, { role: 'subcontractor' }, { role: 'master_technician', read_only: true }, { role: 'dev', is_digital_twin: true }]) {
      expect(signingCodeCallerRefusal(caller)).toEqual(signingCallerRefusal(caller))
      expect(signingCodeCallerRefusal(caller)?.status).toBe(403)
    }
  })
})

describe('which paper goes off a code', () => {
  it('is any library paper a send can send: words, a form, or a link', () => {
    expect(signingCodePaperRefusal(PAPER)).toBeNull()
    expect(signingCodePaperRefusal(PAPER, '  ')).toBeNull()
    expect(signingCodePaperRefusal({ ...PAPER, form_template_id: 'form-1', book_body_html: null })).toBeNull()
    expect(signingCodePaperRefusal({ ...PAPER, book_body_html: ' ', canonical_document_url: 'https://example.com/paper.pdf' })).toBeNull()
  })

  it('refuses a paper that is gone, and one with nothing to sign', () => {
    expect(signingCodePaperRefusal(null)).toEqual({ status: 404, error: SIGNING_CODE_WORDS.gone })
    expect(signingCodePaperRefusal({ ...PAPER, book_body_html: '  \n ' })?.error).toBe(signingCodeNoWords(PAPER.document_name))
    expect(signingCodePaperRefusal({ ...PAPER, book_body_html: null, canonical_document_url: '  ' })?.status).toBe(400)
  })

  it('says of a paper with nothing to sign exactly what the send window says', () => {
    expect(signingCodeNoWords('Vendor NDA')).toBe(quickSendNoContentWords('Vendor NDA'))
  })

  it('sends a paper built from a job’s settings back to its job', () => {
    expect(signingCodePaperRefusal({ ...PAPER, book_body_html: null, settings_def: { topics: [] } })).toEqual({ status: 400, error: SIGNING_CODE_WORDS.settings })
  })

  it('refuses a paper held for a blank, in the reason it is handed', () => {
    expect(signingCodePaperRefusal(PAPER, 'This paper holds a blank.')).toEqual({ status: 400, error: 'This paper holds a blank.' })
    expect(signingCodePaperRefusal({ ...PAPER, form_template_id: 'form-1' }, 'Set The code name first.')?.error).toBe('Set The code name first.')
  })
})

describe('the site a code names', () => {
  it('is none when nothing is posted', () => {
    const none = { site_development_id: null, site_address_key: null, site_address: null, site_prints_address: false }
    expect(signingCodeSite(null)).toEqual(none)
    expect(signingCodeSite({})).toEqual(none)
    expect(signingCodeSite({ site_address_key: '  ', site_address: '' })).toEqual(none)
  })

  it('is an address by its key, as a sent paper keeps it, with the print off', () => {
    const site = { kind: 'address' as const, key: '118 old quarry trl sampleton tx', address: '118 Old Quarry Trl, Sampleton, TX' }
    expect(signingCodeSite(paperSiteColumns(site, true))).toEqual(paperSiteColumns(site, false))
  })

  it('is a development, as a sent paper keeps it', () => {
    const site = { kind: 'development' as const, developmentId: DEV, name: 'Old Quarry Ranch' }
    expect(signingCodeSite(paperSiteColumns(site))).toEqual(paperSiteColumns(site))
    expect(signingCodeSite({ site_development_id: DEV.toUpperCase() })?.site_development_id).toBe(DEV)
  })

  it('is no site when the two are mixed, a half is missing or a word is too long', () => {
    expect(signingCodeSite({ site_development_id: DEV, site_address_key: 'k', site_address: 'a' })).toBeNull()
    expect(signingCodeSite({ site_development_id: 'not-an-id' })).toBeNull()
    expect(signingCodeSite({ site_address_key: 'k' })).toBeNull()
    expect(signingCodeSite({ site_address: '118 Old Quarry Trl' })).toBeNull()
    expect(signingCodeSite({ site_address_key: 'k'.repeat(SITE_KEY_MAX + 1), site_address: 'a' })).toBeNull()
    expect(signingCodeSite({ site_address_key: 7, site_address: {} } as never)).toEqual(signingCodeSite({}))
  })

  it('cuts an address to what the row takes', () => {
    expect(signingCodeSite({ site_address_key: 'k', site_address: 'a'.repeat(SITE_ADDRESS_MAX + 40) })?.site_address).toHaveLength(SITE_ADDRESS_MAX)
  })
})

describe('how long a code lives', () => {
  it('is an hour from when it is made', () => {
    expect(SIGNING_CODE_MINUTES).toBe(60)
    expect(signingCodeEndsAt(NOW)).toBe('2026-11-30T21:14:00.000Z')
  })

  it('works until its hour is up or someone ends it', () => {
    expect(signingCodeState(CODE, NOW)).toBe('live')
    expect(signingCodeState(CODE, Date.parse(CODE.ends_at) - 1)).toBe('live')
    expect(signingCodeState(CODE, Date.parse(CODE.ends_at))).toBe('timeUp')
    expect(signingCodeState({ ...CODE, ended_at: '2026-11-30T20:20:00.000Z' }, NOW)).toBe('ended')
  })

  it('is ended when there is no code or its date cannot be read', () => {
    expect(signingCodeState(null, NOW)).toBe('ended')
    expect(signingCodeState({ ends_at: 'soon', ended_at: null }, NOW)).toBe('timeUp')
  })

  it('is drawn with the short address in capitals on the app’s own host (punch list #471, step 2)', () => {
    expect(signingCodeUrl('https://clicktooling.com', '0123456789abcde')).toBe('HTTPS://PRTS.CO/G/S/0123456789ABCDE')
    expect(signingCodeUrl('https://www.clicktooling.com/', ' 0123456789abcde ')).toBe('HTTPS://PRTS.CO/G/S/0123456789ABCDE')
    // 35 characters, every one a letter a code packs tightly: the most that fits 29 squares at the highest level.
    expect(signingCodeUrl('https://clicktooling.com', '0123456789abcde')).toMatch(/^[0-9A-Z $%*+\-./:]{35}$/)
  })

  it('keeps its own origin anywhere else, so a code made on a dev server opens that server', () => {
    expect(signingCodeUrl('http://localhost:5173/', '0123456789ABCDE')).toBe('http://localhost:5173/g/s/0123456789abcde')
    expect(signingCodeUrl('https://app.example.com', '0123456789abcde')).toBe(`https://app.example.com${SIGNING_CODE_SHORT_PATH}/0123456789abcde`)
    // A host that only ends like the app's is not the app's.
    expect(signingCodeUrl('https://notclicktooling.com', '0123456789abcde')).toBe('https://notclicktooling.com/g/s/0123456789abcde')
  })

  it('the short path is one every kept copy of the app hands to the network, and the page still answers the old one', () => {
    expect(SIGNING_CODE_SHORT_PATH).toBe('/g/s')
    expect(SIGNING_CODE_PATH).toBe('/contract/code')
    // The service worker's own list: a navigation under /g/ is never answered with the kept shell (v2.3147).
    const worker = readFileSync(resolve(__dirname, '..', '..', 'sw.ts'), 'utf8')
    expect(worker).toContain('/^\\/g\\//')
    expect(SIGNING_CODE_SHORT_HOST).toBe('prts.co')
    expect(SIGNING_CODE_APP_HOSTS).toContain('clicktooling.com')
  })
})

describe('a code’s token', () => {
  it('is 15 letters from 32, one letter a byte, lower-cased as it is kept', () => {
    expect(SIGNING_CODE_TOKEN_LENGTH).toBe(15)
    expect(SIGNING_CODE_TOKEN_LETTERS).toHaveLength(32)
    expect(new Set(SIGNING_CODE_TOKEN_LETTERS).size).toBe(32)
    expect(SIGNING_CODE_TOKEN_LETTERS).toMatch(/^[0-9A-Z]+$/)
    expect(signingCodeTokenFrom(new Uint8Array(15))).toBe('000000000000000')
    expect(signingCodeTokenFrom(Uint8Array.from({ length: 15 }, (_, i) => i + 17))).toBe('hjkmnpqrstvwxyz')
    // Only the low five bits of a byte pick the letter, so 255 and 31 are the same letter.
    expect(signingCodeTokenFrom(new Uint8Array(15).fill(255))).toBe('z'.repeat(15))
    expect(signingCodeTokenFrom(new Uint8Array(40))).toHaveLength(15)
  })

  it('every letter a token can hold passes the check, and a letter left out does not', () => {
    for (const letter of SIGNING_CODE_TOKEN_LETTERS) expect(signingCodeToken(letter.repeat(15)), letter).toBe(letter.toLowerCase().repeat(15))
    for (const letter of 'ILOU') expect(signingCodeToken(letter.repeat(15)), letter).toBe('')
  })

  it('is read in either shape, trimmed and lower-cased, and nothing else is a token', () => {
    expect(signingCodeToken(' 0123456789ABCDE ')).toBe('0123456789abcde')
    expect(signingCodeToken('A'.repeat(64))).toBe('a'.repeat(64))
    for (const not of [null, undefined, 7, '', 'abc', '0123456789abcd', '0123456789abcdef', 'g'.repeat(64), 'a'.repeat(63)]) expect(signingCodeToken(not)).toBe('')
    expect(SIGNING_CODE_TOKEN.test('0123456789abcde')).toBe(true)
  })

  it('is read out of a code’s address, the short one or the one before it', () => {
    expect(signingCodeTokenOf('HTTPS://PRTS.CO/G/S/0123456789ABCDE')).toBe('0123456789abcde')
    expect(signingCodeTokenOf('https://clicktooling.com/g/s/0123456789abcde?inperson=1')).toBe('0123456789abcde')
    expect(signingCodeTokenOf('http://localhost:5173/g/s/0123456789abcde/')).toBe('0123456789abcde')
    expect(signingCodeTokenOf(`https://clicktooling.com/contract/code?c=${'b'.repeat(64)}`)).toBe('b'.repeat(64))
    expect(signingCodeTokenOf(`https://clicktooling.com/contract/code?inperson=1&c=${'b'.repeat(64)}#x`)).toBe('b'.repeat(64))
    expect(signingCodeTokenOf('https://clicktooling.com/g/s/short')).toBe('')
    expect(signingCodeTokenOf('https://clicktooling.com/g/s/%E0%A4%A')).toBe('')
    expect(signingCodeTokenOf('https://clicktooling.com/contract/accept?t=abc')).toBe('')
    expect(signingCodeTokenOf('')).toBe('')
  })
})

describe('how many papers a code makes', () => {
  it('is twenty five for a window’s code', () => {
    expect(SIGNING_CODE_PAPER_CAP).toBe(25)
    expect(signingCodeIsFull({ paper_cap: 25, papers_made: 24 })).toBe(false)
    expect(signingCodeIsFull({ paper_cap: 25, papers_made: 25 })).toBe(true)
  })

  it('never more than its kind allows, whatever the row says', () => {
    expect(signingCodeIsFull({ paper_cap: 900, papers_made: 25 })).toBe(true)
    expect(signingCodeIsFull({ kind: 'window', paper_cap: 900, papers_made: 25 })).toBe(true)
    expect(signingCodeIsFull({ paper_cap: 3, papers_made: 3 })).toBe(true)
    expect(signingCodeIsFull({ paper_cap: 0, papers_made: 0 })).toBe(true)
    expect(signingCodeIsFull({ paper_cap: Number.NaN, papers_made: 0 })).toBe(true)
  })

  it('is its maker’s own limit for a printed code', () => {
    expect(signingCodeIsFull({ kind: 'print', paper_cap: 120, papers_made: 25 })).toBe(false)
    expect(signingCodeIsFull({ kind: 'print', paper_cap: 120, papers_made: 120 })).toBe(true)
    expect(signingCodeIsFull({ kind: 'print', paper_cap: 9000, papers_made: SIGNING_CODE_PRINT_MAX_PAPERS })).toBe(true)
  })
})

describe('the two kinds of code', () => {
  const day = 86400000

  it('is a window’s code unless it is made to print, with the table’s own hour and 25 papers', () => {
    for (const body of [null, {}, { kind: 'window' }, { kind: 'banner' }, { ends_at: new Date(NOW + 30 * day).toISOString(), paper_cap: 400 }]) {
      expect(signingCodeLife(body, NOW)).toEqual({ ok: true, kind: 'window', endsAt: null, paperCap: 25 })
    }
  })

  it('is a printed code with the end and the limit its maker set', () => {
    const ends = new Date(NOW + 30 * day).toISOString()
    expect(signingCodeLife({ kind: 'print', ends_at: ends, paper_cap: 120 }, NOW)).toEqual({ ok: true, kind: 'print', endsAt: ends, paperCap: 120 })
    expect(signingCodeLife({ kind: 'print', ends_at: ends, paper_cap: ' 40 ' }, NOW)).toMatchObject({ ok: true, paperCap: 40 })
  })

  it('asks a printed code for an end that is ahead and no more than 90 days out', () => {
    expect(SIGNING_CODE_PRINT_MAX_DAYS).toBe(90)
    const refused = { ok: false, refusal: { status: 400, error: SIGNING_CODE_WORDS.printEnds } }
    for (const ends_at of [undefined, 'soon', new Date(NOW - day).toISOString(), new Date(NOW + 60000).toISOString(), new Date(NOW + 91 * day).toISOString()]) {
      expect(signingCodeLife({ kind: 'print', ends_at, paper_cap: 25 }, NOW), String(ends_at)).toEqual(refused)
    }
    expect(signingCodeLife({ kind: 'print', ends_at: new Date(NOW + 90 * day).toISOString(), paper_cap: 25 }, NOW).ok).toBe(true)
  })

  it('asks a printed code for a limit from 1 to 500', () => {
    const ends_at = new Date(NOW + 30 * day).toISOString()
    const refused = { ok: false, refusal: { status: 400, error: SIGNING_CODE_WORDS.printPapers } }
    for (const paper_cap of [undefined, 0, -3, 2.5, 501, 'many', '']) expect(signingCodeLife({ kind: 'print', ends_at, paper_cap }, NOW), String(paper_cap)).toEqual(refused)
    expect(signingCodeLife({ kind: 'print', ends_at, paper_cap: 500 }, NOW).ok).toBe(true)
    expect(signingCodeLife({ kind: 'print', ends_at, paper_cap: 1 }, NOW).ok).toBe(true)
  })
})

describe('who a walk-up is', () => {
  it('is a full name and an email', () => {
    expect(walkUpEntry({ name: '  Lena   Park ', company: ' Tallgrass Supply Co. ', email: ' Lena@Example.com ' })).toEqual({
      ok: true,
      entry: { name: 'Lena Park', title: null, company: 'Tallgrass Supply Co.', email: 'Lena@Example.com', mobile: null, key: 'email:lena@example.com|name:lena park', channel: { kind: 'email', value: 'Lena@Example.com' } },
    })
  })

  it('or a full name and a mobile, with the company left empty', () => {
    expect(entryOf({ name: 'Dana Ruiz', company: '  ', mobile: '(512) 555-0142' })).toEqual({ name: 'Dana Ruiz', title: null, company: null, email: null, mobile: '5125550142', key: 'phone:5125550142|name:dana ruiz', channel: { kind: 'phone', value: '5125550142' } })
    expect(entryOf({ name: 'Dana Ruiz', mobile: '+1 512 555 0142' }).mobile).toBe('5125550142')
  })

  it('keeps both when both are typed, and is known by the email', () => {
    const entry = entryOf({ name: 'Dana Ruiz', email: 'dana@example.com', mobile: '512-555-0142' })
    expect(entry.key).toBe('email:dana@example.com|name:dana ruiz')
    expect(entry.mobile).toBe('5125550142')
    expect(entry.channel).toEqual({ kind: 'email', value: 'dana@example.com' })
  })

  it('is the same person on a code whatever the case of the address or of the name', () => {
    expect(entryOf({ name: 'Lena  PARK', email: 'A.B@Example.COM' }).key).toBe(entryOf({ name: 'lena park', email: 'a.b@example.com' }).key)
  })

  it('is two people when two names share one address or one phone, so each gets a paper of their own', () => {
    expect(entryOf({ name: 'Lena Park', email: 'crew@example.com' }).key).not.toBe(entryOf({ name: 'Omar Reyes', email: 'crew@example.com' }).key)
    expect(entryOf({ name: 'Lena Park', mobile: '5125550142' }).key).not.toBe(entryOf({ name: 'Omar Reyes', mobile: '5125550142' }).key)
  })

  it('keeps a title when one is typed', () => {
    expect(entryOf({ name: 'Lena Park', title: ' Branch  manager ', email: 'lena@example.com' }).title).toBe('Branch manager')
  })

  it('asks for a name with a letter in it', () => {
    for (const name of [undefined, '', ' ', 'L', '42', '--']) expect(walkUpEntry({ name, email: 'a@example.com' })).toEqual({ ok: false, box: 'name', error: SIGNING_CODE_WORDS.name })
  })

  it('asks for an email or a mobile when neither is typed', () => {
    expect(walkUpEntry({ name: 'Lena Park' })).toEqual({ ok: false, box: 'reach', error: SIGNING_CODE_WORDS.reach })
    expect(walkUpEntry({ name: 'Lena Park', email: ' ', mobile: '' })).toEqual({ ok: false, box: 'reach', error: SIGNING_CODE_WORDS.reach })
  })

  it('refuses a typed address or number that does not read right, even beside a good one', () => {
    expect(walkUpEntry({ name: 'Lena Park', email: 'lena@example' })).toEqual({ ok: false, box: 'email', error: SIGNING_CODE_WORDS.email })
    expect(walkUpEntry({ name: 'Lena Park', email: 'lena @example.com', mobile: '5125550142' })).toEqual({ ok: false, box: 'email', error: SIGNING_CODE_WORDS.email })
    expect(walkUpEntry({ name: 'Lena Park', mobile: '555-0142' })).toEqual({ ok: false, box: 'mobile', error: SIGNING_CODE_WORDS.mobile })
    expect(walkUpEntry({ name: 'Lena Park', email: 'lena@example.com', mobile: '12345' })).toEqual({ ok: false, box: 'mobile', error: SIGNING_CODE_WORDS.mobile })
  })

  it('reads nothing from what is not text', () => {
    expect(walkUpEntry(null).ok).toBe(false)
    expect(walkUpEntry({ name: 7, email: {} } as never)).toEqual({ ok: false, box: 'name', error: SIGNING_CODE_WORDS.name })
    expect(mobileDigits(5125550142)).toBeNull()
    expect(mobileDigits('2 512 555 0142')).toBeNull()
  })
})

describe('a typed company', () => {
  const companies: CompanyOnFile[] = [
    { table: 'supply_houses', id: 's1', name: 'Tallgrass Supply Co.' },
    { table: 'gc_companies', id: 'g1', name: 'Ridgeline Mechanical, L.L.C.' },
    { table: 'customers', id: 'c1', name: 'Harbor & Pine Builders' },
    { table: 'customers', id: 'c2', name: 'Twin Oaks Homes' },
    { table: 'gc_companies', id: 'g2', name: 'Twin Oaks Homes LLC' },
  ]

  it('cleans to the same words whatever its case, marks and endings', () => {
    expect(cleanCompanyName('Tallgrass Supply Co.')).toBe('tallgrass supply')
    expect(cleanCompanyName('  TALLGRASS   supply ')).toBe('tallgrass supply')
    expect(cleanCompanyName('Ridgeline Mechanical, L.L.C.')).toBe('ridgeline mechanical')
    expect(cleanCompanyName('Harbor and Pine Builders, Inc')).toBe(cleanCompanyName('Harbor & Pine Builders'))
    expect(cleanCompanyName('José García Plumbing')).toBe('jose garcia plumbing')
  })

  it('never cleans a name to nothing by its endings alone', () => {
    expect(cleanCompanyName('The Company')).toBe('the')
    expect(cleanCompanyName('Co.')).toBe('co')
    expect(cleanCompanyName(null)).toBe('')
    expect(cleanCompanyName(' .. ')).toBe('')
  })

  it('is the one company whose cleaned name is equal', () => {
    expect(companyOnFile('tallgrass supply', companies)).toEqual(companies[0])
    expect(companyOnFile('Ridgeline Mechanical LLC', companies)).toEqual(companies[1])
    expect(companyOnFile('Harbor and Pine Builders', companies)).toEqual(companies[2])
  })

  it('is no company on a near miss, an empty box, or a name two records share', () => {
    expect(companyOnFile('Tallgrass', companies)).toBeNull()
    expect(companyOnFile('Tallgrass Supply House', companies)).toBeNull()
    expect(companyOnFile('', companies)).toBeNull()
    expect(companyOnFile(null, companies)).toBeNull()
    expect(companyOnFile('Twin Oaks Homes', companies)).toBeNull()
    expect(companyOnFile('Tallgrass Supply', [])).toBeNull()
  })

  it('is looked up by the longest plain word of its name', () => {
    expect(companySearchWord('Tallgrass Supply Co.')).toBe('tallgrass')
    expect(companySearchWord('A1 Pipe')).toBe('pipe')
    expect(companySearchWord('Co.')).toBeNull()
    expect(companySearchWord('AB CD')).toBeNull()
    expect(companySearchWord('')).toBeNull()
  })

  it('is looked up among every company when a letter of it is cleaned to another', () => {
    expect(companySearchWord('José García Plumbing')).toBeNull()
  })
})

describe('one paper per person per code', () => {
  it('makes nothing off a code that no longer works, whoever asks', () => {
    for (const state of ['ended', 'timeUp'] as const) {
      expect(walkUpPlan({ state, existing: null, full: false })).toEqual({ kind: 'ended' })
      expect(walkUpPlan({ state, existing: { id: 'd1', status: 'sent' }, full: false })).toEqual({ kind: 'ended' })
      expect(walkUpPlan({ state, existing: { id: 'd1', status: 'signed' }, full: true })).toEqual({ kind: 'ended' })
    }
  })

  it('hands back the paper a person started, never a second one, even when the code is full', () => {
    expect(walkUpPlan({ state: 'live', existing: { id: 'd1', status: 'sent' }, full: false })).toEqual({ kind: 'again', documentId: 'd1' })
    expect(walkUpPlan({ state: 'live', existing: { id: 'd1', status: 'sent' }, full: true })).toEqual({ kind: 'again', documentId: 'd1' })
  })

  it('says so when they have signed it', () => {
    expect(walkUpPlan({ state: 'live', existing: { id: 'd1', status: 'signed' }, full: false })).toEqual({ kind: 'signed' })
  })

  it('makes a new paper while a seat is left, and none after', () => {
    expect(walkUpPlan({ state: 'live', existing: null, full: false })).toEqual({ kind: 'new' })
    expect(walkUpPlan({ state: 'live', existing: undefined, full: true })).toEqual({ kind: 'full' })
  })
})

describe('the paper a walk-up gets', () => {
  const base = { code: CODE, paper: PAPER, tokenHash: 'hash', expiresAtIso: walkUpLinkExpiresAt(NOW), nowIso: new Date(NOW).toISOString(), lineageId: 'lineage-1' }

  it('is a party’s paper that is already out, on a link of its own', () => {
    const row = walkUpPaperRow({ ...base, entry: entryOf({ name: 'Lena Park', company: 'Tallgrass Supply', email: 'lena@example.com' }), party: { contactId: 'contact-1', nameOnFile: 'Tallgrass Supply Co.' } })
    expect(row).toEqual({
      person_name: 'party:contact-1',
      party_contact_id: 'contact-1',
      party_name: 'Tallgrass Supply Co.',
      document_name: 'Site secrecy agreement',
      contract_lineage_id: 'lineage-1',
      lineage_version: 1,
      supersedes_person_contract_document_id: null,
      status: 'sent',
      sent_at: '2026-11-30T20:14:00.000Z',
      signing_body_html: '<p>The words.</p>',
      signing_body_format: 'html',
      canonical_document_url: null,
      applied_contract_template_document_id: 'book-1',
      site_development_id: null,
      site_address_key: '118 old quarry trl sampleton tx',
      site_address: '118 Old Quarry Trl, Sampleton, TX',
      site_prints_address: false,
      signer_name: 'Lena Park',
      signer_title: null,
      signing_for: 'Tallgrass Supply Co.',
      signer_email: 'lena@example.com',
      signer_phone: null,
      public_token_hash: 'hash',
      public_token_expires_at: '2026-12-14T20:14:00.000Z',
      link_made_by: 'leader-1',
      link_made_at: '2026-11-30T20:14:00.000Z',
      signing_code_id: 'code-1',
      signing_code_person_key: 'email:lena@example.com|name:lena park',
    })
  })

  it('works as long as every signing link does', () => {
    expect(SIGNING_CODE_LINK_DAYS).toBe(PERSON_PAPER_LINK_DAYS)
  })

  it('is with the company as typed when none on file is it', () => {
    const row = walkUpPaperRow({ ...base, entry: entryOf({ name: 'Lena Park', company: 'Parkside Welding', mobile: '5125550142' }), party: { contactId: 'contact-2', nameOnFile: null } })
    expect(row.party_name).toBe('Parkside Welding')
    expect(row.signing_for).toBe('Parkside Welding')
    expect(row.signer_email).toBeNull()
    expect(row.signer_phone).toBe('5125550142')
    expect(row.signing_code_person_key).toBe('phone:5125550142|name:lena park')
  })

  it('is with the person themselves when they typed no company, and they sign for nobody', () => {
    const row = walkUpPaperRow({ ...base, entry: entryOf({ name: 'Lena Park', email: 'lena@example.com' }), party: { contactId: 'contact-3', nameOnFile: null } })
    expect(row.party_name).toBe('Lena Park')
    expect(row.signing_for).toBeNull()
  })

  it('signs for nobody when the company typed is their own name', () => {
    const row = walkUpPaperRow({ ...base, entry: entryOf({ name: 'Lena Park', company: 'lena park', email: 'lena@example.com' }), party: { contactId: 'contact-3', nameOnFile: null } })
    expect(row.signing_for).toBeNull()
  })

  it('names a development with no address, and no site with none', () => {
    const dev = walkUpPaperRow({ ...base, code: { ...CODE, site_development_id: DEV, site_address_key: null, site_address: null }, entry: entryOf({ name: 'Lena Park', email: 'lena@example.com' }), party: { contactId: 'c', nameOnFile: null } })
    expect([dev.site_development_id, dev.site_address_key, dev.site_address, dev.site_prints_address]).toEqual([DEV, null, null, false])
    const none = walkUpPaperRow({ ...base, code: { ...CODE, site_address_key: null, site_address: 'left behind' }, entry: entryOf({ name: 'Lena Park', email: 'lena@example.com' }), party: { contactId: 'c', nameOnFile: null } })
    expect([none.site_development_id, none.site_address_key, none.site_address]).toEqual([null, null, null])
  })

  it('is a form’s row with no words of its own, and a link’s row with its link', () => {
    const form = walkUpPaperRow({ ...base, paper: { ...PAPER, form_template_id: 'form-1', book_body_html: '  ' }, entry: entryOf({ name: 'Lena Park', title: 'Owner', email: 'lena@example.com' }), party: { contactId: 'c', nameOnFile: null } })
    expect([form.signing_body_html, form.canonical_document_url, form.applied_contract_template_document_id, form.signer_title]).toEqual([null, null, 'book-1', 'Owner'])
    const link = walkUpPaperRow({ ...base, paper: { ...PAPER, book_body_html: null, canonical_document_url: ' https://example.com/paper.pdf ' }, entry: entryOf({ name: 'Lena Park', email: 'lena@example.com' }), party: { contactId: 'c', nameOnFile: null } })
    expect([link.signing_body_html, link.canonical_document_url]).toEqual([null, 'https://example.com/paper.pdf'])
  })

  it('falls back to html for a paper whose format is blank', () => {
    const row = walkUpPaperRow({ ...base, paper: { ...PAPER, book_body_format: ' ' }, entry: entryOf({ name: 'Lena Park', email: 'lena@example.com' }), party: { contactId: 'c', nameOnFile: null } })
    expect(row.signing_body_format).toBe('html')
  })
})

describe('what the public page is told', () => {
  it('is our company, who shows the code and the paper’s name, and nothing else', () => {
    const facts = signingCodePublicFacts({ company: ' Sample Plumbing ', shownByName: ' Morgan  Hale ', paper: PAPER })
    expect(facts).toEqual({ company: 'Sample Plumbing', shown_by: 'Morgan Hale', document_name: 'Site secrecy agreement', document_name_es: 'Acuerdo de confidencialidad', asks_title: false })
    expect(Object.keys(facts).sort()).toEqual(['asks_title', 'company', 'document_name', 'document_name_es', 'shown_by'])
    expect(signingCodePublicFacts({ company: 'Sample Plumbing', shownByName: 'Morgan Hale', paper: PAPER, asksTitle: true }).asks_title).toBe(true)
  })

  it('names nobody when the app has no name for them', () => {
    expect(signingCodePublicFacts({ company: 'Sample Plumbing', shownByName: '  ', paper: { document_name: 'Vendor NDA' } })).toEqual({ company: 'Sample Plumbing', shown_by: null, document_name: 'Vendor NDA', document_name_es: null, asks_title: false })
  })
})

describe('a paper that holds blanks', () => {
  it('is held before anyone types in only for a blank the site or the company fills', () => {
    expect(codeBlanksVerdict([], 'before')).toBe('ok')
    expect(codeBlanksVerdict(['signer_name', 'signer_title'], 'before')).toBe('ok')
    expect(codeBlanksVerdict(['code_name'], 'before')).toBe('held')
    expect(codeBlanksVerdict(['signer_title', 'company_name'], 'before')).toBe('held')
  })

  it('asks a walk-up for a title the paper prints, and holds anything else still missing', () => {
    expect(codeBlanksVerdict([], 'typed')).toBe('ok')
    expect(codeBlanksVerdict(['signer_title'], 'typed')).toBe('title')
    expect(codeBlanksVerdict(['signer_title', 'code_name'], 'typed')).toBe('held')
    expect(codeBlanksVerdict(['site_contact_phone'], 'typed')).toBe('held')
    expect(codeBlanksVerdict(['signer_name'], 'typed')).toBe('held')
  })
})

describe('the words', () => {
  it('are plain', () => {
    for (const line of Object.values(SIGNING_CODE_WORDS)) expect(plainWordsFailures(line), line).toEqual([])
  })

  it('say nothing of a paper or a site when a code has ended', () => {
    expect(`${SIGNING_CODE_WORDS.ended} ${SIGNING_CODE_WORDS.endedHint}`).not.toMatch(/paper|site|agreement|address/i)
  })
})
