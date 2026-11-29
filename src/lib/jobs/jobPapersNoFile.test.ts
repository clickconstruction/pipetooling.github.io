/**
 * A login with no People file (punch list #439): the words name the presses that fix it, and each has a door.
 * Made-up names only.
 */
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { parseJobPapersRoster, peopleWhoCannotSign } from './jobPapers'
import { NO_FILE_WORDS, cannotSignWords, deskHrefForLogin, namesInShort } from './jobPapersNoFile'

describe('the words', () => {
  it('name the two presses on the desk, on the prompt and on the roster', () => {
    for (const words of [NO_FILE_WORDS.crew, NO_FILE_WORDS.office, NO_FILE_WORDS.rosterHasLogin]) {
      expect(words).toContain('Create roster row')
      expect(words).toContain('Link account')
    }
    // The old line named a page and no press.
    for (const words of Object.values(NO_FILE_WORDS)) expect(words).not.toMatch(/link it on People/i)
  })
  it('say who does it: the office for the crew, and the office person for themself', () => {
    expect(NO_FILE_WORDS.crew).toContain('Ask the office')
    expect(NO_FILE_WORDS.office).not.toContain('Ask the office')
    expect(NO_FILE_WORDS.office).toContain('Open your desk')
  })
  it('pass the plain-words rules', () => {
    for (const words of [...Object.values(NO_FILE_WORDS), cannotSignWords(['Dana Whitlock'])!, cannotSignWords(['Dana Whitlock', 'Lee Ortiz', 'Ray Soto'])!]) expect(plainWordsFailures(words), words).toEqual([])
  })
})

describe('the door', () => {
  it('is the person’s desk on People, by their login', () => {
    expect(deskHrefForLogin('3f0c2a44-1111-4222-8333-444455556666')).toBe('/people?person=u:3f0c2a44-1111-4222-8333-444455556666')
    expect(deskHrefForLogin(null)).toBeNull()
    expect(deskHrefForLogin('')).toBeNull()
  })
})

describe('who cannot sign yet', () => {
  it('names one, two, and then two with a count', () => {
    expect(namesInShort(['Dana Whitlock'])).toBe('Dana Whitlock')
    expect(namesInShort(['Dana Whitlock', 'Lee Ortiz'])).toBe('Dana Whitlock and Lee Ortiz')
    expect(namesInShort(['Dana Whitlock', 'Lee Ortiz', 'Ray Soto', 'Kim Vale'])).toBe('Dana Whitlock, Lee Ortiz and 2 more')
    expect(cannotSignWords([])).toBeNull()
    expect(cannotSignWords(['Dana Whitlock'])).toBe('Cannot sign yet: Dana Whitlock. Their login has no file tied to it.')
    expect(cannotSignWords(['Dana Whitlock', 'Lee Ortiz'])).toBe('Cannot sign yet: Dana Whitlock and Lee Ortiz. Each login has no file tied to it.')
  })
  it('is the people who owe a paper and have no file: never someone signed, never someone not asked', () => {
    const paper = (id: string, status: string, asked = true) => ({ required_paper_id: id, document_id: null, status, signed_at: status === 'signed' ? '2026-11-20' : null, asked })
    const roster = parseJobPapersRoster({
      job_number: 'J2391',
      papers: [{ id: 'site', paper_name: 'ZZ Test site paper', is_form: false, book_document_id: 'b1', site_secrecy_id: 's1' }],
      people: [
        { key: 'p1', person_id: 'p1', user_id: 'u1', name: 'Luis Ortega', role: 'helpers', ways: ['crew'], has_login: true, linked: true, papers: [paper('site', 'none')] },
        { key: 'u3', person_id: null, user_id: 'u3', name: 'Dana Whitlock', role: 'helpers', ways: ['crew'], has_login: true, linked: false, papers: [paper('site', 'none')] },
        { key: 'u4', person_id: null, user_id: 'u4', name: 'Sub With A Login', role: 'subcontractor', ways: ['sub'], has_login: true, linked: false, papers: [paper('site', 'none', false)] },
        { key: 'u5', person_id: null, user_id: 'u5', name: 'Lee Ortiz', role: 'assistant', ways: ['office'], has_login: true, linked: false, papers: [paper('site', 'none')] },
      ],
    })
    expect(peopleWhoCannotSign(roster).map((p) => p.name)).toEqual(['Dana Whitlock', 'Lee Ortiz'])
  })
})
