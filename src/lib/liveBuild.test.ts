import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// @ts-expect-error — deploy.yml runs the kernel on bare Node right after the build, so it is plain JS with no types
import * as kernel from '../../scripts/lib/liveBuild.mjs'

/**
 * scripts/lib/liveBuild.mjs is the small file beside the page that names the live commit, and the words
 * `npm run check:live` says of it (punch list #480, step 5). These pin the stamp's shape both ways, the lines, and
 * that deploy.yml writes the stamp after the built page is checked and before it is uploaded.
 */
type Stamp = { commit: string; builtAt: Date; run: string | null }
const k = kernel as {
  BUILD_STAMP_FILE: string
  buildStamp: (build: { commit: string; builtAt: Date; run?: string | number | null }) => { commit: string; built_at: string; run: string | null }
  parseBuildStamp: (text: string) => Stamp | null
  agoWords: (from: Date, now: Date) => string
  liveLines: (live: { site: string; stamp: Stamp; subject: string | null; behind: number | null; now: Date }) => string[]
  askedLine: (answer: { asked: string; commit: string; isLive: boolean | null }) => { line: string; code: number }
}
const ROOT = join(__dirname, '..', '..')
const COMMIT = '0123456789abcdef0123456789abcdef01234567'
const BUILT = new Date('2026-12-02T20:00:00Z')

describe('buildStamp and parseBuildStamp', () => {
  it('writes the commit, the time and the run, and reads them back', () => {
    const stamp = k.buildStamp({ commit: COMMIT, builtAt: BUILT, run: 4242 })
    expect(stamp).toEqual({ commit: COMMIT, built_at: '2026-12-02T20:00:00.000Z', run: '4242' })
    expect(k.parseBuildStamp(JSON.stringify(stamp))).toEqual({ commit: COMMIT, builtAt: BUILT, run: '4242' })
  })

  it('keeps no run when the build was not on a runner', () => {
    expect(k.buildStamp({ commit: COMMIT, builtAt: BUILT }).run).toBeNull()
    expect(k.parseBuildStamp(JSON.stringify(k.buildStamp({ commit: COMMIT, builtAt: BUILT })))?.run).toBeNull()
  })

  it('refuses to write a stamp for what is not a commit', () => {
    expect(() => k.buildStamp({ commit: 'main', builtAt: BUILT })).toThrow('not a commit')
    expect(() => k.buildStamp({ commit: '', builtAt: BUILT })).toThrow('not a commit')
  })

  it('reads the site\'s own page, an old shape or a bad commit as no stamp', () => {
    // The site answers a file that is not there with its index page.
    expect(k.parseBuildStamp('<!doctype html><html><body><div id="root"></div></body></html>')).toBeNull()
    expect(k.parseBuildStamp('')).toBeNull()
    expect(k.parseBuildStamp('null')).toBeNull()
    expect(k.parseBuildStamp(JSON.stringify({ commit: 'abc123', built_at: BUILT.toISOString() }))).toBeNull()
    expect(k.parseBuildStamp(JSON.stringify({ commit: COMMIT }))).toBeNull()
    expect(k.parseBuildStamp(JSON.stringify({ commit: COMMIT, built_at: 'yesterday' }))).toBeNull()
  })
})

describe('agoWords', () => {
  const after = (minutes: number) => new Date(BUILT.getTime() + minutes * 60000)

  it('counts minutes, then hours, then days', () => {
    expect(k.agoWords(BUILT, after(0.2))).toBe('under a minute ago')
    expect(k.agoWords(BUILT, after(1))).toBe('1 minute ago')
    expect(k.agoWords(BUILT, after(12))).toBe('12 minutes ago')
    expect(k.agoWords(BUILT, after(120))).toBe('2 hours ago')
    expect(k.agoWords(BUILT, after(60 * 24 * 4))).toBe('4 days ago')
  })

  it('never counts below zero when this clock is behind the runner\'s', () => {
    expect(k.agoWords(BUILT, after(-3))).toBe('under a minute ago')
  })
})

describe('liveLines', () => {
  const live = (over: { behind: number | null; subject?: string | null }) =>
    k.liveLines({ site: 'https://app.example.com', stamp: { commit: COMMIT, builtAt: BUILT, run: null }, subject: 'v2.1 — A made-up change (#12)', now: new Date('2026-12-02T20:12:00Z'), ...over })

  it('names the commit, its first line and when it was built', () => {
    const lines = live({ behind: 0 })
    expect(lines[0]).toBe('https://app.example.com is at 0123456789  v2.1 — A made-up change (#12)')
    expect(lines[1]).toBe('built 2026-12-02T20:00:00Z, 12 minutes ago')
  })

  it('says every merge is live when the site is at main\'s newest commit', () => {
    expect(live({ behind: 0 })[2]).toBe("It is main's newest commit: every merge is live.")
  })

  it('counts the merges that are not live', () => {
    expect(live({ behind: 1 })[2]).toBe('1 merge on main is not live yet. A deploy takes about 10 to 15 minutes from its merge.')
    expect(live({ behind: 29 })[2]).toBe('29 merges on main are not live yet. A deploy takes about 10 to 15 minutes from its merge.')
  })

  it('says so when this clone does not have the live commit', () => {
    const lines = live({ behind: null, subject: null })
    expect(lines[0]).toBe('https://app.example.com is at 0123456789')
    expect(lines[2]).toContain('could not be counted')
    expect(lines[2]).toContain('git fetch origin main')
  })
})

describe('askedLine', () => {
  it('exits 0 for a commit that is live and 1 for one that is not yet', () => {
    expect(k.askedLine({ asked: '10655', commit: COMMIT, isLive: true })).toEqual({ line: '✓ 10655 (0123456789) is live.', code: 0 })
    expect(k.askedLine({ asked: '10655', commit: COMMIT, isLive: false })).toEqual({ line: '✗ 10655 (0123456789) is not live yet.', code: 1 })
  })

  it('writes a commit asked by its own name once', () => {
    expect(k.askedLine({ asked: COMMIT, commit: COMMIT, isLive: true }).line).toBe('✓ 0123456789 is live.')
  })

  it('exits 2 when it could not be told', () => {
    expect(k.askedLine({ asked: 'a-branch', commit: COMMIT, isLive: null }).code).toBe(2)
  })
})

describe('scripts/write-build-stamp.mjs', () => {
  it('writes a stamp the kernel reads, with the runner\'s commit and run', () => {
    const dir = mkdtempSync(join(tmpdir(), 'build-stamp-'))
    try {
      execFileSync(process.execPath, [join(ROOT, 'scripts', 'write-build-stamp.mjs'), dir], { encoding: 'utf8', env: { ...process.env, GITHUB_SHA: COMMIT, GITHUB_RUN_ID: '4242' } })
      const stamp = k.parseBuildStamp(readFileSync(join(dir, k.BUILD_STAMP_FILE), 'utf8'))
      expect(stamp?.commit).toBe(COMMIT)
      expect(stamp?.run).toBe('4242')
      expect(Math.abs(Date.now() - (stamp?.builtAt.getTime() ?? 0))).toBeLessThan(60000)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails when the built folder is not there', () => {
    expect(() => execFileSync(process.execPath, [join(ROOT, 'scripts', 'write-build-stamp.mjs'), join(tmpdir(), 'build-stamp-never-made')], { stdio: 'pipe' })).toThrow()
  })
})

describe('deploy.yml and package.json', () => {
  const deploy = readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8')
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }

  it('writes the stamp after the built page is checked and before it is uploaded', () => {
    const verify = deploy.indexOf('run: node scripts/check-built-page.mjs dist')
    const stamp = deploy.indexOf('run: node scripts/write-build-stamp.mjs dist')
    const upload = deploy.indexOf("path: './dist'")
    expect(verify).toBeGreaterThan(-1)
    expect(stamp).toBeGreaterThan(verify)
    expect(upload).toBeGreaterThan(stamp)
  })

  it('names the file no page or asset of the app uses', () => {
    expect(k.BUILD_STAMP_FILE).toBe('build.json')
  })

  it('has check:live', () => {
    expect(pkg.scripts['check:live']).toBe('node scripts/check-live.mjs')
  })
})
