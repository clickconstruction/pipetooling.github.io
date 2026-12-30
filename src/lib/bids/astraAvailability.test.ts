import { describe, expect, it } from 'vitest'
import { astraAvailability, checkerWords, type AstraFleet } from './astraFleet'

const fleet: AstraFleet = {
  asOf: '2026-12-30T04:00:00Z',
  checkedAt: '2026-12-30T03:59:01Z',
  checker: 'enabled',
  busy: false,
  queued: 0,
  blocked: 0,
  review: 0,
  recovery: 0,
  rows: [],
  pickup: { enabled: true, ready: 12, version: 'sample' },
}
describe('Astra worker heartbeat', () => {
  it('reports a missed check even with automatic pickup enabled and no queue', () => {
    const old = { ...fleet, checkedAt: '2026-12-17T04:00:00Z' }
    expect(astraAvailability(old)).toBe('Overdue')
    expect(checkerWords(old)).toBe('Check overdue · Last check · 13d ago')
    expect(astraAvailability({ ...old, queued: 2 })).toBe('Overdue')
    expect(astraAvailability({ ...old, pickup: undefined })).toBe('Overdue')
  })
  it('uses the server snapshot, allowing exactly three minutes for the next check', () => {
    expect(astraAvailability({ ...fleet, checkedAt: '2026-12-30T03:57:00Z' })).toBe('Available')
    expect(astraAvailability({ ...fleet, checkedAt: '2026-12-30T03:56:59.999Z' })).toBe('Overdue')
  })
  it('does not treat the developer setting as a signal of worker presence', () => {
    expect(astraAvailability({ ...fleet, pickup: { enabled: false, ready: 0, version: 'test' } })).toBe(
      'Available',
    )
    expect(astraAvailability({ ...fleet, queued: 1 })).toBe('Queued')
  })
  it('accepts an active lease during a long turn and respects a stopped worker', () => {
    const busy = { ...fleet, busy: true, checkedAt: '2026-12-30T03:45:00Z' }
    expect(astraAvailability(busy)).toBe('Working')
    expect(checkerWords(busy)).not.toContain('overdue')
    expect(astraAvailability({ ...busy, checker: 'stopped' })).toBe('Stopped')
    expect(astraAvailability({ ...fleet, checker: 'missing' })).toBe('No worker')
    expect(astraAvailability({ ...fleet, checker: 'unavailable' })).toBe('Unavailable')
  })
  it.each([null, 'invalid', '2026-12-30T04:00:01Z'])('never infers availability from %s', (checkedAt) => {
    const sample = { ...fleet, checkedAt }
    expect(astraAvailability(sample)).toBe('Unknown')
    expect(checkerWords(sample)).not.toMatch(/NaN|Just now/)
  })
})
