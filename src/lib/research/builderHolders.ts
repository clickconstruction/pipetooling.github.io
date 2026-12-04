/**
 * Permits, Market: who holds the work, by the companies that hire the plumbers (punch list #465, step 5).
 * Market says who holds the work for plumbers. This says it for the builders: the ten names with the most
 * dollars declared, each with its two shares, and one note of what part is ours, what part is not ours yet
 * and how many smaller names hold the rest.
 *
 * Nothing new is counted. The rows are Builders' own read over every city, and a share, a rank and *ours*
 * are `builderShares`' own, so a name reads the same here as on Builders and on its page. A name whose
 * permits declare nothing cannot be placed by dollars and is counted with the rest. No React, no Supabase.
 */
import { pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'
import { shareWords, type BuilderShare } from './builderShare'
import { builderName, type BuilderRow } from './permitBuilders'

/** How many names the board draws. */
export const HOLDERS_DRAWN = 10

export type Holder = {
  key: string
  name: string
  dollars: number
  /** Its part of every dollar declared on the list, 0 to 1. */
  dollarsShare: number
  /** Its part of every permit on the list, 0 to 1. */
  permitsShare: number
  ours: boolean
}
/** Some of the names together: how many, and what they hold of the whole list. */
export type HolderPart = { names: number; dollarsShare: number; permitsShare: number }
export type HoldersBoard = {
  /** The names with the most dollars declared, the most first. */
  top: Holder[]
  /** The drawn names that are ours, together. */
  ours: HolderPart
  /** The drawn names that are not ours yet, together. */
  notOurs: HolderPart
  /** Every name not drawn, together. */
  rest: HolderPart
}

function partOf(holders: readonly Pick<Holder, 'dollarsShare' | 'permitsShare'>[]): HolderPart {
  return { names: holders.length, dollarsShare: holders.reduce((sum, h) => sum + h.dollarsShare, 0), permitsShare: holders.reduce((sum, h) => sum + h.permitsShare, 0) }
}

/**
 * The board, from Builders' rows and their shares. Names level on dollars keep the order the list was
 * read in, most permits first. The rest is every name not drawn, the ones that declare nothing among them.
 */
export function holdersBoard(rows: readonly BuilderRow[], shares: ReadonlyMap<string, BuilderShare>, howMany = HOLDERS_DRAWN): HoldersBoard {
  const placed: Holder[] = []
  for (const r of rows) {
    const s = shares.get(r.key)
    if (!s || s.dollars == null || s.dollarsShare == null) continue
    placed.push({ key: r.key, name: builderName(r), dollars: s.dollars, dollarsShare: s.dollarsShare, permitsShare: s.permitsShare, ours: s.ours })
  }
  const top = placed
    .map((holder, at) => ({ holder, at }))
    .sort((a, b) => b.holder.dollars - a.holder.dollars || a.at - b.at)
    .slice(0, Math.max(0, howMany))
    .map((x) => x.holder)
  const drawn = new Set(top.map((h) => h.key))
  const others = rows.filter((r) => !drawn.has(r.key)).map((r) => ({ dollarsShare: shares.get(r.key)?.dollarsShare ?? 0, permitsShare: shares.get(r.key)?.permitsShare ?? 0 }))
  return { top, ours: partOf(top.filter((h) => h.ours)), notOurs: partOf(top.filter((h) => !h.ours)), rest: partOf(others) }
}

/** The longest share on the board, of either kind, so every bar is cut to one measure. */
export function holdersLongest(board: Pick<HoldersBoard, 'top'>): number {
  return board.top.reduce((max, h) => Math.max(max, h.dollarsShare, h.permitsShare), 0)
}

/** A bar's width as a part of its track, 0 to 100. Any share at all shows. */
export function holderBarPercent(share: number, longest: number): number {
  if (share <= 0 || longest <= 0) return 0
  return Math.min(100, Math.max(2, Math.round((100 * share) / longest)))
}

function holdWords(part: HolderPart, first: boolean): string {
  const one = part.names === 1
  const subject = first ? (one ? 'It holds' : 'They hold') : ''
  return `${subject} ${val('dollars', shareWords(part.dollarsShare))} of the dollars declared and ${val('permits', shareWords(part.permitsShare))} of the permits.`.trim()
}

/**
 * The note over the bars, each value marked. "4 of these 10 are ours. They hold 29.0% of the dollars
 * declared and 21.0% of the permits. The 6 not ours yet hold 30.0% of the dollars declared and 28.0% of
 * the permits. The rest is spread over 202 smaller names." Empty when the board draws nothing.
 */
export function holdersWords(board: HoldersBoard): string {
  const n = board.top.length
  if (n === 0) return ''
  const { ours, notOurs, rest } = board
  const out: string[] = []
  if (n === 1) {
    out.push(ours.names === 1 ? 'The one name here is ours.' : 'The one name here is not ours yet.', holdWords(ours.names === 1 ? ours : notOurs, true))
  } else if (ours.names === 0) {
    out.push(`None of these ${val('drawn', String(n))} is ours yet.`, holdWords(notOurs, true))
  } else if (notOurs.names === 0) {
    out.push(`All ${val('drawn', String(n))} of these are ours.`, holdWords(ours, true))
  } else {
    out.push(`${val('ours', String(ours.names))} of these ${val('drawn', String(n))} ${ours.names === 1 ? 'is' : 'are'} ours.`, holdWords(ours, true))
    out.push(`The ${val('not_ours', String(notOurs.names))} not ours yet ${notOurs.names === 1 ? 'holds' : 'hold'} ${holdWords(notOurs, false)}`)
  }
  if (rest.names > 0) out.push(`The rest is spread over ${val('rest', rest.names.toLocaleString('en-US'))} smaller ${pluralNoun(['name', 'names'], rest.names)}.`)
  return out.join(' ')
}

/** What a screen reader hears for one name's two bars. */
export function holderBarsLabel(h: Holder): string {
  return `${h.name}: ${shareWords(h.dollarsShare)} of the dollars declared, ${shareWords(h.permitsShare)} of the permits, ${h.ours ? 'ours' : 'not ours yet'}`
}
