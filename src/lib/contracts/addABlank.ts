/**
 * **Add a blank** in the Contract library's form (punch list #459, over #457's step 2). Pure: no React, no supabase.
 *
 * A blank is a key in braces from one fixed list (`plainPaperBlanks.ts`). That kernel is copied to the edge
 * functions byte for byte, so nothing the form alone decides lives there. This file is the form's own: which blanks
 * the list offers, what each row says, what the form says about the braces a paper holds, and how a blank is drawn
 * where the writer reads the paper back.
 *
 * Nobody types a key. The press puts one in where the cursor stands (`insertBlank`, the kernel's own). The box is
 * plain, so there the blank is its key in braces. Beside it, *As the signer reads it* draws the blank as its plain
 * name in a pill, since no signer ever reads braces: the value is filled for each signer when the paper is read.
 */
import { BLANK_WORDS, PLAIN_BLANKS, blanksIn, otherBraces, plainBlank, type PlainBlank } from './plainPaperBlanks'

/**
 * The mark the **Add a blank** block carries while its list is open (finding 730). Escape then shuts the list alone,
 * so a window round the form that hears Escape itself leaves the key when it finds this mark.
 */
export const ADD_A_BLANK_OPEN_MARK = 'data-add-a-blank-open'

/**
 * How the list is brought into view when it opens (finding 754): by the least scroll that shows it, and none when it
 * already shows. A list taller than the screen comes up with its first line at the top.
 */
export const ADD_A_BLANK_IN_VIEW: ScrollIntoViewOptions = { block: 'nearest', inline: 'nearest' }

/** True while an **Add a blank** list is open on the page. */
export function addABlankListIsOpen(doc: Pick<Document, 'querySelector'>): boolean {
  return doc.querySelector(`[${ADD_A_BLANK_OPEN_MARK}]`) != null
}

/**
 * The blanks nothing fills yet. The functions give neither a value, so a paper that holds one is never ready to
 * sign: the list does not offer it, and the form says so of one typed by hand. A key leaves this list in the PR that
 * gives it a source.
 */
export const BLANKS_WITH_NO_SOURCE: ReadonlyArray<string> = ['company_name', 'base_signed_on']

/** The blanks the list offers, in the kernel's order: every blank that has a source. */
export function blanksOffered(): PlainBlank[] {
  return PLAIN_BLANKS.filter((b) => !BLANKS_WITH_NO_SOURCE.includes(b.key))
}

/** Whether anything fills this blank yet. */
export function blankHasSource(blank: PlainBlank): boolean {
  return !BLANKS_WITH_NO_SOURCE.includes(blank.key)
}

export const ADD_A_BLANK_WORDS = {
  /** The press under the box. */
  press: BLANK_WORDS.add,
  /** The list's name, for a screen reader. */
  list: 'Blanks to add',
  /** Over the list. */
  lead: 'Pick what the paper should say here. Each signer reads their own value.',
  /** Over the blanks a paper holds, under the box. */
  held: BLANK_WORDS.heading,
  /** Of a blank typed by hand that nothing fills. */
  noSource: (labels: ReadonlyArray<string>): string =>
    labels.length === 1
      ? `Nothing fills ${labels[0]} yet. A paper that holds it cannot be signed.`
      : `Nothing fills ${labels.join(', ')} yet. A paper that holds them cannot be signed.`,
  /** Under the signer's view, once the paper holds a blank. */
  readNote: 'A pill is a blank. The signer reads its value in its place.',
} as const

/** What a row of the list says under the blank's name. The site's address has two conditions the kernel's line leaves out. */
const ROW_SAYS: Readonly<Record<string, string>> = {
  site_address: 'The site’s address. It fills when the send ticks Print the site’s address on the paper. The site must be kept as an address.',
}

export function blankRowSays(blank: PlainBlank): string {
  return ROW_SAYS[blank.key] ?? blank.says
}

/** What the form says under the box about the braces in a body. */
export interface BlanksNote {
  /** The blanks the body holds, each once, in the order they first appear. */
  held: PlainBlank[]
  /** Those of them nothing fills yet, in words, or null. */
  noSource: string | null
  /** Braces that name no blank, in words, or null. */
  other: string | null
}

/** Null for a body with no braces to speak of, so the form draws nothing. */
export function blanksNote(body: string | null | undefined): BlanksNote | null {
  const held = blanksIn(body)
  const others = otherBraces(body)
  if (held.length === 0 && others.length === 0) return null
  const unfilled = held.filter((b) => !blankHasSource(b))
  return {
    held,
    noSource: unfilled.length > 0 ? ADD_A_BLANK_WORDS.noSource(unfilled.map((b) => b.label)) : null,
    other: others.length > 0 ? BLANK_WORDS.other(others) : null,
  }
}

const MARK = /\{([a-z][a-z0-9_]{0,39})\}/g

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** The pill of a blank that is written and not filled: dashed, on the muted ground. Amber when nothing fills it. */
const PILL = 'display:inline-block;line-height:1.35;padding:0 6px;border-radius:4px;border:1px dashed var(--border-strong);background:var(--bg-muted);font-size:0.9em;white-space:normal'
const PILL_NO_SOURCE = 'display:inline-block;line-height:1.35;padding:0 6px;border-radius:4px;border:1px dashed var(--text-amber-700);background:var(--bg-amber-tint);color:var(--text-amber-700);font-size:0.9em;white-space:normal'

/**
 * Safe HTML with each blank drawn as its plain name in a pill. `safeHtml` is what `renderContractBodyToSafeHtml`
 * answers, for any format. Only the words between tags are read, so a key inside a link's address stays as written.
 * Braces that name no blank stay as typed, as the signer's page prints them.
 */
export function blanksAsPills(safeHtml: string): string {
  return safeHtml
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (part.startsWith('<')) return part
      return part.replace(MARK, (whole, key: string) => {
        const blank = plainBlank(key)
        if (!blank) return whole
        const filled = blankHasSource(blank)
        const words = filled ? blank.label : BLANK_WORDS.notSet(blank.label)
        return `<span data-paper-blank="${blank.key}" style="${filled ? PILL : PILL_NO_SOURCE}">${escapeHtml(words)}</span>`
      })
    })
    .join('')
}
