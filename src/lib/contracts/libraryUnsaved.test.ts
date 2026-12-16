import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import {
  LIBRARY_CLOSE_ASK_WORDS,
  LIBRARY_FORM_FIELDS,
  LIBRARY_FORM_FIELD_LABELS,
  LIBRARY_LOST_WORDS,
  LOST_CHANGED_MAX,
  LOST_CONTEXT,
  LOST_SIDE_MAX,
  LOST_WHOLE_MAX,
  libraryFormChanges,
  libraryFormMark,
  libraryFormUnsaved,
  lostExcerpts,
  type LibraryFormFields,
} from './libraryUnsaved'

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

/** An Add form with every box filled, so each one has something to change from. */
const FULL: Required<LibraryFormFields> = { name: 'ZZ Test site rules', body: 'Placeholder words.', format: 'plain', tags: 'made-up', audience: 'staff', secrecy: false, link: 'https://example.com/paper', versionDate: '2026-11-20', packet: 't1', newPacket: 'ZZ Test packet', template: false, secrecyWho: '' }
const changesOf = (change: Partial<LibraryFormFields>, from: LibraryFormFields = FULL) => libraryFormChanges(libraryFormMark(from), libraryFormMark({ ...from, ...change }), { packetName: (id) => ({ t1: 'ZZ Test papers', t2: 'ZZ Test site papers' })[id] })
/** One line as the window reads it: the box, the old side, the new side. */
const lines = (change: Partial<LibraryFormFields>, from: LibraryFormFields = FULL) => changesOf(change, from).map((c) => c.note ? `${c.label}: ${c.note}` : `${c.label}: ${c.from} → ${c.to}`)

describe('what a changed library form would lose (finding 793)', () => {
  it('the one list of boxes holds every box of the form, and the mark is written in its order', () => {
    expect([...LIBRARY_FORM_FIELDS].sort()).toEqual(Object.keys(FULL).sort())
    expect(new Set(LIBRARY_FORM_FIELDS).size).toBe(LIBRARY_FORM_FIELDS.length)
    expect(JSON.parse(libraryFormMark(FULL))).toEqual(LIBRARY_FORM_FIELDS.map((field) => FULL[field]))
    // An Edit form holds no packet, and both of its packet boxes read empty. A form that says nothing of the template tick holds it not ticked.
    expect(libraryFormMark(FORM)).toBe(JSON.stringify(['ZZ Test site rules', 'Placeholder words.', 'plain', '', 'staff', false, '', '', '', '', false, '']))
  })

  it('a change in one box is one line, named for that box and no other', () => {
    const changed: Required<LibraryFormFields> = { name: 'ZZ Test tool rules', body: 'Other placeholder words.', format: 'html', tags: 'made-up, second', audience: 'sub', secrecy: true, link: 'https://example.com/other', versionDate: '2026-12-01', packet: 't2', newPacket: 'ZZ Test other packet', template: true, secrecyWho: 'everyone' }
    for (const field of LIBRARY_FORM_FIELDS) {
      const got = changesOf({ [field]: changed[field] })
      expect(got.map((c) => c.field), field).toEqual([field])
      expect(got[0]!.label, field).toBe(LIBRARY_FORM_FIELD_LABELS[field])
      expect(got[0]!.from, field).not.toBe(got[0]!.to)
    }
  })

  it('a form that reads as it opened lists nothing, and so does a mark that cannot be read', () => {
    expect(changesOf({})).toEqual([])
    expect(libraryFormChanges('not a mark', libraryFormMark(FULL))).toEqual([])
    expect(libraryFormChanges(libraryFormMark(FULL), '["too","short"]')).toEqual([])
    expect(libraryFormChanges(libraryFormMark(FULL), '{"name":"ZZ"}')).toEqual([])
  })

  it('who signs a secrecy paper reads by the choice’s own words, and nothing chosen reads Not said yet (punch list #457)', () => {
    expect(lines({ secrecyWho: 'outside' })).toEqual(['Who signs it: Not said yet → An outside company at a site'])
    expect(lines({ secrecyWho: 'own' }, { ...FULL, secrecyWho: 'everyone' })).toEqual(['Who signs it: Everyone on the team, once → Our own people at a site'])
    expect(lines({ secrecyWho: '' }, { ...FULL, secrecyWho: 'everyone' })).toEqual(['Who signs it: Everyone on the team, once → Not said yet'])
  })

  it('several changes come in the form’s own order', () => {
    expect(changesOf({ versionDate: '', name: 'ZZ Test tool rules', secrecy: true }).map((c) => c.field)).toEqual(['name', 'secrecy', 'versionDate'])
  })

  it('a box of typed words reads old then new, whole when it is short', () => {
    expect(lines({ name: 'ZZ Test site rules, second' })).toEqual(['Document name: ZZ Test site rules → ZZ Test site rules, second'])
    expect(lines({ tags: 'made-up, second' })).toEqual(['Tags: made-up → made-up, second'])
    expect(lines({ link: 'https://example.com/other' })).toEqual(['Canonical document URL: https://example.com/paper → https://example.com/other'])
    expect(lines({ newPacket: 'ZZ Test other packet' })).toEqual(['New packet’s name: ZZ Test packet → ZZ Test other packet'])
  })

  it('an empty side reads empty, and is marked as a word about the box', () => {
    const [emptied] = changesOf({ tags: '' })
    expect(emptied).toMatchObject({ from: 'made-up', to: 'empty', fromEmpty: false, toEmpty: true })
    const [filled] = changesOf({ name: 'ZZ Test site rules' }, { ...FULL, name: '' })
    expect(filled).toMatchObject({ from: 'empty', to: 'ZZ Test site rules', fromEmpty: true, toEmpty: false })
    // A name that is the word itself is a value, not the mark of an empty box.
    expect(changesOf({ name: 'empty' })[0]).toMatchObject({ to: 'empty', toEmpty: false })
  })

  it('the tick reads Ticked and Not ticked', () => {
    expect(lines({ secrecy: true })).toEqual(['Secrecy agreement: Not ticked → Ticked'])
    expect(lines({ secrecy: false }, { ...FULL, secrecy: true })).toEqual(['Secrecy agreement: Ticked → Not ticked'])
  })

  it('a pick reads by the words on the form, never by what is stored', () => {
    expect(lines({ format: 'html' })).toEqual(['Format: Plain text → HTML'])
    expect(lines({ format: 'markdown' })).toEqual(['Format: Plain text → Markdown'])
    expect(lines({ audience: 'customer' })).toEqual(['Audience: Staff → Customer'])
    expect(lines({ audience: 'sub' })).toEqual(['Audience: Staff → Subs'])
    expect(lines({ packet: 't2' })).toEqual(['Packet: ZZ Test papers → ZZ Test site papers'])
    expect(lines({ packet: 'new-packet' })).toEqual(['Packet: ZZ Test papers → New packet…'])
    expect(lines({ packet: 't1' }, { ...FULL, packet: '' })).toEqual(['Packet: empty → ZZ Test papers'])
    // A packet whose name is not at hand still reads as words, never as its id.
    expect(lines({ packet: 't9' })).toEqual(['Packet: ZZ Test papers → another packet'])
    expect(libraryFormChanges(libraryFormMark({ ...FULL, packet: 't8' }), libraryFormMark({ ...FULL, packet: 't9' }))[0]).toMatchObject({ from: 'another packet', to: 'another packet' })
  })

  it('the version date reads as a day in words, and an empty one as From last edit', () => {
    expect(lines({ versionDate: '2026-12-01' })).toEqual(['Version date: Nov 20, 2026 → Dec 1, 2026'])
    expect(lines({ versionDate: '' })).toEqual(['Version date: Nov 20, 2026 → From last edit'])
    expect(changesOf({ versionDate: '' })[0]).toMatchObject({ toEmpty: false })
  })

  it('a change in spacing alone says so, in place of two sides that look alike', () => {
    expect(lines({ body: 'Placeholder  words.\n' })).toEqual(['Library body: Only spacing or line breaks changed'])
    expect(lines({ name: 'ZZ Test site rules ' })).toEqual(['Document name: Only spacing or line breaks changed'])
    expect(changesOf({ body: 'Placeholder\nwords.' })[0]).toMatchObject({ from: '', to: '', note: LIBRARY_LOST_WORDS.spacing })
  })

  it('the list’s own words read as plain words', () => {
    expect(plainWordsFailures(`${LIBRARY_LOST_WORDS.list}. ${LIBRARY_LOST_WORDS.spacing}.`)).toEqual([])
  })
})

/** A paper’s body of made-up words, long enough that the window must never show it whole. */
const LONG = Array.from({ length: 120 }, (_, i) => `Placeholder sentence number ${i + 1} of the made-up paper.`).join(' ')

describe('a long box of words, shortened around where it changed (finding 793)', () => {
  it('the lengths are what the fragment says: whole to 80, 30 each side, 120 of the change, 182 a side at most', () => {
    expect([LOST_WHOLE_MAX, LOST_CONTEXT, LOST_CHANGED_MAX, LOST_SIDE_MAX]).toEqual([80, 30, 120, 182])
  })

  it('a value of 80 letters shows whole, and one letter more is shortened', () => {
    const eighty = 'a'.repeat(79) + 'b'
    expect(lostExcerpts(eighty, 'short')).toEqual({ from: eighty, to: 'short' })
    const cut = lostExcerpts('a'.repeat(200) + 'b', 'a'.repeat(200) + 'c')
    expect(cut).toEqual({ from: '…' + 'a'.repeat(30) + 'b', to: '…' + 'a'.repeat(30) + 'c' })
  })

  it('one word changed deep in a long body shows that word with a few words each side, never the paper', () => {
    const changed = LONG.replace('number 60 of', 'number sixty of')
    const { from, to } = lostExcerpts(LONG, changed)
    expect(from).toBe('…Placeholder sentence number 60 of the made-up paper.…')
    expect(to).toBe('…Placeholder sentence number sixty of the made-up paper.…')
    expect(LONG.length).toBeGreaterThan(5000)
  })

  it('words added at the end show the end, and words added at the start show the start', () => {
    const end = lostExcerpts(LONG, `${LONG} One more made-up line.`)
    expect(end.from).toBe('…120 of the made-up paper.')
    expect(end.to).toBe('…120 of the made-up paper. One more made-up line.')
    const start = lostExcerpts(LONG, `A made-up first line. ${LONG}`)
    expect(start.from).toBe('Placeholder sentence number 1…')
    expect(start.to).toBe('A made-up first line. Placeholder sentence number 1…')
  })

  it('a long change is cut at 120 letters, and no side ever runs past 182', () => {
    const other = Array.from({ length: 120 }, (_, i) => `Another line, ${i + 1}, of different made-up words.`).join(' ')
    const pairs: Array<[string, string]> = [
      [LONG, other],
      ['', LONG],
      [LONG, ''],
      [LONG, LONG.replace('number 60 of', 'number sixty of')],
      [LONG, LONG.slice(0, 2500) + other + LONG.slice(2500)],
      [LONG, LONG.slice(0, 2500) + LONG.slice(4000)],
      ['a'.repeat(4000), 'a'.repeat(3999)],
      ['x'.repeat(4000), 'y'.repeat(4000)],
    ]
    for (const [a, b] of pairs) {
      const { from, to } = lostExcerpts(a, b)
      expect(from.length).toBeLessThanOrEqual(LOST_SIDE_MAX)
      expect(to.length).toBeLessThanOrEqual(LOST_SIDE_MAX)
      expect(from).not.toBe(to)
    }
    expect(lostExcerpts('', LONG)).toEqual({ from: '', to: LONG.slice(0, 120) + '…' })
    expect(lostExcerpts('x'.repeat(4000), 'y'.repeat(4000)).from).toBe('x'.repeat(120) + '…')
  })

  it('a paper’s body in the list is the short form, and line breaks read as spaces', () => {
    const body = LONG.replace(/paper\. /g, 'paper.\n\n')
    const [line] = changesOf({ body: body.replace('number 60 of', 'number sixty of') }, { ...FULL, body })
    expect(line).toMatchObject({ label: 'Library body', from: '…Placeholder sentence number 60 of the made-up paper.…', to: '…Placeholder sentence number sixty of the made-up paper.…', fromEmpty: false, toEmpty: false })
  })
})
