/**
 * The Console, its Market band (punch list #463, step 3): the lines of that band the page reads, each through the
 * read its own page already makes, so the Console and that page cannot show two numbers.
 *
 * - *Price requests to chase* is the price requests past the date asked for with nothing in, on bids with no
 *   answer yet: the Dashboard's own count (`loadPriceRequestsLate`).
 * - *Robot bids to audit* is the robot bids a person can judge now: the count on the Audits tab
 *   (`loadBidAuditsPending`). A sealed bid and a bid with no counts yet are not in it, there or here. The robots'
 *   open questions are the line's second sentence.
 *
 * No React, no Supabase. A read that has not answered leaves its line reading. A read that failed says so.
 */
import { val } from '../valuesInPlace'
import type { ConsoleReader } from './consoleChain'
import type { SideRead } from './consoleLoad'
import { putPeopleRead, type BandSides, type OnceRead } from './onceRead'

/** The readers this file answers. The page counts these as wired. */
export const MARKET_READERS = ['price_requests', 'robot_bids_to_audit'] as const satisfies readonly ConsoleReader[]
export type MarketReader = (typeof MARKET_READERS)[number]

/** The step each of them is the people's side of. */
export const MARKET_STEPS: Record<MarketReader, string> = { price_requests: 'market.price', robot_bids_to_audit: 'market.robot_bid' }

/** The late price requests as their read hands them over: how many, and how late the longest is. */
export type LatePrices = { count: number; first: { daysLate: number } }
/** The robot bids to audit as their read hands them over: how many a person can judge, and the robots' open questions. */
export type AuditsWaiting = { pending: number; questions: number }

export type MarketInput = {
  /** The late price requests, null when none are. */
  prices: OnceRead<LatePrices | null>
  audits: OnceRead<AuditsWaiting>
}

const n = (count: number): string => val('n', count.toLocaleString('en-US'))

/** The price requests past the date asked for, with how late the longest is. */
export function pricesRead(late: LatePrices | null): SideRead {
  if (!late || late.count <= 0) return { count: 0 }
  const days = late.first.daysLate
  return { count: late.count, more: `The longest is ${n(days)} ${days === 1 ? 'day' : 'days'} past the date asked for.` }
}

/** The robot bids a person can judge now, with the robots' open questions under them. */
export function auditsRead(waiting: AuditsWaiting): SideRead {
  const q = waiting.questions
  return { count: Math.max(0, waiting.pending), more: q > 0 ? `${n(q)} robot ${q === 1 ? 'question waits' : 'questions wait'} on an answer.` : null }
}

/** What the Market band draws for the lines the page reads. */
export function marketSides(input: MarketInput): BandSides {
  const sides: BandSides = { reads: new Map(), closed: new Map() }
  putPeopleRead(sides, MARKET_STEPS.price_requests, input.prices, pricesRead)
  putPeopleRead(sides, MARKET_STEPS.robot_bids_to_audit, input.audits, auditsRead)
  return sides
}
