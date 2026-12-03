/**
 * **Read the paper** in the send window (finding 604; the person's go of 2026-11-30). The window showed the email as
 * it would arrive and never the paper's own words, so a sender could not read what goes before it goes, and a change
 * made for this send alone could not be read back. This is the rule for where the window finds those words.
 *
 * A send carries one of three things. Words the window already holds: a quick-send pick that writes or fills a row
 * carries its plan's words, the words changed for this send among them, and a company's first send is handed its
 * words by the caller. Words on a saved copy: a paper sent again, a pick that reuses the person's copy, and a row a
 * press has just written. Or nothing to read: a form, whose boxes are its pages, and a paper that is a link alone.
 *
 * When the window asks which wording goes (`contractsSendWording.ts`), the press offers both: the copy as it went,
 * and the Contract library's wording of today.
 *
 * Pure: no React, no supabase.
 */
import type { QuickSendPlan } from '../contractsQuickSend'
import { andList } from './assemble'

export const READ_THE_PAPER = {
  press: 'Read the paper',
  close: 'Close the paper',
  title: 'The paper as it will go',
  /** The heading when the window asks which wording goes: neither is settled yet. */
  titleOfTwo: 'The paper, both ways',
  asWent: 'As it went',
  today: 'Today’s wording',
  reading: 'Reading the paper…',
  noWords: 'This paper has no words of its own to show. Its signer opens a form or a link.',
  failed: 'The paper could not be read.',
  tryAgain: 'Try again',
} as const

/**
 * What the window says under a paper that holds blanks nobody fills (v2.9281). The signer reads each as a line to
 * write on, and so does this window, so the note keeps the names the lines stand for. Null when there is none.
 */
export function ruledBlanksNote(names: readonly string[]): string | null {
  if (names.length === 0) return null
  if (names.length === 1) return `The signer reads a line to write on where the paper says ${names[0]}. Nothing fills it.`
  return `The signer reads a line to write on for each of these ${names.length} blanks: ${andList(names)}. Nothing fills them.`
}

/** A paper's words and the format they are written in. */
export type PaperWordsToRead = { body: string; format: string }

/** Where the words are: the window holds them, or they are on a saved copy and are read when the press is pressed. */
export type ReadThePaperSource = { kind: 'held'; words: PaperWordsToRead } | { kind: 'copy'; docId: string }

const heldOrNull = (body: string | null | undefined, format: string | null | undefined): ReadThePaperSource | null => ((body ?? '').trim() ? { kind: 'held', words: { body: body ?? '', format: (format ?? '').trim() || 'html' } } : null)

/**
 * Where the send's words are, or null when there is nothing to read and no press is drawn.
 *
 * `written` is the row a press of this window has already written: its words are on it, whatever the plan said. A plan
 * that writes or fills a row carries the words it will write. `held` is what the caller knows of a send that has no
 * row and no plan yet. Last comes the saved copy the send lands on.
 */
export function readThePaperSource(input: {
  written?: string | null
  plan?: QuickSendPlan | null
  held?: { body: string | null | undefined; format: string | null | undefined } | null
  docId?: string | null
}): ReadThePaperSource | null {
  if (input.written) return { kind: 'copy', docId: input.written }
  const plan = input.plan ?? null
  if (plan?.kind === 'no-content') return null
  if (plan && (plan.kind === 'insert' || plan.kind === 'fill')) return heldOrNull(plan.source.signingBodyHtml, plan.source.signingBodyFormat)
  if (input.held) return heldOrNull(input.held.body, input.held.format)
  const id = plan?.kind === 'reuse' ? plan.docId : (input.docId ?? null)
  return id ? { kind: 'copy', docId: id } : null
}

/** One wording the press can show. `label` is null when it is the only one. */
export type ReadThePaperView = { key: 'goes' | 'as-went' | 'today'; label: string | null; source: ReadThePaperSource }

/**
 * What the press offers. With no ask it is the one wording the send carries. When the window asks which wording goes,
 * `today` is the library's wording and the press offers both, the copy as it went first.
 */
export function readThePaperViews(input: { source: ReadThePaperSource | null; today?: { body: string | null | undefined; format: string | null | undefined } | null }): ReadThePaperView[] {
  const { source } = input
  if (!source) return []
  const today = input.today ? heldOrNull(input.today.body, input.today.format) : null
  if (!today) return [{ key: 'goes', label: null, source }]
  return [
    { key: 'as-went', label: READ_THE_PAPER.asWent, source },
    { key: 'today', label: READ_THE_PAPER.today, source: today },
  ]
}
