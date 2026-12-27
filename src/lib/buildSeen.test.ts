/**
 * When a device changed version (v2.9909). The owner's iPhone showed People → Hours as it was before the phone
 * train, then *Current version: v2.9908* in Release notes: the app had updated itself on the way to Settings,
 * and nothing on the page said so.
 */
import { describe, expect, it } from 'vitest'
import { APP_CALENDAR_TZ } from '../utils/dateUtils'
import { BUILD_SEEN_STORAGE_KEY, buildSeenFacts, buildSeenWhen, nextBuildSeen, noteBuildSeen, parseBuildSeen, readBuildSeen, type BuildSeen } from './buildSeen'

const TZ = APP_CALENDAR_TZ

function memory(start: Record<string, string> = {}) {
  const held = new Map(Object.entries(start))
  return {
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    held,
  }
}

describe('nextBuildSeen', () => {
  it('a first start holds the version and its time, and no earlier version', () => {
    expect(nextBuildSeen(null, 'v2.9908', '2026-12-27T00:17:00.000Z')).toEqual({ version: 'v2.9908', since: '2026-12-27T00:17:00.000Z', before: null })
  })

  it('a later start on the same version keeps the first time', () => {
    const stored: BuildSeen = { version: 'v2.9908', since: '2026-12-27T00:17:00.000Z', before: 'v2.9869' }
    expect(nextBuildSeen(stored, 'v2.9908', '2026-12-28T15:00:00.000Z')).toBe(stored)
  })

  it('a start on another version holds the new time and the version it left', () => {
    const stored: BuildSeen = { version: 'v2.9869', since: '2026-12-24T14:00:00.000Z', before: 'v2.9850' }
    expect(nextBuildSeen(stored, 'v2.9908', '2026-12-27T00:17:00.000Z')).toEqual({ version: 'v2.9908', since: '2026-12-27T00:17:00.000Z', before: 'v2.9869' })
  })

  it('a build with no stamp changes nothing', () => {
    const stored: BuildSeen = { version: 'v2.9869', since: '2026-12-24T14:00:00.000Z', before: null }
    expect(nextBuildSeen(stored, null, '2026-12-27T00:17:00.000Z')).toBe(stored)
    expect(nextBuildSeen(null, null, '2026-12-27T00:17:00.000Z')).toBeNull()
  })
})

describe('noteBuildSeen', () => {
  it('writes on the first start of a version and leaves the record alone after', () => {
    const storage = memory()
    noteBuildSeen(storage, 'v2.9869', new Date('2026-12-24T14:00:00.000Z'))
    noteBuildSeen(storage, 'v2.9908', new Date('2026-12-27T00:17:00.000Z'))
    const afterChange = storage.held.get(BUILD_SEEN_STORAGE_KEY)
    noteBuildSeen(storage, 'v2.9908', new Date('2026-12-28T15:00:00.000Z'))
    expect(storage.held.get(BUILD_SEEN_STORAGE_KEY)).toBe(afterChange)
    expect(readBuildSeen(storage)).toEqual({ version: 'v2.9908', since: '2026-12-27T00:17:00.000Z', before: 'v2.9869' })
  })

  it('a device whose storage refuses keeps no record and throws nothing', () => {
    const refusing = {
      getItem: () => {
        throw new Error('storage is off')
      },
      setItem: () => {
        throw new Error('storage is off')
      },
    }
    expect(() => noteBuildSeen(refusing, 'v2.9908', new Date('2026-12-27T00:17:00.000Z'))).not.toThrow()
    expect(readBuildSeen(refusing)).toBeNull()
    expect(readBuildSeen(null)).toBeNull()
  })
})

describe('parseBuildSeen', () => {
  it('reads nothing from words that are not a record', () => {
    expect(parseBuildSeen(null)).toBeNull()
    expect(parseBuildSeen('not json')).toBeNull()
    expect(parseBuildSeen('"v2.9908"')).toBeNull()
    expect(parseBuildSeen(JSON.stringify({ version: 'newest', since: '2026-12-27T00:17:00.000Z' }))).toBeNull()
    expect(parseBuildSeen(JSON.stringify({ version: 'v2.9908', since: 'a while ago' }))).toBeNull()
  })

  it('drops an earlier version that is not a version', () => {
    expect(parseBuildSeen(JSON.stringify({ version: 'v2.9908', since: '2026-12-27T00:17:00.000Z', before: 42 }))).toEqual({ version: 'v2.9908', since: '2026-12-27T00:17:00.000Z', before: null })
  })
})

describe('buildSeenWhen', () => {
  const now = new Date('2026-12-27T00:40:00.000Z') // 6:40 PM on Dec 26 in Chicago
  it('says today, yesterday, then the date', () => {
    expect(buildSeenWhen('2026-12-27T00:17:00.000Z', now, TZ)).toBe('today at 6:17 PM')
    expect(buildSeenWhen('2026-12-25T13:40:00.000Z', now, TZ)).toBe('yesterday at 7:40 AM')
    expect(buildSeenWhen('2026-12-24T14:05:00.000Z', now, TZ)).toBe('Dec 24 at 8:05 AM')
  })

  it('reads the day on the device clock, not the UTC day', () => {
    // 00:17 UTC on the 27th is still the 26th in Chicago: today, though the UTC dates differ from an afternoon's.
    expect(buildSeenWhen('2026-12-26T20:00:00.000Z', now, TZ)).toBe('today at 2:00 PM')
  })

  it('names the year once it is another year', () => {
    expect(buildSeenWhen('2025-12-30T18:00:00.000Z', now, TZ)).toBe('Dec 30, 2025 at 12:00 PM')
  })
})

describe('buildSeenFacts', () => {
  const now = new Date('2026-12-27T00:40:00.000Z')
  it('says when the device changed and what it ran before', () => {
    const seen: BuildSeen = { version: 'v2.9908', since: '2026-12-27T00:17:00.000Z', before: 'v2.9869' }
    expect(buildSeenFacts(seen, 'v2.9908', now, TZ)).toEqual([
      { key: 'since', label: 'This device changed to it', value: 'today at 6:17 PM' },
      { key: 'before', label: 'Before that it ran', value: 'v2.9869' },
    ])
  })

  it('a device with no earlier version says when it first opened this one', () => {
    const seen: BuildSeen = { version: 'v2.9908', since: '2026-12-27T00:17:00.000Z', before: null }
    expect(buildSeenFacts(seen, 'v2.9908', now, TZ)).toEqual([{ key: 'since', label: 'First opened on this device', value: 'today at 6:17 PM' }])
  })

  it('says nothing with no record, or with a record for another version than the page names', () => {
    expect(buildSeenFacts(null, 'v2.9908', now, TZ)).toEqual([])
    expect(buildSeenFacts({ version: 'v2.9869', since: '2026-12-24T14:00:00.000Z', before: null }, 'v2.9908', now, TZ)).toEqual([])
    expect(buildSeenFacts({ version: 'v2.9908', since: '2026-12-27T00:17:00.000Z', before: null }, null, now, TZ)).toEqual([])
  })
})
