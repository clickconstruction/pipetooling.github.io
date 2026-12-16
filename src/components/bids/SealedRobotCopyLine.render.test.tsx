// @vitest-environment jsdom
/**
 * The line above a workflow tab for a robot's copy the server holds closed (punch list #468, call 10): it draws
 * only when `sealed_robot_copy_ids()` names the open bid, and a bid that cannot be a copy never asks.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { SealedRobotCopyLine } from './SealedRobotCopyLine'

const state: { sealed: unknown; error: unknown; calls: string[] } = { sealed: [], error: null, calls: [] }

vi.mock('../../lib/supabase', () => ({
  supabase: {
    rpc: (fn: string) => {
      state.calls.push(fn)
      return Promise.resolve({ data: state.sealed, error: state.error })
    },
  },
}))

beforeEach(() => {
  state.sealed = []
  state.error = null
  state.calls = []
})

describe('SealedRobotCopyLine', () => {
  it('a sealed copy says what it is and what opens it', async () => {
    state.sealed = ['copy-1']
    render(<SealedRobotCopyLine bid={{ id: 'copy-1', twin_source_bid_id: 'src-1', project_name: 'ZZ Shadow tower' }} sourceBidNumber="482" />)
    const note = await screen.findByTestId('sealed-robot-copy')
    expect(note.textContent).toContain('The robot’s copy is closed for now.')
    expect(note.textContent).toContain('This is the robot’s copy of b482.')
    expect(note.textContent).toContain('They open when b482 is sent, or when a best effort is recorded on its Cover Letter.')
    expect(state.calls).toEqual(['sealed_robot_copy_ids'])
  })

  it('a copy that is open draws nothing', async () => {
    state.sealed = ['another-copy']
    render(<SealedRobotCopyLine bid={{ id: 'copy-1', twin_source_bid_id: 'src-1', project_name: 'ZZ Shadow tower' }} sourceBidNumber="482" />)
    await waitFor(() => expect(state.calls).toHaveLength(1))
    expect(screen.queryByTestId('sealed-robot-copy')).toBeNull()
  })

  it('a bid that cannot be a copy never asks', () => {
    state.sealed = ['bid-1']
    render(<SealedRobotCopyLine bid={{ id: 'bid-1', twin_source_bid_id: null, project_name: 'Tower' }} />)
    expect(state.calls).toEqual([])
    expect(screen.queryByTestId('sealed-robot-copy')).toBeNull()
  })

  it('a read that fails says nothing', async () => {
    state.sealed = ['copy-1']
    state.error = { message: 'no' }
    render(<SealedRobotCopyLine bid={{ id: 'copy-1', twin_source_bid_id: 'src-1', project_name: 'ZZ Shadow tower' }} />)
    await waitFor(() => expect(state.calls).toHaveLength(1))
    expect(screen.queryByTestId('sealed-robot-copy')).toBeNull()
  })
})
