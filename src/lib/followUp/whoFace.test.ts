import { describe, expect, it } from 'vitest'
import { OFFICE_HOURS, type OfficeHours } from '../messages/hasRule'
import { faceLetters, initialsOf, NOBODY_FACE, teammateOffWords, whoFaceKind } from './whoFace'

describe('whoFace: the three looks', () => {
  it('nobody, mine and a teammate’s', () => {
    expect([whoFaceKind(null, false), whoFaceKind('', false), whoFaceKind('  ', true)]).toEqual(['nobody', 'nobody', 'nobody'])
    expect(whoFaceKind('Robert', true)).toBe('mine')
    expect(whoFaceKind('Rosa', false)).toBe('theirs')
  })

  it('an empty face draws a plus, not the ? of a sender nobody has named', () => {
    expect(NOBODY_FACE).toBe('+')
  })
})

describe('whoFace: the letters', () => {
  it('reads initials from one word or two', () => {
    expect([initialsOf('Rosa'), initialsOf('rosa diaz'), initialsOf('  Mary Ann Lee '), initialsOf('')]).toEqual(['R', 'RD', 'MA', ''])
  })

  it('draws the initials while no teammate shares them', () => {
    const team = ['Taunya', 'Wendi', 'Robert', 'Malachi']
    expect(team.map((n) => faceLetters(n, team))).toEqual(['T', 'W', 'R', 'M'])
    // The person themself in the list is not a clash, in any case.
    expect(faceLetters('Wendi', ['wendi ', 'Cal'])).toBe('W')
  })

  it('takes a second letter, then a third, when a teammate would draw the same', () => {
    const team = ['Wendi', 'William', 'Rosa', 'Robert', 'Cal']
    expect(team.map((n) => faceLetters(n, team))).toEqual(['We', 'Wi', 'Ros', 'Rob', 'C'])
  })

  it('keeps the initials when the names never part, or are too short to', () => {
    expect(faceLetters('Roberta', ['Robert'])).toBe('R')
    expect(faceLetters('Al', ['Alan'])).toBe('A')
  })

  it('two people with two-word names part on their first names', () => {
    expect(faceLetters('Rosa Diaz', ['Rob Dunn'])).toBe('Ros')
  })
})

/** Mon to Fri, 6 AM to 8 PM; Chicago, Wednesday 2026-10-28 at 11 PM (CDT). */
const WEEKDAYS: OfficeHours = { ...OFFICE_HOURS, days: [1, 2, 3, 4, 5], opens: '06:00', closes: '20:00', always: false }
const LATE_WED = '2026-10-29T04:00:00.000Z'

describe('whoFace: a teammate who is off', () => {
  it('says until when while their hours are closed, and nothing while they are pushed', () => {
    const hours = new Map([['u-rosa', WEEKDAYS]])
    expect(teammateOffWords('u-rosa', hours, LATE_WED)).toBe('off until 6 AM')
    expect(teammateOffWords('u-rosa', hours, '2026-10-28T15:00:00.000Z')).toBe('')
  })

  it('a person with no hours, or a page with none read, is never off', () => {
    expect(teammateOffWords('u-cal', new Map([['u-rosa', WEEKDAYS]]), LATE_WED)).toBe('')
    expect(teammateOffWords('u-rosa', undefined, LATE_WED)).toBe('')
  })
})
