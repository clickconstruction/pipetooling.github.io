import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { UserRole } from '../../types/userRole'
import { isPathAllowedForRole } from '../layoutRouteAccess'
import { plainWordsFailures } from '../plainWords'
import { allDoors, doorPath, plainViewer, thereOpenFor, type Door } from '../search/doors'
import { ROLES } from '../userRoles'
import {
  MY_NUMBERS_EMPTY,
  MY_NUMBERS,
  MY_NUMBERS_LIMIT,
  MY_NUMBERS_WORDS,
  canHaveMyNumbers,
  hasChosenMyNumbers,
  myNumberByKey,
  myNumberMove,
  myNumberPickKey,
  myNumbersFor,
  myNumbersShown,
  opensBidBoardHealth,
  picksAfterAdd,
  picksAfterTakeOff,
  suggestedForRole,
  suggestedMyNumbers,
  type MyNumberPickRow,
  type MyNumbersViewer,
  myNumbersSheet,
  picksWithWrite,
} from './myNumbers'

const viewers: MyNumbersViewer[] = ROLES.flatMap((role) => [
  { role, payApproved: false },
  { role, payApproved: true },
])

const keysOf = (list: ReadonlyArray<{ key: string }>) => list.map((n) => n.key)
const on = (...keys: string[]): MyNumberPickRow[] => keys.map((k) => ({ button_key: `my_number:${k}`, visible: true }))

describe('the list', () => {
  it('names every reading once, with its words', () => {
    expect(new Set(keysOf(MY_NUMBERS)).size).toBe(MY_NUMBERS.length)
    expect(new Set(MY_NUMBERS.map((n) => n.name)).size).toBe(MY_NUMBERS.length)
    for (const n of MY_NUMBERS) {
      expect(n.name.trim(), n.key).not.toBe('')
      expect(n.what.trim().endsWith('.'), n.key).toBe(true)
      expect(n.pageName.trim(), n.key).not.toBe('')
      if (n.kind === 'span') {
        expect(n.before.trim(), n.key).not.toBe('')
        expect(['up', 'down'], n.key).toContain(n.good)
      } else {
        // A pile has no earlier value kept: it carries no span to set against and no good way.
        expect('before' in n || 'good' in n, n.key).toBe(false)
      }
      expect(myNumberByKey(n.key)).toBe(n)
    }
    expect(myNumberByKey('a-reading-the-list-dropped')).toBeNull()
  })

  it('writes each line a first-timer reads in plain words', () => {
    for (const n of MY_NUMBERS) {
      expect(plainWordsFailures(n.what), n.key).toEqual([])
      expect(plainWordsFailures(n.name), n.key).toEqual([])
      if (n.kind === 'span') expect(plainWordsFailures(n.before), n.key).toEqual([])
    }
  })

  it('every number names a page the app routes', () => {
    const app = readFileSync(resolve(__dirname, '../../App.tsx'), 'utf8')
    for (const n of MY_NUMBERS) {
      expect(n.page.startsWith('/'), n.key).toBe(true)
      const path = doorPath(n.page).slice(1)
      expect(app.includes(`<Route path="${path}"`), `${n.key}: no route for /${path}`).toBe(true)
    }
  })

  it('every number names a door, and the door opens for somebody', () => {
    for (const n of MY_NUMBERS) {
      expect(typeof n.door, n.key).toBe('function')
      expect(viewers.some((v) => n.door(v)), `${n.key} opens for nobody`).toBe(true)
    }
  })

  it('a door never opens wider than the route guard, or than the search index’s door on the same link', () => {
    const byTo = new Map<string, Door[]>()
    for (const d of allDoors()) {
      if (d.kind === 'guide' || d.kind === 'todo') continue
      byTo.set(d.to, [...(byTo.get(d.to) ?? []), d])
    }
    for (const n of MY_NUMBERS) {
      for (const v of viewers) {
        if (!n.door(v)) continue
        const role = v.role as UserRole
        expect(isPathAllowedForRole(role, doorPath(n.page), false), `${n.key} for ${role}: the route guard bounces it`).toBe(true)
        expect(thereOpenFor(n.page, plainViewer(role), byTo), `${n.key} for ${role}: the index holds this link shut`).toBe(true)
      }
    }
  })

  it('suggests a reading only to a role whose seat can open it', () => {
    for (const n of MY_NUMBERS) {
      for (const role of n.suggestedFor) {
        expect(n.door({ role, payApproved: true }), `${n.key} is suggested for ${role}, who cannot open it`).toBe(true)
      }
    }
  })

  it('reads People’s Hours as usePeopleAccess opens it', () => {
    // The hook is the page's rule. This holds the kernel's copy to it: three roles by role, the owner by the list.
    const source = readFileSync(resolve(__dirname, '../../hooks/usePeopleAccess.ts'), 'utf8')
    const hook = source.slice(source.indexOf('function applyRole('))
    expect(hook.length).toBeGreaterThan(0)
    for (const role of ['dev', 'controller', 'assistant'] as const) {
      const branch = hook.slice(hook.indexOf(`if (role === '${role}') {`))
      expect(branch.slice(0, branch.indexOf('return')).includes('setCanAccessHours(true)'), role).toBe(true)
    }
    const owner = hook.slice(hook.indexOf(`if (role === 'master_technician') {`))
    expect(owner.slice(0, owner.indexOf('setCanAccessHours(true)')).includes('approvedIds.has(authUserId)')).toBe(true)
  })

  it('opens the Pipeline’s sections by the keys the Pipeline reads', () => {
    const prefs = readFileSync(resolve(__dirname, '../jobs/stagesSectionPrefs.ts'), 'utf8')
    for (const n of MY_NUMBERS) {
      const section = /[?&]stagesSection=([A-Za-z]+)/.exec(n.page)?.[1]
      if (section) expect(prefs.includes(`case '${section}':`), `${n.key}: the Pipeline has no section ${section}`).toBe(true)
    }
    expect(myNumberByKey('ready-to-bill')?.page).toContain('stagesSection=readyToBill')
  })

  it('reads the Bid Board’s Health section as Bids.tsx gates it, for Bids sent', () => {
    const bids = readFileSync(resolve(__dirname, '../../pages/Bids.tsx'), 'utf8')
    expect(bids.includes(`showEstimatingHealth={myRole !== 'primary' && myRole !== 'superintendent'}`)).toBe(true)
    expect(opensBidBoardHealth({ role: 'estimator' })).toBe(true)
    expect(opensBidBoardHealth({ role: 'superintendent' })).toBe(false)
    expect(opensBidBoardHealth({ role: 'primary' })).toBe(false)
    // The person's word, 2026-12-10: Bids sent, never Bids won, which by send week always reads down.
    expect(MY_NUMBERS.filter((n) => /^Bids /.test(n.name)).map((n) => n.name)).toEqual(['Bids sent'])
    expect(myNumberByKey('bids-sent')).toMatchObject({ kind: 'span', good: 'up', door: opensBidBoardHealth, page: '/bids?tab=bid-board' })
    // The page reads its tab from that link: the tile lands on the Bid Board, where the card Last 4 weeks is.
    expect(bids.includes(`'bid-board'`)).toBe(true)
  })
})

describe('who gets tiles', () => {
  it('a helper and a sub get none, whatever a door says', () => {
    expect(canHaveMyNumbers('helpers')).toBe(false)
    expect(canHaveMyNumbers('subcontractor')).toBe(false)
    expect(canHaveMyNumbers(null)).toBe(false)
    expect(canHaveMyNumbers(undefined)).toBe(false)
    for (const role of ['helpers', 'subcontractor'] as const) {
      expect(myNumbersFor({ role, payApproved: true })).toEqual([])
      expect(suggestedMyNumbers({ role })).toEqual([])
      expect(myNumbersShown({ role }, on('ready-to-bill'))).toEqual([])
    }
  })

  it('lists for a seat only what the seat opens', () => {
    expect(keysOf(myNumbersFor({ role: 'estimator' }))).toEqual(['answered-within-hour', 'bids-sent', 'milestones-made', 'done-as-planned'])
    expect(keysOf(myNumbersFor({ role: 'assistant' }))).toEqual(['ready-to-bill', 'jobs-working', 'answered-within-hour', 'bids-sent', 'crew-in-use', 'milestones-made', 'done-as-planned'])
    expect(keysOf(myNumbersFor({ role: 'master_technician' }))).toEqual(['ready-to-bill', 'jobs-working', 'answered-within-hour', 'bids-sent', 'field-contribution', 'milestones-made', 'done-as-planned'])
    expect(keysOf(myNumbersFor({ role: 'master_technician', payApproved: true }))).toEqual(keysOf(MY_NUMBERS))
    // No money number for an estimator, and nothing at all for a superintendent or a primary today:
    // a superintendent's schedule tiles wait on Building's door, card #495.
    expect(myNumbersFor({ role: 'superintendent' })).toEqual([])
    expect(myNumbersFor({ role: 'primary' })).toEqual([])
  })

  it('starts each seat on the three the person took for it, 2026-12-10', () => {
    const ownerThree = ['ready-to-bill', 'crew-in-use', 'field-contribution']
    expect(keysOf(suggestedMyNumbers({ role: 'master_technician', payApproved: true }))).toEqual(ownerThree)
    expect(keysOf(suggestedMyNumbers({ role: 'dev' }))).toEqual(ownerThree)
    const officeThree = ['ready-to-bill', 'jobs-working', 'answered-within-hour']
    expect(keysOf(suggestedMyNumbers({ role: 'assistant' }))).toEqual(officeThree)
    expect(keysOf(suggestedMyNumbers({ role: 'controller' }))).toEqual(officeThree)
  })

  it('fills to three from what the seat opens when its own list is short', () => {
    // An owner off the pay approval list cannot open Utilization, so Jobs working stands in for Crew in use.
    expect(keysOf(suggestedMyNumbers({ role: 'master_technician' }))).toEqual(['ready-to-bill', 'jobs-working', 'field-contribution'])
    for (const v of viewers) expect(suggestedMyNumbers(v).length).toBeLessThanOrEqual(3)
  })

  it('starts an estimator on Bids sent, Answered within the hour and Milestones made', () => {
    // The person's word, 2026-12-10. In the list's order, and no money number among them.
    const estimatorThree = ['answered-within-hour', 'bids-sent', 'milestones-made']
    expect(keysOf(suggestedMyNumbers({ role: 'estimator' }))).toEqual(estimatorThree)
    expect(keysOf(suggestedForRole({ role: 'estimator' }))).toEqual(estimatorThree)
  })
})

describe('a person’s picks', () => {
  const owner: MyNumbersViewer = { role: 'master_technician', payApproved: true }

  it('draws the suggested three until the person has chosen', () => {
    expect(hasChosenMyNumbers([])).toBe(false)
    // The table's other rows, the quick buttons, are not picks.
    expect(hasChosenMyNumbers([{ button_key: 'job', visible: true }, { button_key: 'quick_estimate', visible: false }])).toBe(false)
    expect(keysOf(myNumbersShown(owner, [{ button_key: 'job', visible: true }]))).toEqual(keysOf(suggestedMyNumbers(owner)))
  })

  it('draws what is on, in the list’s order', () => {
    expect(keysOf(myNumbersShown(owner, on('field-contribution', 'answered-within-hour')))).toEqual(['answered-within-hour', 'field-contribution'])
  })

  it('a person who took every tile off has none, and is not handed the suggestions again', () => {
    const rows = [{ button_key: myNumberPickKey('jobs-working'), visible: false }]
    expect(hasChosenMyNumbers(rows)).toBe(true)
    expect(myNumbersShown(owner, rows)).toEqual([])
  })

  it('leaves out a pick the seat no longer opens, and a key the list dropped', () => {
    expect(keysOf(myNumbersShown({ role: 'estimator' }, on('field-contribution', 'milestones-made', 'a-reading-the-list-dropped')))).toEqual(['milestones-made'])
  })

  it('the first add keeps the tiles the person started with', () => {
    const change = picksAfterAdd(owner, [], 'jobs-working')
    expect(change).toEqual({ ok: true, write: on('ready-to-bill', 'crew-in-use', 'field-contribution', 'jobs-working') })
    if (change.ok) expect(keysOf(myNumbersShown(owner, change.write))).toEqual(['ready-to-bill', 'jobs-working', 'crew-in-use', 'field-contribution'])
  })

  it('refuses a number the seat does not open, and one already on, each with its reason', () => {
    expect(picksAfterAdd({ role: 'estimator' }, [], 'field-contribution')).toEqual({ ok: false, reason: MY_NUMBERS_WORDS.notYours })
    expect(picksAfterAdd(owner, on('jobs-working'), 'jobs-working')).toEqual({ ok: false, reason: MY_NUMBERS_WORDS.alreadyOn })
    // One of the suggested three is on, though the person never chose it.
    expect(picksAfterAdd(owner, [], 'ready-to-bill')).toEqual({ ok: false, reason: MY_NUMBERS_WORDS.alreadyOn })
  })

  it('refuses a seventh with a reason that names the limit', () => {
    expect(MY_NUMBERS_LIMIT).toBe(6)
    expect(MY_NUMBERS.length).toBeGreaterThan(MY_NUMBERS_LIMIT)
    const six = on(...keysOf(MY_NUMBERS).slice(0, 6))
    expect(myNumbersShown(owner, six)).toHaveLength(6)
    expect(picksAfterAdd(owner, six, 'done-as-planned')).toEqual({ ok: false, reason: MY_NUMBERS_WORDS.full })
    expect(MY_NUMBERS_WORDS.full).toContain('6')
    expect(MY_NUMBERS_WORDS.count(4)).toBe('4 of 6')
    for (const v of viewers) expect(myNumbersShown(v, on(...keysOf(MY_NUMBERS))).length).toBeLessThanOrEqual(MY_NUMBERS_LIMIT)
  })

  it('takes one off and keeps the rest on', () => {
    const change = picksAfterTakeOff(owner, [], 'crew-in-use')
    expect(change.ok && keysOf(myNumbersShown(owner, change.write))).toEqual(['ready-to-bill', 'field-contribution'])
    expect(change.ok && change.write.find((r) => r.button_key === 'my_number:crew-in-use')).toEqual({ button_key: 'my_number:crew-in-use', visible: false })
  })
})

describe('the Change sheet', () => {
  const owner: MyNumbersViewer = { role: 'master_technician', payApproved: true }
  const keys = (rows: Array<{ number: { key: string } }>) => rows.map((r) => r.number.key)

  it('lists the role’s own short list first, then everything else the seat opens', () => {
    const sheet = myNumbersSheet({ role: 'estimator' }, [])
    expect(keys(sheet.suggested)).toEqual(['answered-within-hour', 'bids-sent', 'milestones-made'])
    expect(keys(sheet.rest)).toEqual(['done-as-planned'])
    // No money number is listed for an estimator, on either list.
    expect([...keys(sheet.suggested), ...keys(sheet.rest)]).not.toContain('ready-to-bill')
    expect([...keys(sheet.suggested), ...keys(sheet.rest)]).not.toContain('field-contribution')
  })

  it('marks what is on: the suggested three for a person who has never chosen', () => {
    const sheet = myNumbersSheet(owner, [])
    expect(sheet.on).toBe(3)
    expect(sheet.suggested.map((r) => r.on)).toEqual([true, true, true])
    expect(sheet.rest.every((r) => !r.on && r.held == null)).toBe(true)
    expect(MY_NUMBERS_WORDS.count(sheet.on)).toBe('3 of 6')
  })

  it('with six on, a row that is off says why Add will not take it', () => {
    const six = on(...keysOf(MY_NUMBERS).slice(0, 6))
    const sheet = myNumbersSheet(owner, six)
    expect(sheet.on).toBe(6)
    const off = [...sheet.suggested, ...sheet.rest].filter((r) => !r.on)
    expect(off.length).toBeGreaterThan(0)
    for (const r of off) expect(r.held).toBe(MY_NUMBERS_WORDS.full)
    for (const r of [...sheet.suggested, ...sheet.rest].filter((x) => x.on)) expect(r.held).toBeNull()
  })

  it('a person who took every number off sees them all off, and may add', () => {
    const sheet = myNumbersSheet(owner, [{ button_key: myNumberPickKey('jobs-working'), visible: false }])
    expect(sheet.on).toBe(0)
    expect([...sheet.suggested, ...sheet.rest].every((r) => !r.on && r.held == null)).toBe(true)
  })

  it('lays a saved change over the rows a person held', () => {
    const held = [{ button_key: 'job', visible: true }, ...on('ready-to-bill', 'jobs-working')]
    const off = picksAfterTakeOff(owner, held, 'jobs-working')
    expect(off.ok).toBe(true)
    if (!off.ok) return
    const after = picksWithWrite(held, off.write)
    expect(after).toContainEqual({ button_key: 'job', visible: true })
    expect(keysOf(myNumbersShown(owner, after))).toEqual(['ready-to-bill'])
    const add = picksAfterAdd(owner, after, 'bids-sent')
    expect(add.ok && keysOf(myNumbersShown(owner, picksWithWrite(after, add.write)))).toEqual(['ready-to-bill', 'bids-sent'])
  })

  it('the window’s first line names the list the card sits under on that page', () => {
    expect(MY_NUMBERS_WORDS.hint()).toBe('Keep up to 6 numbers under Needs you. Each one opens the page it comes from.')
    expect(MY_NUMBERS_WORDS.hint('Waiting on you')).toBe('Keep up to 6 numbers under Waiting on you. Each one opens the page it comes from.')
  })

  it('says its words plainly', () => {
    for (const words of [MY_NUMBERS_WORDS.hint(), MY_NUMBERS_WORDS.hint('Waiting on you'), MY_NUMBERS_WORDS.suggested, MY_NUMBERS_WORDS.rest, MY_NUMBERS_EMPTY.main, `${MY_NUMBERS_EMPTY.next} ${MY_NUMBERS_EMPTY.tail}`, MY_NUMBERS_WORDS.saveFailed]) {
      expect(plainWordsFailures(words), words).toEqual([])
    }
  })
})

describe('which way it moved', () => {
  it('says the way, and whether it is the good way', () => {
    expect(myNumberMove(82, 71, 'up')).toEqual({ way: 'up', tone: 'good' })
    expect(myNumberMove(60, 71, 'up')).toEqual({ way: 'down', tone: 'bad' })
    expect(myNumberMove(22, 48, 'down')).toEqual({ way: 'down', tone: 'good' })
    expect(myNumberMove(48, 22, 'down')).toEqual({ way: 'up', tone: 'bad' })
  })

  it('two numbers that read alike are the same, in neither colour', () => {
    expect(myNumberMove(7, 7, 'up')).toEqual({ way: 'same', tone: 'flat' })
  })

  it('says nothing when a span has nothing to read', () => {
    expect(myNumberMove(null, 7, 'up')).toEqual({ way: null, tone: 'flat' })
    expect(myNumberMove(7, undefined, 'down')).toEqual({ way: null, tone: 'flat' })
    expect(myNumberMove(Number.NaN, 7, 'up')).toEqual({ way: null, tone: 'flat' })
  })
})
