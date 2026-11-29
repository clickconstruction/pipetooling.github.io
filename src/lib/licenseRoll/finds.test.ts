import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  findBasisSentence,
  findClockDay,
  findCounts,
  findDedupeKey,
  findKey,
  findNoteLines,
  findOwnerChip,
  findReachWords,
  findSourceHref,
  findSourceWords,
  findStands,
  findState,
  findStateSentence,
  findValueWords,
  findsHeadSentence,
  findsTagWords,
  noContactAsk,
  noContactDraft,
  noContactFindsSentence,
  noContactFor,
  noContactSentence,
  sheetFinds,
  type FindRow,
  type NoContactRow,
} from './finds'

// Every person, number, company and link here is made up.
const TODAY = '2026-11-29'

function find(over: Partial<FindRow> = {}): FindRow {
  return {
    id: 'f1',
    roll_id: 'r1',
    kind: 'phone',
    value: '(210) 555-0142',
    value_key: '2105550142',
    owner_kind: 'employer',
    source_url: 'https://permits.example/p/1',
    source_kind: 'permit',
    match_basis: 'city_employer',
    found_on: '2026-11-20',
    found_by: 'Bed search',
    verdict: null,
    checked_by: null,
    checked_by_name: '',
    checked_at: null,
    ...over,
  }
}

describe('findKey folds a value as the database does', () => {
  it('a phone is its ten digits, with a leading 1 dropped', () => {
    expect(findKey('phone', '(210) 555-0142')).toBe('2105550142')
    expect(findKey('phone', '1-210-555-0142')).toBe('2105550142')
    expect(findKey('phone', '+1 210.555.0142')).toBe('2105550142')
  })
  it('an extension does not move the ten digits', () => {
    expect(findKey('phone', '210-555-0142 x12')).toBe('2105550142')
  })
  it('an email is lower case and trimmed', () => {
    expect(findKey('email', '  Office@CedarFork.Example ')).toBe('office@cedarfork.example')
  })
  it('a name is letters, digits and single spaces', () => {
    expect(findKey('employer', ' Cedar  Fork Plumbing, L.L.C. ')).toBe('cedar fork plumbing l l c')
    expect(findKey('place', 'New Braunfels')).toBe('new braunfels')
  })
  it('the dedupe key is the license, the kind and the folded value', () => {
    expect(findDedupeKey({ roll_id: 'r1', kind: 'phone', value: '1 (210) 555-0142' })).toBe('r1|phone|2105550142')
    expect(findDedupeKey({ roll_id: 'r1', kind: 'phone', value: '210-555-0142' })).toBe(findDedupeKey({ roll_id: 'r1', kind: 'phone', value: '(210) 555 0142' }))
    expect(findDedupeKey({ roll_id: 'r2', kind: 'phone', value: '210-555-0142' })).not.toBe(findDedupeKey({ roll_id: 'r1', kind: 'phone', value: '210-555-0142' }))
  })
})

describe('the state of a find', () => {
  it('is grey until someone checks it', () => {
    expect(findState(find(), TODAY)).toBe('grey')
    expect(findStands(find(), TODAY)).toBe(false)
  })
  it('is right once checked, and then stands', () => {
    const f = find({ verdict: 'right', checked_at: '2026-11-25T18:00:00Z', checked_by_name: 'Marcy' })
    expect(findState(f, TODAY)).toBe('right')
    expect(findStands(f, TODAY)).toBe(true)
  })
  it('is wrong when set aside, however old', () => {
    expect(findState(find({ verdict: 'wrong', checked_at: '2024-01-05T18:00:00Z', found_on: '2024-01-01' }), TODAY)).toBe('wrong')
  })
  it('reads as stale a year after the day found', () => {
    expect(findState(find({ found_on: '2025-11-29' }), TODAY)).toBe('grey')
    expect(findState(find({ found_on: '2025-11-28' }), TODAY)).toBe('stale')
  })
  it('a check starts the clock again', () => {
    const f = find({ found_on: '2025-01-10', verdict: 'right', checked_at: '2026-06-01T18:00:00Z' })
    expect(findClockDay(f)).toBe('2026-06-01')
    expect(findState(f, TODAY)).toBe('right')
  })
  it('a check over a year old is stale too, and does not stand', () => {
    const f = find({ found_on: '2025-01-10', verdict: 'right', checked_at: '2025-02-01T18:00:00Z' })
    expect(findState(f, TODAY)).toBe('stale')
    expect(findStands(f, TODAY)).toBe(false)
  })
})

describe('a find in words', () => {
  it('draws a ten-digit phone with its brackets', () => {
    expect(findValueWords(find({ value: '1-210-555-0142' }))).toBe('(210) 555-0142')
    expect(findValueWords(find({ kind: 'employer', value: ' Cedar Fork Plumbing ' }))).toBe('Cedar Fork Plumbing')
  })
  it('says whose line a phone or an email is', () => {
    expect(findOwnerChip(find())).toBe('Company line')
    expect(findOwnerChip(find({ owner_kind: 'own_company' }))).toBe('Own company')
    expect(findOwnerChip(find({ kind: 'employer', owner_kind: null }))).toBeNull()
  })
  it('names the source by its kind', () => {
    expect(findSourceWords('permit')).toBe('A city permit')
    expect(findSourceWords('company_site')).toBe('The company’s own site')
  })
  it('links only a web address', () => {
    expect(findSourceHref(find())).toBe('https://permits.example/p/1')
    expect(findSourceHref(find({ source_url: 'javascript:alert(1)' }))).toBeNull()
  })
  it('says how the person was matched and the day found', () => {
    expect(plainSentence(findBasisSentence(find()))).toMatch(/^Matched by city and employer, found .*Nov 20, 2026$/)
    expect(plainSentence(findBasisSentence(find({ match_basis: 'license_number' })))).toMatch(/^Matched by license number, found /)
  })
  it('says where the find stands', () => {
    expect(findStateSentence(find(), TODAY)).toBe('Not checked')
    expect(plainSentence(findStateSentence(find({ verdict: 'right', checked_at: '2026-11-25T18:00:00Z', checked_by_name: 'Marcy' }), TODAY))).toMatch(/^Checked by Marcy on .*Nov 25, 2026$/)
    expect(plainSentence(findStateSentence(find({ verdict: 'wrong', checked_at: '2026-11-25T18:00:00Z', checked_by_name: '' }), TODAY))).toMatch(/^Set aside as not right by Someone here on /)
    expect(findStateSentence(find({ found_on: '2025-10-02' }), TODAY)).toBe('Found over a year ago. Check it again.')
    expect(findStateSentence(find({ found_on: '2025-01-10', verdict: 'right', checked_at: '2025-02-01T18:00:00Z', checked_by_name: 'Marcy' }), TODAY)).toBe('Checked over a year ago. Check it again.')
  })
  it('says a company line reaches the company first', () => {
    expect(findReachWords(find(), 'Dana')).toBe('This number reaches the company first, not Dana.')
    expect(findReachWords(find({ kind: 'email' }), '')).toBe('This address reaches the company first, not the person.')
    expect(findReachWords(find({ owner_kind: 'own_company' }), 'Dana')).toBe('This number is their own company’s, not a personal one.')
    expect(findReachWords(find({ kind: 'employer', owner_kind: null }), 'Dana')).toBeNull()
  })
})

describe('the finds a sheet draws', () => {
  const row = { id: 'r1' }
  const others = [{ id: 'r2', license_class: 'master' as const }]
  it('draws this license’s finds by kind, employer first', () => {
    const out = sheetFinds(row, [find({ id: 'a', kind: 'phone' }), find({ id: 'b', kind: 'employer', value: 'Cedar Fork Plumbing', value_key: 'cedar fork plumbing', owner_kind: null })], [], TODAY)
    expect(out.shown.map((f) => f.kind)).toEqual(['employer', 'phone'])
    expect(out.shown.every((f) => f.onAnotherLicense === null)).toBe(true)
  })
  it('draws a find on their other license, and says which', () => {
    const out = sheetFinds(row, [find({ id: 'a', roll_id: 'r2' })], others, TODAY)
    expect(out.shown).toHaveLength(1)
    expect(out.shown[0]?.onAnotherLicense).toBe('master')
  })
  it('leaves out a find on a row that is not theirs', () => {
    expect(sheetFinds(row, [find({ id: 'a', roll_id: 'r9' })], others, TODAY).shown).toHaveLength(0)
  })
  it('draws one fact once, this license’s first', () => {
    const out = sheetFinds(row, [find({ id: 'a', roll_id: 'r2' }), find({ id: 'b', roll_id: 'r1', value: '210-555-0142' })], others, TODAY)
    expect(out.shown).toHaveLength(1)
    expect(out.shown[0]?.id).toBe('b')
  })
  it('folds the wrong ones aside and counts the checked', () => {
    const out = sheetFinds(
      row,
      [
        find({ id: 'a', verdict: 'right', checked_at: '2026-11-25T18:00:00Z' }),
        find({ id: 'b', kind: 'email', value: 'office@cedarfork.example', value_key: 'office@cedarfork.example' }),
        find({ id: 'c', value: '(830) 555-0177', value_key: '8305550177', verdict: 'wrong', checked_at: '2026-11-25T18:00:00Z' }),
      ],
      [],
      TODAY,
    )
    expect(out.shown.map((f) => f.id)).toEqual(['a', 'b'])
    expect(out.aside.map((f) => f.id)).toEqual(['c'])
    expect(out.checked).toBe(1)
  })
  it('says the counts over the lines', () => {
    expect(plainSentence(findsHeadSentence(3, 1))).toBe('3 finds, 1 checked. A find is grey until someone here opens its source and checks it.')
    expect(plainSentence(findsHeadSentence(1, 0))).toMatch(/^1 find, 0 checked\./)
  })
})

describe('Everyone’s tag', () => {
  it('counts a row’s finds and its checked ones, never a wrong one', () => {
    const counts = findCounts([
      { roll_id: 'r1', verdict: null },
      { roll_id: 'r1', verdict: 'right' },
      { roll_id: 'r1', verdict: 'wrong' },
      { roll_id: 'r2', verdict: null },
    ])
    expect(counts.get('r1')).toEqual({ total: 2, checked: 1 })
    expect(findsTagWords(counts.get('r1'))).toBe('2 finds · 1 checked')
    expect(findsTagWords(counts.get('r2'))).toBe('1 find · none checked')
    expect(findsTagWords(counts.get('r3'))).toBeNull()
  })
})

describe('what a Hiring card carries', () => {
  it('carries only a find that stands, with whose line it is and its source', () => {
    const lines = findNoteLines(
      [
        find({ id: 'a', verdict: 'right', checked_at: '2026-11-25T18:00:00Z', checked_by_name: 'Marcy' }),
        find({ id: 'b', kind: 'employer', value: 'Cedar Fork Plumbing', owner_kind: null, source_url: 'https://cedarfork.example/team', verdict: 'right', checked_at: '2026-11-25T18:00:00Z', checked_by_name: 'Marcy' }),
        find({ id: 'c', kind: 'email', value: 'office@cedarfork.example' }),
        find({ id: 'd', value: '(830) 555-0177', verdict: 'wrong', checked_at: '2026-11-25T18:00:00Z' }),
        find({ id: 'e', kind: 'place', value: 'Seguin', owner_kind: null, found_on: '2025-01-10', verdict: 'right', checked_at: '2025-02-01T18:00:00Z' }),
      ],
      TODAY,
    )
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatch(/^Found by a search and checked by Marcy on .*Nov 25, 2026: employer Cedar Fork Plumbing\. Source: https:\/\/cedarfork\.example\/team$/)
    expect(lines[1]).toContain('phone (210) 555-0142 (the company’s line, which reaches the employer first). Source: https://permits.example/p/1')
  })
  it('carries nothing when nothing is checked', () => {
    expect(findNoteLines([find(), find({ id: 'b', kind: 'email' })], TODAY)).toEqual([])
  })
})

describe('do not contact', () => {
  const mark: NoContactRow = { id: 'n1', source: 'tsbpe', license_class: 'journeyman', license_number: 'J-90001', name_key: 'sample|pat||78000', shown_as: 'Pat Sample, journeyman J-90001', note: ' Asked us by phone. ', noted_by: 'u1', noted_by_name: 'Marcy', noted_at: '2026-11-12T18:00:00Z' }
  it('finds the mark by the number', () => {
    expect(noContactFor({ source: 'tsbpe', license_number: 'j-90001', name_key: '' }, [mark])?.id).toBe('n1')
  })
  it('finds the mark on a new rank by name and ZIP', () => {
    expect(noContactFor({ source: 'tsbpe', license_number: 'M-90002', name_key: 'sample|pat||78000' }, [mark])?.id).toBe('n1')
  })
  it('finds none for anyone else, and none on an empty name key', () => {
    expect(noContactFor({ source: 'tsbpe', license_number: 'J-90009', name_key: 'other|lee||78001' }, [mark])).toBeNull()
    expect(noContactFor({ source: 'tsbpe', license_number: 'J-90009', name_key: '' }, [{ ...mark, name_key: '' }])).toBeNull()
  })
  it('says who marked it, when and why', () => {
    expect(plainSentence(noContactSentence(mark))).toMatch(/^Marked by Marcy on .*Nov 12, 2026: Asked us by phone\.$/)
  })
  it('says the finds are kept and not shown', () => {
    expect(plainSentence(noContactFindsSentence(3))).toBe('3 finds are kept and not shown, because this person is marked do not contact.')
    expect(plainSentence(noContactFindsSentence(1))).toMatch(/^1 find is kept/)
    expect(noContactFindsSentence(0)).toBe('Nothing is shown here while this person is marked do not contact.')
  })
  it('needs a note', () => {
    expect(noContactDraft('   ')).toEqual({ ok: false, why: 'Say why, in a few words: how they asked, or who said so.' })
    expect(noContactDraft(' Asked by phone. ')).toEqual({ ok: true, note: 'Asked by phone.' })
    expect(noContactDraft('x'.repeat(501)).ok).toBe(false)
  })
  it('asks with a press that names the act', () => {
    expect(noContactAsk('Pat Sample')).toMatchObject({ title: 'Mark Pat Sample do not contact?', confirmLabel: 'Mark do not contact' })
  })
})
