/**
 * The trade picker in the Bids header: what it draws for the trades a person may see, and where a key
 * moves in its menu. `TradePicker` draws it. The trades come from `service_types`, in the office's
 * order, already cut to the person's own (`visibleServiceTypes` in `Bids.tsx`).
 */
export type PickerTrade = { id: string; name: string }

export type TradePickerView<T extends PickerTrade> =
  /** No trade to show: nothing is drawn. */
  | { kind: 'none' }
  /** One trade, and it is the one on screen: there is nothing to pick, so it reads as a label. */
  | { kind: 'label'; trade: T }
  /** A button that opens the menu. `current` is null when the trade on screen is not one of theirs. */
  | { kind: 'menu'; current: T | null }

export function tradePickerView<T extends PickerTrade>(trades: readonly T[], selectedId: string): TradePickerView<T> {
  const current = trades.find((t) => t.id === selectedId) ?? null
  if (trades.length === 0) return { kind: 'none' }
  if (trades.length === 1 && current) return { kind: 'label', trade: current }
  return { kind: 'menu', current }
}

/** The row the menu opens on: the trade on screen, or the first row. */
export function tradeMenuStart(trades: readonly PickerTrade[], selectedId: string): number {
  return Math.max(0, trades.findIndex((t) => t.id === selectedId))
}

/** Where a key moves among `count` rows: the arrows go round past an end, Home and End jump. Null for any other key. */
export function tradeMenuStep(index: number, key: string, count: number): number | null {
  if (count <= 0) return null
  if (key === 'ArrowDown') return (index + 1) % count
  if (key === 'ArrowUp') return (index - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}
