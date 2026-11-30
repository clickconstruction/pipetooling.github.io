/**
 * What a customer's page says when its address carries no key (finding 556). The portal said the next step, *use the
 * exact link we sent you*; four other pages said only *This link is incomplete.* and left the person nowhere to go.
 * Every page reads this one line, so they cannot drift apart again.
 *
 * It is not `saidLinkIncomplete` of `gc/portalI18n.ts`: that is a sentence a function answers with, found by its exact
 * words, and it stays as the functions write it.
 */
export const LINK_MISSING_KEY = 'This link is missing its key. Please use the exact link we sent you.'
