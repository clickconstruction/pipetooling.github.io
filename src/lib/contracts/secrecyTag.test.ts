import { describe, expect, it } from 'vitest'
import { SECRECY_TAG, SECRECY_WHO, SECRECY_WHO_TAGS, SECRECY_WHO_WORDS, canBeSecrecyPaper, isSecrecyPaper, parseSecrecyWho, secrecyWho, tagsForSave, tagsWithoutSecrecy } from './secrecyTag'

describe('the Secrecy agreement tick on a library entry', () => {
  it('is one tag, and an entry carries it or does not', () => {
    expect(SECRECY_TAG).toBe('secrecy')
    expect(isSecrecyPaper(['secrecy'])).toBe(true)
    expect(isSecrecyPaper(['employment', 'secrecy'])).toBe(true)
    expect(isSecrecyPaper(['employment'])).toBe(false)
    expect(isSecrecyPaper([])).toBe(false)
    expect(isSecrecyPaper(null)).toBe(false)
    expect(isSecrecyPaper(undefined)).toBe(false)
  })

  it('counts the tag typed by hand in another case, and no word that only holds it', () => {
    expect(isSecrecyPaper([' Secrecy '])).toBe(true)
    expect(isSecrecyPaper(['SECRECY'])).toBe(true)
    expect(isSecrecyPaper(['secrecy-draft'])).toBe(false)
    expect(isSecrecyPaper(['kept-level:Secrecy'])).toBe(false)
  })

  it('keeps the tag out of the Tags box and the row’s chips', () => {
    expect(tagsWithoutSecrecy(['employment', 'secrecy', 'NDA'])).toEqual(['employment', 'NDA'])
    expect(tagsWithoutSecrecy(['Secrecy'])).toEqual([])
    expect(tagsWithoutSecrecy(null)).toEqual([])
  })

  it('saves the tag first when the tick is on, and every other tag as typed', () => {
    expect(tagsForSave(['employment', 'NDA'], true, 'staff')).toEqual(['secrecy', 'employment', 'NDA'])
    expect(tagsForSave([], true, 'sub')).toEqual(['secrecy'])
    expect(tagsForSave(['employment'], false, 'staff')).toEqual(['employment'])
  })

  it('the tick is the only door: the tag typed in the box with the tick off is not saved, and is never saved twice', () => {
    expect(tagsForSave(['secrecy', 'NDA'], false, 'staff')).toEqual(['NDA'])
    expect(tagsForSave(['Secrecy', 'NDA'], true, 'staff')).toEqual(['secrecy', 'NDA'])
  })

  it('a customer’s contract cannot carry it', () => {
    expect(canBeSecrecyPaper('customer')).toBe(false)
    expect(canBeSecrecyPaper('staff')).toBe(true)
    expect(canBeSecrecyPaper('sub')).toBe(true)
    expect(canBeSecrecyPaper(null)).toBe(true)
    expect(tagsForSave(['terms'], true, 'customer')).toEqual(['terms'])
  })
})

describe('who signs a paper ticked as a secrecy agreement (punch list #457, call 11)', () => {
  it('is one of three, each with a tag of its own, and words for the choice and the row', () => {
    expect(SECRECY_WHO).toEqual(['everyone', 'own', 'outside'])
    expect(SECRECY_WHO_TAGS).toEqual({ everyone: 'secrecy-everyone', own: 'secrecy-own-people', outside: 'secrecy-outside-company' })
    expect(new Set(Object.values(SECRECY_WHO_TAGS)).size).toBe(3)
    for (const who of SECRECY_WHO) {
      expect(SECRECY_WHO_TAGS[who]).not.toBe(SECRECY_TAG)
      expect(SECRECY_WHO_TAGS[who]).not.toContain(',')
      expect(SECRECY_WHO_WORDS.options[who]).toBeTruthy()
      expect(SECRECY_WHO_WORDS.chip[who]).toBeTruthy()
    }
  })

  it('reads the choice off a ticked entry, and reads nothing where nobody chose', () => {
    expect(secrecyWho(['secrecy', 'secrecy-everyone'])).toBe('everyone')
    expect(secrecyWho(['NDA', 'Secrecy-Own-People ', 'secrecy'])).toBe('own')
    expect(secrecyWho(['secrecy', 'secrecy-outside-company', 'NDA'])).toBe('outside')
    expect(secrecyWho(['secrecy'])).toBeNull()
    expect(secrecyWho(['secrecy', 'NDA'])).toBeNull()
    expect(secrecyWho([])).toBeNull()
    expect(secrecyWho(null)).toBeNull()
  })

  it('a choice with no tick says nothing: the tag never stands by itself', () => {
    expect(secrecyWho(['secrecy-everyone'])).toBeNull()
    expect(isSecrecyPaper(['secrecy-everyone'])).toBe(false)
  })

  it('two choices typed by hand read as the first of the three', () => {
    expect(secrecyWho(['secrecy', 'secrecy-outside-company', 'secrecy-everyone'])).toBe('everyone')
  })

  it('the Tags box and the row’s chips never show the choice’s tag', () => {
    expect(tagsWithoutSecrecy(['secrecy', 'secrecy-everyone', 'NDA'])).toEqual(['NDA'])
    expect(tagsWithoutSecrecy(['SECRECY-OUTSIDE-COMPANY', 'NDA', 'secrecy-own-people'])).toEqual(['NDA'])
    // A tag that only starts the same way is the office's own.
    expect(tagsWithoutSecrecy(['secrecy-notes', 'secrecy'])).toEqual(['secrecy-notes'])
  })

  it('a save writes the tick’s tag, then the choice’s, then the rest', () => {
    expect(tagsForSave(['NDA'], true, 'staff', 'everyone')).toEqual(['secrecy', 'secrecy-everyone', 'NDA'])
    expect(tagsForSave(['NDA'], true, 'sub', 'outside')).toEqual(['secrecy', 'secrecy-outside-company', 'NDA'])
    // Nobody chose: the paper is saved as it always was.
    expect(tagsForSave(['NDA'], true, 'staff', null)).toEqual(['secrecy', 'NDA'])
    expect(tagsForSave(['NDA'], true, 'staff')).toEqual(['secrecy', 'NDA'])
  })

  it('a save changes the choice, and never keeps two', () => {
    expect(tagsForSave(['secrecy-everyone', 'NDA'], true, 'staff', 'own')).toEqual(['secrecy', 'secrecy-own-people', 'NDA'])
    expect(tagsForSave(['secrecy-everyone', 'NDA'], true, 'staff', null)).toEqual(['secrecy', 'NDA'])
  })

  it('with the tick off, or on a customer’s contract, no choice is saved', () => {
    expect(tagsForSave(['NDA', 'secrecy-everyone'], false, 'staff', 'everyone')).toEqual(['NDA'])
    expect(tagsForSave(['terms'], true, 'customer', 'outside')).toEqual(['terms'])
  })

  it('a form’s box holds one of the three or nothing', () => {
    expect(parseSecrecyWho('everyone')).toBe('everyone')
    expect(parseSecrecyWho('own')).toBe('own')
    expect(parseSecrecyWho('outside')).toBe('outside')
    expect(parseSecrecyWho('')).toBeNull()
    expect(parseSecrecyWho('secrecy-everyone')).toBeNull()
    expect(parseSecrecyWho(null)).toBeNull()
    expect(parseSecrecyWho(undefined)).toBeNull()
  })
})
