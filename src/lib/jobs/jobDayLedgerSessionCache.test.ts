import { describe, expect, it } from 'vitest'
import { buildJobDayLedger, type JobDayLedger } from './jobDayLedger'
import { JOB_DAY_LEDGER_CACHE_TTL_MS, jobDayLedgerCacheKey, loadJobDayLedgerCached, readCachedJobDayLedger, readJobDayLedgerKeptThenFresh, writeCachedJobDayLedger, type JobDayLedgerCacheStorage } from './jobDayLedgerSessionCache'
import { ymdAddDays } from '../../utils/dateUtils'

function fakeStorage(): JobDayLedgerCacheStorage & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) }
}

function ledger(startYmd = '2026-06-01', endYmd = '2026-06-03', hours = 4): JobDayLedger {
  return buildJobDayLedger({
    startYmd,
    endYmd,
    officeJobLedgerId: 'office',
    fieldDetailByDay: new Map([[startYmd, [{ sessionId: 's1', workDate: startYmd, userName: 'A', hours, laborUsd: 100, missingWage: false, jobLedgerId: 'j1', notes: null }]]]),
    poolUsdByDay: new Map([[startYmd, 80]]),
    addDays: ymdAddDays,
  })
}

describe('jobDayLedgerSessionCache (v2.3289)', () => {
  it('keys carry the version, user and window', () => {
    expect(jobDayLedgerCacheKey('u1', '2026-06-01', '2026-06-03')).toBe('jobDayLedger:v5:u1:2026-06-01:2026-06-03')
  })

  it('round-trips a ledger and expires it after the TTL', () => {
    const storage = fakeStorage()
    const key = jobDayLedgerCacheKey('u1', '2026-06-01', '2026-06-03')
    writeCachedJobDayLedger(key, ledger(), { storage, nowMs: 1000 })
    const hit = readCachedJobDayLedger(key, { storage, nowMs: 1000 + JOB_DAY_LEDGER_CACHE_TTL_MS - 1 })!
    expect(hit.totals.poolUsd).toBe(80)
    expect(hit.jobs.get('j1')?.hours).toBe(4)
    expect(readCachedJobDayLedger(key, { storage, nowMs: 1000 + JOB_DAY_LEDGER_CACHE_TTL_MS })).toBeNull()
    expect(readCachedJobDayLedger('missing', { storage })).toBeNull()
    storage.map.set('bad', '{not json')
    expect(readCachedJobDayLedger('bad', { storage })).toBeNull()
    expect(readCachedJobDayLedger(key, { storage: null })).toBeNull()
  })

  it('loads once for concurrent callers, caches the result, and serves the next call from the cache', async () => {
    const storage = fakeStorage()
    let loads = 0
    let release: (l: JobDayLedger | null) => void = () => {}
    const load = () => {
      loads += 1
      return new Promise<JobDayLedger | null>((res) => {
        release = res
      })
    }
    const args = { userId: 'u1', startYmd: '2026-06-01', endYmd: '2026-06-03', load, storage, nowMs: 5000 }
    const a = loadJobDayLedgerCached(args)
    const b = loadJobDayLedgerCached(args)
    expect(loads).toBe(1)
    release(ledger())
    const [ra, rb] = await Promise.all([a, b])
    expect(ra?.totals.poolUsd).toBe(80)
    expect(rb).toBe(ra)
    // Third call: a cache hit, no load.
    const c = await loadJobDayLedgerCached({ ...args, load: () => Promise.reject(new Error('should not load')) })
    expect(c?.totals.poolUsd).toBe(80)
    expect(loads).toBe(1)
    // bypassRead forces a reload and rewrites the cache; a null result is not cached.
    let nullLoads = 0
    const d = await loadJobDayLedgerCached({ ...args, bypassRead: true, load: () => { nullLoads += 1; return Promise.resolve(null) } })
    expect(d).toBeNull()
    expect(nullLoads).toBe(1)
    expect(readCachedJobDayLedger(jobDayLedgerCacheKey('u1', '2026-06-01', '2026-06-03'), { storage, nowMs: 5000 })?.totals.poolUsd).toBe(80)
  })

  it('a failed load clears the in-flight slot so the next call retries', async () => {
    const storage = fakeStorage()
    const args = { userId: 'u2', startYmd: '2026-06-01', endYmd: '2026-06-03', storage }
    await expect(loadJobDayLedgerCached({ ...args, load: () => Promise.reject(new Error('boom')) })).rejects.toThrow('boom')
    const ok = await loadJobDayLedgerCached({ ...args, load: () => Promise.resolve(ledger()) })
    expect(ok?.totals.poolUsd).toBe(80)
  })
})

describe('readJobDayLedgerKeptThenFresh (finding 491)', () => {
  const win = { userId: 'u3', startYmd: '2026-06-01', endYmd: '2026-06-03' }
  const key = jobDayLedgerCacheKey(win.userId, win.startYmd, win.endYmd)
  const hoursOf = (l: JobDayLedger | null | undefined) => l?.jobs.get('j1')?.hours

  it('hands the kept ledger over at once, then reads again and keeps the fresh one in its place', async () => {
    const storage = fakeStorage()
    // Kept a while ago with ten hours on the job; the session has since been cut to eight.
    writeCachedJobDayLedger(key, ledger(win.startYmd, win.endYmd, 10), { storage, nowMs: 1000 })
    const seen: Array<number | undefined> = []
    let loads = 0
    const read = readJobDayLedgerKeptThenFresh({
      ...win,
      storage,
      nowMs: 2000,
      onKept: (l) => seen.push(hoursOf(l)),
      load: () => {
        loads += 1
        return Promise.resolve(ledger(win.startYmd, win.endYmd, 8))
      },
    })
    // The kept one is on the screen before the fresh read answers, and the fresh read was asked for all the same.
    expect(read.kept).toBe(true)
    expect(seen).toEqual([10])
    expect(loads).toBe(1)
    expect(hoursOf(await read.fresh)).toBe(8)
    expect(hoursOf(readCachedJobDayLedger(key, { storage, nowMs: 2000 }))).toBe(8)
  })

  it('with nothing kept it says so and reads', async () => {
    const storage = fakeStorage()
    const seen: unknown[] = []
    const read = readJobDayLedgerKeptThenFresh({ ...win, userId: 'u4', storage, onKept: (l) => seen.push(l), load: () => Promise.resolve(ledger(win.startYmd, win.endYmd, 8)) })
    expect(read.kept).toBe(false)
    expect(seen).toEqual([])
    expect(hoursOf(await read.fresh)).toBe(8)
  })

  it('a forced reload hands nothing kept over', async () => {
    const storage = fakeStorage()
    writeCachedJobDayLedger(key, ledger(win.startYmd, win.endYmd, 10), { storage, nowMs: 1000 })
    const seen: unknown[] = []
    const read = readJobDayLedgerKeptThenFresh({ ...win, storage, nowMs: 2000, skipKept: true, onKept: (l) => seen.push(l), load: () => Promise.resolve(ledger(win.startYmd, win.endYmd, 8)) })
    expect(read.kept).toBe(false)
    expect(seen).toEqual([])
    expect(hoursOf(await read.fresh)).toBe(8)
  })

  it('a fresh read that fails rejects, and the kept ledger stays kept', async () => {
    const storage = fakeStorage()
    writeCachedJobDayLedger(key, ledger(win.startYmd, win.endYmd, 10), { storage, nowMs: 1000 })
    const read = readJobDayLedgerKeptThenFresh({ ...win, storage, nowMs: 2000, onKept: () => {}, load: () => Promise.reject(new Error('boom')) })
    expect(read.kept).toBe(true)
    await expect(read.fresh).rejects.toThrow('boom')
    expect(hoursOf(readCachedJobDayLedger(key, { storage, nowMs: 2000 }))).toBe(10)
  })
})
