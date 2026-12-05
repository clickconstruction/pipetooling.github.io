/**
 * The Scan a label page's typed code (punch list #294, v2.6799). Until v2.7379 this file also kept the last box a phone
 * scanned for a day, so the bare `/b` page could search that box's site; what is in a box needs a sign-in now, and
 * nothing is kept on the phone.
 */

/**
 * A letter a person reads on a label where a digit is printed (finding 897). A code is the numbers 0 to 9 and the
 * letters A to F, so none of these letters is ever a code's own: a typed O is the label's 0, and an I or an L its 1.
 */
const READ_AS_DIGIT: Record<string, string> = { O: '0', I: '1', L: '1' }

/** What was typed, as a code is written: letters and digits only, capitals, a letter read for a digit put right. */
function typedCodeClean(raw: string): string {
  return raw
    .replace(/[^0-9a-z]/gi, '')
    .toUpperCase()
    .replace(/[OIL]/g, (c) => READ_AS_DIGIT[c] ?? c)
}

/** The code as a person types it into the box on the Scan a label page: capitals, the dash put in after four. */
export function typedCodeWords(raw: string): string {
  const c = typedCodeClean(raw).slice(0, 8)
  return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c
}

/** What Scan a label was handed: a code's eight characters, nothing, something short, or eight that no code holds. */
export type TypedCode = { kind: 'code'; code: string } | { kind: 'empty' } | { kind: 'short' } | { kind: 'not_a_code' }

/** Eight of a code's own characters are a code, with or without its dash. Fewer is not one yet. */
export function readTypedCode(raw: string): TypedCode {
  const clean = typedCodeClean(raw)
  if (!clean) return { kind: 'empty' }
  if (clean.length < 8) return { kind: 'short' }
  return /^[0-9A-F]{8}$/.test(clean) ? { kind: 'code', code: clean } : { kind: 'not_a_code' }
}

/** Under the field when too few characters were typed. */
export const TYPED_CODE_SHORT_WORDS = 'Type all eight characters under the QR code.'
/** Under the field when all eight are there and one is a character no code uses (finding 897). */
export const TYPED_CODE_NOT_A_CODE_WORDS = 'A code uses only the numbers 0 to 9 and the letters A to F. Check it against the label.'

/** The red line for what was typed. Null for a code. */
export function typedCodeSlip(read: TypedCode): string | null {
  if (read.kind === 'code') return null
  return read.kind === 'not_a_code' ? TYPED_CODE_NOT_A_CODE_WORDS : TYPED_CODE_SHORT_WORDS
}
