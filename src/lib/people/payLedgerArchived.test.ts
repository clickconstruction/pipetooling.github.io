import { describe, expect, it } from 'vitest'
import {
  PAY_LEDGER_ARCHIVED_FOLD_KEY,
  archivedFoldOpen,
  payLedgerArchivedRule,
  readArchivedFoldOpen,
  splitByArchived,
  writeArchivedFoldOpen,
} from './payLedgerArchived'
import type { ArchivedRoster } from './rosterPeople'

// Every name here is made up.
const archived: ArchivedRoster = {
  byPersonId: new Map([
    ['p-ben-here', false],
    ['p-cy-gone', true],
    ['p-fay-gone', true],
  ]),
  byUserId: new Map(),
  names: new Set(['Ben Example', 'Cy Sample', 'Dee Sample']),
}

describe('payLedgerArchivedRule', () => {
  const rule = payLedgerArchivedRule(archived, [
    { name: 'Ben Example', person_id: 'p-ben-here' },
    { name: 'Cy Sample', person_id: 'p-cy-gone' },
    { name: ' fay renamed ', person_id: 'p-fay-gone' },
    { name: 'Gus Two', person_id: 'p-ben-here' },
    { name: 'Gus Two', person_id: 'p-cy-gone' },
  ])

  it('the id a name’s rows carry decides first', () => {
    expect(rule({ name: 'Ben Example' })).toBe(false) // a living row, though an archived row has the name
    expect(rule({ name: 'Cy Sample' })).toBe(true)
    expect(rule({ name: 'Fay Renamed' })).toBe(true) // archived by id under a name the roster does not know
  })

  it('a name with no id on file falls back to the archived names', () => {
    expect(rule({ name: 'Dee Sample' })).toBe(true)
    expect(rule({ name: 'dee sample ' })).toBe(true)
    expect(rule({ name: 'Ada Example' })).toBe(false)
  })

  it('a name whose rows carry two ids is not given to either person', () => {
    expect(rule({ name: 'Gus Two' })).toBe(false)
  })
})

describe('splitByArchived', () => {
  it('keeps each set in the order the list had, and every row in one set', () => {
    const rows = [
      { name: 'a', archived: false },
      { name: 'b', archived: true },
      { name: 'c', archived: false },
      { name: 'd', archived: true },
    ]
    const s = splitByArchived(rows)
    expect(s.working.map((r) => r.name)).toEqual(['a', 'c'])
    expect(s.archived.map((r) => r.name)).toEqual(['b', 'd'])
    expect(s.working.length + s.archived.length).toBe(rows.length)
  })
})

describe('archivedFoldOpen', () => {
  it('is shut until it is pressed', () => {
    expect(archivedFoldOpen({ pressedOpen: false, searching: false, matches: 3 })).toBe(false)
    expect(archivedFoldOpen({ pressedOpen: true, searching: false, matches: 0 })).toBe(true)
  })

  it('a search that finds someone inside opens it', () => {
    expect(archivedFoldOpen({ pressedOpen: false, searching: true, matches: 1 })).toBe(true)
    expect(archivedFoldOpen({ pressedOpen: false, searching: true, matches: 0 })).toBe(false)
  })
})

describe('the device’s memory of the fold', () => {
  const store = () => {
    const kept = new Map<string, string>()
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), kept }
  }

  it('reads shut on a device that has kept nothing', () => {
    expect(readArchivedFoldOpen(store())).toBe(false)
    expect(readArchivedFoldOpen(null)).toBe(false)
  })

  it('remembers open and shut', () => {
    const s = store()
    writeArchivedFoldOpen(s, true)
    expect(s.kept.get(PAY_LEDGER_ARCHIVED_FOLD_KEY)).toBe('1')
    expect(readArchivedFoldOpen(s)).toBe(true)
    writeArchivedFoldOpen(s, false)
    expect(readArchivedFoldOpen(s)).toBe(false)
  })

  it('a device that refuses to keep anything reads as shut and does not throw', () => {
    const refusing = {
      getItem: () => {
        throw new Error('refused')
      },
      setItem: () => {
        throw new Error('refused')
      },
    }
    expect(readArchivedFoldOpen(refusing)).toBe(false)
    expect(() => writeArchivedFoldOpen(refusing, true)).not.toThrow()
  })
})
