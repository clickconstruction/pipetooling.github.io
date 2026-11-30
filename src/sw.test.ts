// The service worker's wiring, run against the real src/sw.ts with workbox mocked: the notificationclick
// handler (v2.4323; the URL rules live in lib/notificationClick.test.ts) and the install (v2.8995; the loop's
// own rules live in lib/precacheInstall.test.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const BUILD_LIST = [
  { url: 'index.html', revision: 'r1' },
  { url: 'assets/index-AAAA.js', revision: null },
  { url: 'assets/Jobs-BBBB.js', revision: null },
]

/** The controller's doubles, made before the mocks so the mocked class can hand them out. */
const precache = vi.hoisted(() => ({
  addToCacheList: vi.fn(),
  activate: vi.fn(async () => ({ deletedURLs: [] })),
  createHandlerBoundToURL: vi.fn(() => vi.fn()),
  getIntegrityForCacheKey: vi.fn(() => undefined),
  getURLsToCacheKeys: vi.fn(
    () =>
      new Map([
        ['https://clicktooling.com/index.html', 'https://clicktooling.com/index.html?__WB_REVISION__=r1'],
        ['https://clicktooling.com/assets/index-AAAA.js', 'https://clicktooling.com/assets/index-AAAA.js'],
        ['https://clicktooling.com/assets/Jobs-BBBB.js', 'https://clicktooling.com/assets/Jobs-BBBB.js'],
      ]),
  ),
  handleAll: vi.fn((_options: { params: { cacheKey: string }; request: Request; event: unknown }): [Promise<unknown>, Promise<void>] => [
    Promise.resolve(new Response('ok')),
    Promise.resolve(),
  ]),
  route: vi.fn(),
}))

vi.mock('workbox-precaching', () => ({
  cleanupOutdatedCaches: vi.fn(),
  PrecacheController: vi.fn(() => ({
    addToCacheList: precache.addToCacheList,
    activate: precache.activate,
    createHandlerBoundToURL: precache.createHandlerBoundToURL,
    getIntegrityForCacheKey: precache.getIntegrityForCacheKey,
    getURLsToCacheKeys: precache.getURLsToCacheKeys,
    strategy: { handleAll: precache.handleAll },
  })),
  PrecacheRoute: precache.route,
}))
vi.mock('workbox-routing', () => ({ NavigationRoute: vi.fn(), registerRoute: vi.fn() }))
vi.mock('workbox-core', () => ({ clientsClaim: vi.fn() }))

const listeners = new Map<string, (event: unknown) => void>()
const clients = { matchAll: vi.fn(), openWindow: vi.fn(async () => null) }

beforeAll(async () => {
  vi.stubGlobal('self', {
    __WB_MANIFEST: BUILD_LIST,
    location: new URL('https://clicktooling.com/sw.js'),
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    clients,
    registration: { showNotification: vi.fn() },
    skipWaiting: vi.fn(),
  })
  await import('./sw')
})

afterAll(() => {
  vi.unstubAllGlobals()
})

function appWindow(url: string) {
  return { url, focus: vi.fn(async () => undefined), navigate: vi.fn(async () => undefined) }
}

/** Taps a notification carrying `url` and waits out the event's lifetime (a throw fails the test). */
async function tap(url: unknown, windows: ReturnType<typeof appWindow>[]) {
  clients.matchAll.mockResolvedValueOnce(windows)
  clients.openWindow.mockClear()
  const onClick = listeners.get('notificationclick')
  expect(onClick).toBeTypeOf('function')
  let lifetime: Promise<unknown> = Promise.resolve()
  onClick?.({
    notification: { close: vi.fn(), data: { url } },
    waitUntil: (promise: Promise<unknown>) => {
      lifetime = promise
    },
  })
  await lifetime
}

describe('notificationclick', () => {
  it('a path, with the app already open: focuses that window and navigates it to the page', async () => {
    const win = appWindow('https://clicktooling.com/dashboard')
    await tap('/bids?tab=counts&bidId=b1', [win])
    expect(win.focus).toHaveBeenCalledTimes(1)
    expect(win.navigate).toHaveBeenCalledWith('https://clicktooling.com/bids?tab=counts&bidId=b1')
    expect(clients.openWindow).not.toHaveBeenCalled()
  })

  it('a full workflow link, with the app already open: the same', async () => {
    const win = appWindow('https://clicktooling.com/dashboard')
    await tap('https://clicktooling.com/workflows/p1#step-s2', [win])
    expect(win.focus).toHaveBeenCalledTimes(1)
    expect(win.navigate).toHaveBeenCalledWith('https://clicktooling.com/workflows/p1#step-s2')
    expect(clients.openWindow).not.toHaveBeenCalled()
  })

  it('no app window open: opens one on the page', async () => {
    await tap('/checklist', [])
    expect(clients.openWindow).toHaveBeenCalledWith('https://clicktooling.com/checklist')
  })
})

describe('install: every file the build names, by Workbox’s own one-file handler (v2.8995, punch list #455)', () => {
  /** Fires the install and hands back the promise the worker asked the browser to wait on. */
  function install() {
    const onInstall = listeners.get('install')
    expect(onInstall).toBeTypeOf('function')
    let lifetime: Promise<unknown> = Promise.resolve()
    const event = { type: 'install', waitUntil: (promise: Promise<unknown>) => (lifetime = promise) }
    onInstall?.(event)
    return { event, lifetime }
  }

  beforeEach(() => {
    precache.handleAll.mockClear()
  })

  it('the build’s list goes to Workbox’s controller whole, and its route answers from the cache', () => {
    expect(precache.addToCacheList).toHaveBeenCalledWith(BUILD_LIST)
    expect(precache.route).toHaveBeenCalledTimes(1)
    expect(precache.createHandlerBoundToURL).toHaveBeenCalledWith('/index.html')
  })

  it('asks for each file once, under its cache key, and ends well when all are held', async () => {
    const { event, lifetime } = install()
    await expect(lifetime).resolves.toEqual({ files: 3, triedAgain: 0 })
    expect(precache.handleAll).toHaveBeenCalledTimes(3)
    const asked = precache.handleAll.mock.calls.map(([options]) => options)
    expect(asked.map((o) => [o.request.url, o.params.cacheKey])).toEqual([
      ['https://clicktooling.com/index.html', 'https://clicktooling.com/index.html?__WB_REVISION__=r1'],
      ['https://clicktooling.com/assets/index-AAAA.js', 'https://clicktooling.com/assets/index-AAAA.js'],
      ['https://clicktooling.com/assets/Jobs-BBBB.js', 'https://clicktooling.com/assets/Jobs-BBBB.js'],
    ])
    // The install's own event rides with each file: Workbox's handler reads its type to know it is an install.
    expect(asked.every((o) => o.event === event)).toBe(true)
  })

  it('a file with no hash in its name is asked for past the browser cache, a hashed file is not', async () => {
    await install().lifetime
    const asked = precache.handleAll.mock.calls.map(([options]) => options.request)
    expect(asked.map((r) => r.cache)).toEqual(['reload', 'default', 'default'])
    expect(asked.every((r) => r.credentials === 'same-origin')).toBe(true)
  })

  it('one bad answer is asked for again, and the install still ends well', async () => {
    vi.useFakeTimers()
    try {
      precache.handleAll.mockImplementationOnce(() => [Promise.reject(new Error('bad-precaching-response')), Promise.resolve()])
      const { lifetime } = install()
      await vi.advanceTimersByTimeAsync(1_000)
      await expect(lifetime).resolves.toEqual({ files: 3, triedAgain: 1 })
      expect(precache.handleAll).toHaveBeenCalledTimes(4)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a file that fails every try ends the install, as it always did', async () => {
    vi.useFakeTimers()
    try {
      precache.handleAll.mockImplementation((options) =>
        options.request.url.endsWith('Jobs-BBBB.js')
          ? [Promise.reject(new TypeError('Failed to fetch')), Promise.resolve()]
          : [Promise.resolve(new Response('ok')), Promise.resolve()],
      )
      const { lifetime } = install()
      const ended = lifetime.then(
        () => 'held',
        (e: Error) => e.message,
      )
      await vi.advanceTimersByTimeAsync(4_000)
      await expect(ended).resolves.toBe('The install stopped: https://clicktooling.com/assets/Jobs-BBBB.js failed 3 tries.')
    } finally {
      precache.handleAll.mockImplementation(() => [Promise.resolve(new Response('ok')), Promise.resolve()])
      vi.useRealTimers()
    }
  })

  it('on taking charge, Workbox clears the build before this one', () => {
    const event = { type: 'activate', waitUntil: vi.fn() }
    listeners.get('activate')?.(event)
    expect(precache.activate).toHaveBeenCalledWith(event)
  })
})
