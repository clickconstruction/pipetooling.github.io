import { describe, expect, it } from 'vitest'
import { copiedFromId, copyOfWords, tagsWithoutCopyOf, withCopyOfTag } from './copyOfTag'

describe('where a copy came from', () => {
  it('is read back from its tag, and is nothing for a paper written by hand', () => {
    expect(copiedFromId(['vendors', 'copy-of:p1'])).toBe('p1')
    expect(copiedFromId(['vendors', ' Copy-Of: p1 '])).toBe('p1')
    expect(copiedFromId(['vendors'])).toBeNull()
    expect(copiedFromId(['copy-of:'])).toBeNull()
    expect(copiedFromId(null)).toBeNull()
  })
  it('is never among the tags the office reads', () => {
    expect(tagsWithoutCopyOf(['vendors', 'copy-of:p1', 'nda'])).toEqual(['vendors', 'nda'])
    expect(tagsWithoutCopyOf(null)).toEqual([])
  })
  it('is added for the paper a copy was made from, once, and a typed one is dropped', () => {
    expect(withCopyOfTag(['vendors'], 'p1')).toEqual(['vendors', 'copy-of:p1'])
    expect(withCopyOfTag(['vendors', 'copy-of:typed-by-hand'], 'p1')).toEqual(['vendors', 'copy-of:p1'])
    expect(withCopyOfTag(['vendors', 'copy-of:typed-by-hand'], null)).toEqual(['vendors'])
    expect(withCopyOfTag([], ' p 1, ')).toEqual(['copy-of:p1'])
  })
  it('says the first paper’s name, or that it has left the library', () => {
    expect(copyOfWords('Vendor secrecy agreement')).toBe('Copy of Vendor secrecy agreement')
    expect(copyOfWords(null)).toBe('Copy of a paper no longer in the library')
  })
})
