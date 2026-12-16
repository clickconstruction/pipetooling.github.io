/**
 * The estimate's accept page's own words for a link it cannot read (`/estimate/accept`). The page is the customer's,
 * signed out, so each sentence ends in what to do next: the estimate came by email, and the office sends a fresh link.
 *
 * Finding 963: an address with no code read *This link is missing required information.* and stopped there, with
 * nothing to press and nothing to do.
 */

/** The next step for a customer whose link does not open. */
export const ESTIMATE_FRESH_LINK_WORDS = 'Reply to our email or call the office and we will send a fresh one.'

/** An answer coded `expired`, on the load and on a send. */
export const ESTIMATE_LINK_EXPIRED_WORDS = `This link has expired. ${ESTIMATE_FRESH_LINK_WORDS}`

/** An address that came with no code: the page has nothing to ask the office's function for. */
export const ESTIMATE_LINK_MISSING_WORDS = `This link is missing required information. ${ESTIMATE_FRESH_LINK_WORDS}`
