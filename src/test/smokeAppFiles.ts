/**
 * The app's own files, asked of the host once a run (finding 483). The smoke suite opens a fresh browser for every
 * test, and one page of the app is about 300 files. GitHub Pages answered the runner's address with 429, *Too Many
 * Requests*: 69 of one run's 72 failed tries carried one, and the page then never drew. So a file whose name holds
 * its own hash is fetched once and kept on the runner's disk for every later test, and a 429 is waited out and
 * asked again, a few times.
 *
 * Pure, and read by `e2e/fixtures.ts`, which does the fetching and the keeping (held by `smokeAppFiles.test.ts`).
 */

/** How many times a request the host held back is asked again before its answer is handed to the page as it is. */
export const ASK_AGAIN_TIMES = 4

/** The longest one wait, whatever the host asks for: a test's own wait is 15 to 30 seconds. */
const LONGEST_WAIT_MS = 8_000

/**
 * True for a file Vite named with its content's hash (`/assets/Jobs-D07KHiyr.js`): the same name is the same
 * bytes for ever, so a copy can stand in for it. Never the page itself, `sw.js` or anything with a query.
 */
export function isHashedAppFile(url: URL): boolean {
  if (url.search !== '') return false
  return /^\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.(js|mjs|css|woff2?|svg|png|jpe?g|webp|wasm)$/.test(url.pathname)
}

/** True for a host this suite never stands in front of: Supabase answers for itself. */
export function isOwnAnswerHost(url: URL): boolean {
  return /\.supabase\.(co|in)$/.test(url.hostname)
}

/**
 * How long to wait before asking again, or null when the answer stands. Only *Too Many Requests* (429) and
 * *Service Unavailable* (503) are asked again. The host's `Retry-After` in seconds is kept when it names one,
 * else the wait doubles from one second; either way no longer than eight.
 */
export function askAgainAfterMs(status: number, retryAfter: string | null | undefined, asked: number): number | null {
  if (status !== 429 && status !== 503) return null
  if (asked >= ASK_AGAIN_TIMES) return null
  const named = Number(retryAfter)
  const wait = retryAfter != null && retryAfter.trim() !== '' && Number.isFinite(named) && named >= 0 ? named * 1000 : 1000 * 2 ** asked
  return Math.min(Math.max(wait, 250), LONGEST_WAIT_MS)
}

/** The name a kept file goes by on the disk: letters, digits and dashes of its host and path, so no path leaves the folder. */
export function keptFileName(url: URL): string {
  return `${url.hostname}${url.pathname}`.replace(/[^A-Za-z0-9.-]+/g, '_').slice(-180)
}

/** The headers a kept file is handed back with: its type, and nothing the host said about one moment. */
export function keptHeaders(headers: Readonly<Record<string, string>>): Record<string, string> {
  const type = headers['content-type']
  return type ? { 'content-type': type } : {}
}
