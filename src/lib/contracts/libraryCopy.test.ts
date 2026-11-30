import { describe, expect, it } from 'vitest'
import { COPY_LEFT_WORDS, copyDraft, copyDraftFromVersion, copyFormWords, copyName, copyRefusal, libraryFindCount, libraryPapersMatching, libraryShowsFind, saveAndSendRefusal, type LibraryCopySource } from './libraryCopy'

const paper = (over: Partial<LibraryCopySource> = {}): LibraryCopySource => ({
  id: 'd1',
  template_id: 'p1',
  document_name: 'Vendor secrecy agreement',
  book_body_html: '<p>Everything about the site is secret.</p>',
  book_body_format: 'html',
  tags: ['vendors'],
  audience: 'staff',
  canonical_document_url: null,
  ...over,
})

describe('copyRefusal', () => {
  it('lets a paper of words be copied', () => {
    expect(copyRefusal(paper())).toBeNull()
  })
  it('refuses a form, whose entry is one per form template', () => {
    expect(copyRefusal(paper({ form_template_id: 'f1' }))).toMatch(/is a form/)
  })
  it('refuses a paper built from settings, and says the road', () => {
    expect(copyRefusal(paper({ settings_def: { settings: [] } }))).toMatch(/Keep its words as a paper first/)
  })
})

describe('copyName', () => {
  it('adds (copy)', () => {
    expect(copyName('Vendor secrecy agreement', ['Vendor secrecy agreement'])).toBe('Vendor secrecy agreement (copy)')
  })
  it('numbers a name the packet already holds, without case', () => {
    expect(copyName('Handbook', ['Handbook', 'handbook (COPY)'])).toBe('Handbook (copy 2)')
    expect(copyName('Handbook', ['Handbook (copy)', 'Handbook (copy 2)', null])).toBe('Handbook (copy 3)')
  })
  it('names a paper that had no name', () => {
    expect(copyName('  ', [])).toBe('Paper (copy)')
  })
})

describe('copyDraft', () => {
  it('carries the words, the format, the audience, the packet and the link', () => {
    const d = copyDraft(paper({ audience: 'sub', book_body_format: 'markdown', canonical_document_url: ' https://docs.example/paper ' }), ['Vendor secrecy agreement'])
    expect(d).toMatchObject({
      templateId: 'p1',
      documentName: 'Vendor secrecy agreement (copy)',
      body: '<p>Everything about the site is secret.</p>',
      format: 'markdown',
      audience: 'sub',
      canonicalUrl: 'https://docs.example/paper',
      tags: ['vendors'],
      copiedFrom: { id: 'd1', name: 'Vendor secrecy agreement' },
      leftBehind: [],
    })
  })
  it('never carries the secrecy tick, and says so', () => {
    const d = copyDraft(paper({ tags: ['Secrecy', 'vendors'] }), [])
    expect(d.secrecy).toBe(false)
    expect(d.tags).toEqual(['vendors'])
    expect(d.leftBehind).toEqual([COPY_LEFT_WORDS.secrecy])
  })
  it('never carries a kept paper’s tags, so a copy is not read as read by an attorney', () => {
    const d = copyDraft(paper({ tags: ['kept-from:abc', 'kept-revision:4', 'kept-level:strict', 'vendors'] }), [])
    expect(d.tags).toEqual(['vendors'])
    expect(d.leftBehind).toEqual([COPY_LEFT_WORDS.kept])
  })
  it('opens with no version date: the copy’s is the day it is saved', () => {
    expect(copyDraft(paper(), []).versionDate).toBe('')
  })
  it('reads an unknown audience as staff, and a paper with no words as empty', () => {
    const d = copyDraft(paper({ audience: null, book_body_html: null, tags: null }), [])
    expect(d.audience).toBe('staff')
    expect(d.body).toBe('')
    expect(d.tags).toEqual([])
  })
})

describe('copyFormWords', () => {
  it('names the paper it came from', () => {
    expect(copyFormWords('Handbook')).toEqual({ title: 'A copy of Handbook', lead: 'It starts with the same words. Change them and save. Handbook stays as it is.' })
  })
})

describe('libraryPapersMatching', () => {
  const rows = [
    paper({ id: 'a', document_name: 'Vendor secrecy agreement', tags: ['secrecy', 'vendors'] }),
    paper({ id: 'b', document_name: 'Employee handbook', tags: ['kept-from:secret-id', 'staff'], template_id: 'p2' }),
    paper({ id: 'c', document_name: 'General conditions', tags: null, template_id: 'p2' }),
  ]
  const packet = (id: string) => (id === 'p2' ? 'All Teammates' : 'Outside companies')
  it('finds a row by what else it reads in words, a copy’s Copy of line, and still not by the tag behind it (finding 638)', () => {
    const copies = [...rows, paper({ id: 'd', document_name: 'Site rules for one job', tags: ['copy-of:a'] })]
    const says = (r: { id: string }) => (r.id === 'd' ? 'Copy of Vendor secrecy agreement' : null)
    expect(libraryPapersMatching(copies, 'copy of', packet, says).map((r) => r.id)).toEqual(['d'])
    expect(libraryPapersMatching(copies, 'copy of vendor', packet, says).map((r) => r.id)).toEqual(['d'])
    expect(libraryPapersMatching(copies, 'copy-of', packet, says).map((r) => r.id)).toEqual([])
    // With nothing handed in, a row is found by its name, its tags and its packet alone.
    expect(libraryPapersMatching(copies, 'copy of', packet).map((r) => r.id)).toEqual([])
  })
  it('keeps all when nothing is typed', () => {
    expect(libraryPapersMatching(rows, '  ').map((r) => r.id)).toEqual(['a', 'b', 'c'])
  })
  it('finds by every word, in the name, a tag or the packet, without case', () => {
    expect(libraryPapersMatching(rows, 'VENDOR agree').map((r) => r.id)).toEqual(['a'])
    expect(libraryPapersMatching(rows, 'staff').map((r) => r.id)).toEqual(['b'])
    expect(libraryPapersMatching(rows, 'teammates', packet).map((r) => r.id)).toEqual(['b', 'c'])
    expect(libraryPapersMatching(rows, 'handbook outside', packet)).toEqual([])
  })
  it('does not search a kept tag or the secrecy tag', () => {
    expect(libraryPapersMatching(rows, 'secret-id')).toEqual([])
    expect(libraryPapersMatching([rows[1]!, rows[2]!], 'secrecy')).toEqual([])
  })
})

describe('libraryShowsFind', () => {
  it('draws the box once the list is longer than a glance', () => {
    expect(libraryShowsFind(6)).toBe(false)
    expect(libraryShowsFind(7)).toBe(true)
  })
})

describe('saveAndSendRefusal', () => {
  it('lets a paper with words or a link go', () => {
    expect(saveAndSendRefusal({ body: '<p>Words.</p>', canonicalUrl: '' })).toBeNull()
    expect(saveAndSendRefusal({ body: '  ', canonicalUrl: 'https://example.test/paper.pdf' })).toBeNull()
  })
  it('holds a paper with neither, and says what it needs', () => {
    expect(saveAndSendRefusal({ body: ' \n', canonicalUrl: ' ' })).toBe('Write the paper’s words or give its link first. A paper with neither cannot be sent.')
  })
})

describe('libraryFindCount', () => {
  it('hands the two values apart from their noun', () => {
    expect(libraryFindCount(3, 12)).toEqual({ kept: '3', all: '12', noun: 'papers' })
    expect(libraryFindCount(1, 1).noun).toBe('paper')
  })
})

describe('a copy from an earlier version', () => {
  const row: LibraryCopySource = { id: 'p1', template_id: 't1', document_name: 'Vendor secrecy agreement', book_body_html: '<p>Third words.</p>', book_body_format: 'html', tags: ['secrecy', 'kept-from:x', 'vendors'], audience: 'sub', canonical_document_url: null }
  const version = { title: 'Version 2', body: 'Second words.', format: 'plain' }
  it('is the paper’s copy with that version’s words and format', () => {
    const draft = copyDraftFromVersion(row, ['Vendor secrecy agreement'], version)
    expect(draft).toMatchObject({ templateId: 't1', documentName: 'Vendor secrecy agreement (copy)', body: 'Second words.', format: 'plain', audience: 'sub', tags: ['vendors'], secrecy: false, versionDate: '', fromVersion: 'Version 2' })
    expect(draft.leftBehind).toEqual(copyDraft(row, []).leftBehind)
  })
  it('says which version its words are', () => {
    expect(copyFormWords('Vendor secrecy agreement', 'Version 2')).toEqual({ title: 'A copy of Vendor secrecy agreement, from Version 2', lead: 'It starts with the words of Version 2. Change them and save. Vendor secrecy agreement stays as it is.' })
    expect(copyFormWords('Vendor secrecy agreement', ' ').title).toBe('A copy of Vendor secrecy agreement')
  })
})

describe('a copy of a copy', () => {
  const row: LibraryCopySource = { id: 'p2', template_id: 't1', document_name: 'Vendor secrecy agreement (copy)', book_body_html: 'Words.', book_body_format: 'plain', tags: ['vendors', 'copy-of:p1'] }
  it('does not carry the tag that says where the first copy came from, and names the paper it was made from', () => {
    const draft = copyDraft(row, [])
    expect(draft.tags).toEqual(['vendors'])
    expect(draft.copiedFrom.id).toBe('p2')
    // Nothing was left behind that the form should say.
    expect(draft.leftBehind).toEqual([])
  })
  it('is not found by its source’s id', () => {
    expect(libraryPapersMatching([row], 'p1')).toEqual([])
    expect(libraryPapersMatching([row], 'copy-of')).toEqual([])
  })
})
