/**
 * The blanks a plain paper may hold (punch list #457, step 2, its first piece). Pure: no React, no supabase, no clock.
 *
 * A plain paper in the Contract library prints its body as written. The company's secrecy papers are fixed words with
 * a few things that differ from site to site and signer to signer: the code name, the site's contact, the signer's
 * name, a day. Until now those were plain words in brackets that nobody filled.
 *
 * A blank is written as a key in braces, `{code_name}`, the mark a clause of a built paper already uses
 * (`fillBlanks` in `paperSettings.ts`). The keys are one short list the app knows, so nobody invents one: the form
 * puts a blank in with a press (`insertBlank`). Braces round any other word stay plain words, and `otherBraces`
 * names them so the form can say so.
 *
 * **A blank is filled when the paper is read, never onto a copy's words.** A copy takes the library's words whole at
 * the send, and the database matches them to a kept wording of the paper. Filled words would match none. So the words
 * stay as the library's, and the values sit beside them.
 *
 * **Nobody signs a paper that shows braces.** Until the signer's page, the signing and the PDF fill blanks
 * (`PLAIN_BLANKS_ARE_FILLED`, the app's own switch in `plainBlanksLive.ts`), a paper that holds a blank is held at
 * the send (`sendHoldForBlanks`) and the signing page refuses to show it (`showsUnfilledBlank`).
 *
 * This file is copied to the edge functions that fill blanks (`supabase/functions/_shared/plainPaperBlanks.ts`, held
 * byte for byte by a test), so a change here is a change to each of them and owes their deploys. Keep it free of
 * imports, and keep what only the app decides, the switch above among it, out of it.
 */

/** Where a blank's value comes from, and so where a person goes to set one that is missing. */
export type BlankSource = 'company' | 'signer' | 'site' | 'base'

export interface PlainBlank {
  /** The key in braces: `{code_name}`. */
  key: string
  /** The blank's name, on the press that adds it and wherever it is named. */
  label: string
  /** What fills it, in a few words, for the form. */
  says: string
  source: BlankSource
}

/** Every blank the app fills, in the order the form offers them. A key is never renamed: papers hold it. */
export const PLAIN_BLANKS: readonly PlainBlank[] = [
  { key: 'company_name', label: 'Our company’s name', says: 'The company’s legal name, from its settings.', source: 'company' },
  { key: 'outside_paper_goes_to', label: 'Who an outside paper goes to', says: 'A name or a title, from the company’s settings.', source: 'company' },
  { key: 'signer_name', label: 'The signer’s name', says: 'The person who signs, or the outside company.', source: 'signer' },
  { key: 'signer_title', label: 'The signer’s title', says: 'The title of the person who signs for an outside company.', source: 'signer' },
  { key: 'code_name', label: 'The code name', says: 'The site’s code name, from the site.', source: 'site' },
  { key: 'site_address', label: 'The site’s address', says: 'The site’s address, when the paper prints it.', source: 'site' },
  { key: 'site_contact_name', label: 'The site contact’s name', says: 'The company’s contact for the site.', source: 'site' },
  { key: 'site_contact_phone', label: 'The site contact’s phone', says: 'That contact’s phone number.', source: 'site' },
  { key: 'base_signed_on', label: 'The day the base was signed', says: 'The day this person signed the base agreement.', source: 'base' },
] as const

const BY_KEY = new Map(PLAIN_BLANKS.map((b) => [b.key, b]))
/** A key in braces, as a built paper's clause writes one. */
const MARK = /\{([a-z][a-z0-9_]{0,39})\}/g

export const BLANK_WORDS = {
  add: 'Add a blank',
  /** Over the blanks a paper holds, in the form. */
  heading: 'Blanks in this paper',
  /** In a preview, where nothing fills a blank yet. */
  notSet: (label: string): string => `${label}, not set`,
  /** Under the box, for braces the app does not fill. */
  other: (words: ReadonlyArray<string>): string => `The app fills no blank named ${words.join(', ')}. It prints as typed.`,
  /** Why a paper with a blank is not sent yet. */
  holdSend: 'This paper holds a blank, and a signer’s page does not fill blanks yet. It cannot be sent until it does.',
  /** What a send says when a blank has no value, once blanks are filled. */
  missing: (labels: ReadonlyArray<string>): string => `Set ${labels.join(', ')} first. The paper prints it.`,
} as const

/** A blank's mark, as it is written in a paper's body. */
export function blankMark(key: string): string {
  return `{${key}}`
}

/** The blank of a key, or null for a key the app does not fill. */
export function plainBlank(key: string): PlainBlank | null {
  return BY_KEY.get(key) ?? null
}

/** The blanks a body holds, each once, in the order they first appear. */
export function blanksIn(body: string | null | undefined): PlainBlank[] {
  const out: PlainBlank[] = []
  for (const m of (body ?? '').matchAll(MARK)) {
    const blank = BY_KEY.get(m[1] ?? '')
    if (blank && !out.includes(blank)) out.push(blank)
  }
  return out
}

export function hasBlanks(body: string | null | undefined): boolean {
  return blanksIn(body).length > 0
}

/** Braces of a key's shape that name no blank the app fills, each once: they print as typed. */
export function otherBraces(body: string | null | undefined): string[] {
  const out: string[] = []
  for (const m of (body ?? '').matchAll(MARK)) {
    const key = m[1] ?? ''
    if (!BY_KEY.has(key) && !out.includes(m[0])) out.push(m[0])
  }
  return out
}

/** A body with a blank put in where the cursor is, and where the cursor goes after it. */
export function insertBlank(body: string, key: string, at: { start: number; end: number }): { body: string; caret: number } {
  const start = Math.max(0, Math.min(at.start, body.length))
  const end = Math.max(start, Math.min(at.end, body.length))
  const mark = blankMark(key)
  return { body: body.slice(0, start) + mark + body.slice(end), caret: start + mark.length }
}

/** A value as it may be written into an HTML body. */
function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export type BlankValues = Readonly<Record<string, string | null | undefined>>

/**
 * A body with its blanks filled, and the blanks that had no value. A blank with no value is left as written, so a
 * caller that must not show braces checks `missing` first. `format` is the body's own: a value is escaped for an HTML
 * body and written as it is for any other.
 */
export function fillPlainBlanks(body: string | null | undefined, values: BlankValues, format: string | null | undefined = 'html'): { body: string; missing: PlainBlank[] } {
  const missing: PlainBlank[] = []
  const html = (format ?? 'html').trim().toLowerCase() === 'html'
  const filled = (body ?? '').replace(MARK, (whole, key: string) => {
    const blank = BY_KEY.get(key)
    if (!blank) return whole
    const value = (values[key] ?? '').trim()
    if (!value) {
      if (!missing.includes(blank)) missing.push(blank)
      return whole
    }
    return html ? escapeHtml(value) : value
  })
  return { body: filled, missing }
}

/** The blanks of a body that these values do not fill. */
export function missingBlanks(body: string | null | undefined, values: BlankValues): PlainBlank[] {
  return fillPlainBlanks(body, values, 'text').missing
}

/** One piece of a body for a preview: plain words, or a blank with its value when it has one. */
export type BlankPiece = { kind: 'words'; text: string } | { kind: 'blank'; blank: PlainBlank; value: string | null }

/** A plain-text body cut into words and blanks, so a preview can draw each blank as a value where it sits. */
export function blankPieces(text: string | null | undefined, values: BlankValues = {}): BlankPiece[] {
  const out: BlankPiece[] = []
  const src = text ?? ''
  let at = 0
  for (const m of src.matchAll(MARK)) {
    const blank = BY_KEY.get(m[1] ?? '')
    if (!blank) continue
    const start = m.index ?? 0
    if (start > at) out.push({ kind: 'words', text: src.slice(at, start) })
    out.push({ kind: 'blank', blank, value: (values[blank.key] ?? '').trim() || null })
    at = start + m[0].length
  }
  if (at < src.length) out.push({ kind: 'words', text: src.slice(at) })
  return out
}

/**
 * Why a paper with these words cannot be sent now, or null. `filled` says whether the signer's page fills blanks yet:
 * while it does not, any blank holds the send. Once it does, a blank with no value holds it, named.
 */
export function sendHoldForBlanks(body: string | null | undefined, values: BlankValues, filled: boolean): string | null {
  const held = blanksIn(body)
  if (held.length === 0) return null
  if (!filled) return BLANK_WORDS.holdSend
  const missing = missingBlanks(body, values)
  return missing.length > 0 ? BLANK_WORDS.missing(missing.map((b) => b.label)) : null
}

/** True when words as a signer would read them still show a blank: the page must not offer them to sign. */
export function showsUnfilledBlank(body: string | null | undefined): boolean {
  return hasBlanks(body)
}
