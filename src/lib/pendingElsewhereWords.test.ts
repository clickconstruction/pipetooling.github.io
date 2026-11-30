import { describe, expect, it } from 'vitest'
import { describePendingElsewhereAlone } from './pendingElsewhereWords'

describe('describePendingElsewhereAlone, for a week with nothing pending (finding 565)', () => {
  it('says the count by itself, and whether the rest can only be older', () => {
    expect(describePendingElsewhereAlone(7, '2026-11-29', '2026-11-29')).toBe('7 sessions wait in earlier weeks.')
    expect(describePendingElsewhereAlone(1, '2026-11-29', '2026-11-29')).toBe('1 session waits in earlier weeks.')
    expect(describePendingElsewhereAlone(3, '2026-11-15', '2026-11-29')).toBe('3 sessions wait in other weeks.')
  })

  it('says nothing for none, or for a count that is not known', () => {
    expect(describePendingElsewhereAlone(0, '2026-11-29', '2026-11-29')).toBe('')
    expect(describePendingElsewhereAlone(null, '2026-11-29', '2026-11-29')).toBe('')
  })
})
