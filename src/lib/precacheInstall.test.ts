import { describe, expect, it, vi } from 'vitest'

import { PRECACHE_AT_ONCE, PRECACHE_RETRY_WAITS_MS, PrecacheInstallError, installPrecache } from './precacheInstall'

const files = (n: number) => Array.from({ length: n }, (_, i) => `/assets/file-${i}.js`)
const name = (file: string) => file
const noWait = { wait: async () => undefined }

/** A promise the test settles by hand, to hold a file open. */
function held() {
  let open!: () => void
  const promise = new Promise<void>((resolve) => (open = resolve))
  return { promise, open }
}

describe('installPrecache: the service worker holds every file, several at a time (punch list #455, step 2)', () => {
  it('holds every file once and says how many', async () => {
    const holdOne = vi.fn<(file: string) => Promise<void>>(async () => undefined)
    await expect(installPrecache(files(20), holdOne, name, noWait)).resolves.toEqual({ files: 20, triedAgain: 0 })
    expect(holdOne.mock.calls.map(([file]) => file)).toEqual(files(20))
  })

  it('asks for six at once, never more', async () => {
    let open = 0
    let most = 0
    const gates: Array<ReturnType<typeof held>> = []
    const holdOne = vi.fn(async () => {
      open++
      most = Math.max(most, open)
      const gate = held()
      gates.push(gate)
      await gate.promise
      open--
    })
    const done = installPrecache(files(40), holdOne, name, noWait)
    await Promise.resolve()
    expect(PRECACHE_AT_ONCE).toBe(6)
    expect(open).toBe(6)
    // Let each file go as it is asked for, until all forty are held.
    while (holdOne.mock.calls.length < 40 || gates.length > 0) {
      gates.shift()?.open()
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    await done
    expect(most).toBe(6)
    expect(holdOne).toHaveBeenCalledTimes(40)
  })

  it('a list shorter than six opens no more lanes than it has files', async () => {
    const holdOne = vi.fn(async () => undefined)
    await installPrecache(files(2), holdOne, name, noWait)
    expect(holdOne).toHaveBeenCalledTimes(2)
    await expect(installPrecache([], holdOne, name, noWait)).resolves.toEqual({ files: 0, triedAgain: 0 })
  })

  it('one bad answer costs one more try of that file, not the install', async () => {
    const failed = new Set<string>()
    const holdOne = vi.fn(async (file: string) => {
      if (file === '/assets/file-7.js' && !failed.has(file)) {
        failed.add(file)
        throw new Error('bad-precaching-response: 503')
      }
    })
    const wait = vi.fn(async () => undefined)
    await expect(installPrecache(files(20), holdOne, name, { wait })).resolves.toEqual({ files: 20, triedAgain: 1 })
    expect(holdOne.mock.calls.filter(([file]) => file === '/assets/file-7.js')).toHaveLength(2)
    expect(holdOne).toHaveBeenCalledTimes(21)
    expect(wait).toHaveBeenCalledTimes(1)
    expect(wait).toHaveBeenCalledWith(PRECACHE_RETRY_WAITS_MS[0])
  })

  it('waits longer before the third try than before the second', async () => {
    let tries = 0
    const holdOne = vi.fn(async (file: string) => {
      if (file === '/assets/file-0.js' && ++tries < 3) throw new TypeError('Failed to fetch')
    })
    const wait = vi.fn<(ms: number) => Promise<void>>(async () => undefined)
    await expect(installPrecache(files(3), holdOne, name, { wait })).resolves.toEqual({ files: 3, triedAgain: 2 })
    expect(wait.mock.calls.map(([ms]) => ms)).toEqual([1_000, 3_000])
  })

  it('a file that fails all three tries ends the install and is named', async () => {
    const cause = new TypeError('Failed to fetch')
    const holdOne = vi.fn(async (file: string) => {
      if (file === '/assets/file-3.js') throw cause
    })
    const error = await installPrecache(files(10), holdOne, name, noWait).then(
      () => null,
      (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(PrecacheInstallError)
    const stopped = error as PrecacheInstallError
    expect(stopped.file).toBe('/assets/file-3.js')
    expect(stopped.tries).toBe(3)
    expect(stopped.cause).toBe(cause)
    expect(stopped.message).toBe('The install stopped: /assets/file-3.js failed 3 tries.')
    expect(holdOne.mock.calls.filter(([file]) => file === '/assets/file-3.js')).toHaveLength(3)
  })

  it('starts no new file once one has failed for good, and lets the ones under way end', async () => {
    const started: string[] = []
    const ended: string[] = []
    const holdOne = vi.fn(async (file: string) => {
      started.push(file)
      if (file === '/assets/file-0.js') throw new Error('down')
      await new Promise((resolve) => setTimeout(resolve, 5))
      ended.push(file)
    })
    await expect(installPrecache(files(100), holdOne, name, { atOnce: 3, retryWaitsMs: [], wait: async () => undefined })).rejects.toBeInstanceOf(PrecacheInstallError)
    // Lanes two and three had one file each under way when the first lane's file failed. Both ended, and were kept.
    expect(started).toEqual(['/assets/file-0.js', '/assets/file-1.js', '/assets/file-2.js'])
    expect(ended).toEqual(['/assets/file-1.js', '/assets/file-2.js'])
  })

  it('with the host gone, every lane stops after its own file: no run through the whole list', async () => {
    const holdOne = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(installPrecache(files(1_000), holdOne, name, noWait)).rejects.toBeInstanceOf(PrecacheInstallError)
    // Six lanes, three tries each at the very most.
    expect(holdOne.mock.calls.length).toBeLessThanOrEqual(18)
  })

  it('one lane at a time is the old order, kept for a caller that asks for it', async () => {
    const order: string[] = []
    const holdOne = vi.fn(async (file: string) => {
      order.push(`start ${file}`)
      await Promise.resolve()
      order.push(`end ${file}`)
    })
    await installPrecache(files(3), holdOne, name, { atOnce: 1 })
    expect(order).toEqual(['start /assets/file-0.js', 'end /assets/file-0.js', 'start /assets/file-1.js', 'end /assets/file-1.js', 'start /assets/file-2.js', 'end /assets/file-2.js'])
  })
})

describe('precacheCacheModes: which files are asked for past the browser cache', () => {
  it('a file with a revision is reloaded, a hashed file is not', async () => {
    const { precacheCacheModes } = await import('./precacheInstall')
    const modes = precacheCacheModes(
      [{ url: 'index.html', revision: 'abc123' }, { url: 'assets/index-D4f9.js', revision: null }, '/assets/Jobs-1a2b.js'],
      'https://app.example/sw.js',
    )
    expect([...modes]).toEqual([
      ['https://app.example/index.html', 'reload'],
      ['https://app.example/assets/index-D4f9.js', 'default'],
      ['https://app.example/assets/Jobs-1a2b.js', 'default'],
    ])
  })
})
