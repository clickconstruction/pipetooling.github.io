import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'
import { BUILDER_PARAM, documentBuilderById } from '../documentBuilder/builders'
import { BUILDER_SIDE_PARAM } from '../documentBuilder/builderSide'

/**
 * A GC sent their picks (punch list #404, step 10, its last piece).
 *
 * A GC walks a builder on their own page and presses **Send these picks**. The picks land under **Picks sent to
 * you** on the builder's Share side, marked *New*. Until this line, a dev heard of them only by opening the builder.
 * This is the same fact on Needs you, with the GC and the builder named. It sends no push and no email, and the press
 * marks nothing read: it opens the builder's Share side, where a person opens the picks.
 *
 * Pure; `gcPicksUnreadIo.ts` reads. The table's policy shows the picks to a dev alone, so anyone else reads none
 * and has no line.
 */

/** A send of picks nobody has read yet, as `document_builder_picks` holds it. */
export type GcPicksUnreadPick = { id: string; send_id: string; sent_at: string }
/** The send it answers: which builder went to which GC. */
export type GcPicksUnreadSend = { id: string; builder_key: string; customer_id: string | null }
export type GcPicksUnreadCustomer = { id: string; name: string | null }

export type GcPicksUnreadRow = {
  pickId: string
  /** The builder's name in the address. Empty when the send could not be read, or names a builder the tab no longer lists. */
  builderId: string
  /** The builder as the tab names it: *Sub NDA*. Empty with no builder. */
  builderName: string
  /** The GC. Empty when the customer could not be read. */
  customerName: string
  sentAt: string
}

export type GcPicksUnread = {
  /** The sends of picks to read, the one that has waited longest first. */
  rows: GcPicksUnreadRow[]
}

/**
 * The picks to read, the longest wait first. A send of picks whose builder or GC cannot be read keeps its place, so
 * the count never hides one.
 */
export function gcPicksUnread(picks: readonly GcPicksUnreadPick[], sends: readonly GcPicksUnreadSend[], customers: readonly GcPicksUnreadCustomer[]): GcPicksUnread {
  const sendOf = new Map(sends.map((s) => [s.id, s] as const))
  const nameOf = new Map(customers.map((c) => [c.id, (c.name ?? '').trim()] as const))
  const rows = picks
    .map((p) => {
      const send = sendOf.get(p.send_id)
      const builder = documentBuilderById(send?.builder_key)
      return { pickId: p.id, builderId: builder?.id ?? '', builderName: builder?.name ?? '', customerName: (send?.customer_id ? nameOf.get(send.customer_id) : '') ?? '', sentAt: p.sent_at }
    })
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt) || a.pickId.localeCompare(b.pickId))
  return { rows }
}

/** The line's title: *A GC sent their picks*, *3 sends of picks to read*. */
export function gcPicksUnreadTitle(n: number): string {
  return n === 1 ? 'A GC sent their picks' : `${n} sends of picks to read`
}

/** Under the title: who sent them, for which builder and when, how many more there are, and what the press does. */
export function gcPicksUnreadDetail(d: GcPicksUnread): string {
  const first = d.rows[0]
  if (!first) return ''
  const day = formatWorkDateYmdMonthDayShort(calendarYmdInAppTzFromIso(first.sentAt))
  const lead = `${first.customerName || 'A GC'} sent their picks${first.builderName ? ` for the ${first.builderName}` : ''} on ${day}.`
  const more = d.rows.length - 1
  return `${lead}${more > 0 ? ` ${more} more.` : ''} The picks set nothing. Open the builder to read them.`
}

/** The press: it opens the first unread picks' builder on its Share side. It marks nothing read. */
export const GC_PICKS_UNREAD_ACTION = 'Open the builder'

/** The builder's Share side, where **Picks sent to you** stands. With no builder, the Document builder tab. */
export function gcPicksUnreadHref(builderId: string | null | undefined): string {
  return builderId ? `/documents?tab=builder&${BUILDER_PARAM}=${encodeURIComponent(builderId)}&${BUILDER_SIDE_PARAM}=share` : '/documents?tab=builder'
}
