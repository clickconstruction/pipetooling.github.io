/**
 * The template shelf's rules (punch list #459, step 6). Every name here is made up.
 */
import { describe, expect, it } from 'vitest'
import { copyDraft } from './libraryCopy'
import { libraryFormChangedOnly, libraryFormChanges, libraryFormMark, type LibraryFormFields } from './libraryUnsaved'
import { paperFormFields, parseTypedWords } from './typedWords'
import { KEPT_THROUGH_A_START, TEMPLATE_TAG, isTemplatePaper, madeFromWords, shelfCounts, shelfList, startFormWords, startedCount, startedWords, tagsWithoutTemplate, withTemplateTag } from './templateShelf'

const paper = (id: string, tags: string[] | null = []) => ({ id, tags })

describe('the tag', () => {
  it('is read in any case and with spaces round it, and nothing else is', () => {
    expect(isTemplatePaper([TEMPLATE_TAG])).toBe(true)
    expect(isTemplatePaper([' Shelf:Template '])).toBe(true)
    expect(isTemplatePaper(['template', 'shelf', 'shelf:templates'])).toBe(false)
    expect(isTemplatePaper(null)).toBe(false)
  })

  it('is never among the tags the Tags box and the chips read', () => {
    expect(tagsWithoutTemplate(['vendors', TEMPLATE_TAG, 'site'])).toEqual(['vendors', 'site'])
    expect(tagsWithoutTemplate(null)).toEqual([])
  })

  it('is saved once when the tick is on, and dropped when it is off, whatever was typed', () => {
    expect(withTemplateTag(['vendors'], true)).toEqual(['vendors', TEMPLATE_TAG])
    expect(withTemplateTag(['vendors', 'SHELF:TEMPLATE'], true)).toEqual(['vendors', TEMPLATE_TAG])
    expect(withTemplateTag(['vendors', TEMPLATE_TAG], false)).toEqual(['vendors'])
  })
})

describe('what a template started', () => {
  const papers = [paper('t1', [TEMPLATE_TAG]), paper('a', ['copy-of:t1']), paper('b', ['vendors', 'copy-of:t1']), paper('c', ['copy-of:other']), paper('d')]

  it('counts the papers that name it', () => {
    expect(startedCount('t1', papers)).toBe(2)
    expect(startedCount('d', papers)).toBe(0)
  })

  it('says the count apart from its words', () => {
    expect(startedWords(0)).toEqual({ lead: 'It has started no paper yet.', count: null, tail: '' })
    expect(startedWords(1)).toEqual({ lead: 'Started', count: 1, tail: 'paper' })
    expect(startedWords(4)).toEqual({ lead: 'Started', count: 4, tail: 'papers' })
  })

  it('says Started from while the first paper is on the shelf, and Copy of otherwise', () => {
    expect(madeFromWords({ document_name: 'ZZ Test site rules', tags: [TEMPLATE_TAG] })).toBe('Started from ZZ Test site rules')
    expect(madeFromWords({ document_name: 'ZZ Test site rules', tags: [] })).toBe('Copy of ZZ Test site rules')
    expect(madeFromWords(null)).toBe('Copy of a paper no longer in the library')
  })

  it('heads the form with the template’s name', () => {
    expect(startFormWords('ZZ Test site rules')).toEqual({ title: 'A paper started from ZZ Test site rules', lead: 'It starts with the template’s words. Change them and save. ZZ Test site rules stays as it is.' })
  })
})

describe('the list', () => {
  const rows = [paper('a'), paper('t1', [TEMPLATE_TAG]), paper('b'), paper('t2', [TEMPLATE_TAG])]

  it('puts the templates first, each half in the order it came, and marks the first of each', () => {
    expect(shelfList(rows, 'all').map((l) => `${l.row.id}:${l.half}:${l.first}`)).toEqual(['t1:templates:true', 't2:templates:false', 'a:inUse:true', 'b:inUse:false'])
  })

  it('keeps one half under a filter, and the paper whose form is open whatever the filter', () => {
    expect(shelfList(rows, 'templates').map((l) => l.row.id)).toEqual(['t1', 't2'])
    expect(shelfList(rows, 'inUse').map((l) => l.row.id)).toEqual(['a', 'b'])
    expect(shelfList(rows, 'inUse', 't2').map((l) => `${l.row.id}:${l.first}`)).toEqual(['t2:true', 'a:true', 'b:false'])
  })

  it('draws a library with no template as one half', () => {
    expect(shelfList([paper('a'), paper('b')], 'all').map((l) => `${l.row.id}:${l.half}`)).toEqual(['a:inUse', 'b:inUse'])
  })

  it('counts each half', () => {
    expect(shelfCounts(rows)).toEqual({ templates: 2, inUse: 2 })
  })
})

describe('beside the copy, the form’s mark and the kept words', () => {
  const row = { id: 't1', template_id: 'p1', document_name: 'ZZ Test site rules', sequence_order: 1, book_body_html: 'Placeholder words.', book_body_format: 'plain', tags: ['vendors', TEMPLATE_TAG], canonical_document_url: null, updated_at: '2026-11-20T15:00:00Z', book_version_date: null, audience: 'staff' }

  it('a paper started from a template is not a template', () => {
    expect(copyDraft(row, []).tags).toEqual(['vendors'])
  })

  it('the Edit form opens with the tick and without the tag in its Tags box', () => {
    const fields = paperFormFields(row as never)
    expect(fields.tags).toBe('vendors')
    expect(fields.template).toBe(true)
  })

  it('a form that says nothing of the tick holds it not ticked, so older kept words still match their paper', () => {
    const fields: LibraryFormFields = { name: 'A', body: 'B', format: 'plain', tags: '', audience: 'staff', secrecy: false, link: '', versionDate: '' }
    expect(libraryFormMark(fields)).toBe(libraryFormMark({ ...fields, template: false }))
  })

  it('the tick is a line of what a form would lose', () => {
    const fields: LibraryFormFields = { name: 'A', body: 'B', format: 'plain', tags: '', audience: 'staff', secrecy: false, link: '', versionDate: '' }
    const changes = libraryFormChanges(libraryFormMark(fields), libraryFormMark({ ...fields, template: true }))
    expect(changes).toEqual([{ field: 'template', label: 'Keep it on the template shelf', from: 'Not ticked', to: 'Ticked', fromEmpty: false, toEmpty: false }])
  })

  it('words kept on the computer carry the tick, and words kept before it stood read as not ticked', () => {
    const fields = { name: 'A', body: 'B', format: 'plain', tags: '', audience: 'staff', secrecy: false, link: '', versionDate: '' }
    const now = Date.parse('2026-12-04T12:00:00Z')
    const store = parseTypedWords(JSON.stringify({ old: { live: { fields, keptAt: '2026-12-04T10:00:00Z', paperStamp: null } }, ticked: { live: { fields: { ...fields, template: true }, keptAt: '2026-12-04T10:00:00Z', paperStamp: null } } }), now)
    expect(store.old?.live?.fields.template).toBe(false)
    expect(store.ticked?.live?.fields.template).toBe(true)
  })

  it('Start from stays through a typed name and a picked packet, and goes at any other changed box', () => {
    const empty: LibraryFormFields = { name: '', body: '', format: 'plain', tags: '', audience: 'staff', secrecy: false, link: '', versionDate: '', packet: '', newPacket: '', template: false }
    const offered = (change: Partial<LibraryFormFields>) => libraryFormChangedOnly(libraryFormMark(empty), libraryFormMark({ ...empty, ...change }), KEPT_THROUGH_A_START)
    expect(offered({})).toBe(true)
    expect(offered({ name: 'ZZ Test dock rules', packet: 't1' })).toBe(true)
    expect(offered({ newPacket: 'ZZ Test dock papers' })).toBe(true)
    for (const change of [{ tags: 'north' }, { link: 'https://example.com/paper' }, { audience: 'sub' }, { secrecy: true }, { versionDate: '2026-12-01' }, { template: true }, { format: 'html' }] as Array<Partial<LibraryFormFields>>) {
      expect(offered({ name: 'ZZ Test dock rules', ...change })).toBe(false)
    }
  })
})
