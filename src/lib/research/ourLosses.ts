/**
 * Why we lost with a name (punch list #464, step 4): the research note's *Us and them* says how many
 * of our bids with a name were lost and why, by the six buckets the office already keeps
 * (`bidLossCategories.ts`), as *3 lost: 2 the GC lost the project, 1 on price.*
 *
 * - **A bid counts under a name** by the one rule (`ourBids.ts`): no practice bid, the last two years,
 *   under its customer's name and the old builders list's name on it. So a name's lost bids are some of
 *   the bids its note already counts.
 * - **Its reason** is the bid's own bucket. A bid lost GC by GC keeps the reason on that GC's versions
 *   and none on the bid (`lossReasonState`), so a bid with no bucket of its own takes the one on a lost
 *   version of its own GC. A bid with neither reads as *no reason kept*.
 * - **The free words are never read.** A loss's note is written for the office and may name a person.
 *
 * Runs twice, as the note does: on the edge, where `permit-research` reads the lost bids, and in the
 * tests. Pure: no React, no Supabase, no browser.
 */
import { BID_LOSS_CATEGORIES, isBidLossCategoryKey, type BidLossCategoryKey } from '../bidLossCategories'
import { val } from '../valuesInPlace'
import { bidCounts, bidPartyKey } from './ourBids'
import { contactKeys, type ContactHistory } from './permitResearch'

/** One of our lost bids as the tally reads it. `bidOn` is its day on the company calendar. */
export type LostBid = {
  id: string
  projectName: string | null
  bidOn: string | null
  customerId: string | null
  customerName: string | null
  /** The old builders list's name on the bid, when it has one. */
  gcName: string | null
  lossCategory: string | null
}

/** A lost version of a bid that carries a bucket. `customerId` is null on a version for the bid's own GC. */
export type LostVersion = { bidId: string; customerId: string | null; lossCategory: string | null }

/** A name's lost bids: how many, how many under each bucket, and how many with no reason kept. */
export type LossTally = { lost: number; buckets: Partial<Record<BidLossCategoryKey, number>>; unsaid: number }

/** The bucket one lost bid reads at: its own, else the one on a lost version of its own GC. Null with neither. */
export function lostBidBucket(bid: Pick<LostBid, 'id' | 'customerId' | 'lossCategory'>, versions: readonly LostVersion[]): BidLossCategoryKey | null {
  if (isBidLossCategoryKey(bid.lossCategory)) return bid.lossCategory
  for (const v of versions) {
    if (v.bidId !== bid.id || !isBidLossCategoryKey(v.lossCategory)) continue
    if (v.customerId == null || v.customerId === bid.customerId) return v.lossCategory
  }
  return null
}

/** Every name's lost bids, by the key permits are keyed with. A bid under two names counts once under each. */
export function lossesByKey(bids: readonly LostBid[], versions: readonly LostVersion[], todayYmd: string): Map<string, LossTally> {
  const out = new Map<string, LossTally>()
  const seen = new Set<string>()
  for (const bid of bids) {
    if (seen.has(bid.id) || !bidCounts(bid, todayYmd)) continue
    seen.add(bid.id)
    const keys = new Set([bidPartyKey(bid.customerName), bidPartyKey(bid.gcName)].filter((k): k is string => k != null))
    if (keys.size === 0) continue
    const bucket = lostBidBucket(bid, versions)
    for (const key of keys) {
      const tally = out.get(key) ?? { lost: 0, buckets: {}, unsaid: 0 }
      out.set(key, tally)
      tally.lost += 1
      if (bucket) tally.buckets[bucket] = (tally.buckets[bucket] ?? 0) + 1
      else tally.unsaid += 1
    }
  }
  return out
}

/**
 * The lost bids of a permit's contact. A contact can match several keys, and its record is the key that
 * holds the most bids (`contactRecord`), so its losses are that key's: the count never passes the bids
 * the note says beside it. Null when that key lost nothing.
 */
export function contactLosses(contact: string | null | undefined, history: ReadonlyMap<string, ContactHistory>, losses: ReadonlyMap<string, LossTally>): LossTally | null {
  let best: { key: string; bids: number } | null = null
  for (const key of contactKeys(contact)) {
    const bids = history.get(key)?.bids ?? 0
    if (bids > 0 && (!best || bids > best.bids)) best = { key, bids }
  }
  const tally = best ? losses.get(best.key) : undefined
  return tally && tally.lost > 0 ? tally : null
}

/** A bucket's words after its count: *2 the GC lost the project*, *1 on price*. */
export const LOSS_BUCKET_WORDS: Record<BidLossCategoryKey, string> = {
  gc_lost: 'the GC lost the project',
  price: 'on price',
  other_sub: 'to another sub',
  project_died: 'the project died or went on hold',
  no_bid: 'we never finished the bid',
  no_answer: 'no answer',
}

/** A lost bid with no bucket on it. */
export const LOSS_UNSAID_WORDS = 'with no reason kept'

/** Said after the buckets when the GC lost a project: that loss is no mark against the name. */
export const LOSS_NO_MARK_WORDS = 'Where the GC lost the project, nobody turned us down.'

/**
 * A name's losses in words, each count marked: *3 lost: 2 the GC lost the project, 1 on price.* The
 * buckets go most first, in the office's own order on a tie, and the ones with no reason last. One
 * bucket alone reads *1 lost: on price.* or *3 lost: all on price.* Null with nothing lost.
 */
export function lossWords(tally: LossTally | null | undefined): string | null {
  if (!tally || tally.lost <= 0) return null
  const parts: Array<{ kind: string; count: number; words: string }> = BID_LOSS_CATEGORIES.map((c) => ({ kind: c.key, count: tally.buckets[c.key] ?? 0, words: LOSS_BUCKET_WORDS[c.key] }))
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count)
  if (tally.unsaid > 0) parts.push({ kind: 'unsaid', count: tally.unsaid, words: LOSS_UNSAID_WORDS })
  const head = `${val('lost', String(tally.lost))} lost:`
  const only = parts.length === 1 ? parts[0] : undefined
  const said = only ? (tally.lost === 1 ? only.words : `all ${only.words}`) : parts.map((p) => `${val(p.kind, String(p.count))} ${p.words}`).join(', ')
  const out = [`${head} ${said}.`]
  if ((tally.buckets.gc_lost ?? 0) > 0) out.push(LOSS_NO_MARK_WORDS)
  return out.join(' ')
}
