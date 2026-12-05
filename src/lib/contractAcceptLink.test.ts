import { describe, expect, it } from 'vitest'
import {
  CONTRACT_DEAD_LINK_HEADING,
  CONTRACT_LINK_EXPIRED_WORDS,
  CONTRACT_LINK_GONE_WORDS,
  CONTRACT_LINK_MISSING_WORDS,
  CONTRACT_PAPER_NOT_READY_WORDS,
  contractDeadLinkKind,
  contractDeadLinkWords,
  contractLinkErrorWords,
  contractLinkOfficePhone,
  type ContractDeadLinkKind,
} from './contractAcceptLink'
import { JOB_PAPER_NOT_READY } from '../../supabase/functions/_shared/clausePaper'
import { plainWordsFailures } from './plainWords'

describe('the signing page’s words when its link does not load', () => {
  it('says a dead link plainly, naming no portal, whichever 404 the function sent', () => {
    expect(contractLinkErrorWords(404, 'Not found')).toBe(CONTRACT_LINK_GONE_WORDS)
    expect(contractLinkErrorWords(404, 'Not available')).toBe(CONTRACT_LINK_GONE_WORDS)
    expect(CONTRACT_LINK_GONE_WORDS).not.toMatch(/portal/i)
    expect(plainWordsFailures(CONTRACT_LINK_GONE_WORDS)).toEqual([])
  })

  it('words an expired link by its code, and leaves anything else to the failure’s class, never the function’s words (v2.5965)', () => {
    expect(contractLinkErrorWords(410, 'expired')).toBe(CONTRACT_LINK_EXPIRED_WORDS)
    expect(plainWordsFailures(CONTRACT_LINK_EXPIRED_WORDS)).toEqual([])
    expect(contractLinkErrorWords(500)).toBeNull()
    expect(contractLinkErrorWords(410, null)).toBeNull()
  })

  it('sends the signer to the office when a job’s paper is not ready, in the function’s own sentence (punch list #389)', () => {
    expect(contractLinkErrorWords(409, 'paper_not_ready')).toBe(CONTRACT_PAPER_NOT_READY_WORDS)
    expect(CONTRACT_PAPER_NOT_READY_WORDS).toBe(JOB_PAPER_NOT_READY)
    expect(plainWordsFailures(CONTRACT_PAPER_NOT_READY_WORDS)).toEqual([])
  })

  it('keeps the office\u2019s number off a dead or an expired link\u2019s answer, and off no other (punch list #471, step 4)', () => {
    const phone = '(555) 010-0199'
    expect(contractLinkOfficePhone(404, undefined, { error: 'Not found', phone })).toBe(phone)
    expect(contractLinkOfficePhone(404, undefined, { error: 'Not available', phone })).toBe(phone)
    expect(contractLinkOfficePhone(410, 'expired', { error: 'Link expired', code: 'expired', phone })).toBe(phone)
    // An older function sends none, and the page then draws no press.
    expect(contractLinkOfficePhone(404, undefined, { error: 'Not found' })).toBeNull()
    expect(contractLinkOfficePhone(410, 'expired', { code: 'expired', phone: '  ' })).toBeNull()
    expect(contractLinkOfficePhone(409, 'paper_not_ready', { code: 'paper_not_ready', phone })).toBeNull()
    expect(contractLinkOfficePhone(500, null, { phone })).toBeNull()
  })
})

describe('the page with no paper to show, in the signer’s language (finding 829)', () => {
  const KINDS: ContractDeadLinkKind[] = ['gone', 'expired', 'paper_not_ready', 'missing']

  it('keeps a link that did not load as a kind, so its sentence can be read again in the other language', () => {
    expect(contractDeadLinkKind(404, 'Not found')).toBe('gone')
    expect(contractDeadLinkKind(410, 'expired')).toBe('expired')
    expect(contractDeadLinkKind(409, 'paper_not_ready')).toBe('paper_not_ready')
    expect(contractDeadLinkKind(500)).toBeNull()
    expect(contractDeadLinkKind(410, null)).toBeNull()
  })

  it('reads English when no language is passed, in the sentences every caller had', () => {
    expect(contractDeadLinkWords('gone')).toBe(CONTRACT_LINK_GONE_WORDS)
    expect(contractDeadLinkWords('expired')).toBe(CONTRACT_LINK_EXPIRED_WORDS)
    expect(contractDeadLinkWords('paper_not_ready')).toBe(CONTRACT_PAPER_NOT_READY_WORDS)
    expect(contractDeadLinkWords('missing')).toBe(CONTRACT_LINK_MISSING_WORDS)
    // Finding 963: it ends in the next step, as the other three do.
    expect(CONTRACT_LINK_MISSING_WORDS).toBe('This link is missing required information. Ask the office for a new link.')
    expect(contractDeadLinkWords('missing', 'es')).toBe('A este enlace le falta información necesaria. Pida un enlace nuevo a la oficina.')
    for (const kind of KINDS) expect(contractDeadLinkWords(kind, 'en')).toBe(contractDeadLinkWords(kind))
    expect(contractLinkErrorWords(404, 'Not found', 'en')).toBe(CONTRACT_LINK_GONE_WORDS)
  })

  it('says each one in Spanish, formal and plain', () => {
    expect(contractDeadLinkWords('gone', 'es')).toBe('Este enlace ya no funciona. Puede que un enlace más nuevo lo haya reemplazado. Pida un enlace nuevo a la oficina.')
    expect(contractDeadLinkWords('expired', 'es')).toBe('Este enlace ya venció. Pida un enlace nuevo a la oficina.')
    expect(contractDeadLinkWords('paper_not_ready', 'es')).toBe('Este documento todavía no está listo para firmar. Pregunte a la oficina que se lo envió.')
    expect(contractDeadLinkWords('missing', 'es')).toBe('A este enlace le falta información necesaria. Pida un enlace nuevo a la oficina.')
    for (const kind of KINDS) {
      const es = contractDeadLinkWords(kind, 'es')
      expect(es).not.toBe(contractDeadLinkWords(kind, 'en'))
      // One idea a sentence, none long, no dash, semicolon or parenthesis: the rules a first-timer's words follow.
      expect(plainWordsFailures(es)).toEqual([])
      // Formal, never the familiar: no *tú*, no *tu*, no *pide* or *pregunta* as a command.
      expect(es).not.toMatch(/(^|\s)(tú|tu|pide|pregunta|llama)(?=\s|[.,]|$)/i)
      expect(es).not.toMatch(/portal/i)
    }
  })

  it('words an answer in the language passed, and still words nothing it does not own', () => {
    expect(contractLinkErrorWords(404, 'Not found', 'es')).toBe(contractDeadLinkWords('gone', 'es'))
    expect(contractLinkErrorWords(410, 'expired', 'es')).toBe(contractDeadLinkWords('expired', 'es'))
    expect(contractLinkErrorWords(409, 'paper_not_ready', 'es')).toBe(contractDeadLinkWords('paper_not_ready', 'es'))
    expect(contractLinkErrorWords(500, null, 'es')).toBeNull()
  })

  it('heads the page Contract, and Contrato in Spanish', () => {
    expect(CONTRACT_DEAD_LINK_HEADING).toEqual({ en: 'Contract', es: 'Contrato' })
  })
})

