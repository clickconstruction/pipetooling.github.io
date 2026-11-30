/**
 * **See what changed** between a version of a paper and the one before it (the contract editor's design, from the
 * mock-up of the paper's own page). Pure: no React, no supabase.
 *
 * The two wordings are read as the PDF reads a paper: plain paragraphs, with the markup of HTML or Markdown taken
 * off. They are compared a paragraph at a time, since a contract is read and argued a clause at a time. Two wordings
 * that differ only in layout have no paragraph that differs, and the screen says so.
 *
 * A paragraph that was taken out and one added in its place are read as one paragraph that **changed** when most of
 * their words are the same (finding 634; the person's pick of 2026-11-30). A one-word edit showed as the whole
 * paragraph taken out and the whole paragraph added, and on a long clause the reader had to find the word by eye.
 * A changed paragraph is drawn once, with the words that went and the words that came marked inside it. A paragraph
 * with no like partner stays taken out or added.
 */
import { paperParagraphs } from '../../../supabase/functions/_shared/personPaperPdf'

/** A run of words inside a paragraph that changed: kept, taken out or added. */
export type WordingChangePart = { kind: 'same' | 'added' | 'removed'; text: string }

/** One paragraph. A changed one carries its new words as `text`, and both wordings as `parts`, in reading order. */
export type WordingChangeLine = { kind: 'same' | 'added' | 'removed'; text: string } | { kind: 'changed'; text: string; parts: WordingChangePart[] }

export const WORDING_CHANGE_WORDS = {
  press: 'See what changed',
  close: 'Close what changed',
  added: 'Added',
  removed: 'Taken out',
  changed: 'Changed',
  /** Under the panel's heading when a paragraph changed: its marks are said in words, not by tint alone. */
  changedLegend: 'In a paragraph that changed, words taken out are struck through and words added are underlined.',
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
  return withChangedParagraphs(out)
}

const wordsOf = (paragraph: string): string[] => paragraph.split(/\s+/).filter(Boolean)

/** Two paragraphs are one that changed when at least this share of the longer one's words is in both, in order. */
const ALIKE_ENOUGH = 0.5
/** Past this many word pairs a paragraph is not compared word by word: it stays taken out and added. */
const WORD_PAIRS_CAP = 1_500_000

/**
 * Two paragraphs compared a word at a time: the words both hold, in order, and what is left over on each side. Where
 * a run of words was replaced, the ones taken out come first. `alike` is the share of the longer one's words that
 * both hold. Null when either has no word, or the two are too long to compare.
 */
export function wordingChangeWords(before: string, after: string): { parts: WordingChangePart[]; alike: number } | null {
  const a = wordsOf(before)
  const b = wordsOf(after)
  if (a.length === 0 || b.length === 0 || a.length * b.length > WORD_PAIRS_CAP) return null
  const width = b.length + 1
  const held = new Uint32Array((a.length + 1) * width)
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      held[i * width + j] = a[i] === b[j] ? held[(i + 1) * width + j + 1]! + 1 : Math.max(held[(i + 1) * width + j]!, held[i * width + j + 1]!)
    }
  }
  const parts: WordingChangePart[] = []
  const push = (kind: WordingChangePart['kind'], word: string) => {
    const last = parts[parts.length - 1]
    if (last && last.kind === kind) last.text = `${last.text} ${word}`
    else parts.push({ kind, text: word })
  }
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      push('same', a[i]!)
      i += 1
      j += 1
    } else if (held[(i + 1) * width + j]! >= held[i * width + j + 1]!) {
      push('removed', a[i]!)
      i += 1
    } else {
      push('added', b[j]!)
      j += 1
    }
  }
  for (; i < a.length; i += 1) push('removed', a[i]!)
  for (; j < b.length; j += 1) push('added', b[j]!)
  return { parts, alike: held[0]! / Math.max(a.length, b.length) }
}

/**
 * Each run of paragraphs taken out and then added, with the like ones paired into one paragraph that changed. A
 * paragraph taken out takes the most alike of the added ones after the last one paired, so the order of both sides
 * holds. One with no like partner stays as it was.
 */
function withChangedParagraphs(lines: ReadonlyArray<WordingChangeLine>): WordingChangeLine[] {
  const out: WordingChangeLine[] = []
  let at = 0
  while (at < lines.length) {
    if (lines[at]!.kind !== 'removed') {
      out.push(lines[at]!)
      at += 1
      continue
    }
    let endRemoved = at
    while (endRemoved < lines.length && lines[endRemoved]!.kind === 'removed') endRemoved += 1
    let endAdded = endRemoved
    while (endAdded < lines.length && lines[endAdded]!.kind === 'added') endAdded += 1
    const removed = lines.slice(at, endRemoved)
    const added = lines.slice(endRemoved, endAdded)
    let nextAdded = 0
    for (const gone of removed) {
      let best: { j: number; parts: WordingChangePart[]; alike: number } | null = null
      for (let j = nextAdded; j < added.length; j += 1) {
        const words = wordingChangeWords(gone.text, added[j]!.text)
        if (words && words.alike >= ALIKE_ENOUGH && (!best || words.alike > best.alike)) best = { j, parts: words.parts, alike: words.alike }
      }
      if (!best) {
        out.push(gone)
        continue
      }
      // The added paragraphs before its partner have no partner of their own.
      for (let j = nextAdded; j < best.j; j += 1) out.push(added[j]!)
      out.push({ kind: 'changed', text: added[best.j]!.text, parts: best.parts })
      nextAdded = best.j + 1
    }
    for (let j = nextAdded; j < added.length; j += 1) out.push(added[j]!)
    at = endAdded
  }
  return out
}

/** How many paragraphs changed, how many were added and how many taken out. */
export function wordingChangeCounts(lines: ReadonlyArray<WordingChangeLine>): { changed: number; added: number; removed: number } {
  let changed = 0
  let added = 0
  let removed = 0
  for (const l of lines) {
    if (l.kind === 'changed') changed += 1
    else if (l.kind === 'added') added += 1
    else if (l.kind === 'removed') removed += 1
  }
  return { changed, added, removed }
}

/**
 * The counts as the panel's heading says them, each number apart from its words: *1 paragraph changed, 2 added, 1
 * taken out*. The first piece names the paragraphs, and a count of none is left out. Empty when nothing differs.
 */
export function wordingChangeSummary(counts: { changed: number; added: number; removed: number }): Array<{ n: number; words: string }> {
  const pieces: Array<{ n: number; words: string }> = []
  const say = (n: number, what: string) => {
    if (n <= 0) return
    pieces.push({ n, words: pieces.length === 0 ? `${n === 1 ? 'paragraph' : 'paragraphs'} ${what}` : what })
  }
  say(counts.changed, 'changed')
  say(counts.added, 'added')
  say(counts.removed, 'taken out')
  return pieces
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
