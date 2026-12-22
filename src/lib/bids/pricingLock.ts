/**
 * Lock pricing after send (frozen bid prices, PR 3 — v2.3591).
 *
 * A bid that has been marked sent carries `bid_date_sent`, and from then on the
 * grid is a recomputation of a quote the customer already holds (`sentVsToday.ts`
 * says both numbers). Every write keyed to the bid's pricing — assign or remove
 * an entry, a typed price, the brush, the solver's Apply, fill from book, copy
 * from a scenario, the v2.2444 "Use $X on this bid" offer — now refuses while
 * the bid is locked, with the sent date in the toast. **Revise** on the Pricing
 * header unlocks the bid for this browser session (sessionStorage; a reload
 * keeps it, a new tab does not), so a post-send change is on purpose and the
 * sent-vs-today line explains itself. Nothing is stored on the bid.
 *
 * Per version (v2.9864). A bid with versions asks about the version that is open, with
 * `pricingLockFor`: a version locks when IT went out, and a version that never went out stays
 * open beside one that did. The rule, in the order it is asked:
 *
 *  1. The bid has no sent day: open.
 *  2. No version is open (a bid with no versions), or the sends are not read yet: the bid-wide
 *     lock of v2.3591.
 *  3. The open version has a send row of its own (`bid_version_sends`): locked, on its own day.
 *  4. It has none, and every send of the bid is on a version (the bid's sent day is not earlier
 *     than its first send row): open. The words name the version that did go out.
 *  5. It has none, and the bid's sent day has no version on record (a hand stamp, a room link or
 *     a send older than the versions): open only when the version is a copy made on a later
 *     day than that send, so it cannot be what went out. Any other version keeps the bid-wide
 *     lock, since nothing says which one went out.
 *
 * **Revise…** unlocks the open version alone: it writes the version's id, and a bid's id only
 * on a bid with no versions. A bid's id already in the session is still honored where the lock
 * is bid-wide (2 and 5), never for a version locked by its own send (3).
 *
 * This is not `versionLock.ts`, where a version's owner keeps others from editing it.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { firstSentOn, latestSendByVersion, type VersionSendRow } from './versionSends'

export type PricingLockState = 'open' | 'locked' | 'revising'

export const PRICING_REVISE_STORAGE_KEY = 'bids_pricing_revise_v1'

export function pricingLockState(input: { bidDateSent: string | null | undefined; bidId: string | null | undefined; revised: ReadonlySet<string> }): PricingLockState {
  const { bidDateSent, bidId, revised } = input
  if (!bidDateSent || !bidId) return 'open'
  return revised.has(bidId) ? 'revising' : 'locked'
}

/** The toast when a locked bid refuses a write. */
export function pricingLockedMessage(bidDateSent: string, currentYear: number): string {
  return `This bid was sent ${formatSentDay(bidDateSent, currentYear)} — press Revise on the Pricing header to change its prices.`
}

/** The chip beside the sent-vs-today line. */
export function pricingLockChipText(state: PricingLockState, bidDateSent: string | null | undefined, currentYear: number): string | null {
  if (state === 'open' || !bidDateSent) return null
  const day = formatSentDay(bidDateSent, currentYear)
  return state === 'locked' ? `Sent ${day} · pricing locked` : `Revising a bid sent ${day}`
}

export function formatSentDay(ymd: string, currentYear: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd)
  if (!m) return ymd
  const year = Number(m[1])
  const d = new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[3])))
  const monthDay = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  return year === currentYear ? monthDay : `${monthDay}, ${year}`
}

/** The bids this session has chosen to revise; anything unreadable is an empty set. */
export function readRevisedBids(storage: Pick<Storage, 'getItem'> | null | undefined): Set<string> {
  try {
    const raw = storage?.getItem(PRICING_REVISE_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed: unknown = JSON.parse(raw)
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : [])
  } catch {
    return new Set()
  }
}

export function writeRevisedBid(storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined, bidId: string, revising: boolean): Set<string> {
  const next = readRevisedBids(storage)
  if (revising) next.add(bidId)
  else next.delete(bidId)
  try {
    storage?.setItem(PRICING_REVISE_STORAGE_KEY, JSON.stringify([...next]))
  } catch {
    /* the session just won't remember */
  }
  return next
}

/** What the lock needs to know about a version: when it was made, and whether it is a copy. */
export type LockVersion = { id: string; name?: string | null; created_at?: string | null; source_bid_version_id?: string | null }

/** What the lock, or a Revise, covers: the whole bid (v2.3591) or the open version alone. */
export type PricingLockScope = 'bid' | 'version'

export type PricingLockView = {
  state: PricingLockState
  /** Null on a bid that was never sent, and on a version that never went out. */
  scope: PricingLockScope | null
  /** The day the words name: the open version's own send, or the bid's sent day. */
  sentOn: string | null
  /** The open version's name, when a version is open and has one. */
  versionName: string | null
  /** True when a version is open, so the words can say the lock is this version's alone. */
  versioned: boolean
  /**
   * Set on an open version of a sent bid: what did go out. `other` is the name of the version
   * the last send row is on, `others` how many versions have send rows; both are empty when the
   * send has no version on record and the open version was made after it.
   */
  notSent: { sentOn: string; other: string | null; others: number } | null
  /** The id Revise… writes and Lock again takes off: the open version's, else the bid's. */
  reviseKey: string | null
}

const OPEN_VIEW: PricingLockView = { state: 'open', scope: null, sentOn: null, versionName: null, versioned: false, notSent: null, reviseKey: null }

/** The lock for the open version of a bid (v2.9864). The rule is in this file's header. */
export function pricingLockFor(input: {
  bidId: string | null | undefined
  bidDateSent: string | null | undefined
  /** The open version, or null on a bid with no versions. */
  versionId: string | null | undefined
  versions: ReadonlyArray<LockVersion>
  /** The bid's send rows. Null while they are not read, or when the read failed: the lock stays bid-wide. */
  sends: ReadonlyArray<VersionSendRow> | null | undefined
  revised: ReadonlySet<string>
}): PricingLockView {
  const { bidId, versionId, versions, sends, revised } = input
  const bidSentOn = (input.bidDateSent ?? '').slice(0, 10)
  if (!bidSentOn || !bidId) return OPEN_VIEW
  const version = versionId ? (versions.find((v) => v.id === versionId) ?? null) : null
  const versionName = (version?.name ?? '').trim() || null
  const versioned = !!versionId
  // The bid-wide lock of v2.3591. With a version open, Revise still unlocks that version alone.
  const bidWide = (): PricingLockView => ({
    state: revised.has(bidId) || (!!versionId && revised.has(versionId)) ? 'revising' : 'locked',
    scope: 'bid',
    sentOn: bidSentOn,
    versionName,
    versioned,
    notSent: null,
    reviseKey: versionId || bidId,
  })
  if (!versionId || sends == null) return bidWide()
  const latest = latestSendByVersion(sends)
  const own = latest[versionId]
  if (own) return { state: revised.has(versionId) ? 'revising' : 'locked', scope: 'version', sentOn: own.sentOn, versionName, versioned, notSent: null, reviseKey: versionId }
  const firstRow = firstSentOn(sends)
  if (firstRow != null && bidSentOn >= firstRow) {
    // Every send of this bid is on a version, and this version has none.
    const sentIds = Object.keys(latest)
    let lastId: string | null = null
    for (const id of sentIds) if (lastId == null || latest[id]!.sentOn > latest[lastId]!.sentOn) lastId = id
    const lastName = lastId ? (versions.find((v) => v.id === lastId)?.name ?? '').trim() || null : null
    return { ...OPEN_VIEW, versionName, versioned, notSent: { sentOn: lastId ? latest[lastId]!.sentOn : firstRow, other: lastName, others: sentIds.length } }
  }
  // The bid's sent day has no version on record. Only a copy made on a later day is cleared of it.
  const madeOn = version?.created_at ? calendarYmdInAppTzFromIso(version.created_at) : ''
  if (version?.source_bid_version_id && madeOn && madeOn > bidSentOn) return { ...OPEN_VIEW, versionName, versioned, notSent: { sentOn: bidSentOn, other: null, others: 0 } }
  return bidWide()
}

/**
 * The lock a write asks. The open price belongs to one version. It can be another version's: a
 * version with no price of its own lists every price on the bid (`cardsRowScenarios`), and for a
 * moment after a version switch the price on screen is still the one just left. When that owner
 * is locked the write is refused on its lock, so a sent version's prices are never reached
 * through the version beside it.
 */
export function lockForWrite(open: PricingLockView, priceOwner: PricingLockView | null): PricingLockView {
  return priceOwner?.state === 'locked' ? priceOwner : open
}

function versionWords(view: PricingLockView): string {
  return view.versionName ? `Version "${view.versionName}"` : 'This version'
}

/** The toast when a locked version, or a locked bid, refuses a write. */
export function pricingLockedMessageFor(view: PricingLockView, currentYear: number): string {
  if (view.scope === 'version' && view.sentOn) return `${versionWords(view)} was sent ${formatSentDay(view.sentOn, currentYear)}. Press Revise on the Pricing header to change its prices.`
  return pricingLockedMessage(view.sentOn ?? '', currentYear)
}

/** The chip beside the sent-vs-today line, naming the version when the lock is the version's own. */
export function pricingLockChipTextFor(view: PricingLockView, currentYear: number): string | null {
  if (view.state === 'open' || !view.sentOn) return null
  const day = formatSentDay(view.sentOn, currentYear)
  if (view.scope === 'version') return view.state === 'locked' ? `${versionWords(view)} sent ${day} · pricing locked` : `Revising ${view.versionName ? `version "${view.versionName}"` : 'this version'}, sent ${day}`
  if (view.state === 'revising' && view.versioned) return `Revising this version of a bid sent ${day}`
  return pricingLockChipText(view.state, view.sentOn, currentYear)
}

/** The line on an open version of a sent bid: this one has not gone out, and what did. Null anywhere else. */
export function pricingNotSentWords(view: PricingLockView, currentYear: number): string | null {
  const n = view.notSent
  if (view.state !== 'open' || !n) return null
  const day = formatSentDay(n.sentOn, currentYear)
  if (n.others === 0) return `This version has not been sent. The bid went out ${day}, before this version was made.`
  if (n.others === 1) return `This version has not been sent. ${n.other ? `Version "${n.other}"` : 'Another version'} went out ${day}.`
  return `This version has not been sent. ${n.others} other versions went out, the last on ${day}.`
}

/** The toast after Revise… or Lock again. */
export function pricingReviseToast(view: PricingLockView, revising: boolean): string {
  if (!revising) return 'Pricing locked again.'
  if (!view.versioned) return 'Revising a sent bid — the sent number stays on the record; the grid and the letter will move.'
  return `Revising ${view.versionName ? `version "${view.versionName}"` : 'this version'}. The sent number stays on the record. The grid and the letter will move. Other versions stay as they are.`
}
