import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { prefersReducedMotion } from '../../lib/landOn'
import {
  CARD_SWIPE_EASE,
  CARD_SWIPE_GAP,
  CARD_SWIPE_SLOP,
  cardSwipeAxis,
  cardSwipeFrameHeight,
  cardSwipeOffset,
  cardSwipeProgress,
  cardSwipeSettle,
  cardSwipeSettleMs,
  cardSwipeVelocity,
  type CardSwipeAxis,
  type CardSwipeSample,
} from '../../lib/cardSwipe'
import type { NeedsYouDeckEnterKind } from '../../lib/dashboard/needsYouDeck'

/** A move the card made: the deck draws each one once, by its id. */
export interface NeedsYouDeckEnter {
  id: number
  way: -1 | 1
  kind: NeedsYouDeckEnterKind
}

/** The card's side padding, which the frame reaches across so a card slides out under the card's own edge. */
const BLEED = '1.25rem'
/** How far a card further off slides as it arrives, and how long that takes. */
const NUDGE_PX = 28
const NUDGE_MS = 180
/** How far the card gives when a key asks for a card that is not there. */
const BUMP_PX = 12

/** A neighbour is drawn only while the deck moves, and nothing in it can be pressed or focused. React 18 has no `inert` prop of its own. */
const INERT = { inert: '' } as object

interface Touch {
  id: number
  x: number
  y: number
  axis: CardSwipeAxis
  /** Where the card starts to move from: the slop past where the finger landed, so the card never jumps as the swipe is read. */
  originX: number
  width: number
  gap: number
  samples: CardSwipeSample[]
  /** The person asked their device for less motion: the swipe is decided at the lift and nothing slides. */
  still: boolean
}

/**
 * The one card of Walk the list, and the swipe that looks through the rest (`cardSwipe.ts`,
 * `needsYouDeck.ts`). Swipe left for the next card, right for the one before. The card follows the
 * finger with its neighbour beside it, the frame growing toward a taller card and never cutting the card
 * under the finger, and the deck settles with a short ease. A side with no card resists. A move that is mostly up or down
 * scrolls the page: the frame takes only sideways touches (`touch-action: pan-y`).
 *
 * The parent owns which card is in view. A swipe or an arrow key asks it for a step with `onStep`, and
 * the parent answers with the new `index` and an `enter` that says how the card arrives. The deck then
 * draws that arrival from where the finger let go, so the dashes and the count turn the moment the
 * finger lifts. Every other way to a card (a chevron, a dash, Skip for now, a chip of the trail) comes
 * in through `enter` alone and is drawn the same way.
 *
 * A swipe that starts on a button never presses it. A person who asked their device for less motion
 * gets the same moves with no slide. A pointer of any kind swipes, so a mouse drags the card too.
 */
export function NeedsYouSwipeDeck({
  index,
  count,
  enter,
  label,
  onStep,
  renderCard,
}: {
  index: number
  count: number
  enter: NeedsYouDeckEnter | null
  /** What a screen reader hears on the card: its place in the list. */
  label: string
  /** A swipe or an arrow key asks for the neighbour. Called only when that neighbour is there. */
  onStep: (way: -1 | 1) => void
  renderCard: (index: number) => ReactNode
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const earlierRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLDivElement>(null)
  const touch = useRef<Touch | null>(null)
  /** Where the finger let go, for the arrival that follows it. */
  const release = useRef<{ offset: number; velocity: number; height: number } | null>(null)
  const restHeight = useRef(0)
  const played = useRef<number | null>(enter?.id ?? null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const suppressClick = useRef(false)
  const suppressTimer = useRef<ReturnType<typeof setTimeout>>()
  const [dragging, setDragging] = useState(false)
  const [doneEnter, setDoneEnter] = useState<number | null>(enter?.id ?? null)

  const hasEarlier = index > 0
  const hasNext = index < count - 1
  const ends = { hasEarlier, hasNext }
  // The neighbours are in the page only while the deck moves: under a finger, or while a card arrives.
  const live = dragging || (enter != null && enter.id !== doneEnter)

  useEffect(
    () => () => {
      clearTimeout(timer.current)
      clearTimeout(suppressTimer.current)
    },
    [],
  )

  /** The deck at rest: every style a move set is taken back, and the neighbours leave the page. */
  const settled = () => {
    clearTimeout(timer.current)
    timer.current = undefined
    release.current = null
    const track = trackRef.current
    const frame = frameRef.current
    if (track) {
      track.style.transition = ''
      track.style.transform = ''
      track.style.opacity = ''
    }
    if (frame) {
      frame.style.transition = ''
      frame.style.height = ''
    }
    setDragging(false)
    setDoneEnter(played.current)
  }

  /** The card under the finger: it sits at `offset`, and the frame is as tall as the move between the two cards asks. */
  const place = (offset: number, t: Touch) => {
    const track = trackRef.current
    const frame = frameRef.current
    const card = cardRef.current
    if (!track || !frame || !card) return
    const toward = offset < 0 ? nextRef.current : earlierRef.current
    const from = card.offsetHeight
    const to = toward ? toward.offsetHeight : from
    track.style.transition = 'none'
    track.style.transform = `translate3d(${offset}px, 0, 0)`
    frame.style.transition = 'none'
    frame.style.height = `${cardSwipeFrameHeight(from, to, cardSwipeProgress(offset, t.width, t.gap))}px`
  }

  /** The card let go: it eases home, the frame eases to the card's own height, and then the deck is at rest. */
  const glide = (ms: number, toHeight: number | null, fade: boolean) => {
    const track = trackRef.current
    const frame = frameRef.current
    if (!track || !frame) {
      settled()
      return
    }
    track.style.transition = `transform ${ms}ms ${CARD_SWIPE_EASE}${fade ? `, opacity ${ms}ms ease-out` : ''}`
    track.style.transform = 'translate3d(0, 0, 0)'
    if (fade) track.style.opacity = '1'
    if (toHeight != null) {
      frame.style.transition = `height ${ms}ms ${CARD_SWIPE_EASE}`
      frame.style.height = `${toHeight}px`
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(settled, ms + 30)
  }

  // A card arrives: from where the finger let go when a swipe brought it, from its own side otherwise.
  useLayoutEffect(() => {
    if (enter == null || played.current === enter.id) return
    played.current = enter.id
    const given = release.current
    release.current = null
    const track = trackRef.current
    const frame = frameRef.current
    const card = cardRef.current
    const width = track ? track.getBoundingClientRect().width : 0
    if (!track || !frame || !card || width <= 0 || prefersReducedMotion()) {
      settled()
      return
    }
    const gap = parseFloat(getComputedStyle(frame).paddingLeft) || CARD_SWIPE_GAP
    const toHeight = card.offsetHeight
    const fromHeight = given?.height || restHeight.current || toHeight
    const slide = enter.kind === 'slide'
    const start = slide ? enter.way * (width + gap) + (given?.offset ?? 0) : enter.way * NUDGE_PX
    track.style.transition = 'none'
    track.style.transform = `translate3d(${start}px, 0, 0)`
    if (!slide) track.style.opacity = '0.25'
    frame.style.transition = 'none'
    frame.style.height = `${fromHeight}px`
    // Read the layout once so the browser draws the start before the ease begins.
    void track.offsetWidth
    glide(slide ? cardSwipeSettleMs(Math.abs(start), given?.velocity ?? 0) : NUDGE_MS, toHeight, !slide)
  })

  // The card's own height at rest, kept for the next arrival. After the effect above, which reads the height before it.
  useLayoutEffect(() => {
    if (cardRef.current) restHeight.current = cardRef.current.offsetHeight
  })

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    clearTimeout(suppressTimer.current)
    suppressClick.current = false
    if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0) || count < 2) return
    const track = trackRef.current
    const frame = frameRef.current
    if (!track || !frame) return
    // A touch on a deck still settling ends the settle where it was going.
    if (timer.current !== undefined) settled()
    touch.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      axis: 'undecided',
      originX: e.clientX,
      width: track.getBoundingClientRect().width,
      gap: parseFloat(getComputedStyle(frame).paddingLeft) || CARD_SWIPE_GAP,
      samples: [],
      still: prefersReducedMotion(),
    }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const t = touch.current
    if (!t || t.id !== e.pointerId) return
    if (t.axis === 'undecided') {
      const dx = e.clientX - t.x
      t.axis = cardSwipeAxis(dx, e.clientY - t.y)
      if (t.axis === 'down') {
        touch.current = null
        return
      }
      if (t.axis !== 'across') return
      t.originX = t.x + Math.sign(dx) * Math.min(Math.abs(dx), CARD_SWIPE_SLOP)
      suppressClick.current = true
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        /* jsdom / older browsers */
      }
      if (!t.still) setDragging(true)
    }
    t.samples.push({ x: e.clientX, t: e.timeStamp })
    if (t.samples.length > 16) t.samples.shift()
    if (!t.still) place(cardSwipeOffset(e.clientX - t.originX, t.width, ends), t)
  }

  function endTouch(e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    const t = touch.current
    if (!t || t.id !== e.pointerId) return
    touch.current = null
    if (t.axis !== 'across') return
    // The drag must not also press what is under it. A new touch lifts this at once.
    suppressTimer.current = setTimeout(() => {
      suppressClick.current = false
    }, 400)
    const dx = e.clientX - t.originX
    const velocity = cardSwipeVelocity([...t.samples, { x: e.clientX, t: e.timeStamp }])
    const move = cancelled ? 0 : cardSwipeSettle({ dx, velocity, width: t.width, ...ends })
    if (t.still) {
      if (move !== 0) onStep(move)
      return
    }
    const offset = cardSwipeOffset(dx, t.width, ends)
    if (move !== 0) {
      release.current = { offset, velocity, height: frameRef.current?.offsetHeight ?? 0 }
      // The parent answers with the new card and its `enter`. Should it not, the deck still comes to rest.
      clearTimeout(timer.current)
      timer.current = setTimeout(settled, 400)
      onStep(move)
      return
    }
    glide(cardSwipeSettleMs(Math.abs(offset), velocity), cardRef.current ? cardRef.current.offsetHeight : null, false)
  }

  /** A key asked for a card that is not there: the card gives a little that way and comes back. */
  const bump = (way: -1 | 1) => {
    const track = trackRef.current
    if (!track || prefersReducedMotion()) return
    track.style.transition = 'transform 90ms ease-out'
    track.style.transform = `translate3d(${-way * BUMP_PX}px, 0, 0)`
    clearTimeout(timer.current)
    timer.current = setTimeout(() => glide(160, null, false), 90)
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) return
    const way = e.key === 'ArrowRight' ? 1 : -1
    e.preventDefault()
    if (way === 1 ? hasNext : hasEarlier) onStep(way)
    else bump(way)
  }

  const neighbour = (way: -1 | 1) => (
    <div
      ref={way === 1 ? nextRef : earlierRef}
      data-needs-you-neighbour={way === 1 ? 'next' : 'earlier'}
      aria-hidden
      {...INERT}
      style={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: way === 1 ? `translateX(calc(100% + ${BLEED}))` : `translateX(calc(-100% - ${BLEED}))` }}
    >
      {renderCard(index + way)}
    </div>
  )

  return (
    <div
      ref={frameRef}
      data-needs-you-deck={live ? 'moving' : 'rest'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endTouch(e, false)}
      onPointerCancel={(e) => endTouch(e, true)}
      onKeyDown={onKeyDown}
      onClickCapture={(e) => {
        if (suppressClick.current) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
      style={{
        position: 'relative',
        // Hidden, not clip: an older phone does not know clip, and a neighbour past the screen's edge would let the page slide sideways.
        overflow: 'hidden',
        margin: `0 -${BLEED} 0.75rem`,
        padding: `0 ${BLEED}`,
        touchAction: 'pan-y',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      <div ref={trackRef} className="needsYouDeckCard" role="group" aria-label={label} aria-keyshortcuts="ArrowLeft ArrowRight" tabIndex={0} style={{ position: 'relative', borderRadius: 10 }}>
        {live && hasEarlier ? neighbour(-1) : null}
        <div ref={cardRef} data-needs-you-in-view="">
          {renderCard(index)}
        </div>
        {live && hasNext ? neighbour(1) : null}
      </div>
    </div>
  )
}
