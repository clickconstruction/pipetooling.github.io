import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  UNKNOWN_PATH_ASK_MAX_MS,
  UNKNOWN_PATH_NO_BUILD,
  UNKNOWN_PATH_NO_BUILD_HELD_MS,
  UNKNOWN_PATH_NO_BUILD_KEY,
  UNKNOWN_PATH_TRIED_HELD_MS,
  UNKNOWN_PATH_TRIED_KEY,
  UNKNOWN_PATH_WORDS,
  markUnknownPathTried,
  newerBuildIsOut,
  unknownPathAddress,
  unknownPathAfterAsk,
  unknownPathFirst,
  unknownPathTried,
  type RegistrationLike,
  type UnknownPathFacts,
} from './unknownPath'
import { PUBLIC_PAGE_LOADING_WORDS } from './publicPageLoad'

/** A phone that opened the site before: a worker in charge, a signal, nothing typed, nothing tried. */
const oldCopy: UnknownPathFacts = { workerControls: true, framed: false, offline: false, typedText: false, tried: false }

function memory(start: Record<string, string> = {}) {
  const kept = new Map(Object.entries(start))
  return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
}

describe('unknownPathFirst (finding 762)', () => {
  it('asks for a newer build when a kept copy answered and a reload is safe', () => {
    expect(unknownPathFirst(oldCopy)).toBe('ask')
  })

  it('goes to the start with no worker in charge: the page came from the network, so no build knows the address', () => {
    expect(unknownPathFirst({ ...oldCopy, workerControls: false })).toBe('home')
  })

  it('goes to the start inside a frame, offline, over typed words, and for an address already tried', () => {
    expect(unknownPathFirst({ ...oldCopy, framed: true })).toBe('home')
    expect(unknownPathFirst({ ...oldCopy, offline: true })).toBe('home')
    expect(unknownPathFirst({ ...oldCopy, typedText: true })).toBe('home')
    expect(unknownPathFirst({ ...oldCopy, tried: true })).toBe('home')
  })
})

describe('unknownPathAfterAsk', () => {
  it('reloads only on a plain yes', () => {
    expect(unknownPathAfterAsk(true)).toBe('reload')
    expect(unknownPathAfterAsk(false)).toBe('home')
    expect(unknownPathAfterAsk(null)).toBe('home')
  })
})

describe('the try kept for an address', () => {
  it('keeps the path and its query, never the hash', () => {
    expect(unknownPathAddress({ pathname: '/contract/code', search: '?c=abc' })).toBe('/contract/code?c=abc')
  })

  it('an address marked is tried for ten minutes, and another address is not', () => {
    const storage = memory()
    expect(unknownPathTried('/new-page', 1_000, storage)).toBe(false)
    expect(markUnknownPathTried('/new-page', 1_000, storage)).toBe(true)
    expect(unknownPathTried('/new-page', 1_001, storage)).toBe(true)
    expect(unknownPathTried('/new-page', 1_000 + UNKNOWN_PATH_TRIED_HELD_MS - 1, storage)).toBe(true)
    expect(unknownPathTried('/new-page', 1_000 + UNKNOWN_PATH_TRIED_HELD_MS, storage)).toBe(false)
    expect(unknownPathTried('/other-page', 1_001, storage)).toBe(false)
  })

  it('an address the newest build did not know is held for a day, under a key of its own', () => {
    const device = memory()
    expect(markUnknownPathTried('/old-bookmark', 1_000, device, UNKNOWN_PATH_NO_BUILD)).toBe(true)
    expect([...device.kept.keys()]).toEqual([UNKNOWN_PATH_NO_BUILD_KEY])
    expect(unknownPathTried('/old-bookmark', 1_000 + UNKNOWN_PATH_NO_BUILD_HELD_MS - 1, device, UNKNOWN_PATH_NO_BUILD)).toBe(true)
    expect(unknownPathTried('/old-bookmark', 1_000 + UNKNOWN_PATH_NO_BUILD_HELD_MS, device, UNKNOWN_PATH_NO_BUILD)).toBe(false)
    // The tab's own mark is another key: neither answers for the other.
    expect(unknownPathTried('/old-bookmark', 1_001, device)).toBe(false)
  })

  it('a mark from a clock ahead of this one is not a try', () => {
    const storage = memory({ [UNKNOWN_PATH_TRIED_KEY]: JSON.stringify({ address: '/new-page', at: 9_000 }) })
    expect(unknownPathTried('/new-page', 1_000, storage)).toBe(false)
  })

  it('a mark that is not one is no try', () => {
    expect(unknownPathTried('/new-page', 1_000, memory({ [UNKNOWN_PATH_TRIED_KEY]: '{"address":7}' }))).toBe(false)
    expect(unknownPathTried('/new-page', 1_000, memory({ [UNKNOWN_PATH_TRIED_KEY]: 'null' }))).toBe(false)
  })

  it('with nowhere to count, every address counts as tried and no mark is kept, so nothing reloads', () => {
    expect(unknownPathTried('/new-page', 1_000, null)).toBe(true)
    expect(markUnknownPathTried('/new-page', 1_000, null)).toBe(false)
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(unknownPathTried('/new-page', 1_000, broken)).toBe(true)
    expect(markUnknownPathTried('/new-page', 1_000, broken)).toBe(false)
    expect(unknownPathTried('/new-page', 1_000, memory({ [UNKNOWN_PATH_TRIED_KEY]: 'not json' }))).toBe(true)
  })
})

describe('newerBuildIsOut', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const registration = (start: Partial<RegistrationLike> = {}, onUpdate?: (r: RegistrationLike) => void): RegistrationLike & { asks: number } => {
    const r = {
      waiting: start.waiting,
      installing: start.installing,
      asks: 0,
      update: async () => {
        r.asks += 1
        onUpdate?.(r)
      },
    }
    return r
  }

  it('no registration at all is a plain no', async () => {
    await expect(newerBuildIsOut(async () => undefined)).resolves.toBe(false)
  })

  it('a worker already waiting or installing is a yes with no ask', async () => {
    const waiting = registration({ waiting: {} })
    await expect(newerBuildIsOut(async () => waiting)).resolves.toBe(true)
    expect(waiting.asks).toBe(0)
    const installing = registration({ installing: {} })
    await expect(newerBuildIsOut(async () => installing)).resolves.toBe(true)
    expect(installing.asks).toBe(0)
  })

  it('asks the browser to look, and a worker it then starts installing is a yes', async () => {
    const r = registration({}, (self) => {
      self.installing = {}
    })
    await expect(newerBuildIsOut(async () => r)).resolves.toBe(true)
    expect(r.asks).toBe(1)
  })

  it('a look that finds the same worker is a no', async () => {
    const r = registration()
    await expect(newerBuildIsOut(async () => r)).resolves.toBe(false)
    expect(r.asks).toBe(1)
  })

  it('a look that fails is no answer', async () => {
    const r: RegistrationLike = { update: () => Promise.reject(new Error('offline')) }
    await expect(newerBuildIsOut(async () => r)).resolves.toBeNull()
    await expect(newerBuildIsOut(() => Promise.reject(new Error('blocked')))).resolves.toBeNull()
  })

  it('a look still out at the deadline is no answer', async () => {
    const r: RegistrationLike = { update: () => new Promise(() => {}) }
    const answer = newerBuildIsOut(async () => r)
    await vi.advanceTimersByTimeAsync(UNKNOWN_PATH_ASK_MAX_MS - 1)
    let settled = false
    void answer.then(() => {
      settled = true
    })
    await Promise.resolve()
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await expect(answer).resolves.toBeNull()
  })
})

describe('the word', () => {
  it('is a public page’s own loading word', () => {
    expect(UNKNOWN_PATH_WORDS).toBe(PUBLIC_PAGE_LOADING_WORDS)
  })
})
