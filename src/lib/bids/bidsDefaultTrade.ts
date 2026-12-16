/**
 * The trade the Bids page opens on. A seat held to some trades sees those alone, and the trade pill starts on the
 * seat's one trade, else Plumbing, else Electrical, else the first by the trades' own order. Pure, so a reader that
 * must count what the Bid Board lands on (the Dashboard's *Bids sent* tile, punch list #506) picks the same trade.
 */

type Trade = { id: string; name: string }

/** The trades a seat is held to, by the one list its role reads. Each is null or empty for a seat held to none. */
export type SeatTrades = {
  estimator?: readonly string[] | null
  primary?: readonly string[] | null
  superintendent?: readonly string[] | null
}

/** The seat's own list for its role, as the page takes it: another role's list on the same account is not read. */
export function seatTradesForRole(
  role: string | null | undefined,
  lists: { estimator_service_type_ids?: readonly string[] | null; primary_service_type_ids?: readonly string[] | null; superintendent_service_type_ids?: readonly string[] | null } | null | undefined,
): SeatTrades {
  const held = (ids: readonly string[] | null | undefined) => (ids && ids.length > 0 ? ids : null)
  return {
    estimator: role === 'estimator' ? held(lists?.estimator_service_type_ids) : null,
    primary: role === 'primary' ? held(lists?.primary_service_type_ids) : null,
    superintendent: role === 'superintendent' ? held(lists?.superintendent_service_type_ids) : null,
  }
}

/**
 * The trades the seat's pill offers, in the order given. A list that matches no trade (stale ids) falls back to
 * every trade, so the page is never left with none.
 */
export function tradesForSeat<T extends Trade>(types: readonly T[], seat: SeatTrades): T[] {
  const held = [seat.estimator, seat.primary, seat.superintendent].find((ids) => ids != null && ids.length > 0)
  const visible = held ? types.filter((st) => held.includes(st.id)) : [...types]
  return visible.length > 0 ? visible : [...types]
}

/** The trade the pill starts on, or null with no trade to offer. */
export function defaultBidsTradeId(offered: readonly Trade[]): string | null {
  if (offered.length === 1) return offered[0]?.id ?? null
  return (offered.find((st) => st.name === 'Plumbing') ?? offered.find((st) => st.name === 'Electrical') ?? offered[0])?.id ?? null
}
