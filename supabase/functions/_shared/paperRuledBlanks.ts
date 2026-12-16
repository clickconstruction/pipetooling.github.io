/**
 * A blank nobody filled, drawn as a ruled line. The owner was asked whether a signer should ever be shown a paper
 * with unfilled blanks like `[Company legal name]`. Their words: *no, make them "__________________"*.
 *
 * A paper has two kinds of blank. One is a key in braces off the app's own list, `{code_name}`, which the app fills
 * at the send (`plainPaperBlanks.ts`); this file reads none of those. The other is a name in square brackets that a
 * person typed, `[Company legal name]`. Nothing fills that one: it is plain words to the app. Where a signer reads
 * the paper, and on the copy they keep, it is drawn as a line to write on, with the words before it kept: *Company:*
 * and then the line. The paper's own words are never changed. The row keeps the bracket and its name as written, so
 * the office can still tell which blank a line stands for.
 *
 * One rule decides what is a blank, so a bracket that is part of a paper's own words is not ruled by mistake:
 *
 *   - It is one line long and holds a name of 2 to 60 characters that starts with a letter.
 *   - The name is made of letters, digits, spaces and `' - / & . , #`. A bracket that holds a quote mark, a colon,
 *     a dollar sign or a sentence's other marks is the paper's own words.
 *   - It is not a tick box (`[x]`, `[ ]`), a footnote (`[1]`, `[^1]`), a list mark (`[a]`, `[ii]`) or an ellipsis.
 *   - It is not a mark an editor or a lawyer writes in brackets: `[sic]`, `[Reserved]`, `[Signature page follows]`,
 *     `[Remainder of page intentionally left blank]`, `[emphasis added]`, `[Seal]`, `[N/A]`.
 *   - It does not touch a letter or a digit: `[T]he` and `employee[s]` are a quote's alterations.
 *   - In Markdown it is not a link, a picture or a link's reference.
 *
 * Pure, and it imports nothing, so the edge functions that draw a PDF and the client that draws a page read the one
 * file.
 */

/** The line, as the owner typed it: eighteen underscores. */
export const RULED_LINE = '__________________'

/** A name at its longest. A longer run in brackets is a sentence, not a blank's name. */
export const RULED_NAME_MAX = 60

const NAME = /^\p{L}[\p{L}\p{N} '’\-/&.,#]*$/u
const TOUCHES = /[\p{L}\p{N}]/u
const BRACKET = /\[([^[\]\n\r]{1,80})\]/gu

/** Marks a paper writes in brackets that are its own words. Each is read against the whole name, case aside. */
const OWN_WORDS: readonly RegExp[] = [
  /^sic$/,
  /^n\/?a$/,
  /^[ivxlcdm]+$/,
  /^seal$/,
  /^l\.? ?s\.?$/,
  /^reserved$/,
  /^redacted$/,
  /^continued\b/,
  /^end of\b/,
  /^signatures? pages?\b/,
  /^remainder of\b/,
  /^this page\b/,
  /^emphasis\b/,
  /^alterations?\b/,
  /\bintentionally\b/,
  /\bomitted$/,
  /\bin original$/,
]

/** Whether the words inside a pair of square brackets name a blank. `inner` is what stands between the brackets. */
export function isRuledBlankName(inner: string): boolean {
  const name = inner.trim()
  if (name.length < 2 || name.length > RULED_NAME_MAX) return false
  if (!NAME.test(name)) return false
  const low = name.toLowerCase()
  return !OWN_WORDS.some((own) => own.test(low))
}

/** A blank where it stands in a run of words: its name, and where its brackets open and close. */
export interface RuledBlank {
  name: string
  start: number
  end: number
}

export interface RuledTextOptions {
  /** The words are Markdown source, so a link, a picture and a link's reference keep their brackets. */
  markdown?: boolean
  /** The words are HTML's text, where `&` is written `&amp;`. */
  htmlText?: boolean
}

function startsItsLine(text: string, at: number): boolean {
  for (let i = at - 1; i >= 0; i -= 1) {
    const c = text[i]
    if (c === '\n') return true
    if (c !== ' ' && c !== '\t') return false
  }
  return true
}

/** Every blank in a run of words, in the order it is read. */
export function ruledBlanksInText(text: string | null | undefined, options: RuledTextOptions = {}): RuledBlank[] {
  const words = text ?? ''
  const out: RuledBlank[] = []
  for (const m of words.matchAll(BRACKET)) {
    const start = m.index ?? 0
    const end = start + m[0].length
    const before = start > 0 ? words.charAt(start - 1) : ''
    const after = words.charAt(end)
    if ((before && TOUCHES.test(before)) || (after && TOUCHES.test(after))) continue
    if (options.markdown) {
      if (before === '!' || before === ']' || after === '(' || after === '[') continue
      if (after === ':' && startsItsLine(words, start)) continue
    }
    const written = m[1] ?? ''
    const inner = options.htmlText ? written.replace(/&amp;/g, '&') : written
    if (!isRuledBlankName(inner)) continue
    out.push({ name: inner.trim(), start, end })
  }
  return out
}

function ruleText(text: string, options: RuledTextOptions, draw: (blank: RuledBlank) => string): string {
  const blanks = ruledBlanksInText(text, options)
  if (blanks.length === 0) return text
  let out = ''
  let at = 0
  for (const b of blanks) {
    out += text.slice(at, b.start) + draw(b)
    at = b.end
  }
  return out + text.slice(at)
}

/**
 * A run of plain words with each blank nobody filled drawn as the line. For a PDF, a print and any other copy that is
 * words alone. Markdown source is ruled after it is made plain words (`contractBodyToPlainText`), never before: a
 * line of underscores in Markdown source is a rule across the page, or a bold mark.
 */
export function ruleBlanksInText(text: string | null | undefined, options: RuledTextOptions = {}): string {
  return ruleText(text ?? '', options, () => RULED_LINE)
}

/** The line as a page draws it: one piece that never breaks across two lines. */
export const RULED_LINE_HTML = `<span data-ruled-blank="" style="white-space:nowrap">${RULED_LINE}</span>`

/**
 * Safe HTML with each blank nobody filled drawn as the line. `safeHtml` is what `renderContractBodyToSafeHtml`
 * answers, for any format, so a Markdown link is a link already. Only the words between tags are read, so a bracket
 * inside a link's address stays as written. `draw` lets a window that is the office's own draw the line another way,
 * with the blank's name on it.
 */
export function ruleBlanksInHtml(safeHtml: string | null | undefined, draw: (blank: RuledBlank) => string = () => RULED_LINE_HTML): string {
  const html = safeHtml ?? ''
  if (!html.includes('[')) return html
  return html
    .split(/(<[^>]*>)/)
    .map((part) => (part.startsWith('<') ? part : ruleText(part, { htmlText: true }, draw)))
    .join('')
}

function once(blanks: readonly RuledBlank[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const b of blanks) {
    const key = b.name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(b.name)
  }
  return out
}

/** The names of a paper's blanks nobody fills, each once, in the order they are first read. */
export function ruledBlankNames(text: string | null | undefined, options: RuledTextOptions = {}): string[] {
  return once(ruledBlanksInText(text, options))
}

/** The same names, read off a page's safe HTML: the words between its tags. */
export function ruledBlankNamesInHtml(safeHtml: string | null | undefined): string[] {
  const html = safeHtml ?? ''
  if (!html.includes('[')) return []
  return once(
    html
      .split(/(<[^>]*>)/)
      .filter((part) => !part.startsWith('<'))
      .flatMap((part) => ruledBlanksInText(part, { htmlText: true })),
  )
}
