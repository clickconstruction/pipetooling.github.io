// @vitest-environment jsdom
/**
 * The robot's line, drawn (punch list #468, step 3): the words, the press in the line and the bar of five,
 * and which press does what.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { robotLineBarWords, type RobotLine } from '../../lib/bids/robotLine'
import { val } from '../../lib/valuesInPlace'
import { RobotLineBar, RobotLineView } from './RobotLineView'

afterEach(() => cleanup())

const waits: RobotLine = {
  group: 'waits',
  tone: 'amber',
  head: 'Waits on you.',
  line: `Counts: ${val('found', '8')} fixtures found at ${val('time', '9:14')}.`,
  press: { key: 'check', label: 'Check them to see them' },
  bar: ['done', 'waiting', 'now', 'todo', 'todo'],
}

const none: RobotLine = { group: 'none', tone: 'gray', head: 'No robot yet.', line: 'The next round picks it up.', press: null, bar: null }

describe('RobotLineView', () => {
  it('draws the words with their values apart, the press and the five parts', () => {
    const { container } = render(<RobotLineView line={waits} onOpen={() => {}} onPress={() => {}} />)
    expect(container.querySelector('[data-robot-line]')?.getAttribute('data-robot-group')).toBe('waits')
    expect(container.querySelector('[data-robot-head]')?.textContent).toBe('Waits on you.')
    expect(container.querySelector('[data-robot-where]')?.textContent).toBe('Counts: 8 fixtures found at 9:14.')
    expect(screen.getByRole('button', { name: 'Check them to see them' })).toBeTruthy()
    const parts = [...container.querySelectorAll('[data-robot-bar] [data-part]')].map((p) => p.getAttribute('data-part'))
    expect(parts).toEqual(['done', 'waiting', 'now', 'todo', 'todo'])
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(robotLineBarWords(waits.bar!))
  })

  it('a press on the words opens the sheet, and the press in the line does its own act', () => {
    const onOpen = vi.fn()
    const onPress = vi.fn()
    render(<RobotLineView line={waits} onOpen={onOpen} onPress={onPress} />)
    fireEvent.click(screen.getByTitle('Open the robot’s sheet'))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onPress).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Check them to see them' }))
    expect(onPress).toHaveBeenCalledWith('check')
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('a bid no robot has says why, with no bar and no press', () => {
    const { container } = render(<RobotLineView line={none} />)
    expect(container.textContent).toContain('No robot yet. The next round picks it up.')
    expect(container.querySelector('[data-robot-bar]')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('with no act for the press, the line shows none', () => {
    render(<RobotLineView line={waits} onOpen={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Check them to see them' })).toBeNull()
  })

  it('on a phone each press is a thumb tall and the press in the line has its own row (finding 1052)', () => {
    render(<RobotLineView line={waits} onOpen={() => {}} onPress={() => {}} thumb />)
    const words = screen.getByTitle('Open the robot’s sheet')
    const press = screen.getByRole('button', { name: 'Check them to see them' })
    expect(words.style.minHeight).toBe('44px')
    expect(press.style.minHeight).toBe('44px')
    expect(press.style.flex).toBe('0 0 100%')
  })

  it('at a desk the presses keep the line’s own height', () => {
    render(<RobotLineView line={waits} onOpen={() => {}} onPress={() => {}} />)
    expect(screen.getByTitle('Open the robot’s sheet').style.minHeight).toBe('')
    expect(screen.getByRole('button', { name: 'Check them to see them' }).style.minHeight).toBe('')
  })

  it('says the bar in words', () => {
    expect(robotLineBarWords(['done', 'waiting', 'now', 'todo', 'todo'])).toBe(
      'Plans: Done. Counts: Done, and waiting on your check. Takeoff: The robot is on this step now. Pricing: Not reached yet. The number: Not reached yet.',
    )
  })
})

it('can move the robot bar below the estimate while preserving its five reported states', () => {
  const { container } = render(<><RobotLineBar parts={waits.bar!} underEstimate /><RobotLineView line={waits} separateBar /></>)
  expect(container.querySelectorAll('[data-robot-bar]')).toHaveLength(1)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Robot · ' + robotLineBarWords(waits.bar!))
  expect(container.querySelector('[data-part="done"]')?.getAttribute('style')).toContain('violet')
  expect(container.querySelector('[data-part="todo"]')?.getAttribute('style')).not.toContain('violet')
  expect(screen.getByText('Waits on you.')).toBeTruthy()
})
