/**
 * Whether the signer's page, the signing and the PDF fill a plain paper's blanks on prod (punch list #457, step 2).
 * They do since v2.9066's three deploys were proved on the signing road, so this is true, and the app holds a paper
 * only for a blank that has no value (`blankSendHold.ts`). Turned to false, the app sends no paper that holds a blank
 * at all: that is the way back if the functions ever stop filling them.
 *
 * It is the app's alone, and sits apart from the blanks' kernel on purpose: that kernel is copied to the edge
 * functions byte for byte, so a switch kept there would owe three deploys on the signing road each time it turned.
 */
export const PLAIN_BLANKS_ARE_FILLED = true
