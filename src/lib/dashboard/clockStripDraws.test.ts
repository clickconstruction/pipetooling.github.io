import { describe, expect, it } from 'vitest'
import { clockStripDraws, clockStripTeamIsEmpty } from './clockStripDraws'

describe('clockStripDraws (finding 1092)', () => {
  const nobody = { openSessions: 0, clockedInToday: 0 }

  it('draws with anyone on it, whatever the scope and with or without the switch', () => {
    expect(clockStripDraws({ openSessions: 1, clockedInToday: 0, hasScopeSwitch: false, scope: 'team' })).toBe(true)
    expect(clockStripDraws({ openSessions: 0, clockedInToday: 2, hasScopeSwitch: true, scope: 'everyone' })).toBe(true)
  })

  it('keeps drawing on My Team with nobody in, so the switch stays in reach: no team, or a team with nobody in', () => {
    expect(clockStripDraws({ ...nobody, hasScopeSwitch: true, scope: 'team' })).toBe(true)
  })

  it('rests on Company with nobody in, and for a viewer with no switch', () => {
    expect(clockStripDraws({ ...nobody, hasScopeSwitch: true, scope: 'everyone' })).toBe(false)
    expect(clockStripDraws({ ...nobody, hasScopeSwitch: false, scope: 'team' })).toBe(false)
  })
})

describe('clockStripTeamIsEmpty (finding 1092)', () => {
  it('is the My Team scope with the switch and nobody clocked in', () => {
    expect(clockStripTeamIsEmpty({ openSessions: 0, hasScopeSwitch: true, scope: 'team' })).toBe(true)
    expect(clockStripTeamIsEmpty({ openSessions: 1, hasScopeSwitch: true, scope: 'team' })).toBe(false)
    expect(clockStripTeamIsEmpty({ openSessions: 0, hasScopeSwitch: true, scope: 'everyone' })).toBe(false)
    expect(clockStripTeamIsEmpty({ openSessions: 0, hasScopeSwitch: false, scope: 'team' })).toBe(false)
  })
})
