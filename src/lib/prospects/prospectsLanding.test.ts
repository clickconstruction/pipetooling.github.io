import { describe, expect, it } from 'vitest'
import { opensOnOverview, resolveProspectsLanding } from './prospectsLanding'

describe('resolveProspectsLanding (punch list #450)', () => {
  it('a bare address opens Overview', () => {
    expect(resolveProspectsLanding({ namesAProspect: false, asksForNewProspect: false, namesALane: false })).toBe('overview')
  })

  it('an address that names a prospect opens the deck, which puts that card up', () => {
    expect(resolveProspectsLanding({ namesAProspect: true, asksForNewProspect: false, namesALane: false })).toBe('follow-up')
  })

  it('the Dashboard’s quick add opens the deck, where the New Prospect window opens', () => {
    expect(resolveProspectsLanding({ namesAProspect: false, asksForNewProspect: true, namesALane: false })).toBe('follow-up')
  })

  it('an address that names a lane opens that lane’s deck', () => {
    expect(resolveProspectsLanding({ namesAProspect: false, asksForNewProspect: false, namesALane: true })).toBe('follow-up')
  })
})

describe('opensOnOverview', () => {
  const at = (search: string) => opensOnOverview(new URLSearchParams(search))
  it('is true for a bare address and for the tab by name', () => {
    expect(at('')).toBe(true)
    expect(at('tab=overview')).toBe(true)
  })
  it('is false for any other tab, and for a bare address that asks for the deck', () => {
    expect(at('tab=follow-up')).toBe(false)
    expect(at('tab=team')).toBe(false)
    expect(at('prospect_id=p1')).toBe(false)
    expect(at('newProspect=true')).toBe(false)
    expect(at('kind=gc-leads')).toBe(false)
    expect(at('kind=subs')).toBe(false)
  })
})
