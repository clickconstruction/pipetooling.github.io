// @vitest-environment jsdom
/**
 * The chips over a board (punch list #468, step 3): a count a state, and the press that narrows to it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RobotLineChips } from './RobotLineChips'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

afterEach(() => cleanup())

const counts = { none: 4, working: 2, waits: 1, done: 0, blind: 3, left: 0 }

describe('RobotLineChips', () => {
  it('counts every state in the order of the card, and a state no bid is in is not a press', () => {
    const { container } = render(<RobotLineChips counts={counts} active={null} onPick={() => {}} />)
    const chips = [...container.querySelectorAll('[data-robot-chip]')].map((c) => c.textContent)
    expect(chips).toEqual(['Not picked up 4', 'Robot working 2', 'Waits on you 1', 'Done 0', 'Blind 3', 'Left to you 0'])
    expect(screen.getAllByRole('button')).toHaveLength(4)
    expect(screen.queryByRole('button', { name: /Done/ })).toBeNull()
  })

  it('a press narrows to the state, and a press on the lit chip shows every bid again', () => {
    const onPick = vi.fn()
    const { rerender } = render(<RobotLineChips counts={counts} active={null} onPick={onPick} />)
    fireEvent.click(screen.getByRole('button', { name: /Waits on you/ }))
    expect(onPick).toHaveBeenLastCalledWith('waits')
    rerender(<RobotLineChips counts={counts} active="waits" onPick={onPick} />)
    expect(screen.getByRole('button', { name: /Waits on you/ }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /Waits on you/ }))
    expect(onPick).toHaveBeenLastCalledWith(null)
  })

  it('on a phone every chip stands a fingertip tall, and at a desk none is made taller (finding 1056)', () => {
    const { container, rerender } = render(<RobotLineChips counts={counts} active={null} onPick={() => {}} thumb />)
    const heights = () => [...container.querySelectorAll<HTMLElement>('[data-robot-chip]')].map((c) => c.style.minHeight)
    expect(heights()).toEqual(Array(6).fill(`${PHONE_PRESS_MIN_HEIGHT}px`))
    rerender(<RobotLineChips counts={counts} active={null} onPick={() => {}} />)
    expect(heights()).toEqual(Array(6).fill(''))
  })

  it('the lit chip stays a press when its last bid moves on, so the board is never stuck narrowed', () => {
    render(<RobotLineChips counts={{ ...counts, waits: 0 }} active="waits" onPick={() => {}} />)
    expect(screen.getByRole('button', { name: /Waits on you/ })).toBeTruthy()
  })
})
