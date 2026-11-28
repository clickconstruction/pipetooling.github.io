import { describe, expect, it } from 'vitest'
import { OVERVIEW_STEPS, type FunnelKey } from './funnelOverview'
import { STEP_HOMES, funnelPlaceOfSearch } from './funnelPlace'

const at = (search: string) => {
  const place = funnelPlaceOfSearch(new URLSearchParams(search))
  return place ? `${place.funnel} · ${place.step}` : null
}

describe('funnelPlaceOf: every old address sits in a funnel and a step (punch list #450)', () => {
  it.each([
    ['tab=permits', 'jobs · identify'],
    ['tab=research', 'jobs · identify'],
    ['tab=permits&view=builders&looks=1&city=Austin', 'jobs · identify'],
    ['tab=permits&view=market', 'jobs · identify'],
    ['tab=permits&view=investigating', 'jobs · decide'],
    ['tab=permits&view=pursuing', 'jobs · decide'],
    ['tab=permits&view=closed', 'jobs · decide'],
    ['tab=follow-up', 'jobs · contact'],
    ['tab=follow-up&prospect_id=p1', 'jobs · contact'],
    ['tab=follow-up&kind=gc-leads', 'jobs · contact'],
    ['tab=gc-leads&prospect_id=p1', 'jobs · contact'],
    ['tab=prospect-list', 'jobs · contact'],
    ['tab=prospect-list&kind=gc-leads', 'jobs · contact'],
    ['tab=activity', 'jobs · contact'],
    ['tab=convert', 'jobs · ours'],
    ['tab=roll', 'hires · identify'],
    ['tab=roll&roll=own', 'hires · identify'],
    ['tab=roll&roll=pulls', 'hires · identify'],
    ['tab=team', 'hires · decide'],
    ['tab=team&stage=screen', 'hires · decide'],
    ['tab=team&stage=interview', 'hires · contact'],
    ['tab=team&stage=tryout', 'hires · contact'],
    ['tab=team&stage=hire', 'hires · ours'],
    ['tab=prospect-list&kind=subs', 'subs · identify'],
    ['tab=board&kind=subs', 'subs · decide'],
    ['tab=follow-up&kind=subs', 'subs · contact'],
    ['tab=follow-up&kind=subs&run=a,b&trade=Concrete&for=p&pkg=k', 'subs · contact'],
    ['tab=subs&trade=Framing', 'subs · contact'],
    ['tab=activity&kind=subs', 'subs · contact'],
  ])('%s is %s', (search, place) => {
    expect(at(search)).toBe(place)
  })

  it('is in no funnel for Overview, a bare address, Team review and a tab a lane does not have', () => {
    expect(at('tab=overview')).toBeNull()
    expect(at('')).toBeNull()
    expect(at('tab=team&stage=review&rate=u1')).toBeNull()
    expect(at('tab=board')).toBeNull()
    expect(at('tab=convert&kind=subs')).toBeNull()
  })
})

describe('STEP_HOMES', () => {
  it('opens each step on an address that reads back as that step', () => {
    for (const funnel of Object.keys(STEP_HOMES) as FunnelKey[]) {
      for (const step of OVERVIEW_STEPS) {
        const home = STEP_HOMES[funnel][step]
        if (!home.startsWith('/prospects?')) continue
        expect(at(home.slice('/prospects?'.length)), home).toBe(`${funnel} · ${step}`)
      }
    }
  })

  it('lands Subs on Trade partners, which is another page', () => {
    expect(STEP_HOMES.subs.ours).toBe('/gc?view=partners')
  })
})
