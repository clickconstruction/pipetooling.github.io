/**
 * The swipe that looks through a deck of cards one at a time: the Dashboard's Needs you card in
 * Walk the list, drawn by `NeedsYouSwipeDeck`. Left brings the next card and right the one before.
 * The card follows the finger. Let go far enough across, or with a flick, and the deck settles on
 * the neighbour. Short of that the card springs back. A side with no card resists.
 *
 * Every decision is here and pure: which way a touch is going, where the card sits under the
 * finger, where it settles, and how long the settle takes. The component only wires them.
 * A negative `dx` is a finger moving left, toward the next card.
 */

/** How far a touch travels before it is read as a swipe or a scroll. */
export const CARD_SWIPE_SLOP = 8

/** A touch counts as going across only when it is this much more across than down, so a scroll that drifts stays a scroll. */
export const CARD_SWIPE_ACROSS_RATIO = 1.25

/** The space between two cards as they pass, where the frame does not give its own. */
export const CARD_SWIPE_GAP = 20

/** A release at this speed, in px a millisecond, is a flick. */
export const CARD_SWIPE_FLICK = 0.35

/** A flick still has to have moved the card this far, so a tap that trembles is never one. */
export const CARD_SWIPE_FLICK_MIN = 24

/** The settle's curve: quick off the finger, soft at the end. */
export const CARD_SWIPE_EASE = 'cubic-bezier(0.22, 0.8, 0.26, 1)'

export type CardSwipeAxis = 'across' | 'down' | 'undecided'

/** A touch that has moved (dx, dy) from where it landed: a swipe across, a scroll, or not decided yet. */
export function cardSwipeAxis(dx: number, dy: number): CardSwipeAxis {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (ax < CARD_SWIPE_SLOP && ay < CARD_SWIPE_SLOP) return 'undecided'
  return ax >= ay * CARD_SWIPE_ACROSS_RATIO ? 'across' : 'down'
}

/** Which neighbours the card in view has. */
export interface CardSwipeEnds {
  hasEarlier: boolean
  hasNext: boolean
}

/**
 * Where the card sits while the finger is down. Toward a neighbour it follows the finger, never
 * past one card's width. Toward a side with no card it resists: it moves less the further it is
 * pulled, and never further than two fifths of its width.
 */
export function cardSwipeOffset(dx: number, width: number, ends: CardSwipeEnds): number {
  if (width <= 0 || dx === 0) return 0
  const open = dx < 0 ? ends.hasNext : ends.hasEarlier
  if (open) return Math.max(-width, Math.min(width, dx))
  const reach = width * 0.4
  const pulled = (1 - 1 / ((Math.abs(dx) * 0.55) / reach + 1)) * reach
  return dx < 0 ? -pulled : pulled
}

/** How far across a card must be let go to settle on its neighbour with no flick: three tenths of its width, 140 px at most. */
export function cardSwipeFarAt(width: number): number {
  return Math.min(width * 0.3, 140)
}

/** 1 is the next card, -1 the one before, 0 the card stays. */
export type CardSwipeMove = -1 | 0 | 1

/**
 * Where the deck settles when the finger lifts. `velocity` is px a millisecond, signed like `dx`.
 * A flick the way the card was going moves it. A flick back keeps it, however far it had gone.
 * With no flick the distance decides. A side with no card never moves.
 */
export function cardSwipeSettle(input: { dx: number; velocity: number; width: number } & CardSwipeEnds): CardSwipeMove {
  const { dx, velocity, width } = input
  if (dx === 0 || width <= 0) return 0
  const way: CardSwipeMove = dx < 0 ? 1 : -1
  if (!(way === 1 ? input.hasNext : input.hasEarlier)) return 0
  const far = Math.abs(dx)
  if (Math.abs(velocity) >= CARD_SWIPE_FLICK) {
    const sameWay = velocity < 0 === dx < 0
    if (!sameWay) return 0
    if (far >= CARD_SWIPE_FLICK_MIN) return way
  }
  return far >= cardSwipeFarAt(width) ? way : 0
}

/** Where the finger was, and when. */
export interface CardSwipeSample {
  x: number
  t: number
}

/**
 * The finger's speed at release, px a millisecond: read over the last tenth of a second of samples,
 * so a finger that stopped before it lifted has no speed, however fast it moved before.
 */
export function cardSwipeVelocity(samples: ReadonlyArray<CardSwipeSample>, windowMs = 100): number {
  const last = samples[samples.length - 1]
  if (!last) return 0
  let first = last
  for (let i = samples.length - 2; i >= 0; i--) {
    const s = samples[i] as CardSwipeSample
    if (last.t - s.t > windowMs) break
    first = s
  }
  const dt = last.t - first.t
  return dt > 0 ? (last.x - first.x) / dt : 0
}

/** How long the settle takes, in ms: the distance left at the finger's speed, never under 150 or over 260. */
export function cardSwipeSettleMs(distance: number, velocity = 0): number {
  const speed = Math.max(Math.abs(velocity), 1.1)
  return Math.round(Math.max(150, Math.min(260, Math.abs(distance) / speed)))
}

/** How far through the move to a neighbour the card is, 0 at rest and 1 on the neighbour. The frame's height follows it. */
export function cardSwipeProgress(offset: number, width: number, gap = CARD_SWIPE_GAP): number {
  if (width <= 0) return 0
  return Math.max(0, Math.min(1, Math.abs(offset) / (width + gap)))
}

/**
 * How tall the frame is while the card moves toward a neighbour. Toward a taller card it grows with
 * the move, so nothing under the deck jumps. Toward a shorter one it holds, so the card under the
 * finger is never cut: the frame comes down to the shorter card as the deck settles on it.
 */
export function cardSwipeFrameHeight(from: number, to: number, progress: number): number {
  return Math.max(from, from + (to - from) * Math.max(0, Math.min(1, progress)))
}
