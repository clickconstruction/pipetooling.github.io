import { refusalPhone } from './portal/portalFailure'

/**
 * The signing page's words when its link does not load (`/contract/accept`, P5b-1 of GC mode's trade portal,
 * to-dos/gc-mode/mockups/portal-p5b.md on spike/gc-mode). A 404 from `get-contract-for-signer` is a link that no longer
 * works: a newer link replaced it (a resend, the sub portal's sign_link, a trade opening its paper from its portal), or
 * the paper was taken back. The page serves every signer, most with no portal, and a dead token cannot say whose paper
 * it was, so the words name neither.
 */
export const CONTRACT_LINK_GONE_WORDS = 'This link no longer works. A newer link may have replaced it. Ask the office for a new link.'

/** A link the function answered `code: 'expired'`. */
export const CONTRACT_LINK_EXPIRED_WORDS = 'This link has expired. Ask the office for a new link.'

/**
 * A job's paper built from settings that cannot be put together now (`code: 'paper_not_ready'`, punch list #389 step 3):
 * taken off the job, waiting on an attorney's read, or missing a wording. The signer cannot fix any of it, so the words
 * send them to the office. `_shared/clausePaper.ts` says the same sentence.
 */
export const CONTRACT_PAPER_NOT_READY_WORDS = 'This paper is not ready to sign yet. Ask the office that sent it.'

/**
 * The page's own words for a link that did not load: a dead link (404), an expired one (`code: 'expired'`) or a paper
 * that is not ready (`code: 'paper_not_ready'`).
 * Anything else is null, and the page reads the failure's class or the function's own known sentence
 * (`lib/portal/portalFailure.ts`, v2.5965), never other server text.
 */
export function contractLinkErrorWords(status: number, code?: string | null): string | null {
  if (status === 404) return CONTRACT_LINK_GONE_WORDS
  if (code === 'expired') return CONTRACT_LINK_EXPIRED_WORDS
  if (code === 'paper_not_ready') return CONTRACT_PAPER_NOT_READY_WORDS
  return null
}

/**
 * The office's number for a link that no longer works (punch list #471, step 4): a dead link (404) or an expired one,
 * when the answer carried the number. The page then offers **Call the office** under its words. A paper that is not
 * ready keeps its own sentence and gets no number: the office that sent it is already named there.
 */
export function contractLinkOfficePhone(status: number, code: string | null | undefined, body: unknown): string | null {
  if (status !== 404 && code !== 'expired') return null
  return refusalPhone(body)
}
