/**
 * The page a signing code opens (punch list #458, step 5): its words in both languages and what it does with each
 * answer of `signing-code-open`. Every name and company here is made up.
 */
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { SIGNING_CODE_WORDS } from '../../../supabase/functions/_shared/signingCode'
import {
  CODE_PAGE_WORDS,
  SIGNING_CODE_PATH,
  acceptPathOf,
  codeAnswer,
  codeEnded,
  codeAskLine,
  codeBoxIsMarked,
  codeInPersonFromSearch,
  codeInPersonLine,
  codeLoad,
  codeMarkAfterTyping,
  codePageFacts,
  codePaperName,
  codeTokenFromAddress,
  codeTokenFromSearch,
  type CodePageFacts,
} from './signingCodePage'

const FACTS: CodePageFacts = { company: 'Sample Plumbing', shownBy: 'Morgan Hale', documentName: 'Site secrecy agreement', documentNameEs: 'Acuerdo de confidencialidad', asksTitle: false, full: false }
const TOKEN = 'b'.repeat(64)

describe('the page’s address', () => {
  it('carries the code’s token in c', () => {
    expect(SIGNING_CODE_PATH).toBe('/contract/code')
    expect(codeTokenFromSearch(`?c=${TOKEN}`)).toBe(TOKEN)
    expect(codeTokenFromSearch(`?c=%20${TOKEN}%20&inperson=1`)).toBe(TOKEN)
    expect(codeTokenFromSearch('')).toBe('')
    expect(codeTokenFromSearch('?t=abc')).toBe('')
  })

  it('reads the token from the short address a code is drawn with, and from c as before (punch list #471, step 2)', () => {
    expect(codeTokenFromAddress('/g/s/0123456789abcde', '')).toBe('0123456789abcde')
    expect(codeTokenFromAddress('/g/s/0123456789abcde/', '?inperson=1')).toBe('0123456789abcde')
    expect(codeTokenFromAddress('/G/S/0123456789ABCDE', '')).toBe('0123456789ABCDE')
    expect(codeTokenFromAddress('/contract/code', `?c=${TOKEN}`)).toBe(TOKEN)
    // Cut off: no token, and the page says the link is incomplete.
    expect(codeTokenFromAddress('/g/s', '')).toBe('')
    expect(codeTokenFromAddress('/g/s/', '')).toBe('')
    expect(codeTokenFromAddress('/g/s/%E0%A4%A', '')).toBe('')
  })

  it('says it is our own phone only with inperson=1, as the signing page reads it', () => {
    expect(codeInPersonFromSearch(`?c=${TOKEN}&inperson=1`)).toBe(true)
    expect(codeInPersonFromSearch(`?c=${TOKEN}`)).toBe(false)
    expect(codeInPersonFromSearch(`?c=${TOKEN}&inperson=true`)).toBe(false)
  })
})

describe('the first read', () => {
  it('lands on the boxes with our company, who shows the code and the paper', () => {
    expect(codeLoad(200, { company: ' Sample Plumbing ', shown_by: 'Morgan  Hale', document_name: 'Site secrecy agreement', document_name_es: null })).toEqual({
      kind: 'facts',
      facts: { company: 'Sample Plumbing', shownBy: 'Morgan Hale', documentName: 'Site secrecy agreement', documentNameEs: null, asksTitle: false, full: false },
    })
    // A code that has made every paper it may says so as the page opens (punch list #458).
    expect(codePageFacts({ document_name: 'Vendor NDA', full: true })?.full).toBe(true)
    expect(codePageFacts({ document_name: 'Vendor NDA', full: 'yes' })?.full).toBe(false)
    expect(plainWordsFailures(CODE_PAGE_WORDS.en.fullBack)).toEqual([])
    expect(CODE_PAGE_WORDS.en.fullBack).toBe('Type your name the same way to get back to your paper.')
    expect(codePageFacts({ document_name: 'Vendor NDA', asks_title: true })?.asksTitle).toBe(true)
    expect(codePageFacts({ document_name: 'Vendor NDA', asks_title: 'yes' })?.asksTitle).toBe(false)
  })

  it('reads nothing but those from the answer', () => {
    const facts = codePageFacts({ company: 'Sample Plumbing', shown_by: 'Morgan Hale', document_name: 'Vendor NDA', site_address: '118 Old Quarry Trl', job: 'J-1' })
    expect(Object.keys(facts ?? {}).sort()).toEqual(['asksTitle', 'company', 'documentName', 'documentNameEs', 'full', 'shownBy'])
  })

  it('lands on ended for a code that does not work, whatever the answer says', () => {
    expect(codeLoad(410, { code: 'ended', error: 'x' })).toEqual({ kind: 'ended' })
    expect(codeLoad(404, {})).toEqual({ kind: 'ended' })
  })

  it('keeps the office\u2019s number on ended when the answer gives one, and reads nothing else off it (punch list #471, step 4)', () => {
    const phone = '(555) 010-0199'
    expect(codeLoad(410, { code: 'ended', error: 'x', hint: 'y', phone, shown_by: 'Morgan Hale' })).toEqual({ kind: 'ended', phone })
    expect(codeAnswer(410, { code: 'ended', phone }, false)).toEqual({ kind: 'ended', phone })
    // An older function sends none: the landing is the bare one, with no phone key at all.
    expect(Object.keys(codeLoad(410, { code: 'ended' }))).toEqual(['kind'])
    expect(Object.keys(codeAnswer(410, { code: 'ended', phone: ' ' }, false))).toEqual(['kind'])
    expect(codeEnded(null)).toEqual({ kind: 'ended' })
  })

  it('says the paper cannot be signed now, or to wait a minute', () => {
    expect(codeLoad(409, { code: 'paper_not_ready' })).toEqual({ kind: 'notReady' })
    expect(codeLoad(429, {})).toEqual({ kind: 'slow' })
  })

  it('is a failure for anything else, and for an answer that names no paper', () => {
    expect(codeLoad(500, { code: 'failed' })).toEqual({ kind: 'failed', status: 500 })
    expect(codeLoad(409, { code: 'something_else' })).toEqual({ kind: 'failed', status: 409 })
    expect(codeLoad(200, { company: 'Sample Plumbing' })).toEqual({ kind: 'failed', status: 500 })
    expect(codeLoad(200, null)).toEqual({ kind: 'failed', status: 500 })
  })
})

describe('what the page says', () => {
  it('names who shows the code and the paper, in the page’s language', () => {
    expect(codeAskLine(FACTS, 'en')).toBe('Morgan Hale is showing you this code and asks you to sign')
    expect(codeAskLine(FACTS, 'es')).toBe('Morgan Hale le muestra este código y le pide firmar')
    expect(codePaperName(FACTS, 'en')).toBe('Site secrecy agreement')
    expect(codePaperName(FACTS, 'es')).toBe('Acuerdo de confidencialidad')
  })

  it('names nobody when the app has no name, and keeps the paper’s own name with no Spanish one', () => {
    const bare = { ...FACTS, shownBy: null, documentNameEs: null }
    expect(codeAskLine(bare, 'en')).toBe('You are asked to sign')
    expect(codeAskLine(bare, 'es')).toBe('Se le pide firmar')
    expect(codePaperName(bare, 'es')).toBe('Site secrecy agreement')
  })

  it('says whose device it is when ours was handed over, a phone or a computer (finding 723)', () => {
    expect(codeInPersonLine(FACTS, 'en')).toBe('You are on Morgan Hale’s device. Sign here, then hand it back.')
    expect(codeInPersonLine({ ...FACTS, shownBy: null }, 'en')).toBe('You are on our device. Sign here, then hand it back.')
    expect(codeInPersonLine(FACTS, 'es')).toBe('Está en el dispositivo de Morgan Hale. Firme aquí y devuélvalo.')
    expect(codeInPersonLine({ ...FACTS, shownBy: null }, 'es')).toBe('Está en nuestro dispositivo. Firme aquí y devuélvalo.')
    for (const lang of ['en', 'es'] as const) expect(codeInPersonLine(FACTS, lang)).not.toMatch(/phone|teléfono/i)
    expect(codeInPersonLine(null, 'es')).toBe('Está en nuestro dispositivo. Firme aquí y devuélvalo.')
  })

  it('refuses a box in the function’s own English words', () => {
    expect(CODE_PAGE_WORDS.en.box).toEqual({ name: SIGNING_CODE_WORDS.name, reach: SIGNING_CODE_WORDS.reach, email: SIGNING_CODE_WORDS.email, mobile: SIGNING_CODE_WORDS.mobile, title: SIGNING_CODE_WORDS.title })
    expect(CODE_PAGE_WORDS.en.ended).toBe(SIGNING_CODE_WORDS.ended)
    expect(CODE_PAGE_WORDS.en.full).toBe(SIGNING_CODE_WORDS.full)
    expect(CODE_PAGE_WORDS.en.alreadySigned).toBe(SIGNING_CODE_WORDS.alreadySigned)
  })

  it('has every word in both languages', () => {
    const flat = (lang: 'en' | 'es'): string[] => {
      const w = CODE_PAGE_WORDS[lang]
      return [w.other, w.loading, w.ended, w.endedHint, w.askNamed('A B'), w.ask, w.first, w.name, w.company, w.companyHint, w.title, w.email, w.mobile, w.reachHint, w.go, w.going, w.inPersonNamed('A B'), w.inPerson, ...Object.values(w.box), w.full, w.alreadySigned, w.notReady, w.slow]
    }
    expect(flat('es')).toHaveLength(flat('en').length)
    for (const line of [...flat('en'), ...flat('es')]) expect(line.trim()).not.toBe('')
    expect(Object.keys(CODE_PAGE_WORDS.es).sort()).toEqual(Object.keys(CODE_PAGE_WORDS.en).sort())
  })

  it('is plain in English', () => {
    const w = CODE_PAGE_WORDS.en
    for (const line of [w.endedHint, w.askNamed('Morgan Hale'), w.first, w.companyHint, w.reachHint, w.inPersonNamed('Morgan Hale'), w.inPerson, w.notReady, w.slow]) expect(plainWordsFailures(line), line).toEqual([])
  })

  it('says nothing of a paper or a site when the code has ended, in either language', () => {
    expect(`${CODE_PAGE_WORDS.en.ended} ${CODE_PAGE_WORDS.en.endedHint}`).not.toMatch(/paper|site|agreement/i)
    expect(`${CODE_PAGE_WORDS.es.ended} ${CODE_PAGE_WORDS.es.endedHint}`).not.toMatch(/documento|sitio|acuerdo/i)
  })
})

describe('a press of Read the paper', () => {
  const ok = { ok: true, accept_url: `https://app.example.com/contract/accept?t=${TOKEN}` }

  it('goes on to the signing page every paper uses, on this page’s own origin', () => {
    expect(codeAnswer(200, ok, false)).toEqual({ kind: 'go', path: `/contract/accept?t=${TOKEN}` })
  })

  it('carries the in-person mark on when our own phone was handed over', () => {
    expect(codeAnswer(200, ok, true)).toEqual({ kind: 'go', path: `/contract/accept?t=${TOKEN}&inperson=1` })
  })

  it('goes nowhere on an answer with no signing link', () => {
    expect(codeAnswer(200, { ok: true }, false)).toEqual({ kind: 'failed', status: 500 })
    expect(acceptPathOf('https://elsewhere.example.com/other?t=abc', false)).toBeNull()
    expect(acceptPathOf('https://app.example.com/contract/accept?x=1', false)).toBeNull()
    expect(acceptPathOf(null, false)).toBeNull()
  })

  it('never leaves this page’s origin, whatever host the answer names', () => {
    expect(acceptPathOf(`https://elsewhere.example.com/contract/accept?t=${TOKEN}`, false)).toBe(`/contract/accept?t=${TOKEN}`)
  })

  it('marks the box the function names', () => {
    for (const box of ['name', 'reach', 'email', 'mobile', 'title'] as const) expect(codeAnswer(400, { code: 'bad_entry', box }, false)).toEqual({ kind: 'box', box })
    expect(codeAnswer(400, { code: 'bad_entry', box: 'shoe' }, false)).toEqual({ kind: 'failed', status: 400 })
  })

  it('says each refusal it knows, and fails on the rest', () => {
    expect(codeAnswer(410, { code: 'ended' }, false)).toEqual({ kind: 'ended' })
    expect(codeAnswer(409, { code: 'already_signed' }, false)).toEqual({ kind: 'signed' })
    expect(codeAnswer(409, { code: 'full' }, false)).toEqual({ kind: 'full' })
    expect(codeAnswer(409, { code: 'paper_not_ready' }, false)).toEqual({ kind: 'notReady' })
    expect(codeAnswer(429, { code: 'slow_down' }, false)).toEqual({ kind: 'slow' })
    expect(codeAnswer(500, { code: 'failed' }, false)).toEqual({ kind: 'failed', status: 500 })
    expect(codeAnswer(409, {}, false)).toEqual({ kind: 'failed', status: 409 })
  })

  it('marks both ways to be reached when neither was typed', () => {
    expect(codeBoxIsMarked('reach', 'email')).toBe(true)
    expect(codeBoxIsMarked('reach', 'mobile')).toBe(true)
    expect(codeBoxIsMarked('reach', 'name')).toBe(false)
    expect(codeBoxIsMarked('reach', 'title')).toBe(false)
    expect(codeBoxIsMarked('title', 'title')).toBe(true)
    expect(codeBoxIsMarked('email', 'mobile')).toBe(false)
    expect(codeBoxIsMarked(null, 'name')).toBe(false)
  })
})

describe('a mark after its box is typed in (finding 737)', () => {
  it('goes when the box it is on is typed in', () => {
    expect(codeMarkAfterTyping('name', 'name')).toBeNull()
    expect(codeMarkAfterTyping('title', 'title')).toBeNull()
    expect(codeMarkAfterTyping('email', 'email')).toBeNull()
    expect(codeMarkAfterTyping('mobile', 'mobile')).toBeNull()
  })

  it('goes from both the email and the mobile when either is typed in, since one of the two is all that is asked', () => {
    expect(codeMarkAfterTyping('reach', 'email')).toBeNull()
    expect(codeMarkAfterTyping('reach', 'mobile')).toBeNull()
  })

  it('stays when another box is typed in, and the company marks nothing', () => {
    expect(codeMarkAfterTyping('name', 'email')).toBe('name')
    expect(codeMarkAfterTyping('email', 'mobile')).toBe('email')
    expect(codeMarkAfterTyping('reach', 'name')).toBe('reach')
    expect(codeMarkAfterTyping('reach', 'company')).toBe('reach')
    expect(codeMarkAfterTyping(null, 'name')).toBeNull()
  })
})

describe('the friendlier first page (the owner’s pick of 2026-12-01)', () => {
  const FACTS = { company: 'Click Plumbing and Electrical', shownBy: 'Morgan Hale', documentName: 'Site secrecy agreement', documentNameEs: null, asksTitle: false, full: false }

  it('says who asked by first name, true of a code on a screen and of a printed one', async () => {
    const { codeAskedLine, firstNameOf } = await import('./signingCodePage')
    expect(firstNameOf('  Morgan   Hale ')).toBe('Morgan')
    expect(firstNameOf(null)).toBe('')
    expect(codeAskedLine(FACTS, 'en')).toBe('Morgan asked you to sign')
    expect(codeAskedLine(FACTS, 'es')).toBe('Morgan le pidió firmar')
    expect(codeAskedLine({ ...FACTS, shownBy: null }, 'en')).toBe('You are asked to sign')
    // Nothing on the line says a code is being shown: a printed code is shown by nobody.
    for (const lang of ['en', 'es'] as const) expect(codeAskedLine(FACTS, lang)).not.toMatch(/show|muestra/i)
  })

  it('names who to ask on a full code when the page names them, in both languages (finding 1016)', async () => {
    const { codeFullLine } = await import('./signingCodePage')
    expect(codeFullLine(FACTS, 'en')).toBe('This code has made every paper it can. Ask Morgan Hale for a new one.')
    expect(codeFullLine(FACTS, 'es')).toBe('Este código ya hizo todos los documentos que puede. Pida uno nuevo a Morgan Hale.')
    // No name on the page: the function's own words, which name nobody.
    expect(codeFullLine({ ...FACTS, shownBy: null }, 'en')).toBe(CODE_PAGE_WORDS.en.full)
    expect(codeFullLine(null, 'es')).toBe(CODE_PAGE_WORDS.es.full)
    // A sheet on a wall has nobody showing it: the named line never says so.
    for (const lang of ['en', 'es'] as const) expect(codeFullLine(FACTS, lang)).not.toMatch(/showed|mostró/i)
    expect(plainWordsFailures(codeFullLine(FACTS, 'en'))).toEqual([])
  })

  it('works out the minutes from the paper’s own words, and says none without them', async () => {
    const { READ_WORDS_A_MINUTE, codePaperCardLine, readMinutesOfWords } = await import('./signingCodePage')
    const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ')
    expect(READ_WORDS_A_MINUTE).toBe(200)
    expect(readMinutesOfWords(words(1))).toBe(1)
    expect(readMinutesOfWords(words(200))).toBe(1)
    expect(readMinutesOfWords(words(201))).toBe(2)
    expect(readMinutesOfWords(words(1000))).toBe(5)
    // No words, no minutes: the page never guesses.
    for (const none of ['', '   ', null, undefined]) expect(readMinutesOfWords(none)).toBeNull()
    expect(codePaperCardLine(null, 'en')).toBe('No account needed.')
    expect(codePaperCardLine(1, 'en')).toBe('About 1 minute to read. No account needed.')
    expect(codePaperCardLine(3, 'en')).toBe('About 3 minutes to read. No account needed.')
    expect(codePaperCardLine(null, 'es')).toBe('No necesita una cuenta.')
    expect(codePaperCardLine(3, 'es')).toBe('Cerca de 3 minutos de lectura. No necesita una cuenta.')
  })

  it('posts the one box as the email or the mobile, with the other empty', async () => {
    const { codeReachEntry, codeReachOfMark } = await import('./signingCodePage')
    expect(codeReachEntry('email', 'lena@example.com')).toEqual({ email: 'lena@example.com', mobile: '' })
    expect(codeReachEntry('mobile', '512-555-0142')).toEqual({ email: '', mobile: '512-555-0142' })
    // A refusal that names one of the two turns the switch to it; any other mark leaves it.
    expect(codeReachOfMark('mobile', 'email')).toBe('mobile')
    expect(codeReachOfMark('email', 'mobile')).toBe('email')
    for (const mark of ['reach', 'name', 'title', null] as const) expect(codeReachOfMark(mark, 'mobile')).toBe('mobile')
  })

  it('hands the signing page that the signer came from a code, and the name as given', async () => {
    const { codeHandOver, codeHandOverOf, signNameHint } = await import('./signingCodePage')
    expect(codeHandOver('  Lena   Park ')).toEqual({ fromCode: true, givenName: 'Lena Park' })
    expect(codeHandOverOf(codeHandOver('Lena Park'))).toEqual({ fromCode: true, givenName: 'Lena Park' })
    for (const not of [null, undefined, 'x', {}, { fromCode: 'yes' }, { givenName: 'Lena Park' }]) expect(codeHandOverOf(not)).toBeNull()
    expect(signNameHint('en', null)).toBe('This is the name the paper is signed with.')
    expect(signNameHint('en', codeHandOver('Lena Park'))).toBe('This is the name the paper is signed with. As you gave it: Lena Park')
    expect(signNameHint('es', codeHandOver('Lena Park'))).toBe('Con este nombre se firma el documento. Como lo dio: Lena Park')
    expect(signNameHint('en', codeHandOver(''))).toBe('This is the name the paper is signed with.')
  })

  it('has every new word in both languages, in plain words', async () => {
    const { plainWordsFailures } = await import('../plainWords')
    const { CODE_PAGE_WORDS, SIGN_NAME_WORDS } = await import('./signingCodePage')
    for (const lang of ['en', 'es'] as const) {
      const w = CODE_PAGE_WORDS[lang]
      expect(w.steps).toHaveLength(3)
      for (const words of [w.askedNamed('Morgan'), w.minutes(1), w.minutes(3), w.noAccount, w.companyAdd, w.copyAsk, w.byEmail, w.byMobile, w.mobileHint, w.lock, w.stepsLabel, ...w.steps, SIGN_NAME_WORDS[lang].label, SIGN_NAME_WORDS[lang].hint]) expect(words.trim(), `${lang}: ${words}`).not.toBe('')
    }
    const en = CODE_PAGE_WORDS.en
    for (const words of [en.askedNamed('Morgan'), en.minutes(3), en.noAccount, en.companyAdd, en.copyAsk, en.mobileHint, en.lock, SIGN_NAME_WORDS.en.hint]) expect(plainWordsFailures(words), words).toEqual([])
  })

  it('names each of the three steps in one word, in both languages (card #471)', async () => {
    const { CODE_PAGE_WORDS } = await import('./signingCodePage')
    expect(CODE_PAGE_WORDS.en.steps).toEqual(['Name', 'Read', 'Sign'])
    expect(CODE_PAGE_WORDS.es.steps).toEqual(['Nombre', 'Leer', 'Firmar'])
    // One word each, so no step has a place to break: *Your name* took two lines beside *Read* and *Sign*.
    for (const lang of ['en', 'es'] as const) for (const step of CODE_PAGE_WORDS[lang].steps) expect(step, `${lang}: ${step}`).toMatch(/^\p{L}+$/u)
  })

  it('stacks the three steps on a row too narrow for them, and never before the row is measured', async () => {
    const { STEPS_ROW_MIN_WIDTH, stepsStack } = await import('./signingCodePage')
    // The page's box is 230 wide on a phone 320 wide, 285 on 375 and 300 on 390.
    expect(stepsStack(230)).toBe(true)
    expect(stepsStack(STEPS_ROW_MIN_WIDTH - 0.5)).toBe(true)
    expect(stepsStack(STEPS_ROW_MIN_WIDTH)).toBe(false)
    expect(stepsStack(285)).toBe(false)
    expect(stepsStack(300)).toBe(false)
    expect(stepsStack(null)).toBe(false)
  })
})
