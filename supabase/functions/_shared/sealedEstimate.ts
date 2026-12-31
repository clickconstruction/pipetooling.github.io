// An older scorecard must not reveal a human reference on a new blind pass.
// The caller supplies only siblings assigned to this same estimating seat.
export function siblingsFinished(
  copies: { id: string; bid_number: string | number | null }[],
  shadows: { shadow_bid_id: string; status: string }[],
  scores: { twin_bid_number: string | null }[],
) {
  const completed = new Set(scores.map(x => x.twin_bid_number).filter(Boolean))
  return copies.every(copy => {
    const matches = shadows.filter(s => s.shadow_bid_id === copy.id)
    if (matches.length) return matches.every(s => s.status === 'scored' || s.status === 'void')
    return copy.bid_number != null && completed.has(String(copy.bid_number))
  })
}

export function ownReservation(run: { twin_user_id?: string | null }, caller: string) {
  return !!caller && run.twin_user_id === caller
}
