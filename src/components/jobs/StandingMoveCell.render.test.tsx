// @vitest-environment jsdom
/**
 * The ⋯ press of a standing-and-move cell (finding 593, its second half): Jobs → Subs opens on a view whose every
 * row drew this press named *More* alone. The cell hands the menu its row's name.
 */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StandingMoveCell } from './StandingMoveCell'
import type { StandingMove } from '../../lib/subs/standingMove'

afterEach(() => cleanup())

const move: StandingMove = { kind: 'send', label: 'Send the work order', tone: 'primary', hint: null }
const menu = [{ label: 'Remove the window', onClick: () => {} }]

describe('StandingMoveCell, the ⋯ press', () => {
  it('two rows read two names, each beginning with the words of the press', () => {
    render(
      <>
        <StandingMoveCell standing={<span>standing</span>} primary={move} menu={menu} menuName="More for Dana Whitfield, 1139 Kingsbury Clinic" />
        <StandingMoveCell standing={<span>standing</span>} primary={move} menu={menu} menuName="More for Rough In, 1139 Kingsbury Clinic" />
      </>,
    )
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
    const one = screen.getByRole('button', { name: 'More for Dana Whitfield, 1139 Kingsbury Clinic' })
    expect(screen.getByRole('button', { name: 'More for Rough In, 1139 Kingsbury Clinic' })).toBeTruthy()
    fireEvent.click(one)
    expect(screen.getByRole('menuitem', { name: 'Remove the window' })).toBeTruthy()
  })

  it('a cell given no name keeps the plain word', () => {
    render(<StandingMoveCell standing={<span>standing</span>} primary={move} menu={menu} />)
    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy()
  })

  it('the Subs view names both of its cells, the table’s and the phone card’s', () => {
    const src = readFileSync('src/components/jobs/JobsSubsWorkView.tsx', 'utf8')
    expect(src.split('menuName={rowMenuName(g, r)}').length - 1).toBe(2)
    expect(src).toContain("subSheetPressName('More', { sub: r.kind === 'stage' ? r.stage.name : r.board.subName, jobNumber: null, jobName: g.primary, address: null })")
  })
})
