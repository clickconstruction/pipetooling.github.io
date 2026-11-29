import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ANSWERS_ANNOTATION, answerKind, answersLine, emptyTally, failureCode, noteEnded, noteSent } from './smokeAnswers'

const repoRoot = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..')
const read = (...parts: string[]) => readFileSync(join(repoRoot, ...parts), 'utf8')
const SITE = 'https://app.example'

describe('how a smoke test’s requests ended (finding 483)', () => {
  it('names where a request went by kind, never by path or query', () => {
    expect(answerKind(new URL('https://app.example/assets/Jobs-abc123.js'), SITE)).toBe('site')
    expect(answerKind(new URL('https://app.example/jobs?tab=stages&q=someone'), SITE)).toBe('site')
    expect(answerKind(new URL('https://abc.supabase.co/rest/v1/customers?name=eq.someone'), SITE)).toBe('supabase rest')
    expect(answerKind(new URL('https://abc.supabase.co/auth/v1/token?grant_type=refresh_token'), SITE)).toBe('supabase auth')
    expect(answerKind(new URL('https://abc.supabase.co/functions/v1/job-share'), SITE)).toBe('supabase functions')
    expect(answerKind(new URL('https://abc.supabase.co/something/else'), SITE)).toBe('supabase')
    expect(answerKind(new URL('https://fonts.gstatic.com/s/inter/v13/a.woff2'), SITE)).toBe('elsewhere')
    expect(answerKind(new URL('https://other.example/assets/Jobs-abc123.js'), SITE)).toBe('elsewhere')
  })

  it('keeps Chromium’s error code and nothing else a failure says', () => {
    expect(failureCode('net::ERR_ABORTED')).toBe('net::ERR_ABORTED')
    expect(failureCode('net::ERR_HTTP2_PROTOCOL_ERROR at https://app.example/jobs?q=someone')).toBe('net::ERR_HTTP2_PROTOCOL_ERROR')
    expect(failureCode('something a page wrote')).toBe('failed')
    expect(failureCode(null)).toBe('failed')
  })

  it('counts each request once: sent, then ended by a status or a failure, and what never ended', () => {
    const tally = emptyTally()
    for (let i = 0; i < 44; i += 1) noteSent(tally, 'site')
    for (let i = 0; i < 39; i += 1) noteEnded(tally, 'site', '200')
    for (let i = 0; i < 3; i += 1) noteEnded(tally, 'site', '429')
    noteSent(tally, 'supabase rest')
    noteEnded(tally, 'supabase rest', '200')
    noteSent(tally, 'supabase auth')
    noteEnded(tally, 'supabase auth', 'net::ERR_ABORTED')
    expect(answersLine(tally)).toBe('site: 200 ×39, 429 ×3 · supabase auth: net::ERR_ABORTED ×1 · supabase rest: 200 ×1 · never answered: site ×2')
  })

  it('says so when nothing left the browser, and when everything answered', () => {
    expect(answersLine(emptyTally())).toBe('no request left the browser')
    const tally = emptyTally()
    noteSent(tally, 'site')
    noteEnded(tally, 'site', '200')
    expect(answersLine(tally)).toBe('site: 200 ×1')
  })

  it('says what the suite did itself: files it handed back from its own copy, and asks it made again', () => {
    const tally = emptyTally()
    noteSent(tally, 'site')
    noteEnded(tally, 'site', '200')
    expect(answersLine(tally, { kept: 0, askedAgain: 0 })).toBe('site: 200 ×1')
    expect(answersLine(tally, { kept: 296, askedAgain: 3 })).toBe("site: 200 ×1 · handed back from the runner's own copy ×296 · asked again after being held back ×3")
    expect(answersLine(tally, { kept: 0, askedAgain: 2 })).toBe('site: 200 ×1 · asked again after being held back ×2')
  })

  it('an end with no send before it (a request the listener joined late) never counts below nothing', () => {
    const tally = emptyTally()
    noteEnded(tally, 'site', '200')
    expect(answersLine(tally)).toBe('site: 200 ×1')
  })
})

describe('the smoke suite’s wiring for finding 483', () => {
  it('no test installs the app’s service worker', () => {
    expect(read('playwright.config.ts')).toMatch(/\n {4}serviceWorkers: 'block',\n/)
  })

  it('the fixture counts for every test and notes the line on a failed one alone', () => {
    const fixtures = read('e2e', 'fixtures.ts')
    expect(fixtures).toContain("context.on('request', onSent)")
    expect(fixtures).toContain("context.on('requestfinished', onFinished)")
    expect(fixtures).toContain("context.on('requestfailed', onFailed)")
    expect(fixtures).toContain('if (testInfo.status !== testInfo.expectedStatus) testInfo.annotations.push({ type: ANSWERS_ANNOTATION, description: answersLine(tally, ownCounts) })')
    expect(fixtures).toMatch(/howRequestsEnded: \[[\s\S]*\{ auto: true \},\n {2}\],/)
  })

  it('the quiet reporter prints that annotation and no other', () => {
    const reporter = read('src', 'test', 'smokeQuietReporter.ts')
    expect(reporter).toContain('result.annotations.filter((a) => a.type === ANSWERS_ANNOTATION)')
    expect(reporter.match(/annotations/g)).toHaveLength(1)
    expect(ANSWERS_ANNOTATION).toBe('How its requests ended')
  })
})
