/**
 * Whether the signer's page, the signing and the PDF fill a plain paper's blanks on prod yet (punch list #457,
 * step 2). While false, the app sends no paper that holds a blank (`sendHoldForBlanks` in `plainPaperBlanks.ts`).
 *
 * It is the app's alone, and sits apart from the blanks' kernel on purpose: that kernel is copied to the edge
 * functions byte for byte, so a switch kept there would owe three deploys on the signing road each time it turned.
 */
export const PLAIN_BLANKS_ARE_FILLED = false
