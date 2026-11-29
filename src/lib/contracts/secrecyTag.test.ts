import { describe, expect, it } from 'vitest'
import { SECRECY_TAG, canBeSecrecyPaper, isSecrecyPaper, tagsForSave, tagsWithoutSecrecy } from './secrecyTag'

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
