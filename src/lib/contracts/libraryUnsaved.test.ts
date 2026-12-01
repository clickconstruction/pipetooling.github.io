import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { LIBRARY_CLOSE_ASK_WORDS, libraryFormMark, libraryFormUnsaved, type LibraryFormFields } from './libraryUnsaved'

/** A form as it opens on a paper. Placeholder words only. */
const FORM: LibraryFormFields = { name: 'ZZ Test site rules', body: 'Placeholder words.', format: 'plain', tags: '', audience: 'staff', secrecy: false, link: '', versionDate: '' }
const start = { key: 'edit:b1:1', mark: libraryFormMark(FORM) }

describe('unsaved words in a library form (finding 755)', () => {
  it('a form that reads as it opened holds nothing unsaved', () => {
    expect(libraryFormUnsaved(start, 'edit:b1:1', libraryFormMark({ ...FORM }))).toBe(false)
  })

  it('a change in any box is unsaved', () => {
    const changes: Array<Partial<LibraryFormFields>> = [{ name: 'ZZ Test site rules 2' }, { body: 'Placeholder words. More.' }, { format: 'html' }, { tags: 'made-up' }, { audience: 'sub' }, { secrecy: true }, { link: 'https://example.com/paper' }, { versionDate: '2026-12-01' }, { packet: 't2' }, { newPacket: 'ZZ Test packet' }]
    for (const change of changes) expect(libraryFormUnsaved(start, 'edit:b1:1', libraryFormMark({ ...FORM, ...change })), JSON.stringify(change)).toBe(true)
  })

  it('a change put back by hand is no longer unsaved', () => {
    const typed = libraryFormMark({ ...FORM, body: 'Placeholder words. More.' })
    expect(libraryFormUnsaved(start, 'edit:b1:1', typed)).toBe(true)
    expect(libraryFormUnsaved(start, 'edit:b1:1', libraryFormMark({ ...FORM, body: 'Placeholder words.' }))).toBe(false)
  })

  it('no form open, or a form whose opening mark is not read yet, holds nothing unsaved', () => {
    expect(libraryFormUnsaved(start, null, null)).toBe(false)
    expect(libraryFormUnsaved(null, 'edit:b1:1', libraryFormMark(FORM))).toBe(false)
    // Another form, or the same paper opened again: the mark kept is the last form's, not this one's.
    expect(libraryFormUnsaved(start, 'edit:b1:2', libraryFormMark({ ...FORM, body: 'Other placeholder words.' }))).toBe(false)
    expect(libraryFormUnsaved(start, 'add:3', libraryFormMark({ ...FORM, name: '' }))).toBe(false)
  })

  it('two boxes that swap their words do not read alike', () => {
    expect(libraryFormMark({ ...FORM, name: 'a', body: 'b' })).not.toBe(libraryFormMark({ ...FORM, name: 'b', body: 'a' }))
    expect(libraryFormMark({ ...FORM, name: 'a","b', body: '' })).not.toBe(libraryFormMark({ ...FORM, name: 'a', body: 'b' }))
  })

  it('the ask reads as plain words, and its press names the act', () => {
    expect(plainWordsFailures(`${LIBRARY_CLOSE_ASK_WORDS.title} ${LIBRARY_CLOSE_ASK_WORDS.body}`)).toEqual([])
    expect(LIBRARY_CLOSE_ASK_WORDS.confirm).toBe('Close without saving')
    expect(LIBRARY_CLOSE_ASK_WORDS.cancel).toBe('Keep editing')
    expect(LIBRARY_CLOSE_ASK_WORDS.confirm).not.toMatch(/^(ok|yes)$/i)
  })
})
