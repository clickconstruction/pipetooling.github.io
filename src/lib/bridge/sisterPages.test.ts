import { describe, expect, it } from 'vitest'
import type { UserRole } from '../../types/userRole'
import { isOwnerOrDev } from '../doorRoles'
import { canOpenScoreboard } from '../scoreboard/scoreboardAccess'
import { canOpenPunchList } from '../todos/punchListAccess'
import { SISTER_PAGES, isSisterPath, sisterPageAt, sisterPhoneLabel, sisterTabsFor } from './sisterPages'

const EVERY_ROLE: readonly UserRole[] = ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'superintendent', 'primary', 'helpers', 'subcontractor']

describe('the sister pages', () => {
  it('lists The Bridge, The Scoreboard second, then The Punch list, each at its own address', () => {
    expect(SISTER_PAGES.map((p) => [p.key, p.label, p.path])).toEqual([
      ['bridge', 'The Bridge', '/bridge'],
      ['scoreboard', 'The Scoreboard', '/scoreboard'],
      ['punch-list', 'The Punch list', '/punch-list'],
    ])
  })

  it('gives every page its own key, label and address', () => {
    for (const field of ['key', 'label', 'path'] as const) {
      expect(new Set(SISTER_PAGES.map((p) => p[field])).size).toBe(SISTER_PAGES.length)
    }
  })

  it("reads each page's own door, so the row and the page cannot disagree", () => {
    const bridge = SISTER_PAGES.find((p) => p.key === 'bridge')!
    const punch = SISTER_PAGES.find((p) => p.key === 'punch-list')!
    const score = SISTER_PAGES.find((p) => p.key === 'scoreboard')!
    for (const role of [...EVERY_ROLE, null, undefined]) {
      expect(bridge.canOpen(role)).toBe(isOwnerOrDev(role))
      expect(score.canOpen(role)).toBe(canOpenScoreboard(role))
      expect(punch.canOpen(role)).toBe(canOpenPunchList(role))
    }
  })
})

describe('sisterPhoneLabel', () => {
  it('drops the leading The', () => {
    expect(SISTER_PAGES.map((p) => sisterPhoneLabel(p.label))).toEqual(['Bridge', 'Scoreboard', 'Punch list'])
  })

  it('leaves a label with no The as it is, and a The inside a name alone', () => {
    expect(sisterPhoneLabel('Punch list')).toBe('Punch list')
    expect(sisterPhoneLabel('Over The Top')).toBe('Over The Top')
    expect(sisterPhoneLabel('Theory')).toBe('Theory')
  })
})

describe('sisterPageAt', () => {
  it('names the page an address is on, by its own path or anything under it', () => {
    expect(sisterPageAt('/bridge')?.key).toBe('bridge')
    expect(sisterPageAt('/bridge/')?.key).toBe('bridge')
    expect(sisterPageAt('/punch-list')?.key).toBe('punch-list')
    expect(sisterPageAt('/scoreboard')?.key).toBe('scoreboard')
    expect(sisterPageAt('/Punch-List')?.key).toBe('punch-list')
  })

  it('is null off the row, and for an address that only starts like a sister', () => {
    for (const path of ['/', '/dashboard', '/bridges', '/punch-lists', '/scoreboards', '/bids/scoreboard', '/jobs/bridge', '']) expect(sisterPageAt(path)).toBeNull()
  })

  it("lights the bar's mark on every sister page and nowhere else", () => {
    for (const p of SISTER_PAGES) expect(isSisterPath(p.path)).toBe(true)
    for (const path of ['/dashboard', '/bids', '/settings']) expect(isSisterPath(path)).toBe(false)
  })
})

describe('sisterTabsFor', () => {
  it('draws every tab for the owner and a dev, with the open one lit', () => {
    for (const role of ['dev', 'master_technician'] as const) {
      expect(sisterTabsFor({ role, pathname: '/bridge', phone: false })).toEqual([
        { key: 'bridge', label: 'The Bridge', name: 'The Bridge', path: '/bridge', lit: true, pill: null },
        { key: 'scoreboard', label: 'The Scoreboard', name: 'The Scoreboard', path: '/scoreboard', lit: false, pill: null },
        { key: 'punch-list', label: 'The Punch list', name: 'The Punch list', path: '/punch-list', lit: false, pill: null },
      ])
      // Our place rides The Scoreboard's tab alone, on every sister page (punch list #466, step 4).
      const pill = { text: 'Nov #14', description: 'our place in November 2026 was #14' }
      for (const pathname of ['/bridge', '/scoreboard', '/punch-list']) {
        expect(sisterTabsFor({ role, pathname, phone: false, scoreboardPill: pill }).map((t) => t.pill)).toEqual([null, pill, null])
      }
      expect(sisterTabsFor({ role, pathname: '/bridge', phone: true, scoreboardPill: null }).map((t) => t.pill)).toEqual([null, null, null])
      expect(sisterTabsFor({ role, pathname: '/punch-list', phone: false }).map((t) => t.lit)).toEqual([false, false, true])
      expect(sisterTabsFor({ role, pathname: '/scoreboard', phone: false }).map((t) => t.lit)).toEqual([false, true, false])
    }
  })

  it('on a phone draws the shorter words and keeps the whole name for a screen reader', () => {
    const tabs = sisterTabsFor({ role: 'dev', pathname: '/punch-list', phone: true })
    expect(tabs.map((t) => t.label)).toEqual(['Bridge', 'Scoreboard', 'Punch list'])
    expect(tabs.map((t) => t.name)).toEqual(['The Bridge', 'The Scoreboard', 'The Punch list'])
    // The name a screen reader hears holds the words a person sees.
    for (const t of tabs) expect(t.name).toContain(t.label)
  })

  it('draws no tab for a login that opens none of the pages', () => {
    for (const role of EVERY_ROLE.filter((r) => r !== 'dev' && r !== 'master_technician')) {
      expect(sisterTabsFor({ role, pathname: '/bridge', phone: false })).toEqual([])
    }
    expect(sisterTabsFor({ role: null, pathname: '/bridge', phone: false })).toEqual([])
  })

  it('lights no tab off the row', () => {
    expect(sisterTabsFor({ role: 'dev', pathname: '/dashboard', phone: false }).some((t) => t.lit)).toBe(false)
  })
})
