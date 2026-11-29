/**
 * How the requests of one smoke test ended, as counts (finding 483). On CI the suite keeps no trace and no picture
 * of the live page (finding 489), so a page that never came up left nothing to read: 30 of one run's 33 failed tries
 * ran their whole wait and the log could not say why. This counts each request by where it went and how it ended:
 * a status, a failure, or no answer by the end of the test. A failed test prints the one line.
 *
 * The log is public, so the line holds no URL, no path past an API's name, no query and no word of a page: a kind
 * (`site`, `supabase rest`), a status or Chromium's own error code, and a count.
 *
 * Pure, and read by `e2e/fixtures.ts` and `smokeQuietReporter.ts` (held by `smokeAnswers.test.ts`).
 */

/** The annotation a failed test carries its line under; the quiet reporter prints this type and no other. */
export const ANSWERS_ANNOTATION = 'How its requests ended'

/** Where a request went: the site itself, one of Supabase's APIs by name, or anywhere else. Never a path or a query. */
export function answerKind(url: URL, siteOrigin: string): string {
  if (url.origin === siteOrigin) return 'site'
  if (/\.supabase\.(co|in)$/.test(url.hostname)) {
    const api = url.pathname.split('/').filter(Boolean)[0] ?? ''
    return /^(auth|rest|functions|storage|realtime)$/.test(api) ? `supabase ${api}` : 'supabase'
  }
  return 'elsewhere'
}

/** Chromium's error code alone (`net::ERR_ABORTED`); anything else a failure says is left out. */
export function failureCode(errorText: string | null | undefined): string {
  const code = /net::ERR_[A-Z0-9_]+/.exec(errorText ?? '')
  return code ? code[0] : 'failed'
}

export interface AnswerTally {
  /** `${kind} ${status or code}` to how many. */
  ended: Map<string, number>
  /** Requests sent and not yet ended, by kind. */
  out: Map<string, number>
}

export function emptyTally(): AnswerTally {
  return { ended: new Map(), out: new Map() }
}

const bump = (map: Map<string, number>, key: string, by: number) => {
  const next = (map.get(key) ?? 0) + by
  if (next > 0) map.set(key, next)
  else map.delete(key)
}

/** A request left the browser. */
export function noteSent(tally: AnswerTally, kind: string): void {
  bump(tally.out, kind, 1)
}

/** A request ended: `how` is its status (`200`) or its failure's code. */
export function noteEnded(tally: AnswerTally, kind: string, how: string): void {
  bump(tally.out, kind, -1)
  bump(tally.ended, `${kind} ${how}`, 1)
}

/** What the suite did itself with the app's own files in one test (`smokeAppFiles.ts`): how many it handed back from the runner's disk, and how many times it asked the host again after being held back. */
export interface OwnCounts {
  kept: number
  askedAgain: number
}

/**
 * The one line: every kind with how its requests ended, the usual answers first, then what never answered, then
 * what the suite did itself.
 * `site: 200 ×41, 429 ×3 · supabase rest: 200 ×12 · never answered: site ×2 · asked again after being held back ×3`.
 */
export function answersLine(tally: AnswerTally, own: OwnCounts = { kept: 0, askedAgain: 0 }): string {
  const byKind = new Map<string, string[]>()
  for (const [key, n] of [...tally.ended].sort(([a], [b]) => a.localeCompare(b))) {
    const cut = key.lastIndexOf(' ')
    const kind = key.slice(0, cut)
    byKind.set(kind, [...(byKind.get(kind) ?? []), `${key.slice(cut + 1)} ×${n}`])
  }
  const bits = [...byKind].map(([kind, ends]) => `${kind}: ${ends.join(', ')}`)
  const out = [...tally.out].sort(([a], [b]) => a.localeCompare(b)).map(([kind, n]) => `${kind} ×${n}`)
  if (out.length) bits.push(`never answered: ${out.join(', ')}`)
  if (own.kept > 0) bits.push(`handed back from the runner's own copy ×${own.kept}`)
  if (own.askedAgain > 0) bits.push(`asked again after being held back ×${own.askedAgain}`)
  return bits.length ? bits.join(' · ') : 'no request left the browser'
}
