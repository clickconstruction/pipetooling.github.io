import { shortK } from '../bridge/headline'
import { plainSentence, val } from '../valuesInPlace'
import { myNumberMove, type MyNumber, type MyNumberKey, type MyNumberMove, type MyNumberSheet, type MyNumberSheetRow } from './myNumbers'

/**
 * My numbers (punch list #506): what a tile says. `myNumbers.ts` is the list. This file turns the figure a page
 * already works out into a tile's two lines: the number, and under it which way it moved or, for a pile, one grey
 * fact. Pure: each `…Reading` takes the page's own kernel's answer, so the tile and its page cannot disagree.
 *
 * A number is compared as it is printed. 71.4% against 71.2% is *the same as last week*, never a green line over
 * two numbers that read alike.
 */

/**
 * A figure as a tile prints it: whole dollars, a whole percent, or a count. `usdShort` is dollars in the Bridge's own
 * short form, *$41.5k*, for a number its page prints that way.
 */
export type MyNumberValue = { kind: 'usd'; amount: number } | { kind: 'usdShort'; amount: number } | { kind: 'pct'; pct: number } | { kind: 'count'; count: number }

/** Dollars rounded to what the short form prints: the dollar under $1k, the hundred under $100k, the thousand over. */
function shortRounded(amount: number): number {
  const abs = Math.abs(amount)
  const step = abs >= 100_000 ? 1000 : abs >= 1000 ? 100 : 1
  return Math.round(amount / step) * step
}

export type MyNumberReading = {
  /** The number. Null when the page has nothing to read for the span, and the tile says so. */
  value: MyNumberValue | null
  /** The same figure for the span before. Null for a pile, and for a span with nothing to read. */
  before: MyNumberValue | null
  /** One grey fact under a pile, or beside a span's direction: *11 jobs*, *9 of 11*. */
  fact: string | null
}

/** The number a value is compared by, rounded as it is printed. */
export function myNumberValueNumber(v: MyNumberValue | null): number | null {
  if (!v) return null
  if (v.kind === 'usdShort') return Number.isFinite(v.amount) ? shortRounded(v.amount) : null
  const n = v.kind === 'usd' ? v.amount : v.kind === 'pct' ? v.pct : v.count
  return Number.isFinite(n) ? Math.round(n) : null
}

/** A value as words: `$48,210`, `$41.5k`, `82%`, `36`. The tile draws a dollar value through `Money`, and the line through `MoneyText`. */
export function myNumberValueWords(v: MyNumberValue): string {
  const n = myNumberValueNumber(v) ?? 0
  if (v.kind === 'usdShort') return shortK(n)
  if (v.kind === 'usd') return `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US')}`
  return v.kind === 'pct' ? `${n}%` : n.toLocaleString('en-US')
}

export const MY_NUMBERS_READ_WORDS = {
  /** The tile's number when the span has nothing to read. */
  none: 'None yet',
  reading: 'Reading…',
  failed: 'Not read',
  opens: (pageName: string) => `Opens ${pageName}.`,
  jobs: (n: number) => (n === 1 ? '1 job' : `${n.toLocaleString('en-US')} jobs`),
  waitingToStart: (n: number) => (n === 1 ? '1 more waits to start' : `${n.toLocaleString('en-US')} more wait to start`),
  ofTurns: (count: number, of: number) => `${count.toLocaleString('en-US')} of ${of.toLocaleString('en-US')}`,
} as const

export type MyNumberLine = {
  /** The tile's second line, its values marked with `val` for `ValueSentence`. Empty when there is nothing to say. */
  text: string
  /** Green, red or grey. A pile's line is always grey. */
  tone: MyNumberMove['tone']
}

/**
 * The tile's second line. A span says which way it moved against the span before: *up from 71% last week*. With no
 * earlier span to read it says its fact alone. A pile says its fact, in grey, and never a direction.
 */
export function myNumberLine(number: MyNumber, reading: MyNumberReading): MyNumberLine {
  const fact = reading.fact ?? ''
  if (number.kind === 'pile' || !reading.value || !reading.before) return { text: fact, tone: 'flat' }
  const move = myNumberMove(myNumberValueNumber(reading.value), myNumberValueNumber(reading.before), number.good)
  if (move.way == null) return { text: fact, tone: 'flat' }
  const said = move.way === 'same' ? `the same as ${number.before}` : `${move.way} from ${val('before', myNumberValueWords(reading.before))} ${number.before}`
  return { text: fact ? `${said} · ${fact}` : said, tone: move.tone }
}

/** What a screen reader hears for a tile, and its tooltip: the name, the number, the line and where it opens. */
export function myNumberTileName(number: MyNumber, reading: MyNumberReading | null, lineText: string): string {
  const value = reading?.value ? myNumberValueWords(reading.value) : reading ? MY_NUMBERS_READ_WORDS.none : ''
  return [number.name, value, plainSentence(lineText)].filter(Boolean).join(', ') + `. ${MY_NUMBERS_READ_WORDS.opens(number.pageName)}`
}

// ---------- each page's figure, as a reading ----------

/** A section of the Pipeline as its own header counts it (`StagesHeaderStats`). */
type PipelineStat = { count: number; total: number }

/** *Ready to bill*: the Pipeline's Ready to Bill header, its dollars and how many jobs they sit on. */
export function readyToBillReading(stat: PipelineStat): MyNumberReading {
  return { value: { kind: 'usd', amount: stat.total }, before: null, fact: MY_NUMBERS_READ_WORDS.jobs(stat.count) }
}

/** *Jobs working*: the Pipeline's Working count, and beside it how many more wait to start. */
export function jobsWorkingReading(working: PipelineStat, waiting: PipelineStat): MyNumberReading {
  return { value: { kind: 'count', count: working.count }, before: null, fact: MY_NUMBERS_READ_WORDS.waitingToStart(waiting.count) }
}

/** Messages' answered share for a week (`answeredWithinHour`): `share` is null for a week with no turn. */
type AnsweredShare = { count: number; of: number; share: number | null }

/** *Answered within the hour*: this week's share against last week's, with *9 of 11* as its fact. */
export function answeredReading(thisWeek: AnsweredShare, lastWeek: AnsweredShare): MyNumberReading {
  return {
    value: thisWeek.share == null ? null : { kind: 'pct', pct: thisWeek.share * 100 },
    before: lastWeek.share == null ? null : { kind: 'pct', pct: lastWeek.share * 100 },
    fact: thisWeek.of ? MY_NUMBERS_READ_WORDS.ofTurns(thisWeek.count, thisWeek.of) : null,
  }
}

/**
 * The readings something reads today: these, and the spans of `myNumbersSpans.ts`. A key not here has no tile yet,
 * and the section leaves it out. Every reading on the list is read since the spans landed, and
 * `myNumbersRead.test.ts` holds the two lists together.
 */
export const MY_NUMBER_KEYS_READ: ReadonlySet<MyNumberKey> = new Set<MyNumberKey>([
  'ready-to-bill',
  'jobs-working',
  'answered-within-hour',
  'bids-sent',
  'crew-in-use',
  'field-contribution',
  'milestones-made',
  'done-as-planned',
])

/** The tiles a section can draw: what is on, less a reading nothing reads yet. */
export function myNumbersDrawn<T extends { key: MyNumberKey }>(shown: ReadonlyArray<T>): T[] {
  return shown.filter((n) => MY_NUMBER_KEYS_READ.has(n.key))
}

/**
 * The Change sheet a section can offer: the sheet, less a reading nothing reads yet, counted over what is left. A
 * number with no tile is not offered, because adding it would put nothing on the card.
 */
export function myNumbersSheetDrawn(sheet: MyNumberSheet): MyNumberSheet {
  const read = (rows: MyNumberSheetRow[]) => rows.filter((r) => MY_NUMBER_KEYS_READ.has(r.number.key))
  const suggested = read(sheet.suggested)
  const rest = read(sheet.rest)
  return { on: [...suggested, ...rest].filter((r) => r.on).length, suggested, rest }
}
