import { describe, expect, it } from 'vitest'
import {
  PEOPLE_TABS,
  PEOPLE_TAB_GROUPS,
  PEOPLE_TAB_LABELS,
  fallbackViewFor,
  peopleRoleWait,
  groupOfTab,
  isPeopleTab,
  landingViewForGroup,
  parseGroupMemory,
  rememberTab,
  visibleTabGroups,
  type PeopleTab,
} from './peopleTabGroups'

const ALL_VISIBLE = Object.fromEntries(PEOPLE_TABS.map((t) => [t, true])) as Record<PeopleTab, boolean>

describe('peopleTabGroups', () => {
  it('every tab lives in exactly one group, and the groups cover every tab', () => {
    const seen = new Map<string, number>()
    for (const g of PEOPLE_TAB_GROUPS) for (const v of g.views) seen.set(v, (seen.get(v) ?? 0) + 1)
    expect([...seen.keys()].sort()).toEqual([...PEOPLE_TABS].sort())
    expect([...seen.values()].every((n) => n === 1)).toBe(true)
    expect(Object.keys(PEOPLE_TAB_LABELS).sort()).toEqual([...PEOPLE_TABS].sort())
    expect(PEOPLE_TABS.length).toBe(23)
  })

  it('places the owner-picked views: Person under People, Feedback alone at the top level', () => {
    expect(groupOfTab('person')).toBe('people')
    expect(groupOfTab('spending')).toBe('people')
    expect(groupOfTab('utilization')).toBe('people')
    expect(groupOfTab('feedback')).toBe('feedback')
    expect(groupOfTab('scoreboard')).toBe('review')
    expect(groupOfTab('activity')).toBe('review')
    expect(groupOfTab('day_book')).toBe('review')
    expect(groupOfTab('hr')).toBe('paperwork')
    expect(groupOfTab('overhead')).toBe('pay')
    expect(groupOfTab('housing')).toBe('fleet')
    expect(PEOPLE_TAB_GROUPS.map((g) => g.label)).toEqual(['People', 'Pay', 'Paperwork', 'Fleet & Housing', 'Review', 'Feedback'])
  })

  it('a dev sees six groups with all twenty-three views', () => {
    const groups = visibleTabGroups(ALL_VISIBLE)
    expect(groups.map((g) => g.id)).toEqual(['people', 'pay', 'paperwork', 'fleet', 'review', 'feedback'])
    expect(groups.flatMap((g) => g.views).length).toBe(23)
  })

  it('the office sees four groups: a group with no visible view is dropped', () => {
    // An office login with no Review or Feedback view.
    const office = { ...ALL_VISIBLE, hr: false, review: false, scoreboard: false, scores: false, day_book: false, feedback: false, activity: false }
    const groups = visibleTabGroups(office)
    expect(groups.map((g) => g.id)).toEqual(['people', 'pay', 'paperwork', 'fleet'])
    expect(groups.find((g) => g.id === 'paperwork')?.views).toEqual(['contracts', 'licenses', 'writeups'])
  })

  it('a controller finds the Day book under Review, and Review still opens on its first view', () => {
    const controller = { ...ALL_VISIBLE, hr: false, review: false, feedback: false, activity: false }
    const review = visibleTabGroups(controller).find((g) => g.id === 'review')
    expect(review?.views).toEqual(['scoreboard', 'scores', 'day_book'])
    expect(landingViewForGroup(review!, {})).toBe('scoreboard')
  })

  it('a master who is not pay-approved sees People and Paperwork only, with the views they had', () => {
    const master: Partial<Record<PeopleTab, boolean>> = { users: true, subs: true, person: true, contracts: true, writeups: true }
    const groups = visibleTabGroups(master)
    expect(groups.map((g) => g.id)).toEqual(['people', 'paperwork'])
    expect(groups[1]?.views).toEqual(['contracts', 'writeups'])
  })

  it('an assistant gets a one-view Pay group (Hours) and a one-view Fleet group (Vehicles)', () => {
    const assistant: Partial<Record<PeopleTab, boolean>> = {
      users: true, subs: true, person: true, hours: true, vehicles: true, licenses: true, contracts: true, writeups: true,
    }
    const groups = visibleTabGroups(assistant)
    expect(groups.find((g) => g.id === 'pay')?.views).toEqual(['hours'])
    expect(groups.find((g) => g.id === 'fleet')?.views).toEqual(['vehicles'])
  })

  it('a cold link to a view the user may not open lands on its group’s first open view, else on Users (punch list #315)', () => {
    // The assistant, sent a link to HR: Paperwork's first section.
    expect(fallbackViewFor('hr', { contracts: true, licenses: true, writeups: true })).toBe('contracts')
    // A person with Licenses alone lands there, never on a section they cannot open.
    expect(fallbackViewFor('hr', { licenses: true })).toBe('licenses')
    // Nothing open in the group: Users. A view never falls back to itself.
    expect(fallbackViewFor('hr', {})).toBe('users')
    expect(fallbackViewFor('hr', { hr: true })).toBe('users')
    // A view of another group is never the answer.
    expect(fallbackViewFor('hr', { hours: true, vehicles: true })).toBe('users')
  })

  it('says what stands under the tabs while the role is unread, and when its read failed (finding 582)', () => {
    // A section that waits on the role, the role not read yet: the Loading line.
    expect(peopleRoleWait({ roleRead: false, failed: false, tabVisible: false })).toBe('reading')
    // A section everyone may open draws itself with no wait.
    expect(peopleRoleWait({ roleRead: false, failed: false, tabVisible: true })).toBeNull()
    // The role read: nothing, whether or not the section is theirs. The gate sends them on.
    expect(peopleRoleWait({ roleRead: true, failed: false, tabVisible: false })).toBeNull()
    expect(peopleRoleWait({ roleRead: true, failed: false, tabVisible: true })).toBeNull()
    // A failed read is said on every section: the row of tabs is short of what they may open.
    expect(peopleRoleWait({ roleRead: false, failed: true, tabVisible: false })).toBe('failed')
    expect(peopleRoleWait({ roleRead: false, failed: true, tabVisible: true })).toBe('failed')
  })

  it('landing on a group uses the remembered view when still visible, else the first visible view', () => {
    const groups = visibleTabGroups(ALL_VISIBLE)
    const people = groups.find((g) => g.id === 'people')!
    const pay = groups.find((g) => g.id === 'pay')!
    expect(landingViewForGroup(people, {})).toBe('users')
    expect(landingViewForGroup(pay, { pay: 'offsets' })).toBe('offsets')
    // Remembered Overhead, but this user lost the Overhead view → first visible.
    const payNoOverhead = visibleTabGroups({ ...ALL_VISIBLE, overhead: false }).find((g) => g.id === 'pay')
    expect(payNoOverhead).toBeDefined()
    expect(landingViewForGroup(payNoOverhead!, { pay: 'overhead' })).toBe('hours')
  })

  it('memory parsing drops junk, unknown views, and views filed under the wrong group', () => {
    expect(parseGroupMemory(null)).toEqual({})
    expect(parseGroupMemory('not json')).toEqual({})
    expect(parseGroupMemory('[1,2]')).toEqual({})
    expect(parseGroupMemory(JSON.stringify({ pay: 'pay_stubs', people: 'hours', paperwork: 'bogus', nope: 'users' }))).toEqual({
      pay: 'pay_stubs',
    })
  })

  it('rememberTab files the tab under its group and returns the same object when nothing changed', () => {
    const m0 = {}
    const m1 = rememberTab(m0, 'writeups')
    expect(m1).toEqual({ paperwork: 'writeups' })
    expect(rememberTab(m1, 'writeups')).toBe(m1)
    expect(rememberTab(m1, 'scoreboard')).toEqual({ paperwork: 'writeups', review: 'scoreboard' })
  })

  it('isPeopleTab accepts the eighteen keys and nothing else', () => {
    for (const t of PEOPLE_TABS) expect(isPeopleTab(t)).toBe(true)
    expect(isPeopleTab('teams')).toBe(false)
    expect(isPeopleTab('team_costs')).toBe(false)
    expect(isPeopleTab(null)).toBe(false)
    expect(isPeopleTab('toString')).toBe(false)
  })
})
