import { describe, expect, it } from 'vitest'
import { astraLine, type AstraFleet, type AstraRow } from './astraFleet'
import { elapsedTime } from './astraTiming'

const fleet: AstraFleet = {
  checker: 'enabled', checkedAt: null, asOf: '2026-12-14T13:12:35Z', busy: true, queued: 4,
  blocked: 0, review: 1, recovery: 0, rows: [],
}
const review: AstraRow = {
  id: 'b', mine: true, state: 'review', updated: '2026-12-15T14:19:00Z', step: null,
  position: null, queuedAt: null, answered: true, pickupAt: '2026-12-14T13:12:00Z', completedAt: '2026-12-14T13:13:13Z',
}
const summary = (changes: Partial<AstraRow>) => astraLine(fleet, { ...review, ...changes })

describe('Astra bid status', () => {
  it('uses only the latest turn and keeps the exact Central times in the details', () => {
    const draft = summary({})
    expect(draft.head).toBe('Astra · Review draft')
    expect(draft.line).toBe('1m 13s')
    expect(draft.timeHint).toContain('7:12:00 AM')
    expect(draft.timeHint).toContain('7:13:13 AM')
    expect(draft.bar).toEqual(['done', 'waiting', 'todo', 'todo', 'todo'])
    const approved = summary({ state: 'approved' })
    expect(approved.line).toBe('1m 13s')
    expect(approved.bar).toEqual(['done', 'done', 'todo', 'todo', 'todo'])
  })
  it('uses the fleet clock while working and stops timing at a question', () => {
    const reading = summary({ state: 'running', step: 'reading', completedAt: null })
    expect(reading.line).toBe('35s')
    expect(reading.bar).toEqual(['now', 'todo', 'todo', 'todo', 'todo'])
    expect(summary({ state: 'running', step: 'checking' }).bar).toEqual(['done', 'now', 'todo', 'todo', 'todo'])
    expect(summary({ state: 'waiting' }).bar).toEqual(['done', 'question', 'todo', 'todo', 'todo'])
    expect(summary({ state: 'waiting' }).line).toBe('')
    expect(summary({ state: 'queued', position: 2 }).line).toBe('#2 of 4')
  })
  it('never infers duration from an update, a stale result or reversed timestamps', () => {
    for (const changes of [{ pickupAt: null }, { completedAt: null }, { completedAt: 'bad' },
      { completedAt: '2026-12-13T11:01:00Z' }, { state: 'stale' as const }]) {
      expect(summary(changes).line).toBe('')
      expect(summary(changes).timeHint).toBeUndefined()
    }
    expect(summary({ state: 'stale' }).bar).toBeNull()
  })
  it('times the whole request including the wait for answers, even on the original pilot', () => {
    const requestedAt = '2026-12-14T08:34:35.112Z'
    const legacyDraftAt = '2026-12-14T08:36:20.594Z'
    const legacy = { requestedAt, pickupAt: null, completedAt: null, legacyDraftAt }
    expect(summary(legacy).line).toBe('1m 45s elapsed')
    expect(summary(legacy).timeHint).toContain('Request to draft')
    expect(summary({ ...legacy, state: 'approved' }).line).toBe('')
    expect(summary({ ...legacy, state: 'held' }).line).toBe('')
    expect(summary({ ...legacy, legacyDraftAt: null }).line).toBe('')
    expect(summary({ requestedAt, pickupAt: '2026-12-14T08:36:03Z', completedAt: legacyDraftAt, state: 'approved' }).line).toBe('1m 45s elapsed')
  })
  it('keeps short and long intervals legible', () => {
    expect(elapsedTime(0, 800)).toBe('<1s')
    expect(elapsedTime(0, 60000)).toBe('1m')
    expect(elapsedTime(0, 3661000)).toBe('1h 1m')
  })
})
