// @vitest-environment jsdom
/**
 * Render smoke for a bid's steps with the robot under each (punch list #468, step 3): the inline pill's words
 * and its fold to the six boxes, each box's two lines, the box the eye is sent to, the assisted chip, and the
 * press in the line under the boxes. The kernel's own tests pin the words.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { RobotStageRow } from '../../lib/bids/robotStage'
import { robotSteps, type RobotStepsInput } from '../../lib/bids/robotSteps'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { RobotStageStrip } from './RobotStageStrip'

afterEach(() => cleanup())

const ISO = '2026-10-30T19:41:00Z'
const base: RobotStageRow = { bid_id: 'b1', shell_bid_id: 's1', shell_bid_number: '652', run_status: 'locked', claimed_at: ISO, plans_filed: true, read_at: ISO, counted_at: null, priced_at: null, locked_at: ISO, scored_at: null, questions_at: null, heartbeat_at: null, heartbeat_state: null, heartbeat_stage: null, heartbeat_progress: null, heartbeat_is_round: false, key_label: null, key_last_seen_at: null, median_minutes: null, fixtures_at: ISO, fixtures_found: 23, fixtures_sure: 21, fixtures_taken: 0, fixtures_set_aside: 0, assisted_at: null }
const you = { plans: true, counts: true, takeoff: false, pricing: false, number: false, sent: false }
const steps = (over: Partial<RobotStepsInput> = {}) => robotSteps({ row: base, beside: false, sent: false, you, fixturesOpen: true, fmtTime: () => '2:41 PM', ...over })

describe('RobotStageStrip', () => {
  it('inline: the pill says where the robot is and unfolds to the six boxes with the press', () => {
    const onPress = vi.fn()
    render(<RobotStageStrip steps={steps()} variant="inline" onNotePress={onPress} />)
    const pill = screen.getByRole('button', { name: /Robot · fixtures ready · 23/ })
    expect(screen.queryByTestId('robot-step-counts')).toBeNull()
    fireEvent.click(pill)
    expect(screen.getAllByRole('listitem')).toHaveLength(6)
    expect(screen.getByTestId('robot-step-counts').getAttribute('data-part')).toBe('done')
    expect(screen.getByTestId('robot-step-counts').textContent).toContain('You: Started.')
    expect(screen.getByTestId('robot-step-counts').textContent).toContain('Robot: Found 23 fixtures at 2:41 PM.')
    expect(screen.getByTestId('robot-step-labor').textContent).toContain('Robot: No robot does this step today.')
    expect(screen.getByTestId('robot-step-labor').textContent).not.toContain('You:')
    expect(screen.getByTestId('robot-stage-note').textContent).toContain('The robot’s fixtures are ready. 23 found, 21 sure.')
    fireEvent.click(screen.getByRole('button', { name: 'Review them' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('full: the boxes, the note, and the assisted chip once she took fixtures', () => {
    render(<RobotStageStrip steps={steps({ row: { ...base, fixtures_taken: 15 } })} assisted variant="full" />)
    expect(screen.getByTestId('robot-stage-strip')).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(6)
    expect(screen.getByTestId('robot-stage-note').textContent).toContain('You took 15 of the robot’s 23 fixtures.')
    expect(screen.getByTestId('robot-stage-assisted')).toBeTruthy()
    // No press is handed in, so the line shows none.
    expect(screen.queryByRole('button', { name: 'Open the list' })).toBeNull()
  })

  it('a bid beside her: the Counts box waits on her, marked, with the check as the press', () => {
    const onPress = vi.fn()
    render(<RobotStageStrip steps={steps({ row: { ...base, locked_at: null }, beside: true, fixturesOpen: false })} variant="full" onNotePress={onPress} />)
    const counts = screen.getByTestId('robot-step-counts')
    expect(counts.getAttribute('data-part')).toBe('waiting')
    expect(counts.getAttribute('data-on')).toBe('true')
    expect(counts.textContent).toContain('Check them to see them.')
    expect(screen.getByTestId('robot-step-takeoff').getAttribute('data-on')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Check the robot’s fixtures' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('on a phone the press under the boxes is a thumb tall, on a row of its own', () => {
    render(<RobotStageStrip steps={steps()} variant="full" onNotePress={() => {}} thumb />)
    const press = screen.getByRole('button', { name: 'Review them' })
    expect(press.style.minHeight).toBe(`${PHONE_PRESS_MIN_HEIGHT}px`)
    expect(press.style.flex).toBe('0 0 100%')
  })

  it('detached: the pill only toggles, and the parent draws the boxes', () => {
    const onToggle = vi.fn()
    render(<RobotStageStrip steps={steps()} variant="inline" detached expanded onToggleExpanded={onToggle} />)
    expect(screen.queryByTestId('robot-step-counts')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Robot · fixtures ready · 23/ }))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })
})
