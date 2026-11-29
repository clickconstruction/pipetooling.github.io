import { describe, expect, it } from 'vitest'
import { BOARD_LINK_ORDER, BOARD_SLOT_PX, boardLinkSlotCount, boardLinkSlots, boardLinksClusterStyle, boardSlotBoxStyle, boardSlotRowStyle, type BoardLinkKind } from './bidBoardLinkSlots'

const link = (kind: BoardLinkKind, href: string) => ({ kind, href })

describe('boardLinkSlots', () => {
  it('keeps one order: folder, plans, count, submission', () => {
    expect(BOARD_LINK_ORDER).toEqual(['folder', 'plans', 'count', 'submission'])
    expect(boardLinkSlotCount(true)).toBe(5)
    expect(boardLinkSlotCount(false)).toBe(4)
  })

  it('puts each link in its own slot whatever order it came in', () => {
    const out = boardLinkSlots([link('submission', 's'), link('folder', 'f'), link('count', 'c'), link('plans', 'p')])
    expect(out.slots.map((l) => l?.href ?? null)).toEqual(['f', 'p', 'c', 's'])
    expect(out.extra).toEqual([])
  })

  it('leaves a slot empty for a link the bid does not have, so the others keep their place', () => {
    expect(boardLinkSlots([link('plans', 'p')]).slots.map((l) => l?.href ?? null)).toEqual([null, 'p', null, null])
    expect(boardLinkSlots([link('folder', 'f'), link('count', 'c')]).slots.map((l) => l?.href ?? null)).toEqual(['f', null, 'c', null])
    expect(boardLinkSlots([]).slots).toEqual([null, null, null, null])
  })

  it('puts a second CountTooling project after the slots', () => {
    const out = boardLinkSlots([link('folder', 'f'), link('count', 'c1'), link('count', 'c2'), link('count', 'c3')])
    expect(out.slots.map((l) => l?.href ?? null)).toEqual(['f', null, 'c1', null])
    expect(out.extra.map((l) => l.href)).toEqual(['c2', 'c3'])
  })
})

describe('the row of slots fits a phone card (finding 506)', () => {
  // The bid's five and the job's two: 308 px of touch targets, where a 320 px phone leaves a card 293.
  const SEVEN = boardLinkSlotCount(true) + 2

  it('on a phone card the row is never wider than the card, and its slots narrow together and keep their place', () => {
    const row = boardSlotRowStyle(SEVEN, true)
    expect(row.width).toBe(SEVEN * BOARD_SLOT_PX.touch)
    expect(row.maxWidth).toBe('100%')
    // A grid of seven columns, each from nothing up to a full touch target: on a narrow card all seven give way alike.
    expect(row.display).toBe('grid')
    expect(row.gridTemplateColumns).toBe('repeat(7, minmax(0, 44px))')
    // A slot fills its column and holds no width of its own, or it would hold the row open.
    const box = boardSlotBoxStyle(true)
    expect(box.width).toBeUndefined()
    expect(box.minWidth).toBe(0)
    expect(box.minHeight).toBe(40)
  })

  it('on a phone card the box round the row takes the card’s width, so the row has something to measure against', () => {
    expect(boardLinksClusterStyle(true).display).toBe('flex')
    expect(boardLinksClusterStyle(true).alignItems).toBe('flex-start')
  })

  it('the desk’s table is as it was: a row as wide as its slots, each 28 px', () => {
    expect(boardSlotRowStyle(SEVEN, false)).toEqual({ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', width: 196 })
    expect(boardSlotBoxStyle(false)).toEqual({ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none', width: 28, minHeight: 24 })
    expect(boardLinksClusterStyle(false)).toEqual({ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' })
  })
})
