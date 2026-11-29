import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ASK_AGAIN_TIMES, askAgainAfterMs, isHashedAppFile, isOwnAnswerHost, keptFileName, keptHeaders } from './smokeAppFiles'

const repoRoot = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..')
const read = (...parts: string[]) => readFileSync(join(repoRoot, ...parts), 'utf8')
const at = (href: string) => new URL(href)

describe('the app’s own files, once a run (finding 483)', () => {
  it('keeps a file whose name holds its hash, and never the page, the worker or a file with a query', () => {
    expect(isHashedAppFile(at('https://app.example/assets/Jobs-D07KHiyr.js'))).toBe(true)
    expect(isHashedAppFile(at('https://app.example/assets/index-B_x9-aQ2.css'))).toBe(true)
    expect(isHashedAppFile(at('https://app.example/assets/inter-latin-Dx4kXJAl.woff2'))).toBe(true)
    expect(isHashedAppFile(at('https://app.example/jobs'))).toBe(false)
    expect(isHashedAppFile(at('https://app.example/index.html'))).toBe(false)
    expect(isHashedAppFile(at('https://app.example/sw.js'))).toBe(false)
    expect(isHashedAppFile(at('https://app.example/assets/Jobs-D07KHiyr.js?v=2'))).toBe(false)
    expect(isHashedAppFile(at('https://app.example/assets/logo.svg'))).toBe(false)
    expect(isHashedAppFile(at('https://app.example/help/a-recording-D07KHiyr.gif'))).toBe(false)
  })

  it('never stands in front of Supabase', () => {
    expect(isOwnAnswerHost(at('https://abc.supabase.co/rest/v1/jobs'))).toBe(true)
    expect(isOwnAnswerHost(at('https://app.example/assets/Jobs-D07KHiyr.js'))).toBe(false)
  })

  it('asks again after a 429 or a 503, the wait doubling from a second, and stops after four', () => {
    expect([0, 1, 2, 3].map((asked) => askAgainAfterMs(429, null, asked))).toEqual([1000, 2000, 4000, 8000])
    expect(askAgainAfterMs(429, null, ASK_AGAIN_TIMES)).toBeNull()
    expect(askAgainAfterMs(503, undefined, 0)).toBe(1000)
    for (const status of [200, 301, 304, 404, 500]) expect(askAgainAfterMs(status, null, 0), String(status)).toBeNull()
  })

  it('keeps the host’s own Retry-After, within a quarter second and eight', () => {
    expect(askAgainAfterMs(429, '3', 0)).toBe(3000)
    expect(askAgainAfterMs(429, '0', 0)).toBe(250)
    expect(askAgainAfterMs(429, '120', 0)).toBe(8000)
    // A date, or words, are not a number of seconds: the doubling wait stands.
    expect(askAgainAfterMs(429, 'Wed, 21 Oct 2026 07:28:00 GMT', 2)).toBe(4000)
    expect(askAgainAfterMs(429, ' ', 1)).toBe(2000)
  })

  it('names a kept file by its host and path, with nothing that could leave the folder', () => {
    expect(keptFileName(at('https://app.example/assets/Jobs-D07KHiyr.js'))).toBe('app.example_assets_Jobs-D07KHiyr.js')
    expect(keptFileName(at('https://app.example/assets/..%2F..%2Fetc-D07KHiyr.js'))).not.toMatch(/[/\\]/)
    expect(keptFileName(at(`https://app.example/assets/${'a'.repeat(400)}-D07KHiyr.js`)).length).toBeLessThanOrEqual(180)
  })

  it('hands a kept file back with its type alone', () => {
    expect(keptHeaders({ 'content-type': 'text/javascript', age: '31', 'x-cache': 'HIT', 'set-cookie': 'a=b' })).toEqual({ 'content-type': 'text/javascript' })
    expect(keptHeaders({})).toEqual({})
  })
})

describe('the smoke suite’s wiring for the app’s own files', () => {
  it('runs one test at a time on CI, so two first loads never ask the host at once', () => {
    expect(read('playwright.config.ts')).toMatch(/\n {2}workers: process\.env\.CI \? 1 : 2,\n/)
  })

  it('the fixture stands in front of every host but Supabase and what is held back from Google, for every test', () => {
    const fixtures = read('e2e', 'fixtures.ts')
    expect(fixtures).toContain('(url) => (url.protocol === \'http:\' || url.protocol === \'https:\') && !isOwnAnswerHost(url) && !isGoogleBound(url)')
    expect(fixtures).toContain("if (request.method() !== 'GET') return route.fallback()")
    expect(fixtures).toContain('const wait = askAgainAfterMs(response.status(), response.headers()[\'retry-after\'], asked)')
    expect(fixtures).toContain('route.fetch({ maxRedirects: 0 })')
    expect(fixtures).toMatch(/appFilesOnce: \[[\s\S]*\{ auto: true \},\n {2}\],/)
  })
})
