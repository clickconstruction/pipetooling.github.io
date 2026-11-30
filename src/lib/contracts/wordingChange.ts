/**
 * **See what changed** between a version of a paper and the one before it (the contract editor's design, from the
 * mock-up of the paper's own page). Pure: no React, no supabase.
 *
 * The two wordings are read as the PDF reads a paper: plain paragraphs, with the markup of HTML or Markdown taken
 * off. They are compared a paragraph at a time. A paragraph that changed shows as the old one taken out and the new
 * one added, since a contract is read and argued a clause at a time. Two wordings that differ only in layout have no
 * paragraph that differs, and the screen says so.
 */
import { paperParagraphs } from '../../../supabase/functions/_shared/personPaperPdf'

export type WordingChangeLine = { kind: 'same' | 'added' | 'removed'; text: string }

export const WORDING_CHANGE_WORDS = {
  press: 'See what changed',
  close: 'Close what changed',
  added: 'Added',
  removed: 'Taken out',
  sameWords: 'The words read the same. Only their layout or markup changed.',
} as const

const paragraphsOf = (w: { body: string | null | undefined; format: string | null | undefined }): string[] => paperParagraphs({ signing_body_html: w.body ?? '', signing_body_format: w.format ?? 'html' })

/**
 * The paragraphs of `before` and `after` in reading order, each marked the same, taken out or added. Where a run of
 * paragraphs was replaced, the ones taken out come first.
 */
export function wordingChange(before: { body: string | null | undefined; format: string | null | undefined }, after: { body: string | null | undefined; format: string | null | undefined }): WordingChangeLine[] {
  const a = paragraphsOf(before)
  const b = paragraphsOf(after)
  // The longest run of paragraphs both hold, in order: what is left over on each side is the change.
  const held: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      held[i]![j] = a[i] === b[j] ? held[i + 1]![j + 1]! + 1 : Math.max(held[i + 1]![j]!, held[i]![j + 1]!)
    }
  }
  const out: WordingChangeLine[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i]! })
      i += 1
      j += 1
    } else if (held[i + 1]![j]! >= held[i]![j + 1]!) {
      out.push({ kind: 'removed', text: a[i]! })
      i += 1
    } else {
      out.push({ kind: 'added', text: b[j]! })
      j += 1
    }
  }
  for (; i < a.length; i += 1) out.push({ kind: 'removed', text: a[i]! })
  for (; j < b.length; j += 1) out.push({ kind: 'added', text: b[j]! })
  return out
}

/** How many paragraphs were added and how many taken out. */
export function wordingChangeCounts(lines: ReadonlyArray<WordingChangeLine>): { added: number; removed: number } {
  let added = 0
  let removed = 0
  for (const l of lines) {
    if (l.kind === 'added') added += 1
    else if (l.kind === 'removed') removed += 1
  }
  return { added, removed }
}

export type WordingChangeShown = WordingChangeLine | { kind: 'gap'; count: number }

/**
 * The lines a screen draws: every change, with `around` unchanged paragraphs on each side of it, and each longer run
 * of unchanged paragraphs folded into one line that says how many.
 */
export function wordingChangeShown(lines: ReadonlyArray<WordingChangeLine>, around = 1): WordingChangeShown[] {
  const keep = new Array<boolean>(lines.length).fill(false)
  lines.forEach((l, at) => {
    if (l.kind === 'same') return
    for (let k = Math.max(0, at - around); k <= Math.min(lines.length - 1, at + around); k += 1) keep[k] = true
  })
  const out: WordingChangeShown[] = []
  let folded = 0
  lines.forEach((l, at) => {
    if (keep[at]) {
      if (folded > 0) out.push({ kind: 'gap', count: folded })
      folded = 0
      out.push(l)
    } else folded += 1
  })
  if (folded > 0) out.push({ kind: 'gap', count: folded })
  return out
}
