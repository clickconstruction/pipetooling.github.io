import { describe, expect, it } from 'vitest'
import { pipelineEntry, queueAction } from './bidPipeline'
import type { AstraRow } from './astraFleet'
import type { RobotProgressRow } from './robotProgress'
import type { RobotLine } from './robotLine'
const queued: AstraRow = {
  id: 'a',
  state: 'queued',
  mine: true,
  queueEvent: 'event',
  position: 3,
  step: null,
  updated: null,
  answered: false,
  queuedAt: null,
}
const entry = (extra: Partial<AstraRow> = {}) => pipelineEntry('a', { ...queued, ...extra }, null, null, 4)!
describe('bid pipeline', () => {
  it('permits a move only on a current owned queue ticket', () => {
    expect(queueAction(entry(), null)).toBe('front')
    expect(queueAction(entry({ mine: false }), null)).toBeNull()
    expect(queueAction(entry({ queueEvent: null }), null)).toBeNull()
    expect(queueAction(entry({ state: 'running' }), null)).toBeNull()
    expect(queueAction(entry({ position: 1, promoted: true }), 'older')).toBeNull()
    expect(queueAction(entry({ position: 1, promoted: true }), 'event')).toBe('undo_front')
    expect(entry({ answered: true }).detail).toBe('Answer saved · #3 of 4')
  })
  it('uses the recorded start and completion, never a heartbeat, approval, score or key label', () => {
    const pickupAt = '2026-12-14T13:12:00Z',
      completedAt = '2026-12-14T13:53:00Z'
    const sentence = 'A robot started at 7:12 AM and finished at 7:53 AM.'
    expect(entry({ state: 'running', pickupAt }).text).toBe('A robot picked this up at 7:12 AM.')
    expect(entry({ state: 'review', pickupAt, completedAt }).text).toBe(sentence)
    expect(entry({ state: 'approved', updated: completedAt }).text).not.toContain('AM')
    const old = {
      claimed_at: pickupAt,
      locked_at: completedAt,
      key_label: 'private',
      run_status: 'locked',
    } as RobotProgressRow
    const live = pipelineEntry('b', undefined, old, { group: 'blind' } as RobotLine, 0)
    expect(live?.text).toBe(sentence)
    expect(live?.detail).toContain('Sealed')
    expect(JSON.stringify(live)).not.toContain('private')
    expect(pipelineEntry('b', undefined, null, { group: 'none' } as RobotLine, 0)).toBeNull()
  })
})
