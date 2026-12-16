/**
 * What a chip's menu does to a paper's words, in the Contract library's forms. The owner picked the way that keeps
 * the plain text box (`paperBlankChips.ts`), so each act is a change to the words as typed: every place the blank
 * stands is written again, and nothing else in the paper moves.
 *
 *   - **Fill it from…** turns a blank nobody fills, a name in square brackets, into one the app fills: each place
 *     becomes a key in braces off the app's own list. **Change what fills it…** does the same to a blank the app
 *     fills already.
 *   - **Rename** gives a blank nobody fills another name, in every place it stands.
 *   - **Take it out** removes the blank from every place and leaves the words around it.
 *
 * Pure: the words in, the words out, with how many places changed and where the cursor goes. This file decides no
 * rule of its own. What a blank is, and what may name one, is `paperRuledBlanks.ts` and `plainPaperBlanks.ts`.
 */
import { RULED_NAME_MAX, isRuledBlankName } from '../../../supabase/functions/_shared/paperRuledBlanks'
import { blankSpans, type BlankSpan } from './paperBlankChips'
import { plainBlank } from './plainPaperBlanks'

/** A paper's words after an act: how many places changed, and where the cursor stands, just past the first. */
export interface BlankEdit {
  body: string
  places: number
  caret: number
}

/** Each place a chip's blank stands, written again by `write`. A chip the words no longer hold changes nothing. */
function rewrite(body: string, format: string | null | undefined, chipId: string, write: (span: BlankSpan, words: string) => { cut: number; text: string }): BlankEdit {
  let out = ''
  let at = 0
  let places = 0
  let caret = 0
  for (const span of blankSpans(body, format)) {
    if (span.id !== chipId || span.start < at) continue
    const { cut, text } = write(span, body)
    out += body.slice(at, span.start - cut) + text
    if (places === 0) caret = out.length
    places += 1
    at = span.end
  }
  return { body: out + body.slice(at), places, caret: places === 0 ? body.length : caret }
}

/**
 * Every place of a chip's blank becomes a blank the app fills. Null for a key that is not on the app's list. A chip
 * that already is that blank changes nothing: `places` is 0.
 */
export function fillBlankFrom(body: string | null | undefined, format: string | null | undefined, chipId: string, key: string): BlankEdit | null {
  const words = body ?? ''
  const blank = plainBlank(key)
  if (!blank) return null
  if (chipId === `app:${blank.key}`) return { body: words, places: 0, caret: words.length }
  return rewrite(words, format, chipId, () => ({ cut: 0, text: `{${blank.key}}` }))
}

export const BLANK_EDIT_WORDS = {
  /** The menu's name, for a screen reader. */
  menu: (label: string): string => `${label}: change this blank`,
  fillFrom: 'Fill it from…',
  changeFill: 'Change what fills it…',
  rename: 'Rename',
  takeOut: 'Take it out',
  close: 'Close',
  /** Over the list a fill is picked from. */
  fillLead: (label: string, places: number): string =>
    places === 1 ? `Pick what fills ${label}. Its place in the paper takes the pick.` : `Pick what fills ${label}. All ${places} of its places in the paper take the pick.`,
  /** The name field's own name. */
  renameField: (label: string): string => `New name for ${label}`,
  /** The confirm window of **Take it out**. */
  takeOutTitle: (label: string): string => `Take ${label} out of the paper?`,
  takeOutBody: (places: number): string => (places === 1 ? 'It stands in 1 place. The words around it stay.' : `It stands in ${places} places. The words around them stay.`),
  /** Why a name cannot be kept. */
  nameEmpty: 'Type a name for the blank.',
  nameTooLong: `A blank’s name is ${RULED_NAME_MAX} characters at most.`,
  nameShape: 'A name starts with a letter. It holds letters, numbers, spaces and the marks \' - / & . , #. Words a paper writes in brackets itself, like Reserved, cannot name a blank.',
  nameTaken: (name: string): string => `The paper already has a blank named ${name}.`,
  /** Said once an act is done, for a screen reader. */
  did: {
    filled: (label: string, into: string, places: number): string => `${label} is now ${into}, in ${places === 1 ? '1 place' : `${places} places`}.`,
    renamed: (label: string, name: string, places: number): string => `${label} is now ${name}, in ${places === 1 ? '1 place' : `${places} places`}.`,
    takenOut: (label: string, places: number): string => `${label} is out of the paper, from ${places === 1 ? '1 place' : `${places} places`}.`,
  },
} as const

/** A name as a person typed it, without the square brackets they may have typed round it. */
export function typedName(typed: string): string {
  const t = typed.trim()
  return (t.startsWith('[') && t.endsWith(']') ? t.slice(1, -1) : t).trim()
}

/**
 * Why a new name cannot be kept for a chip's blank, or null when it can. A name that differs from the chip's own in
 * its capitals alone is kept. A name another blank of the paper carries is refused, so two blanks are never made one
 * by a slip.
 */
export function renameRefusal(body: string | null | undefined, format: string | null | undefined, chipId: string, typed: string): string | null {
  const name = typedName(typed)
  if (name === '') return BLANK_EDIT_WORDS.nameEmpty
  if (name.length > RULED_NAME_MAX) return BLANK_EDIT_WORDS.nameTooLong
  if (!isRuledBlankName(name)) return BLANK_EDIT_WORDS.nameShape
  const id = `ruled:${name.toLowerCase()}`
  if (id !== chipId && blankSpans(body, format).some((s) => s.id === id)) return BLANK_EDIT_WORDS.nameTaken(name)
  return null
}

/**
 * Every place of a blank nobody fills takes a new name. Null when the name cannot be kept (`renameRefusal` says
 * why), or when the chip is not a blank nobody fills. In HTML an ampersand is written as HTML writes it.
 */
export function renameBlank(body: string | null | undefined, format: string | null | undefined, chipId: string, typed: string): BlankEdit | null {
  const words = body ?? ''
  if (!chipId.startsWith('ruled:') || renameRefusal(words, format, chipId, typed) != null) return null
  const name = typedName(typed)
  const written = (format ?? 'plain') === 'html' ? name.replace(/&/g, '&amp;') : name
  return rewrite(words, format, chipId, () => ({ cut: 0, text: `[${written}]` }))
}

/** What may follow a blank that leaves no need for the space before it. */
const CLOSES = new Set(['', ' ', '\t', '\n', '\r', '.', ',', ';', ':', '!', '?', ')'])

/**
 * Every place of a chip's blank is taken out, and the words around it stay. One space before the blank goes with it
 * where the blank ended its line or stood before a mark, so *Notices go to [address].* reads *Notices go to.* and
 * not *Notices go to .*
 */
export function takeOutBlank(body: string | null | undefined, format: string | null | undefined, chipId: string): BlankEdit {
  const html = (format ?? 'plain') === 'html'
  return rewrite(body ?? '', format, chipId, (span, words) => {
    const spaceBefore = span.start > 0 && words.charAt(span.start - 1) === ' '
    // In HTML a paragraph's end or a line break closes the line as a line's end does.
    const closes = CLOSES.has(words.charAt(span.end)) || (html && /^<(\/|br\b)/i.test(words.slice(span.end, span.end + 4)))
    return { cut: spaceBefore && closes ? 1 : 0, text: '' }
  })
}
