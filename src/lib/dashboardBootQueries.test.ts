/**
 * The Dashboard's boot read past a stolen sign-in lock (finding 950). A request whose lock was stolen was
 * never sent, so the read is sent again. Any other failure comes back as it was.
 */
import { describe, expect, it } from 'vitest'
import { BOOT_LOCK_WAITS_MS, bootReadLockStolen, readPastStolenLock } from './dashboardBootQueries'

const OK = { data: { name: 'ZZ Test Learner' }, error: null }
const LOCK_SAFARI = { data: null, error: { message: 'AbortError: Lock was stolen by another request', details: '', hint: '', code: '' } }
const LOCK_CHROME = { data: null, error: { message: "AbortError: Lock broken by another request with the 'steal' option.", details: '', hint: '', code: '' } }
const REFUSED = { data: null, error: { message: 'permission denied for table users', details: '', hint: '', code: '42501' } }

/** A read that answers from a list, and the waits it was made to sit through. */
function reader<T>(answers: Array<T | Error>) {
  const waited: number[] = []
  let reads = 0
  return {
    waited,
    reads: () => reads,
    read: () => {
      reads += 1
      const next = answers.shift()
      if (next instanceof Error) return Promise.reject(next)
      return Promise.resolve(next as T)
    },
    wait: (ms: number) => {
      waited.push(ms)
      return Promise.resolve()
    },
  }
}

describe('bootReadLockStolen', () => {
  it('is true when any one answer failed on the lock, in Safari words or Chrome words', () => {
    expect(bootReadLockStolen([OK, OK, LOCK_SAFARI, OK])).toBe(true)
    expect(bootReadLockStolen([LOCK_CHROME, OK])).toBe(true)
  })

  it('is false for clean answers and for a refusal', () => {
    expect(bootReadLockStolen([OK, OK])).toBe(false)
    expect(bootReadLockStolen([REFUSED, OK])).toBe(false)
  })
})

describe('readPastStolenLock', () => {
  it('reads once when nothing failed', async () => {
    const r = reader([[OK, OK]])
    expect(await readPastStolenLock(r.read, BOOT_LOCK_WAITS_MS, r.wait)).toEqual([OK, OK])
    expect(r.reads()).toBe(1)
    expect(r.waited).toEqual([])
  })

  it('sends the read again when its lock was stolen, and answers the clean read', async () => {
    const r = reader([[LOCK_SAFARI, OK], [OK, OK]])
    expect(await readPastStolenLock(r.read, BOOT_LOCK_WAITS_MS, r.wait)).toEqual([OK, OK])
    expect(r.reads()).toBe(2)
    expect(r.waited).toEqual([BOOT_LOCK_WAITS_MS[0]])
  })

  it('sends it again when a read other than the first failed on the lock', async () => {
    const r = reader([[OK, OK, OK, LOCK_CHROME], [OK, OK, OK, OK]])
    expect(await readPastStolenLock(r.read, BOOT_LOCK_WAITS_MS, r.wait)).toEqual([OK, OK, OK, OK])
    expect(r.reads()).toBe(2)
  })

  it('makes three tries in all, then answers the last one with the lock in it', async () => {
    const r = reader([[LOCK_SAFARI], [LOCK_SAFARI], [LOCK_SAFARI], [OK]])
    expect(await readPastStolenLock(r.read, BOOT_LOCK_WAITS_MS, r.wait)).toEqual([LOCK_SAFARI])
    expect(r.reads()).toBe(3)
    expect(r.waited).toEqual([...BOOT_LOCK_WAITS_MS])
  })

  it('does not send a refusal again', async () => {
    const r = reader([[REFUSED, OK], [OK, OK]])
    expect(await readPastStolenLock(r.read, BOOT_LOCK_WAITS_MS, r.wait)).toEqual([REFUSED, OK])
    expect(r.reads()).toBe(1)
  })

  it('reads again when the lock was thrown, and throws any other error at once', async () => {
    const thrownLock = reader<Array<typeof OK>>([new Error('Lock was stolen by another request'), [OK]])
    expect(await readPastStolenLock(thrownLock.read, BOOT_LOCK_WAITS_MS, thrownLock.wait)).toEqual([OK])
    expect(thrownLock.reads()).toBe(2)

    const other = reader<Array<typeof OK>>([new Error('boom'), [OK]])
    await expect(readPastStolenLock(other.read, BOOT_LOCK_WAITS_MS, other.wait)).rejects.toThrow('boom')
    expect(other.reads()).toBe(1)
  })

  it('throws the lock when it was thrown on every try', async () => {
    const r = reader<Array<typeof OK>>([new Error('Lock was stolen by another request'), new Error('Lock was stolen by another request'), new Error('Lock was stolen by another request')])
    await expect(readPastStolenLock(r.read, BOOT_LOCK_WAITS_MS, r.wait)).rejects.toThrow('Lock was stolen')
    expect(r.reads()).toBe(3)
  })
})
