/**
 * When this device changed to the version it runs, and what it ran before (v2.9909).
 *
 * The app updates itself at a quiet moment, and a move to another page is one (`autoReload.ts`). So a person
 * who sees an old screen and walks to Settings → Release notes to check their version is updated on the way,
 * and the page then names the newest version with no word that the device took it a moment ago (the owner's
 * iPhone, 2026-12-26: People → Hours as it was before v2.9877, then *Current version: v2.9908*).
 *
 * The record is the device's, one small key with no person in it. `noteBuildSeen` runs once as the app starts.
 * Pure but for the storage it is handed.
 */
/** The stored key. No user id in it: the record is the device's. */
export const BUILD_SEEN_STORAGE_KEY = 'pt_build_seen_v1'

export type BuildSeen = {
  /** The version this device runs, as its build stamped it (`APP_VERSION`). */
  version: string
  /** When this device first started on that version, an ISO time. */
  since: string
  /** The version it ran before, null when the device holds no memory of one. */
  before: string | null
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

const VERSION_RE = /^v2\.\d+$/

/** The stored record, or null when nothing is stored or what is stored cannot be read as one. */
export function parseBuildSeen(raw: string | null | undefined): BuildSeen | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const { version, since, before } = value as Record<string, unknown>
    if (typeof version !== 'string' || !VERSION_RE.test(version)) return null
    if (typeof since !== 'string' || Number.isNaN(Date.parse(since))) return null
    return { version, since, before: typeof before === 'string' && VERSION_RE.test(before) ? before : null }
  } catch {
    return null
  }
}

/**
 * The record to keep after a start on `version`. The same object comes back when the device already ran it,
 * so its time is the first start on that version and never a later one. A build with no stamp changes nothing.
 */
export function nextBuildSeen(stored: BuildSeen | null, version: string | null, nowIso: string): BuildSeen | null {
  if (!version) return stored
  if (stored?.version === version) return stored
  return { version, since: nowIso, before: stored?.version ?? null }
}

/** The device's storage, or null where a browser refuses it. */
export function deviceStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

/** The device's record. Null when storage cannot be read. */
export function readBuildSeen(storage: StorageLike | null | undefined): BuildSeen | null {
  try {
    return parseBuildSeen(storage?.getItem(BUILD_SEEN_STORAGE_KEY))
  } catch {
    return null
  }
}

/** Called once as the app starts: writes the record when this start is the first on its version. */
export function noteBuildSeen(storage: StorageLike | null | undefined, version: string | null, now: Date): BuildSeen | null {
  const stored = readBuildSeen(storage)
  const next = nextBuildSeen(stored, version, now.toISOString())
  if (next && next !== stored) {
    try {
      storage?.setItem(BUILD_SEEN_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // A device with storage switched off keeps no record, and the page says nothing.
    }
  }
  return next
}

/** A moment's calendar day in a zone, as `2026-12-26`. With no zone it is the device's own day. */
function dayIn(at: Date, timeZone: string | undefined): string {
  return at.toLocaleDateString('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
}

/**
 * A moment as a person says it: *today at 6:17 PM*, *yesterday at 7:40 AM*, *Dec 24 at 6:17 PM*. The day and
 * the time are the device's own clock, since the fact is about the device. `timeZone` is for a test.
 */
export function buildSeenWhen(sinceIso: string, now: Date, timeZone?: string): string {
  const since = new Date(sinceIso)
  const time = since.toLocaleTimeString('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })
  const day = dayIn(since, timeZone)
  if (day === dayIn(now, timeZone)) return `today at ${time}`
  if (day === dayIn(new Date(now.getTime() - 24 * 60 * 60 * 1000), timeZone)) return `yesterday at ${time}`
  const sameYear = day.slice(0, 4) === dayIn(now, timeZone).slice(0, 4)
  const date = since.toLocaleDateString('en-US', { timeZone, month: 'short', day: 'numeric', ...(sameYear ? null : { year: 'numeric' }) })
  return `${date} at ${time}`
}

/** One fact of the record: its label and its value, drawn one a line. */
export type BuildSeenFact = { key: 'since' | 'before'; label: string; value: string }

/**
 * What Release notes says under *Current version*. Nothing when the device holds no record, or holds one for
 * another version than the page names: a wrong time is worse than none.
 */
export function buildSeenFacts(seen: BuildSeen | null, running: string | null | undefined, now: Date, timeZone?: string): BuildSeenFact[] {
  if (!seen || !running || seen.version !== running) return []
  const when = buildSeenWhen(seen.since, now, timeZone)
  if (!seen.before) return [{ key: 'since', label: 'First opened on this device', value: when }]
  return [
    { key: 'since', label: 'This device changed to it', value: when },
    { key: 'before', label: 'Before that it ran', value: seen.before },
  ]
}
