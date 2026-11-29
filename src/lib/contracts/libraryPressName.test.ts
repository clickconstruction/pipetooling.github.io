import { describe, expect, it } from 'vitest'
import { LIBRARY_DELETE_PRESS, libraryPressName, paperNameKey, repeatedPaperNames } from './libraryPressName'

describe('a Contract library row’s press', () => {
  it('is named with its paper, the words on the press first', () => {
    expect(libraryPressName('Edit', 'Sample handbook')).toBe('Edit Sample handbook')
    expect(libraryPressName('Send to…', ' Sample handbook ')).toBe('Send to… Sample handbook')
  })
  it('keeps the act alone for a paper with no name', () => {
    expect(libraryPressName('View', '  ')).toBe('View')
    expect(libraryPressName('Preview', null)).toBe('Preview')
  })
  it('takes its packet when the caller hands one, after the paper', () => {
    expect(libraryPressName('Edit', 'Sample handbook', 'Onboarding')).toBe('Edit Sample handbook, in Onboarding')
    expect(libraryPressName('Edit', 'Sample handbook', '  ')).toBe('Edit Sample handbook')
    expect(libraryPressName('Edit', '', 'Onboarding')).toBe('Edit')
  })
  it('finds the names a list draws more than once, without case or outer spaces', () => {
    const twice = repeatedPaperNames(['Sample handbook', 'Site rules', ' sample Handbook ', null, '', ''])
    expect([...twice]).toEqual(['sample handbook'])
    expect(twice.has(paperNameKey('SAMPLE HANDBOOK'))).toBe(true)
    expect(twice.has(paperNameKey('Site rules'))).toBe(false)
  })
  it('says a delete that asks first with three dots', () => {
    expect(LIBRARY_DELETE_PRESS).toBe('Delete…')
  })
})
