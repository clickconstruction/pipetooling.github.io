import { describe, expect, it } from 'vitest'
import { SECRECY_SIGNERS, SECRECY_TAG, canBeSecrecyPaper, isSecrecyPaper, secrecyChip, secrecyPaperIsFor, secrecySignerOf, secrecySignerTag, tagsForSave, tagsWithoutSecrecy } from './secrecyTag'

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

describe('who signs a paper ticked Secrecy agreement (punch list #457, call 11)', () => {
  it('is one of three, kept as one more tag beside the tick', () => {
    expect(SECRECY_SIGNERS).toEqual(['everyone', 'site-people', 'site-company'])
    expect(secrecySignerTag('everyone')).toBe('secrecy-signs:everyone')
    expect(secrecySignerOf(['secrecy', 'secrecy-signs:everyone'])).toBe('everyone')
    expect(secrecySignerOf(['NDA', 'Secrecy', ' Secrecy-Signs:Site-People '])).toBe('site-people')
    expect(secrecySignerOf(['secrecy', 'secrecy-signs:site-company', 'secrecy-signs:everyone'])).toBe('site-company')
  })

  it('is nothing with no choice, with a word the app does not know, or with the tick off', () => {
    expect(secrecySignerOf(['secrecy'])).toBeNull()
    expect(secrecySignerOf(['secrecy', 'secrecy-signs:nobody'])).toBeNull()
    expect(secrecySignerOf(['secrecy-signs:everyone'])).toBeNull()
    expect(secrecySignerOf(null)).toBeNull()
  })

  it('never counts the choice’s tag as the tick, and keeps it out of the Tags box, a mistyped one too', () => {
    expect(isSecrecyPaper(['secrecy-signs:everyone'])).toBe(false)
    expect(tagsWithoutSecrecy(['secrecy', 'secrecy-signs:everyone', 'NDA', 'Secrecy-Signs:nobody'])).toEqual(['NDA'])
  })

  it('saves the choice right after the tick, and drops it with the tick off or on a customer’s contract', () => {
    expect(tagsForSave(['NDA'], true, 'staff', 'site-people')).toEqual(['secrecy', 'secrecy-signs:site-people', 'NDA'])
    expect(tagsForSave(['NDA', 'secrecy-signs:everyone'], true, 'sub', 'site-company')).toEqual(['secrecy', 'secrecy-signs:site-company', 'NDA'])
    expect(tagsForSave(['NDA'], true, 'staff', null)).toEqual(['secrecy', 'NDA'])
    expect(tagsForSave(['NDA'], false, 'staff', 'everyone')).toEqual(['NDA'])
    expect(tagsForSave(['NDA'], true, 'customer', 'everyone')).toEqual(['NDA'])
  })

  it('names the choice on the row’s chip, and the tick alone before one is made', () => {
    expect(secrecyChip(['secrecy'])).toBe('Secrecy agreement')
    expect(secrecyChip(['secrecy', 'secrecy-signs:everyone'])).toBe('Secrecy agreement · everyone, once')
    expect(secrecyChip(['secrecy', 'secrecy-signs:site-people'])).toBe('Secrecy agreement · our people at a site')
    expect(secrecyChip(['secrecy', 'secrecy-signs:site-company'])).toBe('Secrecy agreement · a company at a site')
    expect(secrecyChip(['NDA'])).toBeNull()
  })

  it('offers a paper where its choice says, and a paper with no choice wherever it was offered before', () => {
    const base = ['secrecy', 'secrecy-signs:everyone']
    const readIn = ['secrecy', 'secrecy-signs:site-people']
    const vendor = ['secrecy', 'secrecy-signs:site-company']
    expect([base, readIn, vendor].map((t) => secrecyPaperIsFor(t, 'site-people'))).toEqual([false, true, false])
    expect([base, readIn, vendor].map((t) => secrecyPaperIsFor(t, 'site-company'))).toEqual([false, false, true])
    expect([base, readIn, vendor].map((t) => secrecyPaperIsFor(t, 'everyone'))).toEqual([true, false, false])
    // No choice yet: a site's panel and a send both keep it, and it is nobody's base.
    expect(SECRECY_SIGNERS.map((who) => secrecyPaperIsFor(['secrecy'], who))).toEqual([false, true, true])
    expect(secrecyPaperIsFor(['NDA', 'secrecy-signs:everyone'], 'everyone')).toBe(false)
  })
})
