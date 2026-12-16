/**
 * Check my connection (v2.9273): the words and the sums behind the press at Settings → Advanced.
 *
 * A slow report used to arrive as "the app is slow" and nothing else. The press times four things from the person's
 * own browser, three tries each, and says in one sentence whether the slow part is their connection or the app's own
 * reads. The report is plain lines the person copies and pastes where they choose. Nothing is kept and nothing is
 * sent: this file is pure, and `connectionCheckIo.ts` only reads.
 *
 * The report names no person: times, the browser, the build, the role and the hour.
 */

/** The four things timed, in the order they run and draw. */
export const CHECK_LINE_KEYS = ['site', 'api', 'smallRead', 'bidBoard'] as const
export type CheckLineKey = (typeof CHECK_LINE_KEYS)[number]

/** Tries for each line. The middle one is the line's time, so one stray slow try does not name the verdict. */
export const CHECK_TRIES = 3
/** No try waits longer than this. A try that has not landed by then reads *did not answer*. */
export const CHECK_TRY_TIMEOUT_MS = 10_000
/** Under this a try is fast. */
export const FAST_UNDER_MS = 1_000
/** Over this a try is very slow. Between the two it is slow. */
export const VERY_SLOW_OVER_MS = 3_000

export type CheckSpeed = 'fast' | 'slow' | 'very_slow' | 'none'

/** One line's tries, in the order they ran. `null` is a try that did not answer in time, or failed. */
export interface CheckLine {
  key: CheckLineKey
  tries: ReadonlyArray<number | null>
}

export const CHECK_LINE_LABELS: Record<CheckLineKey, string> = {
  site: 'The site',
  api: 'The API',
  smallRead: 'A small read',
  bidBoard: "The Bid Board's read",
}

/** What each line is, for the person who has never seen the word API. */
export const CHECK_LINE_HINTS: Record<CheckLineKey, string> = {
  site: 'One small file from the site.',
  api: 'The server the app talks to, with no data read.',
  smallRead: 'Your own account row, read from the database.',
  bidBoard: 'The same list of bids the Bid Board reads.',
}

export const CHECK_SPEED_WORDS: Record<CheckSpeed, string> = {
  fast: 'fast',
  slow: 'slow',
  very_slow: 'very slow',
  none: 'did not answer',
}

export const CHECK_PRESS_LABEL = 'Check my connection'
export const CHECK_AGAIN_LABEL = 'Check again'
export const CHECK_COPY_LABEL = 'Copy the report'
export const CHECK_COPIED_WORDS = 'Copied. Paste it in a message to the office.'
export const CHECK_COPY_FAILED_WORDS = 'Could not copy. Select the lines below and copy them by hand.'
export const CHECK_LEAD_WORDS = 'Is the app slow for you? This times the site and the app from your browser. It takes under a minute, changes nothing and sends nothing.'
export const CHECK_REPORT_TITLE = 'PipeTooling connection check'

export function speedOf(ms: number | null): CheckSpeed {
  if (ms == null) return 'none'
  if (ms < FAST_UNDER_MS) return 'fast'
  if (ms <= VERY_SLOW_OVER_MS) return 'slow'
  return 'very_slow'
}

/** "0.3 s". Tenths of a second, because nobody feels a millisecond. Under a tenth still reads 0.1 s, never 0.0 s. */
export function secondsWords(ms: number): string {
  const tenths = Math.max(1, Math.round(ms / 100))
  return `${(tenths / 10).toFixed(1)} s`
}

/**
 * A line's middle try and its slowest. A try that did not answer counts as slower than any that did, so two of
 * three unanswered tries make the middle one unanswered too, and one unanswered try makes the slowest unanswered.
 */
export function summarizeTries(tries: ReadonlyArray<number | null>): { middle: number | null; slowest: number | null } {
  if (tries.length === 0) return { middle: null, slowest: null }
  const sorted = [...tries].sort((a, b) => (a ?? Infinity) - (b ?? Infinity))
  return { middle: sorted[Math.floor((sorted.length - 1) / 2)] ?? null, slowest: sorted[sorted.length - 1] ?? null }
}

export function lineSpeed(line: CheckLine): CheckSpeed {
  return speedOf(summarizeTries(line.tries).middle)
}

/** The value a line draws: "0.3 s", or the words for no answer. */
export function lineTimeWords(line: CheckLine): string {
  const { middle } = summarizeTries(line.tries)
  return middle == null ? CHECK_SPEED_WORDS.none : secondsWords(middle)
}

/** "slowest try 0.5 s", or that a try did not answer. */
export function lineSlowestWords(line: CheckLine): string {
  const { slowest } = summarizeTries(line.tries)
  return slowest == null ? 'one try did not answer' : `slowest try ${secondsWords(slowest)}`
}

/** One line of the copied report: "The site: 0.3 s · fast · slowest try 0.5 s". */
export function lineReportWords(line: CheckLine): string {
  const speed = lineSpeed(line)
  const head = `${CHECK_LINE_LABELS[line.key]}: ${lineTimeWords(line)}`
  if (speed === 'none') return head
  return `${head} · ${CHECK_SPEED_WORDS[speed]} · ${lineSlowestWords(line)}`
}

export type CheckVerdictKind = 'all_fast' | 'connection' | 'app_reads'

export interface CheckVerdict {
  kind: CheckVerdictKind
  words: string
}

/**
 * The one sentence on top. The site and the API touch no table of ours, so when either is slow the cause is the road
 * between the person and the servers. When both are fast and a read is slow, the road is fine and the reads are ours.
 */
export function checkVerdict(lines: ReadonlyArray<CheckLine>): CheckVerdict {
  const slow = (key: CheckLineKey) => {
    const line = lines.find((l) => l.key === key)
    return line != null && lineSpeed(line) !== 'fast' ? line : null
  }
  const road = slow('site') ?? slow('api')
  if (road) {
    const what = road.key === 'site' ? 'The site itself' : 'The server the app talks to'
    const { middle } = summarizeTries(road.tries)
    const tail = middle == null ? `${what} did not answer.` : `${what} took ${secondsWords(middle)} to answer.`
    return { kind: 'connection', words: `Your connection is slow. ${tail}` }
  }
  if (slow('smallRead') ?? slow('bidBoard')) {
    return { kind: 'app_reads', words: "Your connection is fine. The app's own reads are slow. Send this report to the office." }
  }
  return { kind: 'all_fast', words: 'Everything answered fast from here.' }
}

/** What the report says about where it was run. No name, no email, no job, no figure. */
export interface CheckFacts {
  /** The browser and device, as the browser names itself. */
  browser: string
  /** The build the tab is running, or null when the build carries none. */
  build: string | null
  /** The connection kind where the browser gives one ("4g", "wifi"). */
  connection: string | null
  /** The hour with its zone, already in words. */
  when: string
  role: string | null
}

export function factLines(facts: CheckFacts): Array<{ label: string; value: string }> {
  return [
    { label: 'Build', value: facts.build ?? 'not known' },
    { label: 'Role', value: facts.role ?? 'not known' },
    { label: 'Connection', value: facts.connection ?? 'the browser does not say' },
    { label: 'Checked', value: facts.when },
    { label: 'Browser', value: facts.browser || 'not known' },
  ]
}

/** The plain lines **Copy the report** puts on the clipboard. */
export function reportText(lines: ReadonlyArray<CheckLine>, facts: CheckFacts): string {
  return [
    CHECK_REPORT_TITLE,
    checkVerdict(lines).words,
    '',
    ...lines.map(lineReportWords),
    `Each line is the middle of ${CHECK_TRIES} tries.`,
    '',
    ...factLines(facts).map((f) => `${f.label}: ${f.value}`),
  ].join('\n')
}

/** "Checking the site, 1 of 4…" while the tries run. */
export function progressWords(key: CheckLineKey, keys: ReadonlyArray<CheckLineKey>): string {
  const at = keys.indexOf(key) + 1
  const label = CHECK_LINE_LABELS[key]
  return `Checking ${label.charAt(0).toLowerCase()}${label.slice(1)}, ${at} of ${keys.length}…`
}
