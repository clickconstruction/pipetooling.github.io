import { describe, expect, it } from 'vitest'
import { LIBRARY_DELETE_PRESS, libraryPressName } from './libraryPressName'

describe('a Contract library row’s press', () => {
  it('is named with its paper, the words on the press first', () => {
    expect(libraryPressName('Edit', 'Sample handbook')).toBe('Edit Sample handbook')
    expect(libraryPressName('Send to…', ' Sample handbook ')).toBe('Send to… Sample handbook')
  })
  it('keeps the act alone for a paper with no name', () => {
    expect(libraryPressName('View', '  ')).toBe('View')
    expect(libraryPressName('Preview', null)).toBe('Preview')
  })
  it('says a delete that asks first with three dots', () => {
    expect(LIBRARY_DELETE_PRESS).toBe('Delete…')
  })
})
