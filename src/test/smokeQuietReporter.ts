import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter'
import { ANSWERS_ANNOTATION } from './smokeAnswers'
import { quietSmokeError } from './smokeQuietErrors'

/**
 * The smoke suite's log on CI (finding 484): Playwright's list, less the page's words. The log of a public repo's run
 * is public, and the list printed each failed wait's *Received string* and call log, which is what the live page said.
 * Each test prints its line as it ends, a failure prints only what `quietSmokeError` keeps, and the end gives the
 * counts with the failed and flaky tests by name. A test's own output is not printed. The HTML report is unchanged.
 * A failed test also prints how its requests ended (finding 483, `smokeAnswers.ts`): kinds, statuses and counts,
 * which the fixture wrote and no page did.
 *
 * It lives here and not in `e2e/`, where every file must be a spec that takes `test` from the fixture.
 */
const name = (test: TestCase) => test.titlePath().filter(Boolean).join(' › ')
const indent = (text: string, by: string) => text.split('\n').map((line) => by + line).join('\n')

export default class QuietListReporter implements Reporter {
  private tests: TestCase[] = []
  private started = Date.now()

  printsToStdio(): boolean {
    return true
  }

  onBegin(_config: FullConfig, suite: Suite): void {
    this.tests = suite.allTests()
    this.started = Date.now()
    console.log(`Running ${this.tests.length} tests`)
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const mark = result.status === 'passed' ? '✓' : result.status === 'skipped' ? '-' : '✘'
    const retry = result.retry > 0 ? ` (retry #${result.retry})` : ''
    console.log(`  ${mark} ${name(test)}${retry} (${(result.duration / 1000).toFixed(1)}s)`)
    if (result.status === 'passed' || result.status === 'skipped') return
    for (const error of result.errors) console.log(indent(quietSmokeError(error.message ?? error.value ?? ''), '      '))
    for (const note of result.annotations.filter((a) => a.type === ANSWERS_ANNOTATION)) console.log(`      ${note.type}: ${note.description ?? ''}`)
  }

  onEnd(result: FullResult): void {
    const by = (outcome: ReturnType<TestCase['outcome']>) => this.tests.filter((t) => t.outcome() === outcome)
    const failed = by('unexpected')
    const flaky = by('flaky')
    console.log('')
    if (failed.length > 0) console.log(`  ${failed.length} failed\n${failed.map((t) => `    ${name(t)}`).join('\n')}`)
    if (flaky.length > 0) console.log(`  ${flaky.length} flaky\n${flaky.map((t) => `    ${name(t)}`).join('\n')}`)
    const skipped = by('skipped').length
    if (skipped > 0) console.log(`  ${skipped} skipped`)
    console.log(`  ${by('expected').length} passed (${((Date.now() - this.started) / 60000).toFixed(1)}m), the run ${result.status}`)
  }
}
