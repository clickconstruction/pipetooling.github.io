/**
 * A paper's blanks as chips, in the Contract library's forms. The owner, on a walk of the form: *I don't like seeing
 * these fillable fields as text. I would rather see them as buttons that appear somewhere as you make them text or as
 * you type things in so they feel reactive and it's clear that these are fields to be filled out that are being
 * created.* They picked the way that keeps the plain text box: a strip of chips under it, one a blank, that grows the
 * moment a blank is typed.
 *
 * A paper has two kinds of blank, and a chip says which. A blank the app fills is a key in braces off its own list,
 * `{code_name}` (`plainPaperBlanks.ts`). A blank nobody fills is a name in square brackets a person typed,
 * `[Vendor legal name]`, which a signer reads as a ruled line (`paperRuledBlanks.ts`). This file reads both and
 * writes neither rule.
 *
 * Pure: where each blank stands in the words as typed, the chips, the next place a chip's press shows, and the words.
 */
import { ruleBlanksInHtml, ruledBlanksInText } from '../../../supabase/functions/_shared/paperRuledBlanks'
import { blankHasSource, blankRowSays } from './addABlank'
import { BLANK_WORDS, plainBlank, type BlankSource, type PlainBlank } from './plainPaperBlanks'

/** A key in braces, as `plainPaperBlanks.ts` reads one. */
const MARK = /\{([a-z][a-z0-9_]{0,39})\}/g

/** One blank where it stands in the words as typed. `id` is the chip it belongs to. */
export type BlankSpan = { kind: 'app'; id: string; key: string; start: number; end: number } | { kind: 'ruled'; id: string; name: string; start: number; end: number }

const appId = (key: string): string => `app:${key}`
const ruledId = (name: string): string => `ruled:${name.toLowerCase()}`

/** The runs of words in a body as typed. HTML's tags are not words, so a bracket inside one is never a blank. */
function wordRuns(body: string, format: string | null | undefined): Array<{ text: string; at: number }> {
  if ((format ?? 'plain') !== 'html') return [{ text: body, at: 0 }]
  const runs: Array<{ text: string; at: number }> = []
  let at = 0
  for (const part of body.split(/(<[^>]*>)/)) {
    if (!part.startsWith('<') && part !== '') runs.push({ text: part, at })
    at += part.length
  }
  return runs
}

/** Every blank in a body, in the order it is typed. A brace that names none of the app's blanks is words. */
export function blankSpans(body: string | null | undefined, format: string | null | undefined): BlankSpan[] {
  const words = body ?? ''
  const spans: BlankSpan[] = []
  for (const m of words.matchAll(MARK)) {
    const blank = plainBlank(m[1] ?? '')
    if (!blank) continue
    const start = m.index ?? 0
    spans.push({ kind: 'app', id: appId(blank.key), key: blank.key, start, end: start + m[0].length })
  }
  const html = (format ?? 'plain') === 'html'
  for (const run of wordRuns(words, format)) {
    for (const b of ruledBlanksInText(run.text, { markdown: format === 'markdown', htmlText: html })) {
      spans.push({ kind: 'ruled', id: ruledId(b.name), name: b.name, start: run.at + b.start, end: run.at + b.end })
    }
  }
  return spans.sort((a, b) => a.start - b.start)
}

/** How a blank is coloured, in the strip and in the box: one the app fills, one it knows and nothing fills yet, one nobody fills. */
export type BlankTint = 'app' | 'unfilled' | 'ruled'

/** A run of a body's words as typed: plain words, or one blank with its colour. */
export interface TintPiece {
  text: string
  tint: BlankTint | null
  /** The chip the blank belongs to. Null for plain words. */
  id: string | null
}

/**
 * A body cut into its plain words and its blanks, in order, with nothing left out: the pieces joined are the body.
 * The box draws them on a layer behind its words, so each blank is coloured where it is typed.
 */
export function tintPieces(body: string | null | undefined, format: string | null | undefined): TintPiece[] {
  const words = body ?? ''
  const pieces: TintPiece[] = []
  let at = 0
  for (const span of blankSpans(words, format)) {
    // Two rules never claim the same letters, but a piece is never cut twice if they ever did.
    if (span.start < at) continue
    if (span.start > at) pieces.push({ text: words.slice(at, span.start), tint: null, id: null })
    const blank = span.kind === 'app' ? plainBlank(span.key) : null
    pieces.push({ text: words.slice(span.start, span.end), tint: span.kind === 'ruled' ? 'ruled' : blank && blankHasSource(blank) ? 'app' : 'unfilled', id: span.id })
    at = span.end
  }
  if (at < words.length) pieces.push({ text: words.slice(at), tint: null, id: null })
  return pieces
}

/**
 * One chip: a blank the paper holds, with how many places hold it. `from` is the few words the chip carries after its
 * name, and `says` the whole sentence, for a pointer that rests on it and for a screen reader.
 */
export type BlankChip =
  | { kind: 'app'; id: string; blank: PlainBlank; label: string; from: string; says: string; filled: boolean; places: number }
  | { kind: 'ruled'; id: string; name: string; label: string; from: string; says: string; places: number }

/** Where an app's blank takes its value, in the few words a chip has room for. */
const FROM: Readonly<Record<BlankSource, string>> = {
  company: 'from Settings',
  signer: 'from the send',
  site: 'from the site',
  base: 'from the base agreement',
}

export const BLANK_CHIP_WORDS = {
  /** Over the strip. The count follows it, drawn apart. */
  heading: BLANK_WORDS.heading,
  /** Under a box that holds no blank yet: how one is made. */
  none: 'Type a name in square brackets, like [Vendor legal name], for a line the signer fills by pen. Or press Add a blank for one the app fills.',
  /** What a blank nobody fills is, under its chip's name and to a screen reader. */
  ruledSays: 'Nobody fills this. The signer reads a line to write on.',
  /** Of a blank off the app's list that has no source yet. */
  notFilledYet: 'Nothing fills this yet.',
  /** On a chip, after the name of a blank nobody fills, and of one nothing fills yet. */
  byPen: 'filled by pen',
  nothingYet: 'nothing fills it yet',
  /** What a chip's press does, after its name, for a screen reader. */
  show: (places: number): string => (places === 1 ? 'Show it in the words.' : `In ${places} places. Show the next one in the words.`),
  /** Under the signer's view. */
  readNote: {
    app: 'A pill is a blank the app fills. The signer reads its value in its place.',
    ruled: 'A ruled line is a blank nobody fills. The signer reads the line alone, and its name shows here only.',
    both: 'A pill is a blank the app fills. A ruled line is a blank nobody fills. The signer reads the line alone, and its name shows here only.',
  },
} as const

/** The chips of a body, each blank once, in the order it is first typed. */
export function blankChips(body: string | null | undefined, format: string | null | undefined): BlankChip[] {
  const chips = new Map<string, BlankChip>()
  for (const span of blankSpans(body, format)) {
    const had = chips.get(span.id)
    if (had) {
      had.places += 1
      continue
    }
    if (span.kind === 'app') {
      const blank = plainBlank(span.key)
      if (!blank) continue
      const filled = blankHasSource(blank)
      chips.set(span.id, { kind: 'app', id: span.id, blank, label: blank.label, from: filled ? FROM[blank.source] : BLANK_CHIP_WORDS.nothingYet, says: filled ? blankRowSays(blank) : BLANK_CHIP_WORDS.notFilledYet, filled, places: 1 })
    } else {
      chips.set(span.id, { kind: 'ruled', id: span.id, name: span.name, label: span.name, from: BLANK_CHIP_WORDS.byPen, says: BLANK_CHIP_WORDS.ruledSays, places: 1 })
    }
  }
  return [...chips.values()]
}

/**
 * The place a chip's press shows: its first place after the cursor, and round to its first when the cursor is past
 * the last. So press after press walks every place the blank stands. Null for a chip the body no longer holds.
 */
export function nextPlaceOf(body: string | null | undefined, format: string | null | undefined, chipId: string, cursor: number): { start: number; end: number } | null {
  const places = blankSpans(body, format).filter((s) => s.id === chipId)
  const next = places.find((s) => s.start >= cursor) ?? places[0]
  return next ? { start: next.start, end: next.end } : null
}

/** Which note the signer's view carries, or null for a paper with no blank. */
export function readNoteFor(chips: readonly BlankChip[]): string | null {
  const app = chips.some((c) => c.kind === 'app')
  const ruled = chips.some((c) => c.kind === 'ruled')
  if (app && ruled) return BLANK_CHIP_WORDS.readNote.both
  if (ruled) return BLANK_CHIP_WORDS.readNote.ruled
  if (app) return BLANK_CHIP_WORDS.readNote.app
  return null
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** A ruled line with its blank's name riding on it: the office's own view. A signer reads the line alone. */
const NAMED_LINE =
  'display:inline-block;min-width:9em;padding:0 4px 1px;border-bottom:1px solid var(--text-700);font-size:0.72em;line-height:1.3;color:var(--text-muted);vertical-align:baseline;white-space:nowrap'

/**
 * Safe HTML with each blank nobody fills drawn as a ruled line that carries its name, for the form's own view of what
 * the signer reads. `safeHtml` is what `renderContractBodyToSafeHtml` answers, with or without the app's pills.
 */
export function ruledLinesWithNames(safeHtml: string): string {
  return ruleBlanksInHtml(safeHtml, (blank) => `<span data-ruled-blank="${escapeHtml(blank.name)}" style="${NAMED_LINE}">${escapeHtml(blank.name)}</span>`)
}
