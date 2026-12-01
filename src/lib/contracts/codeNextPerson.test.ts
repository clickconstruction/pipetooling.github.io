// @vitest-environment jsdom
/**
 * The next person on a handed-over device (finding 726): what the tab keeps as the code's page hands on, and what the
 * thank-you reads back. Every token here is made up.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { CODE_NEXT_PERSON_KEY, NEXT_PERSON_WORDS, acceptTokenOfPath, codeBackPath, keepNextPerson, nextPersonFrom, nextPersonKept, nextPersonPath } from './codeNextPerson'

const LINK = 'b'.repeat(64)
const CODE = 'a'.repeat(64)
const ACCEPT = `/contract/accept?t=${LINK}&inperson=1`

beforeEach(() => window.sessionStorage.clear())

describe('what is kept', () => {
  it('is the signing link and the code it came off', () => {
    expect(acceptTokenOfPath(ACCEPT)).toBe(LINK)
    expect(acceptTokenOfPath('/contract/accept')).toBe('')
    expect(JSON.parse(nextPersonKept(ACCEPT, ` ${CODE} `)!)).toEqual({ t: LINK, c: CODE })
  })

  it('is nothing when either token is missing', () => {
    expect(nextPersonKept('/contract/accept?x=1', CODE)).toBeNull()
    expect(nextPersonKept(ACCEPT, '  ')).toBeNull()
  })
})

describe('what the thank-you reads back', () => {
  it('is the code’s page for our own device, for that signing link alone', () => {
    const kept = nextPersonKept(ACCEPT, CODE)
    expect(nextPersonFrom(kept, LINK)).toBe(`/contract/code?c=${CODE}&inperson=1`)
    expect(codeBackPath('a b')).toBe('/contract/code?c=a%20b&inperson=1')
    // Another paper, signed by its own link in the same tab, is offered nothing.
    expect(nextPersonFrom(kept, 'c'.repeat(64))).toBeNull()
    expect(nextPersonFrom(kept, '')).toBeNull()
  })

  it('is nothing for a string that is not the pair', () => {
    for (const raw of [null, '', 'not json', '[]', '7', JSON.stringify({ t: LINK }), JSON.stringify({ t: LINK, c: ' ' }), JSON.stringify({ t: 7, c: CODE })]) expect(nextPersonFrom(raw, LINK), String(raw)).toBeNull()
  })
})

describe('this tab’s storage', () => {
  it('keeps the pair, hands the path back, and the newest pair wins', () => {
    expect(nextPersonPath(LINK)).toBeNull()
    keepNextPerson(ACCEPT, CODE)
    expect(nextPersonPath(LINK)).toBe(`/contract/code?c=${CODE}&inperson=1`)
    const next = 'd'.repeat(64)
    keepNextPerson(`/contract/accept?t=${next}&inperson=1`, CODE)
    expect(nextPersonPath(LINK)).toBeNull()
    expect(nextPersonPath(next)).toBe(`/contract/code?c=${CODE}&inperson=1`)
  })

  it('is this tab’s alone, and writes nothing for a path with no link', () => {
    keepNextPerson('/contract/accept', CODE)
    expect(window.sessionStorage.getItem(CODE_NEXT_PERSON_KEY)).toBeNull()
    keepNextPerson(ACCEPT, CODE)
    expect(window.localStorage.getItem(CODE_NEXT_PERSON_KEY)).toBeNull()
  })
})

describe('the words', () => {
  it('name the press and are plain', () => {
    expect(NEXT_PERSON_WORDS.press).toBe('Next person')
    expect(plainWordsFailures(NEXT_PERSON_WORDS.lead)).toEqual([])
  })
})
