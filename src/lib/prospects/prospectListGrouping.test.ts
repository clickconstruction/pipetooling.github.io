import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  filterProspectsForList,
  groupProspectsForList,
  lastTouchLabel,
  LIST_SECTIONS_DEFAULT_OPEN,
  LIST_SECTION_LABELS,
  LIST_SECTION_NOTES,
  LIST_SECTION_ORDER,
  type ListGroupableProspect,
} from './prospectListGrouping'

const NOW = new Date('2026-08-28T12:00:00Z').getTime()

function daysAgo(n: number): string {
  return new Date(NOW - n * 86_400_000).toISOString()
}

function prospect(overrides: Partial<ListGroupableProspect> & { id: string }): ListGroupableProspect {
  return {
    company_name: null,
    contact_name: null,
    phone_number: null,
    email: null,
    prospect_fit_status: null,
    last_contact: null,
    created_at: daysAgo(200),
    ...overrides,
  }
}

describe('filterProspectsForList', () => {
  const rows = [
    prospect({ id: 'a', company_name: 'Drymoor Construction', contact_name: 'Sarah', phone_number: '979-555-0188', email: 'sarah@drymoor.com' }),
    prospect({ id: 'b', company_name: 'Capco', contact_name: null, phone_number: '(210) 555-0195', email: null }),
  ]

  it('returns everything for a blank query', () => {
    expect(filterProspectsForList(rows, '  ')).toHaveLength(2)
  })

  it('matches company, contact, phone, and email case-insensitively', () => {
    expect(filterProspectsForList(rows, 'DRYM').map((p) => p.id)).toEqual(['a'])
    expect(filterProspectsForList(rows, 'sarah@').map((p) => p.id)).toEqual(['a'])
    expect(filterProspectsForList(rows, '555-0195').map((p) => p.id)).toEqual(['b'])
    expect(filterProspectsForList(rows, 'nobody')).toHaveLength(0)
  })
})

describe('groupProspectsForList', () => {
  it('routes terminal statuses to their sections regardless of call history', () => {
    const rows = [
      prospect({ id: 'conv', prospect_fit_status: 'converted', last_contact: daysAgo(1) }),
      prospect({ id: 'cr', prospect_fit_status: 'cant_reach' }),
      prospect({ id: 'naf', prospect_fit_status: 'not_a_fit' }),
    ]
    const g = groupProspectsForList(rows, new Set(['conv']), NOW)
    expect(g.converted.map((p) => p.id)).toEqual(['conv'])
    expect(g.cant_reach.map((p) => p.id)).toEqual(['cr'])
    expect(g.not_a_fit.map((p) => p.id)).toEqual(['naf'])
    expect(g.never_called).toHaveLength(0)
  })

  it('keeps a noted-but-never-called prospect in never_called', () => {
    const rows = [prospect({ id: 'a', last_contact: daysAgo(2) })]
    const g = groupProspectsForList(rows, new Set(), NOW)
    expect(g.never_called.map((p) => p.id)).toEqual(['a'])
    expect(g.recent).toHaveLength(0)
  })

  it('a called prospect touched in the last 30 days is recent, whether it answered or not', () => {
    const rows = [prospect({ id: 'r', last_contact: daysAgo(29) }), prospect({ id: 'ra', last_contact: daysAgo(3) })]
    const g = groupProspectsForList(rows, new Set(['r', 'ra']), NOW, new Set(['ra']))
    expect(g.recent.map((p) => p.id).sort()).toEqual(['r', 'ra'])
  })

  it('past 30 days a called prospect sits by whether it ever answered (punch list #450)', () => {
    const rows = [
      prospect({ id: 'a1', last_contact: daysAgo(30) }),
      prospect({ id: 'a2', last_contact: daysAgo(200) }),
      prospect({ id: 'o1', last_contact: daysAgo(31) }),
      prospect({ id: 'o2', last_contact: daysAgo(400) }),
    ]
    const g = groupProspectsForList(rows, new Set(['a1', 'a2', 'o1', 'o2']), NOW, new Set(['a1', 'a2']))
    expect(g.answered_before.map((p) => p.id)).toEqual(['a1', 'a2'])
    expect(g.old_list.map((p) => p.id)).toEqual(['o1', 'o2'])
    expect(g.recent).toHaveLength(0)
  })

  it('a called prospect with no last_contact is not recent: answered before, or the old list', () => {
    const rows = [prospect({ id: 'x', last_contact: null }), prospect({ id: 'y', last_contact: null })]
    const g = groupProspectsForList(rows, new Set(['x', 'y']), NOW, new Set(['y']))
    expect(g.old_list.map((p) => p.id)).toEqual(['x'])
    expect(g.answered_before.map((p) => p.id)).toEqual(['y'])
  })

  it('with no answered set handed in, nobody reads as answered', () => {
    const g = groupProspectsForList([prospect({ id: 'x', last_contact: daysAgo(60) })], new Set(['x']), NOW)
    expect(g.old_list.map((p) => p.id)).toEqual(['x'])
  })

  it('opens Answered before with the two live sections, and leaves the old list closed', () => {
    expect(LIST_SECTION_ORDER.slice(0, 4)).toEqual(['answered_before', 'never_called', 'recent', 'old_list'])
    expect([...LIST_SECTIONS_DEFAULT_OPEN].sort()).toEqual(['answered_before', 'never_called', 'recent'])
  })

  it('sorts never_called oldest entry first and the rest newest touch first', () => {
    const rows = [
      prospect({ id: 'new', created_at: daysAgo(10) }),
      prospect({ id: 'old', created_at: daysAgo(300) }),
      prospect({ id: 'r1', last_contact: daysAgo(5) }),
      prospect({ id: 'r2', last_contact: daysAgo(1) }),
    ]
    const g = groupProspectsForList(rows, new Set(['r1', 'r2']), NOW)
    expect(g.never_called.map((p) => p.id)).toEqual(['old', 'new'])
    expect(g.recent.map((p) => p.id)).toEqual(['r2', 'r1'])
  })

  it('covers every section key in the render order constant', () => {
    const g = groupProspectsForList([], new Set(), NOW)
    for (const key of LIST_SECTION_ORDER) expect(g[key]).toEqual([])
    expect(LIST_SECTION_ORDER).toHaveLength(Object.keys(g).length)
  })

  it('default-open set only names real sections', () => {
    for (const key of LIST_SECTIONS_DEFAULT_OPEN) expect(LIST_SECTION_ORDER).toContain(key)
  })
})

describe('lastTouchLabel', () => {
  it('uses the call outcome when the prospect has been called', () => {
    expect(lastTouchLabel(prospect({ id: 'a' }), { interaction_type: 'answered', created_at: daysAgo(3) }, NOW)).toBe('answered 3d ago')
    expect(lastTouchLabel(prospect({ id: 'a' }), { interaction_type: 'didnt_answer', created_at: daysAgo(0) }, NOW)).toBe("didn't answer today")
    expect(lastTouchLabel(prospect({ id: 'a' }), { interaction_type: 'didnt_answer', created_at: daysAgo(1) }, NOW)).toBe("didn't answer 1d ago")
  })

  it("shows the bucket's clock beside the call when a later touch moved the prospect (J34-F3)", () => {
    // Called 187d ago, but a site-visit note 12d ago put it in "last 30 days": the card says both.
    expect(
      lastTouchLabel(prospect({ id: 'a', last_contact: daysAgo(12) }), { interaction_type: 'didnt_answer', created_at: daysAgo(187) }, NOW),
    ).toBe("didn't answer 187d ago · noted 12d ago")
    expect(
      lastTouchLabel(prospect({ id: 'a', last_contact: daysAgo(0) }), { interaction_type: 'answered', created_at: daysAgo(3) }, NOW),
    ).toBe('answered 3d ago · noted today')
  })

  it('stays a single clock when the call IS the last touch (same day or newer)', () => {
    expect(
      lastTouchLabel(prospect({ id: 'a', last_contact: daysAgo(3) }), { interaction_type: 'answered', created_at: daysAgo(3) }, NOW),
    ).toBe('answered 3d ago')
    // last_contact older than the call (stale column) — never a confusing "noted" suffix.
    expect(
      lastTouchLabel(prospect({ id: 'a', last_contact: daysAgo(40) }), { interaction_type: 'didnt_answer', created_at: daysAgo(2) }, NOW),
    ).toBe("didn't answer 2d ago")
  })

  it('falls back to noted, then added', () => {
    expect(lastTouchLabel(prospect({ id: 'a', last_contact: daysAgo(12) }), undefined, NOW)).toBe('noted 12d ago')
    expect(lastTouchLabel(prospect({ id: 'a', created_at: daysAgo(182) }), undefined, NOW)).toBe('added 182d ago')
  })
})

describe('the words of a group heading (finding 1102)', () => {
  it('draws a dash as the character, never as a written escape', () => {
    expect(LIST_SECTION_NOTES.never_called).toBe('\u2014 oldest first, matches the calling queue')
    for (const words of [...Object.values(LIST_SECTION_LABELS), ...Object.values(LIST_SECTION_NOTES)]) {
      expect(words).not.toContain('\\')
      expect(words).not.toMatch(/u[0-9a-fA-F]{4}/)
    }
  })

  it('names a note only for a group the list has', () => {
    for (const key of Object.keys(LIST_SECTION_NOTES)) expect(LIST_SECTION_ORDER).toContain(key)
  })

  it('leaves no escape written as text between two tags of the list', () => {
    const source = readFileSync('src/components/prospects/ProspectsListTab.tsx', 'utf8')
    const written = source.split('\n').filter((line) => />[^<>{}'"`]*\\u[0-9a-fA-F]{4}[^<>{}'"`]*</.test(line))
    expect(written).toEqual([])
    expect(source).toContain('{LIST_SECTION_NOTES[sectionKey]}')
  })
})
