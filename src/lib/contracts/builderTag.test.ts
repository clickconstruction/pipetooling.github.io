import { describe, expect, it } from 'vitest'
import { BUILDER_TAG_PREFIX, builderTag, fedByBuilder, tagsWithoutBuilder, withBuilderTag } from './builderTag'
import { copyDraft } from './libraryCopy'

describe('the tag that names the builder a paper is fed by', () => {
  it('names the builder, and reads back from a paper’s tags', () => {
    expect(builderTag('sub-nda')).toBe('builder:sub-nda')
    expect(fedByBuilder(['site', 'builder:sub-nda'])).toBe('sub-nda')
    expect(fedByBuilder(['site', ' Builder:Sub-NDA '])).toBe('sub-nda')
    expect(fedByBuilder(['site'])).toBeNull()
    expect(fedByBuilder(null)).toBeNull()
    expect(fedByBuilder([BUILDER_TAG_PREFIX])).toBeNull()
  })

  it('is hidden from the Tags box, the chips and the find box', () => {
    expect(tagsWithoutBuilder(['site', 'builder:sub-nda', 'nda'])).toEqual(['site', 'nda'])
    expect(tagsWithoutBuilder(undefined)).toEqual([])
  })

  it('is kept by an edit, and a tag of its shape typed into the box is dropped', () => {
    expect(withBuilderTag(['site'], 'sub-nda')).toEqual(['site', 'builder:sub-nda'])
    expect(withBuilderTag(['site', 'builder:other'], 'sub-nda')).toEqual(['site', 'builder:sub-nda'])
    expect(withBuilderTag(['site', 'builder:typed'], null)).toEqual(['site'])
  })

  it('does not ride a copy: one builder feeds one paper', () => {
    const row = { id: 'd1', template_id: 'p1', document_name: 'Sub NDA', book_body_html: '', book_body_format: 'html', audience: 'staff', tags: ['site', 'builder:sub-nda'], canonical_document_url: null }
    const draft = copyDraft(row as never, ['Sub NDA'])
    expect(draft.tags).toEqual(['site'])
  })
})
