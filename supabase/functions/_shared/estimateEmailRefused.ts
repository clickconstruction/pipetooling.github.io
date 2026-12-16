/**
 * The words for an estimate's first send whose email the mail service refused (finding 1078). Pure, so the app's tests
 * hold them (`src/lib/estimates/estimateEmailRefused.test.ts`).
 *
 * `send-estimate-to-customer` turns the estimate's link on before it mails, since the email carries the link. When the
 * mail service then refused the address, the function used to answer *ok* with the service's raw words, and the page
 * read *Sent* and *The link went to …* though no email had left. Now the function puts the estimate back to a draft and
 * answers no with these words: what did not go and to whom, the service's reason without its manual, and the move.
 */

/** No more of the service's words than this: a reason, not a page. */
const REASON_MAX = 200

/**
 * The mail service's reason as a person reads it: its sentences without code marks, without the one that points at its
 * documentation, and cut at a sentence when it runs long. Empty when the service gave none.
 */
export function mailRefusalReason(raw: string | null | undefined): string {
  const plain = String(raw ?? '').replace(/`/g, '').replace(/\s+/g, ' ').trim()
  if (!plain) return ''
  // A sentence ends at a stop with a space after it, so an address or a domain inside one is never cut.
  const sentences = plain.split(/(?<=[.!?])\s+/)
  let out = ''
  for (const s of sentences) {
    const sentence = s.trim()
    if (!sentence || /documentation/i.test(sentence)) continue
    const next = out ? `${out} ${sentence}` : sentence
    if (next.length > REASON_MAX && out) break
    out = next
  }
  if (out.length > REASON_MAX) out = `${out.slice(0, REASON_MAX - 1).trimEnd()}…`
  return /[.!?…]$/.test(out) || !out ? out : `${out}.`
}

/** The refusal the function answers, and the page shows: the estimate did not go and is a draft again. */
export function estimateEmailRefusedWords(to: string, raw: string | null | undefined): string {
  const reason = mailRefusalReason(raw)
  const head = `The email to ${to} did not go, so the estimate is still a draft.`
  const why = reason ? `The mail service said: ${reason}` : 'The mail service gave no reason.'
  return `${head} ${why} Check the address and send again.`
}

/** The code the refusal carries, so a caller can tell it from every other no. */
export const ESTIMATE_EMAIL_REFUSED_CODE = 'email_refused'
