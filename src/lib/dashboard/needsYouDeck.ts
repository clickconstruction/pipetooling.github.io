/**
 * Which card of Walk the list is in view, and where each move lands. The cards stand in the
 * list's own order, worst first, and the dashes above the card are that order.
 *
 * A look moves along the list and writes nothing: a swipe, an arrow key, a chevron, a press on a
 * dash. **Skip for now** sets a card aside for the round, so Skip never lands on a card already
 * skipped until every card has been. A look still shows a skipped card in its place.
 *
 * The card in view is held by its key, so a line that joins or leaves the list never changes the
 * card under the finger. When the card in view leaves the list, the card that took its place shows.
 * Pure: the card component holds the state, this says what it means.
 */

/** The card the person brought into view: its key, and where it stood when they did. */
export interface NeedsYouDeckView {
  key: string
  index: number
}

type Keyed = { key: string }

/** The first card not skipped at `from` or after it, going round to the top. -1 when every card is skipped. */
function firstNotSkipped(items: ReadonlyArray<Keyed>, skipped: ReadonlySet<string>, from: number): number {
  for (let step = 0; step < items.length; step++) {
    const i = (from + step) % items.length
    if (!skipped.has((items[i] as Keyed).key)) return i
  }
  return -1
}

/**
 * The index of the card in view, -1 for an empty list. With nothing brought into view it is the
 * first card not skipped. A card that left the list hands its place to the card now standing
 * there, or the next one not skipped. When every card is skipped the round is over and the place holds.
 */
export function needsYouDeckIndex(items: ReadonlyArray<Keyed>, skippedKeys: ReadonlyArray<string>, view: NeedsYouDeckView | null): number {
  if (items.length === 0) return -1
  if (view) {
    const at = items.findIndex((it) => it.key === view.key)
    if (at >= 0) return at
  }
  const from = view ? Math.max(0, Math.min(view.index, items.length - 1)) : 0
  const open = firstNotSkipped(items, new Set(skippedKeys), from)
  return open >= 0 ? open : from
}

/** The card one step along the list, or null at an end: the list has a first card and a last one, and neither goes round. */
export function needsYouDeckStep(index: number, count: number, way: -1 | 1): number | null {
  const to = index + way
  return to >= 0 && to < count ? to : null
}

/**
 * **Skip for now** on the card at `index`: the skipped keys as they stand after it, and where the
 * deck lands. The card goes to the back of the round, so the deck lands on the next card not yet
 * skipped, going round to the top. Once every card has been skipped the round starts over with
 * this card alone at its back.
 */
export function needsYouDeckSkip(items: ReadonlyArray<Keyed>, skippedKeys: ReadonlyArray<string>, index: number): { skippedKeys: string[]; index: number } {
  const item = items[index]
  if (!item) return { skippedKeys: [...skippedKeys], index: Math.max(0, Math.min(index, items.length - 1)) }
  const live = skippedKeys.filter((k) => k !== item.key && items.some((it) => it.key === k))
  const next = live.length + 1 >= items.length ? [item.key] : [...live, item.key]
  const lands = items.length > 1 ? firstNotSkipped(items, new Set(next), (index + 1) % items.length) : index
  return { skippedKeys: next, index: lands >= 0 ? lands : index }
}

/** The lines under the card: the cards a swipe left brings next, and how many stand after those. */
export function needsYouDeckUpNext<T>(items: ReadonlyArray<T>, index: number, shown = 2): { next: T[]; more: number } {
  const after = index >= 0 ? items.slice(index + 1) : []
  return { next: after.slice(0, shown), more: Math.max(0, after.length - shown) }
}

/** How the deck draws a move: a neighbour slides in whole, a card further off arrives with a short slide from its side. */
export type NeedsYouDeckEnterKind = 'slide' | 'nudge'

/** The way and the kind of the move from one card to another, null when the card does not change. */
export function needsYouDeckEnter(from: number, to: number): { way: -1 | 1; kind: NeedsYouDeckEnterKind } | null {
  if (from === to) return null
  return { way: to > from ? 1 : -1, kind: Math.abs(to - from) === 1 ? 'slide' : 'nudge' }
}

/** What a screen reader hears on a dash: the card's place and its title. */
export function needsYouDashName(index: number, count: number, title: string): string {
  return `Card ${index + 1} of ${count}: ${title}`
}
