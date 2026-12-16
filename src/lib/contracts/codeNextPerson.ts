/**
 * The next person on a handed-over device (finding 726, punch list #458). A Leader with no signal on the other
 * person's phone opens the signing code's page on their own device and hands it over. The owner's answer to call 12
 * asks for two people to sign one after the other on one device. After the first signature the page read *Thank you*
 * and offered only the way into the app: the next person's road was the address bar.
 *
 * So the code's page says where it came from as it hands on to the signing page, and the thank-you offers one press,
 * **Next person**, back to that code's page. The page opens new, with its boxes empty and nothing the browser
 * remembers (`inperson=1`). A code that has ended since says so there, as it does for anyone.
 *
 * What is kept is one pair for the tab, in the tab's own session storage: the signing link's token and the code's
 * token it came off. It is kept only for a page opened on our own device, which already holds the code. It is read
 * back only for that same signing link, so a paper signed by its own link never shows the press.
 *
 * Pure but for the two functions at the foot, which read and write this tab's session storage and never throw.
 */

/** The one key the tab keeps the pair under. */
export const CODE_NEXT_PERSON_KEY = 'pt:code-next-person:v1'

/** The press on the thank-you of a handed-over device, and the line under it. */
export const NEXT_PERSON_WORDS = {
  press: 'Next person',
  lead: 'Press it for someone else at the table. The page opens with its boxes empty.',
} as const

/** The signing link's token from the signing page's path, `/contract/accept?t=<token>`. '' when it holds none. */
export function acceptTokenOfPath(path: string): string {
  const at = path.indexOf('?')
  return at < 0 ? '' : (new URLSearchParams(path.slice(at + 1)).get('t') ?? '').trim()
}

/** The code's page for our own device, handed over: the address the press goes to. */
export function codeBackPath(codeToken: string): string {
  return `/contract/code?c=${encodeURIComponent(codeToken)}&inperson=1`
}

/** The pair to keep as the code's page hands on to the signing page, as a string. Null when either token is missing. */
export function nextPersonKept(acceptPath: string, codeToken: string): string | null {
  const t = acceptTokenOfPath(acceptPath)
  const c = codeToken.trim()
  return t && c ? JSON.stringify({ t, c }) : null
}

/** The code's page for the signing link a page was opened on, from the kept string. Null when it is another link's. */
export function nextPersonFrom(raw: string | null | undefined, acceptToken: string): string | null {
  let parsed: unknown = null
  try {
    parsed = raw ? JSON.parse(raw) : null
  } catch {
    parsed = null
  }
  const bag = (typeof parsed === 'object' && parsed !== null ? parsed : {}) as { t?: unknown; c?: unknown }
  const token = acceptToken.trim()
  if (!token || typeof bag.t !== 'string' || typeof bag.c !== 'string' || bag.t !== token || !bag.c.trim()) return null
  return codeBackPath(bag.c.trim())
}

// ── This tab's storage ────────────────────────────────────────────────────────────────────────────────────────────────

/** Keep where a handed-over signing page came from. A tab that cannot keep it only loses the press. */
export function keepNextPerson(acceptPath: string, codeToken: string): void {
  try {
    const kept = nextPersonKept(acceptPath, codeToken)
    if (kept) window.sessionStorage.setItem(CODE_NEXT_PERSON_KEY, kept)
  } catch {
    // Nothing is kept, and the thank-you is as it was.
  }
}

/** The code's page to go back to from the thank-you of this signing link, or null. */
export function nextPersonPath(acceptToken: string): string | null {
  try {
    return nextPersonFrom(window.sessionStorage.getItem(CODE_NEXT_PERSON_KEY), acceptToken)
  } catch {
    return null
  }
}
