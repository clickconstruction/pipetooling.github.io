/**
 * What the smoke suite's log says about a failed test (finding 484). The suite signs in to the live site, and its log
 * on GitHub is public: Playwright's own list printed each failed wait's *Received string* and every *unexpected value*
 * of its call log, which is the page's words, a Pipeline money figure among them. This keeps only the lines the spec
 * itself wrote: what failed, the locator, what was expected, the timeout and what was waited on. Everything the page
 * said is left out. The full failure stays in the run's report, for whoever opens it.
 *
 * Pure, and read by `smokeQuietReporter.ts` (held by `smokeQuietErrors.test.ts`).
 */

/** The lines of a failure that come from the spec, never from the page. Anything else is dropped. */
const KEPT_LINE = [
  /^Error: /, // what failed: `expect(locator).toContainText(expected) failed`, `locator.click: Test timeout …`
  /^TimeoutError: /,
  /^Test timeout of /,
  /^Locator: /, // the spec's own locator
  /^Expected( substring| pattern| string)?: /, // the spec's own words
  /^Timeout: /,
  /^Call log:$/,
  /^- Expect "/, // the call log's first line: which check, and how long it waits
  /^- waiting for /, // what it waited on, by the spec's own locator
]

/** Playwright colours its output; a kept line is matched and printed without them. */
const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')

/** A failure's message, with every line the page could have written left out, and how many were left out. */
export function quietSmokeError(message: string): string {
  const lines = message.replace(COLOUR, '').split('\n')
  const kept: string[] = []
  let dropped = 0
  for (const raw of lines) {
    const line = raw.trim()
    if (line === '') continue
    if (KEPT_LINE.some((rule) => rule.test(line))) kept.push(line)
    else dropped += 1
  }
  if (dropped > 0) kept.push(`(${dropped} ${dropped === 1 ? 'line' : 'lines'} the page wrote left out: the run's report holds them)`)
  return kept.join('\n')
}
