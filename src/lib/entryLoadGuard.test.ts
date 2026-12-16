/**
 * Finding 767, punch list #471: the script in `index.html` that mends a page whose own script did not come. It is
 * not code a module can import, so this reads it out of the file between its two marks, holds its values equal to
 * `entryLoadGuard.ts`, and runs it against a made-up page.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ENTRY_LOAD_GUARD_END,
  ENTRY_LOAD_GUARD_START,
  ENTRY_LOAD_TRIES_HELD_MS,
  ENTRY_LOAD_TRIES_KEY,
  ENTRY_LOAD_WAITS_MS,
  ENTRY_LOAD_WORDS,
  entryLoaded,
} from './entryLoadGuard'
import { HARD_RELOAD_RESTORE_KEY, WIPE_DEADLINE_MS } from './hardReload'
import { RELOAD_MARK } from './lens/reloadPlace'
import { NO_IMPORT_MAP_WORDS, NO_IMPORT_MAP_WORDS_KEY } from './stableChunkNames'

const index = readFileSync(join(process.cwd(), 'index.html'), 'utf8')
const from = index.indexOf(ENTRY_LOAD_GUARD_START)
const to = index.indexOf(ENTRY_LOAD_GUARD_END)
const script = index.slice(from + ENTRY_LOAD_GUARD_START.length, to)

type Drawn = { tag: string; textContent: string; children: Drawn[]; attrs: Record<string, string>; style: { cssText: string }; onclick: (() => void) | null; disabled?: boolean; type?: string }

function element(tag: string): Drawn & { setAttribute: (k: string, v: string) => void; appendChild: (c: Drawn) => void } {
  const el = {
    tag,
    children: [] as Drawn[],
    attrs: {} as Record<string, string>,
    style: { cssText: '' },
    onclick: null as (() => void) | null,
    _text: '',
    get textContent() {
      return this._text
    },
    set textContent(value: string) {
      this._text = value
      if (value === '') this.children.length = 0
    },
    setAttribute(k: string, v: string) {
      this.attrs[k] = v
    },
    appendChild(c: Drawn) {
      this.children.push(c)
    },
  }
  return el
}

type PageOptions = {
  kept?: Record<string, string>
  noStorage?: boolean
  onLine?: boolean
  framed?: boolean
  /** A worker whose `unregister()` never settles, as one does behind an install of the same worker. */
  stuckWorker?: boolean
  noWorkers?: boolean
}

function page(options: PageOptions = {}) {
  const kept = new Map(Object.entries(options.kept ?? {}))
  const timers: Array<{ fn: () => void; ms: number }> = []
  const root = element('div')
  const unregistered: string[] = []
  const deleted: string[] = []
  let now = 1_700_000
  let listener: ((event: { target: unknown }) => void) | null = null
  const location = {
    origin: 'https://app.example.com',
    pathname: '/contract/code',
    search: '?c=abc',
    hash: '',
    went: null as string | null,
    reloads: 0,
    replace(url: string) {
      this.went = url
    },
    reload() {
      this.reloads += 1
    },
  }
  const storage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  }
  const win: Record<string, unknown> = {
    location,
    addEventListener: (type: string, fn: (event: { target: unknown }) => void, capture: boolean) => {
      if (type === 'error' && capture === true) listener = fn
    },
  }
  win.self = win
  win.top = options.framed ? {} : win
  Object.defineProperty(win, 'sessionStorage', {
    get() {
      if (options.noStorage) throw new Error('blocked')
      return storage
    },
  })
  const worker = (name: string) => ({
    unregister: () => {
      if (options.stuckWorker) return new Promise<boolean>(() => {})
      unregistered.push(name)
      return Promise.resolve(true)
    },
  })
  const nav: Record<string, unknown> = { onLine: options.onLine ?? true }
  if (!options.noWorkers) nav.serviceWorker = { getRegistrations: () => Promise.resolve([worker('app')]) }
  const cacheApi = {
    keys: () => Promise.resolve(['workbox-precache-v2']),
    delete: (key: string) => {
      deleted.push(key)
      return Promise.resolve(true)
    },
  }
  const doc = { getElementById: (id: string) => (id === 'root' ? root : null), body: root, createElement: element }
  const run = new Function('window', 'document', 'navigator', 'caches', 'setTimeout', 'Date', script)
  run(win, doc, nav, cacheApi, (fn: () => void, ms: number) => void timers.push({ fn, ms }), { now: () => now })
  const file = (tag: 'SCRIPT' | 'LINK', url: string) => (tag === 'SCRIPT' ? { tagName: tag, src: url } : { tagName: tag, rel: 'stylesheet', href: url })
  return {
    win,
    location,
    kept,
    timers,
    root,
    unregistered,
    deleted,
    /** A file of the page failed to load. */
    fail: (tag: 'SCRIPT' | 'LINK', url: string) => listener?.({ target: file(tag, url) }),
    failTarget: (target: unknown) => listener?.({ target }),
    heard: () => listener !== null,
    advance: (ms: number) => {
      now += ms
    },
    /** Runs the timers set for `ms` or sooner, in the order they were set. */
    runTimers: (ms: number) => {
      for (const timer of timers.splice(0).filter((t) => (t.ms <= ms ? true : (timers.push(t), false)))) timer.fn()
    },
    words: () => root.children[0]?.children[0]?.textContent ?? null,
    press: () => root.children[0]?.children.find((c) => c.tag === 'button') ?? null,
    tries: () => JSON.parse(kept.get(ENTRY_LOAD_TRIES_KEY) ?? 'null') as { n: number; at: number } | null,
  }
}

/** Lets the wipe's own chain of promises run out. The script's timers are the made-up ones, so this one is real. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const ENTRY = 'https://app.example.com/assets/index-D1egKxYv.js'

describe('the script in index.html', () => {
  it('names the entry source file once, in the tag the build rewrites, and nowhere a build keeps (v2.9184)', () => {
    // `deploy.yml` refuses a built page that still holds the source file's name. The build rewrites the module tag
    // and keeps an inline script whole, its comments included, so one more mention stops every client deploy.
    const mentions = index.split('main.tsx').length - 1
    expect(mentions).toBe(1)
    expect(index).toContain('<script type="module" src="/src/main.tsx"></script>')
  })

  it('sits between its two marks, before anything in the head that loads a file', () => {
    expect(from).toBeGreaterThan(0)
    expect(to).toBeGreaterThan(from)
    expect(to).toBeLessThan(index.indexOf('<link '))
    expect(to).toBeLessThan(index.indexOf('type="module"'))
    // A First look's link still leaves before one byte of the app is asked for.
    expect(index.indexOf("window.location.replace('/show.html#' + m[1])")).toBeLessThan(from)
  })

  it('holds the same keys, waits and words as the app', () => {
    const value = (name: string) => new RegExp(`var ${name} = (.+)`).exec(script)?.[1]
    expect(value('TRIES_KEY')).toBe(`'${ENTRY_LOAD_TRIES_KEY}'`)
    expect(value('RESTORE_KEY')).toBe(`'${HARD_RELOAD_RESTORE_KEY}'`)
    expect(JSON.parse(value('WAITS_MS') ?? 'null')).toEqual(ENTRY_LOAD_WAITS_MS)
    expect(Number(value('TRIES_HELD_MS'))).toBe(ENTRY_LOAD_TRIES_HELD_MS)
    expect(Number(value('WIPE_DEADLINE_MS'))).toBe(WIPE_DEADLINE_MS)
    expect(value('LOADING')).toBe(`'${ENTRY_LOAD_WORDS.loading}'`)
    expect(value('LOST')).toBe(`'${ENTRY_LOAD_WORDS.lost}'`)
    expect(value('OFFLINE')).toBe(`'${ENTRY_LOAD_WORDS.offline}'`)
    expect(value('TRY_AGAIN')).toBe(`'${ENTRY_LOAD_WORDS.tryAgain}'`)
    expect(script).toContain(`'/?${RELOAD_MARK}=' + Date.now()`)
  })

  it('the script in the body that puts the page back is still there for it', () => {
    expect(index.indexOf(`var k = '${HARD_RELOAD_RESTORE_KEY}'`)).toBeGreaterThan(to)
  })
})

describe('a browser with no import maps (punch list #455)', () => {
  it('reads why at once, with no reload, no press and nothing wiped', async () => {
    const p = page()
    p.win[NO_IMPORT_MAP_WORDS_KEY] = NO_IMPORT_MAP_WORDS
    p.fail('SCRIPT', ENTRY)
    await settle()
    expect(p.words()).toBe(NO_IMPORT_MAP_WORDS)
    expect(p.press()).toBeNull()
    expect(p.timers).toEqual([])
    expect(p.location.went).toBeNull()
    expect(p.tries()).toBeNull()
    expect(p.unregistered).toEqual([])
    expect(p.deleted).toEqual([])
  })
})

describe('a page whose own script answered 404 (finding 767)', () => {
  it('says Loading…, ends the worker and the caches, keeps the page and asks the root for it again at once', async () => {
    const p = page()
    expect(p.heard()).toBe(true)
    p.fail('SCRIPT', ENTRY)
    expect(p.words()).toBe(ENTRY_LOAD_WORDS.loading)
    expect(p.press()).toBeNull()
    expect(p.root.children[0]?.attrs.role).toBe('status')
    expect(p.tries()).toEqual({ n: 1, at: 1_700_000 })
    expect(p.location.went).toBeNull()
    p.runTimers(0)
    await settle()
    expect(p.unregistered).toEqual(['app'])
    expect(p.deleted).toEqual(['workbox-precache-v2'])
    expect(JSON.parse(p.kept.get(HARD_RELOAD_RESTORE_KEY) ?? 'null')).toEqual({ pathname: '/contract/code', search: '?c=abc', hash: '' })
    expect(p.location.went).toBe(`/?${RELOAD_MARK}=1700000`)
  })

  it('the build’s stylesheet lost is the same page lost', () => {
    const p = page()
    p.fail('LINK', 'https://app.example.com/assets/index-B7wq.css')
    expect(p.words()).toBe(ENTRY_LOAD_WORDS.loading)
  })

  it('waits longer before each try, and after the last stops on words and a press', async () => {
    for (const [tries, wait] of ENTRY_LOAD_WAITS_MS.entries()) {
      const p = page({ kept: { [ENTRY_LOAD_TRIES_KEY]: JSON.stringify({ n: tries, at: 1_699_000 }) } })
      p.fail('SCRIPT', ENTRY)
      expect(p.tries()?.n).toBe(tries + 1)
      expect(p.timers.map((t) => t.ms)).toEqual([wait])
      if (wait > 0) {
        p.runTimers(wait - 1)
        expect(p.timers).toHaveLength(1)
      }
    }
    const p = page({ kept: { [ENTRY_LOAD_TRIES_KEY]: JSON.stringify({ n: ENTRY_LOAD_WAITS_MS.length, at: 1_699_000 }) } })
    p.fail('SCRIPT', ENTRY)
    expect(p.words()).toBe(ENTRY_LOAD_WORDS.lost)
    expect(p.press()?.textContent).toBe(ENTRY_LOAD_WORDS.tryAgain)
    expect(p.timers).toHaveLength(0)
    // The press is the person's own: the count starts over and the page loads again.
    p.press()?.onclick?.()
    expect(p.words()).toBe(ENTRY_LOAD_WORDS.loading)
    expect(p.press()?.disabled).toBe(true)
    expect(p.tries()).toBeNull()
    await settle()
    expect(p.location.went).toBe(`/?${RELOAD_MARK}=1700000`)
  })

  it('forgets a count older than three minutes', () => {
    const p = page({ kept: { [ENTRY_LOAD_TRIES_KEY]: JSON.stringify({ n: ENTRY_LOAD_WAITS_MS.length, at: 1_700_000 - ENTRY_LOAD_TRIES_HELD_MS }) } })
    p.fail('SCRIPT', ENTRY)
    expect(p.words()).toBe(ENTRY_LOAD_WORDS.loading)
    expect(p.tries()).toEqual({ n: 1, at: 1_700_000 })
  })

  it('hears one lost file a page: a second does not start a second reload', () => {
    const p = page()
    p.fail('SCRIPT', ENTRY)
    p.fail('LINK', 'https://app.example.com/assets/index-B7wq.css')
    expect(p.timers).toHaveLength(1)
    expect(p.tries()?.n).toBe(1)
  })

  it('leaves at the deadline behind a worker that will not unregister', async () => {
    const p = page({ stuckWorker: true })
    p.fail('SCRIPT', ENTRY)
    p.runTimers(0)
    await settle()
    expect(p.location.went).toBeNull()
    expect(p.timers.map((t) => t.ms)).toEqual([WIPE_DEADLINE_MS])
    p.runTimers(WIPE_DEADLINE_MS)
    expect(p.location.went).toBe(`/?${RELOAD_MARK}=1700000`)
  })

  it('leaves on a browser with no worker at all', async () => {
    const p = page({ noWorkers: true })
    p.fail('SCRIPT', ENTRY)
    p.runTimers(0)
    await settle()
    expect(p.location.went).toBe(`/?${RELOAD_MARK}=1700000`)
  })
})

describe('what it leaves alone', () => {
  it('a file from another host, the dev server’s own module, a page file outside the build, and an error that is no file', () => {
    const p = page()
    p.fail('LINK', 'https://fonts.googleapis.com/css2?family=Great+Vibes&display=swap')
    p.fail('SCRIPT', 'https://app.example.com/src/main.tsx')
    p.fail('SCRIPT', 'https://app.example.com/sw.js')
    p.failTarget(p.win)
    p.failTarget(null)
    p.failTarget({ tagName: 'IMG', src: 'https://app.example.com/assets/photo-D1.png' })
    p.failTarget({ tagName: 'LINK', rel: 'modulepreload', href: 'https://app.example.com/assets/vendor-D1.js' })
    expect(p.words()).toBeNull()
    expect(p.timers).toHaveLength(0)
    expect(p.tries()).toBeNull()
  })

  it('a file lost after the app’s own code has run: that is the app’s to mend', () => {
    const p = page({ kept: { [ENTRY_LOAD_TRIES_KEY]: JSON.stringify({ n: 2, at: 1_699_000 }) } })
    entryLoaded(p.win as { __entryLoaded?: boolean }, { removeItem: (k) => void p.kept.delete(k) })
    expect(p.win.__entryLoaded).toBe(true)
    expect(p.tries()).toBeNull()
    p.fail('SCRIPT', 'https://app.example.com/assets/Jobs-D07KHiyr.js')
    expect(p.words()).toBeNull()
    expect(p.timers).toHaveLength(0)
  })
})

describe('where nothing reloads by itself', () => {
  it('offline: says so, and the press reloads without ending the worker or the caches', async () => {
    const p = page({ onLine: false })
    p.fail('SCRIPT', ENTRY)
    expect(p.words()).toBe(ENTRY_LOAD_WORDS.offline)
    expect(p.timers).toHaveLength(0)
    expect(p.tries()).toBeNull()
    p.press()?.onclick?.()
    await settle()
    expect(p.location.reloads).toBe(1)
    expect(p.unregistered).toEqual([])
    expect(p.deleted).toEqual([])
    expect(p.location.went).toBeNull()
  })

  it('inside a frame: words and a press', () => {
    const p = page({ framed: true })
    p.fail('SCRIPT', ENTRY)
    expect(p.words()).toBe(ENTRY_LOAD_WORDS.lost)
    expect(p.press()?.textContent).toBe(ENTRY_LOAD_WORDS.tryAgain)
    expect(p.timers).toHaveLength(0)
  })

  it('with nowhere to count the tries: words and a press, and the press still loads the page again', async () => {
    const p = page({ noStorage: true })
    p.fail('SCRIPT', ENTRY)
    expect(p.words()).toBe(ENTRY_LOAD_WORDS.lost)
    expect(p.timers).toHaveLength(0)
    p.press()?.onclick?.()
    await settle()
    expect(p.location.went).toBe(`/?${RELOAD_MARK}=1700000`)
  })
})

describe('entryLoaded', () => {
  it('never throws when the storage does', () => {
    const win: { __entryLoaded?: boolean } = {}
    expect(() =>
      entryLoaded(win, {
        removeItem: () => {
          throw new Error('blocked')
        },
      }),
    ).not.toThrow()
    expect(win.__entryLoaded).toBe(true)
  })
})
