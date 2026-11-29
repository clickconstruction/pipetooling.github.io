import { readFileSync } from 'node:fs'
import type { FullConfig, FullResult, Suite, TestCase, TestResult } from '@playwright/test/reporter'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { quietSmokeError } from './smokeQuietErrors'
import QuietListReporter from './smokeQuietReporter'

const ESC = String.fromCharCode(27)

/** A failed wait as Playwright 1.61 words it, with made-up page words in every place the page writes. */
const FAILED_WAIT = [
  'Error: expect(locator).toContainText(expected) failed',
  '',
  "Locator: locator('main')",
  'Expected substring: "Specific Work"',
  `Received string:    "ZZ Test Builders${ESC}[2m owes $1,234.56${ESC}[22m"`,
  'Timeout: 30000ms',
  '',
  'Call log:',
  '  - Expect "toContainText" with timeout 30000ms',
  "  - waiting for locator('main')",
  '    2 × locator resolved to <main class="appMain">…</main>',
  '      - unexpected value "Loading…"',
  '    - locator resolved to <main class="appMain">…</main>',
  '    - unexpected value "ZZ Test Builders owes $1,234.56"',
].join('\n')

describe('the smoke log’s words for a failed test (finding 484)', () => {
  it('keeps what failed, the locator, what was expected, the timeout and what was waited on', () => {
    expect(quietSmokeError(FAILED_WAIT).split('\n')).toEqual([
      'Error: expect(locator).toContainText(expected) failed',
      "Locator: locator('main')",
      'Expected substring: "Specific Work"',
      'Timeout: 30000ms',
      'Call log:',
      '- Expect "toContainText" with timeout 30000ms',
      "- waiting for locator('main')",
      "(5 lines the page wrote left out: the run's report holds them)",
    ])
  })

  it('prints none of the page’s words and none of its markup', () => {
    const quiet = quietSmokeError(FAILED_WAIT)
    for (const word of ['ZZ Test Builders', '$1,234.56', 'Loading…', 'Received', 'unexpected value', 'resolved to', '<main']) expect(quiet).not.toContain(word)
    expect(quiet).not.toContain(ESC)
  })

  it('leaves out the page’s errors a toEqual prints, keeping the check’s own line', () => {
    const quiet = quietSmokeError(['Error: expect(received).toEqual(expected) // deep equality', '', '- Expected  - 0', '+ Received  + 1', '', '- Array []', '+ Array [', '+   "TypeError: ZZ Test Hand is not a function",', '+ ]'].join('\n'))
    expect(quiet).not.toContain('ZZ Test Hand')
    expect(quiet.split('\n')[0]).toBe('Error: expect(received).toEqual(expected) // deep equality')
  })

  it('a timeout of the test itself reads whole: nothing in it is the page’s', () => {
    expect(quietSmokeError("Test timeout of 90000ms exceeded.\n\nError: locator.click: Test timeout of 90000ms exceeded.\nCall log:\n  - waiting for getByRole('button', { name: 'Manage Parts' })")).toBe(
      "Test timeout of 90000ms exceeded.\nError: locator.click: Test timeout of 90000ms exceeded.\nCall log:\n- waiting for getByRole('button', { name: 'Manage Parts' })",
    )
  })
})

describe('the smoke suite’s CI log goes through the quiet reporter', () => {
  const config = readFileSync('playwright.config.ts', 'utf8')
  const reporter = readFileSync('src/test/smokeQuietReporter.ts', 'utf8')

  it('the config names it for CI, in place of Playwright’s own list', () => {
    expect(config).toContain("['./src/test/smokeQuietReporter.ts']")
    expect(config).not.toMatch(/process\.env\.CI \? \[\['list'\]/)
  })

  it('the reporter prints a failure only through quietSmokeError, and never a test’s own output', () => {
    expect(reporter).toContain("from './smokeQuietErrors'")
    expect(reporter).toContain('quietSmokeError(')
    expect(reporter).not.toMatch(/\.message\)?\s*\)\s*$/m)
    expect(reporter).not.toMatch(/onStdOut|onStdErr/)
  })
})

/**
 * The reporter itself, driven as Playwright drives one, with stand-ins for a run of three tests: one passes, one
 * fails its first try and passes its second, one fails. What it prints is the whole of the public log's test lines.
 */
describe('the quiet list reporter, driven through a run', () => {
  afterEach(() => vi.restoreAllMocks())

  const test = (title: string, outcome: ReturnType<TestCase['outcome']>) => ({ titlePath: () => ['', 'chromium', 'e2e/jobs-tabs.spec.ts', title], outcome: () => outcome }) as unknown as TestCase
  const result = (status: TestResult['status'], retry: number, message?: string, annotations: TestResult['annotations'] = []) =>
    ({ status, retry, duration: 1234, errors: message ? [{ message }] : [], annotations }) as unknown as TestResult

  it('prints each test’s line, a failure’s kept lines alone, and the counts with the failed and flaky by name', () => {
    const printed: string[] = []
    vi.spyOn(console, 'log').mockImplementation((line?: unknown) => void printed.push(String(line ?? '')))
    const passes = test('tab reports cold-loads', 'expected')
    const flaky = test('tab parts cold-loads', 'flaky')
    const fails = test('tab billing cold-loads', 'unexpected')
    const reporter = new QuietListReporter()
    expect(reporter.printsToStdio()).toBe(true)
    reporter.onBegin({} as FullConfig, { allTests: () => [passes, flaky, fails] } as unknown as Suite)
    reporter.onTestEnd(passes, result('passed', 0))
    reporter.onTestEnd(flaky, result('failed', 0, FAILED_WAIT))
    reporter.onTestEnd(flaky, result('passed', 1))
    // A failed test carries the fixture's count of how its requests ended, beside an annotation of another kind.
    const notes = [
      { type: 'How its requests ended', description: 'site: 200 ×14, 429 ×3 · never answered: site ×2' },
      { type: 'Held back from Google', description: 'maps.googleapis.com ×2' },
    ]
    reporter.onTestEnd(fails, result('timedOut', 0, FAILED_WAIT, notes))
    reporter.onEnd({ status: 'failed' } as FullResult)
    const log = printed.join('\n')

    expect(printed[0]).toBe('Running 3 tests')
    expect(log).toContain('  ✓ chromium › e2e/jobs-tabs.spec.ts › tab reports cold-loads (1.2s)')
    expect(log).toContain('  ✘ chromium › e2e/jobs-tabs.spec.ts › tab parts cold-loads (1.2s)')
    expect(log).toContain('  ✓ chromium › e2e/jobs-tabs.spec.ts › tab parts cold-loads (retry #1) (1.2s)')
    expect(log).toContain('      Expected substring: "Specific Work"')
    expect(log).toContain('  1 failed\n    chromium › e2e/jobs-tabs.spec.ts › tab billing cold-loads')
    expect(log).toContain('  1 flaky\n    chromium › e2e/jobs-tabs.spec.ts › tab parts cold-loads')
    expect(log).toMatch(/ {2}1 passed \(\d+\.\dm\), the run failed/)
    // The count of how the failed test's requests ended, under its error, and no other annotation.
    expect(printed).toContain('      How its requests ended: site: 200 ×14, 429 ×3 · never answered: site ×2')
    expect(printed.indexOf('      How its requests ended: site: 200 ×14, 429 ×3 · never answered: site ×2')).toBeGreaterThan(printed.indexOf('  ✘ chromium › e2e/jobs-tabs.spec.ts › tab billing cold-loads (1.2s)'))
    expect(log).not.toContain('Held back from Google')
    expect(log.match(/How its requests ended/g)).toHaveLength(1)
    // And nothing the page said, anywhere in the log.
    for (const word of ['ZZ Test Builders', '$1,234.56', 'Loading…', 'Received', 'unexpected value', '<main']) expect(log).not.toContain(word)
  })
})
