// @vitest-environment jsdom
/**
 * The fixtures check on Counts (punch list #468, step 2): shut, it says what she gets and what it costs with one
 * press; open, every row takes one of three answers and the line counts them; checked, the press takes the right
 * and the fixed into her count, the window opens, and a row the robot missed can be written down.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { CheckRow } from '../../lib/bids/robotFixturesCheck'
import { RobotFixturesCheck, type RobotFixturesCheckProps } from './RobotFixturesCheck'

const rows: CheckRow[] = [
  { id: 'r1', tag: 'WC-1', name: 'Water closet', count: 14, per_sheet: [{ sheet: 'P-201', page: 14, count: 8 }, { sheet: 'P-202', page: 15, count: 6 }], sequence_order: 1 },
  { id: 'r2', tag: 'LAV-1', name: 'Lavatory', count: 12, per_sheet: [{ sheet: 'P-201', page: 14, count: 12 }], sequence_order: 2 },
  { id: 'r3', tag: 'BFP-1', name: 'Backflow preventer', count: 1, per_sheet: [], sequence_order: 3 },
]

function draw(over: Partial<RobotFixturesCheckProps> = {}) {
  const props: RobotFixturesCheckProps = {
    stage: 'open',
    found: 3,
    rows,
    missed: [],
    onOpen: vi.fn(),
    onAnswer: vi.fn(),
    onAddMissed: vi.fn(),
    onRemoveMissed: vi.fn(),
    onTake: vi.fn(),
    onOpenWindow: vi.fn(),
    ...over,
  }
  render(<RobotFixturesCheck {...props} />)
  return props
}

describe('RobotFixturesCheck', () => {
  it('shut: says how many it found and about how long the check takes, and shows no row', () => {
    const props = draw({ stage: 'shut', found: 8, rows: [] })
    const side = screen.getByTestId('robot-fixtures-check')
    expect(side.getAttribute('data-stage')).toBe('shut')
    expect(side.textContent).toContain('8 fixtures found.')
    expect(side.textContent).toContain('You see them by checking them. About 3 minutes.')
    expect(screen.queryAllByTestId('robot-check-row')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Check the robot’s fixtures' }))
    expect(props.onOpen).toHaveBeenCalledTimes(1)
  })

  it('open: one row a fixture with its count and sheets, and never a price', () => {
    draw()
    const drawn = screen.getAllByTestId('robot-check-row')
    expect(drawn).toHaveLength(3)
    expect(drawn[0]?.textContent).toContain('Water closet')
    expect(drawn[0]?.textContent).toContain('14')
    expect(drawn[0]?.textContent).toContain('P-201, P-202')
    expect(screen.getByTestId('robot-fixtures-check').textContent).not.toContain('$')
    expect(screen.getByTestId('robot-check-progress').textContent).toBe('0 of 3 lines answered. The robot’s fixtures open when all are.')
    expect(screen.queryByTestId('robot-check-take')).toBeNull()
    expect(screen.queryByTestId('robot-check-window')).toBeNull()
  })

  it('Right is kept at once', () => {
    const props = draw()
    const first = screen.getAllByTestId('robot-check-row')[0] as HTMLElement
    fireEvent.click(within(first).getByRole('button', { name: 'Right' }))
    expect(props.onAnswer).toHaveBeenCalledWith(rows[0], 'right', null, null)
  })

  it('Wrong count asks for the right one, and refuses the robot’s own', () => {
    const props = draw()
    const first = screen.getAllByTestId('robot-check-row')[0] as HTMLElement
    fireEvent.click(within(first).getByRole('button', { name: 'Wrong count' }))
    expect(props.onAnswer).not.toHaveBeenCalled()
    const field = within(first).getByLabelText('The right count, Water closet')
    fireEvent.change(field, { target: { value: '14' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(within(first).getByRole('alert').textContent).toBe('That is the robot’s count. Press Right.')
    expect(props.onAnswer).not.toHaveBeenCalled()
    fireEvent.change(field, { target: { value: '12' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(props.onAnswer).toHaveBeenCalledWith(rows[0], 'wrong_count', 12, null)
  })

  it('Set aside asks why, and keeps the reason picked', () => {
    const props = draw()
    const third = screen.getAllByTestId('robot-check-row')[2] as HTMLElement
    fireEvent.click(within(third).getByRole('button', { name: 'Set aside' }))
    expect(props.onAnswer).not.toHaveBeenCalled()
    fireEvent.change(within(third).getByLabelText('Why it is set aside, Backflow preventer'), { target: { value: 'by_others' } })
    expect(props.onAnswer).toHaveBeenCalledWith(rows[2], 'set_aside', null, 'by_others')
  })

  it('a fixed row shows the robot’s count struck and hers beside it', () => {
    draw({ rows: [{ ...rows[0]!, check_answer: 'wrong_count', check_count: '12.00' }, rows[1]!, rows[2]!] })
    const first = screen.getAllByTestId('robot-check-row')[0] as HTMLElement
    expect(first.querySelector('s')?.textContent).toBe('14')
    expect(first.textContent).toContain('12')
    expect(screen.getByTestId('robot-check-progress').textContent).toBe('1 of 3 lines answered. The robot’s fixtures open when all are.')
  })

  it('checked: counts the answers, takes the right and the fixed, and opens the window', () => {
    const answered: CheckRow[] = [
      { ...rows[0]!, check_answer: 'right' },
      { ...rows[1]!, check_answer: 'wrong_count', check_count: 9 },
      { ...rows[2]!, check_answer: 'set_aside', set_aside_reason: 'by_others' },
    ]
    const props = draw({ stage: 'checked', rows: answered })
    expect(screen.getByTestId('robot-check-chip').textContent).toBe('Checked by you')
    expect(screen.getByTestId('robot-check-progress').textContent).toBe('Every line answered. 1 right, 1 fixed, 1 set aside.')
    expect(screen.getByTestId('robot-check-score').textContent).toBe('The robot had 33% of its lines right, as it wrote them.')
    fireEvent.click(screen.getByRole('button', { name: 'Take 2 into my count' }))
    expect(props.onTake).toHaveBeenCalledWith(['r1', 'r2'])
    fireEvent.click(screen.getByRole('button', { name: 'Open the robot’s fixtures' }))
    expect(props.onOpenWindow).toHaveBeenCalledTimes(1)
  })

  it('checked and taken: says how many are in her count, and a row in her count takes no new answer', () => {
    const taken: CheckRow[] = [
      { ...rows[0]!, check_answer: 'right', taken_at: '2026-12-07T15:05:00Z', count_row_id: 'c1' },
      { ...rows[1]!, check_answer: 'set_aside', set_aside_reason: 'existing' },
    ]
    draw({ stage: 'checked', rows: taken })
    expect(screen.getByTestId('robot-check-taken').textContent).toBe('1 taken into your count.')
    expect(screen.queryByTestId('robot-check-take')).toBeNull()
    const first = screen.getAllByTestId('robot-check-row')[0] as HTMLElement
    expect((within(first).getByRole('button', { name: 'Wrong count' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a missed row is written down by name and count, and taken off', () => {
    const answered: CheckRow[] = rows.map((r) => ({ ...r, check_answer: 'right' }))
    const props = draw({ stage: 'checked', rows: answered, missed: [{ id: 'm1', name: 'Hose bibb, east wall', count: '1.00' }] })
    expect(screen.getByTestId('robot-check-missed-row').textContent).toContain('Hose bibb, east wall · 1')
    fireEvent.click(screen.getByRole('button', { name: 'Take it off, Hose bibb, east wall' }))
    expect(props.onRemoveMissed).toHaveBeenCalledWith('m1')
    fireEvent.click(screen.getByTestId('robot-check-missed-add'))
    expect(screen.getByText('Name the fixture the robot missed.')).toBeTruthy()
    expect(props.onAddMissed).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('The fixture it missed'), { target: { value: ' Floor sink ' } })
    fireEvent.change(screen.getByLabelText('How many'), { target: { value: '2' } })
    fireEvent.click(screen.getByTestId('robot-check-missed-add'))
    expect(props.onAddMissed).toHaveBeenCalledWith('Floor sink', 2)
  })

  it('names the reason a press was refused', () => {
    draw({ error: 'Beside me is for ZZ test bids only, for now.' })
    expect(screen.getByText('Beside me is for ZZ test bids only, for now.')).toBeTruthy()
  })
  it('the first time, the shut side explains itself in three sentences with the guide', () => {
    const { rerender } = render(<MemoryRouter><RobotFixturesCheck {...{ stage: 'shut', found: 8, rows: [], missed: [], onOpen: vi.fn(), onAnswer: vi.fn(), onAddMissed: vi.fn(), onRemoveMissed: vi.fn(), onTake: vi.fn(), onOpenWindow: vi.fn() }} firstTime /></MemoryRouter>)
    const words = screen.getByTestId('robot-check-first-time')
    expect(words.textContent).toContain('A robot has done this step too. You see its work by checking it, a row at a time. What you fix, it keeps.')
    expect(within(words).getByRole('link', { name: 'How this works' }).getAttribute('href')).toBe('/help/let-the-robots-shadow-a-bid#check-the-robot-s-fixtures-on-a-test-bid')
    rerender(<MemoryRouter><RobotFixturesCheck {...{ stage: 'shut', found: 8, rows: [], missed: [], onOpen: vi.fn(), onAnswer: vi.fn(), onAddMissed: vi.fn(), onRemoveMissed: vi.fn(), onTake: vi.fn(), onOpenWindow: vi.fn() }} /></MemoryRouter>)
    expect(screen.queryByTestId('robot-check-first-time')).toBeNull()
  })
})
