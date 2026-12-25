// @vitest-environment jsdom
/**
 * People → Subs' reach tiles on a phone (punch list #521): every tile a desk draws is drawn, two to a row, the
 * pay run's press is a fingertip tall, and a desk keeps its one wrapping row.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PeopleSubsReach } from './PeopleSubsReach'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import type { OwedTiles } from '../../lib/people/subOwedBreakdown'

afterEach(cleanup)

const tiles = (over: Partial<OwedTiles> = {}): OwedTiles => ({
  owed: 6150,
  owedPeople: 2,
  owedSheets: 3,
  ready: 1200,
  readySheets: 1,
  shared: 0,
  sharedSheets: 0,
  payrollOpen: 0,
  payrollSheets: 0,
  teamOpen: 0,
  rows: 6150,
  addsUp: true,
  ...over,
})

const heads = () => [...screen.getByTestId('subs-reach-tiles').children].map((tile) => tile.firstElementChild?.textContent)

describe('PeopleSubsReach · on a phone', () => {
  it('draws the four tiles a desk draws, two to a row', () => {
    render(<PeopleSubsReach tiles={tiles()} rule="owed" narrow onOpenPayRun={() => {}} />)
    const box = screen.getByTestId('subs-reach-tiles')
    expect(heads()).toEqual(['Owed to subs', 'Ready to pay now', "On nobody's row", 'Adds up'])
    expect(box.style.display).toBe('grid')
    expect(box.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))')
    // With nothing shared the tile still stands, saying so, as it does at a desk.
    expect(screen.getByTestId('subs-reach-shared').textContent).toContain('every sheet has one sub')
    expect(screen.getByTestId('subs-reach-adds-up').textContent).toContain('= $6,150.00 ✓')
    // Four tiles fill two rows, so the last one keeps its half.
    expect(screen.getByTestId('subs-reach-adds-up').style.gridColumn).toBe('')
  })

  it('the pay run press is a fingertip tall and still opens the pay run', () => {
    const open = vi.fn()
    render(<PeopleSubsReach tiles={tiles()} rule="owed" narrow onOpenPayRun={open} />)
    const press = screen.getByTestId('subs-reach-pay-run')
    expect(press.style.minHeight).toBe(`${PHONE_PRESS_MIN_HEIGHT}px`)
    // The margin gives the growth back, so the tile is no taller for it.
    expect(press.style.marginTop).toBe('-13px')
    expect(press.style.marginBottom).toBe('-13px')
    fireEvent.click(press)
    expect(open).toHaveBeenCalledTimes(1)
    // The press takes a line of its own, so no dot is left hanging where the line would wrap.
    expect(press.parentElement!.textContent).toBe('1 sheetOpen the pay run ›')
    expect(press.previousElementSibling?.tagName).toBe('BR')
  })

  it('with In no figure there are five tiles, and the box that adds up takes a row of its own', () => {
    render(<PeopleSubsReach tiles={tiles({ payrollOpen: 400, payrollSheets: 1 })} rule="payroll" narrow onOpenPayRun={() => {}} />)
    expect(heads()).toEqual(['Owed to subs', 'Ready to pay now', "On nobody's row", 'In no figure', 'Adds up'])
    expect(screen.getByTestId('subs-reach-adds-up').style.gridColumn).toBe('1 / -1')
  })

  it('says when the rows and the shared sheets do not add up', () => {
    render(<PeopleSubsReach tiles={tiles({ shared: 300, sharedSheets: 1, addsUp: false })} rule="owed" narrow onOpenPayRun={() => {}} />)
    expect(screen.getByTestId('subs-reach-shared').textContent).toContain('1 sheet with no one sub')
    expect(screen.getByTestId('subs-reach-adds-up').textContent).toContain('does not add up')
  })
})

describe('PeopleSubsReach · at a desk', () => {
  it('keeps its one wrapping row, the same tiles and a press drawn as words', () => {
    render(<PeopleSubsReach tiles={tiles()} rule="owed" onOpenPayRun={() => {}} />)
    const box = screen.getByTestId('subs-reach-tiles')
    expect(heads()).toEqual(['Owed to subs', 'Ready to pay now', "On nobody's row", 'Adds up'])
    expect(box.style.display).toBe('flex')
    expect(box.style.flexWrap).toBe('wrap')
    expect(box.hasAttribute('data-reach-phone')).toBe(false)
    const press = screen.getByTestId('subs-reach-pay-run')
    expect(press.style.minHeight).toBe('')
    expect(press.style.marginTop).toBe('')
    expect(press.parentElement!.textContent).toBe('1 sheet · Open the pay run ›')
    expect(screen.getByTestId('subs-reach-adds-up').style.gridColumn).toBe('')
  })
})
