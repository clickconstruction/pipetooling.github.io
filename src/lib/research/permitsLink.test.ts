import { describe, expect, it } from 'vitest'
import { builderKeyOf } from '../../../supabase/functions/_shared/permitLookup'
import { leadFromPermit } from './permitResearch'
import { PERMIT_LEAD_SOURCE, builderProfileHref, leadProfileHref, lookAlikesHref, marketHref, permitsLinkCleared, permitsLinkForView, permitsLinkSheetOpen, permitsLinkViewOf, permitsLinkWithBuilder, permitsLinkWithLooks, permitsLinkWithSheet, permitsViewAsked, readPermitsLink } from './permitsLink'

const params = (search: string) => new URLSearchParams(search)

describe('lookAlikesHref', () => {
  it('opens Builders with the chip on, in the city named', () => {
    expect(lookAlikesHref('San Antonio')).toBe('/prospects?tab=permits&view=builders&looks=1&city=San+Antonio')
    expect(readPermitsLink(params(lookAlikesHref('San Antonio').split('?')[1] ?? ''))).toEqual({ builders: true, market: false, place: null, looks: true, city: 'San Antonio', builder: null })
  })

  it('names no city when none is given, or one the pull does not read', () => {
    expect(lookAlikesHref(null)).toBe('/prospects?tab=permits&view=builders&looks=1')
    expect(lookAlikesHref('Kyle')).toBe('/prospects?tab=permits&view=builders&looks=1')
  })
})

describe('readPermitsLink', () => {
  it('opens on Skim with no chip when the address asks for nothing', () => {
    expect(readPermitsLink(params('tab=permits'))).toEqual({ builders: false, market: false, place: null, looks: false, city: null, builder: null })
  })

  it('reads Builders, the chip and the city', () => {
    expect(readPermitsLink(params('tab=permits&view=builders'))).toEqual({ builders: true, market: false, place: null, looks: false, city: null, builder: null })
    expect(readPermitsLink(params('tab=permits&view=builders&looks=1&city=austin'))).toEqual({ builders: true, market: false, place: null, looks: true, city: 'Austin', builder: null })
  })

  it('reads no chip off Builders, and no city the pull does not read', () => {
    expect(readPermitsLink(params('tab=permits&looks=1')).looks).toBe(false)
    expect(readPermitsLink(params('tab=permits&view=ledger&looks=1'))).toEqual({ builders: false, market: false, place: null, looks: false, city: null, builder: null })
    expect(readPermitsLink(params('tab=permits&view=builders&city=Kyle')).city).toBeNull()
  })
})

describe('permitsLinkForView', () => {
  it('keeps Builders and its chip on the address, and drops the city once the tab has taken it', () => {
    expect(permitsLinkForView(params('tab=permits&view=builders&looks=1&city=Austin'), 'builders').toString()).toBe('tab=permits&view=builders&looks=1')
    expect(permitsLinkForView(params('tab=permits'), 'builders').toString()).toBe('tab=permits&view=builders')
  })

  it('drops Builders and the chip on any other view, and leaves the rest of the address alone', () => {
    expect(permitsLinkForView(params('tab=permits&view=builders&looks=1&kind=sub'), null).toString()).toBe('tab=permits&kind=sub')
    expect(permitsLinkForView(params('tab=permits'), null).toString()).toBe('tab=permits')
  })
})

describe('Market on the address (punch list #405)', () => {
  it('opens Market, in the city named', () => {
    expect(marketHref('Austin')).toBe('/prospects?tab=permits&view=market&city=Austin')
    expect(marketHref(null)).toBe('/prospects?tab=permits&view=market')
    expect(readPermitsLink(params('tab=permits&view=market&city=austin'))).toEqual({ builders: false, market: true, place: null, looks: false, city: 'Austin', builder: null })
  })

  it('keeps Market on the address without the chip, which is Builders’ own', () => {
    expect(permitsLinkForView(params('tab=permits&view=builders&looks=1&city=Austin'), 'market').toString()).toBe('tab=permits&view=market')
    expect(permitsLinkForView(params('tab=permits&view=market'), 'builders').toString()).toBe('tab=permits&view=builders')
    expect(permitsLinkForView(params('tab=permits&view=market&kind=sub'), null).toString()).toBe('tab=permits&kind=sub')
    expect(readPermitsLink(params('tab=permits&view=market&looks=1')).looks).toBe(false)
  })
})

describe('permitsLinkWithLooks', () => {
  it('turns the chip on and off on the address', () => {
    expect(permitsLinkWithLooks(params('tab=permits&view=builders'), true).toString()).toBe('tab=permits&view=builders&looks=1')
    expect(permitsLinkWithLooks(params('tab=permits&view=builders&looks=1'), false).toString()).toBe('tab=permits&view=builders')
  })
})

describe('a company’s profile rides the address on Builders (punch list #465)', () => {
  it('opens Builders with the name’s key, and reads it back', () => {
    expect(builderProfileHref('sablecreekconstruction')).toBe('/prospects?tab=permits&view=builders&builder=sablecreekconstruction')
    expect(readPermitsLink(params('tab=permits&view=builders&builder=sablecreekconstruction'))).toEqual({ builders: true, market: false, place: null, looks: false, city: null, builder: 'sablecreekconstruction' })
  })

  it('is read only on Builders, and an empty key is none', () => {
    expect(readPermitsLink(params('tab=permits&builder=abc')).builder).toBeNull()
    expect(readPermitsLink(params('tab=permits&view=market&builder=abc')).builder).toBeNull()
    expect(readPermitsLink(params('tab=permits&view=builders&builder=%20')).builder).toBeNull()
  })

  it('opens over the list and closes back to it, and the chip is the list’s', () => {
    expect(permitsLinkWithBuilder(params('tab=permits&view=builders&looks=1'), 'abc').toString()).toBe('tab=permits&view=builders&builder=abc')
    expect(permitsLinkWithBuilder(params('tab=permits'), 'abc').toString()).toBe('tab=permits&view=builders&builder=abc')
    expect(permitsLinkWithBuilder(params('tab=permits&view=builders&builder=abc&kind=sub'), null).toString()).toBe('tab=permits&view=builders&kind=sub')
  })

  it('leaves with Builders: another view drops it, and so does another tab', () => {
    expect(permitsLinkForView(params('tab=permits&view=builders&builder=abc'), 'builders').toString()).toBe('tab=permits&view=builders&builder=abc')
    expect(permitsLinkForView(params('tab=permits&view=builders&builder=abc'), 'market').toString()).toBe('tab=permits&view=market')
    expect(permitsLinkForView(params('tab=permits&view=builders&builder=abc'), null).toString()).toBe('tab=permits')
    expect(permitsLinkCleared(params('tab=follow-up&view=builders&builder=abc')).toString()).toBe('tab=follow-up')
  })
})

describe('permitsLinkCleared', () => {
  it('leaves nothing of the Permits tab’s own on the address', () => {
    expect(permitsLinkCleared(params('tab=follow-up&view=builders&looks=1&city=Austin&kind=sub')).toString()).toBe('tab=follow-up&kind=sub')
  })
})

describe('the three places an answered permit sits ride the address (punch list #450)', () => {
  it('reads Investigating as the tab’s own kept, and Pursuing and Closed by name', () => {
    expect(readPermitsLink(params('tab=permits&view=investigating')).place).toBe('kept')
    expect(readPermitsLink(params('tab=permits&view=pursuing')).place).toBe('pursuing')
    expect(readPermitsLink(params('tab=permits&view=closed')).place).toBe('closed')
    expect(readPermitsLink(params('tab=permits&view=market')).place).toBeNull()
    expect(readPermitsLink(params('tab=permits')).place).toBeNull()
  })

  it('gives each view of the tab its word on the address, and none to a view that does not ride it', () => {
    expect(permitsLinkViewOf('kept')).toBe('investigating')
    expect(permitsLinkViewOf('pursuing')).toBe('pursuing')
    expect(permitsLinkViewOf('closed')).toBe('closed')
    expect(permitsLinkViewOf('builders')).toBe('builders')
    expect(permitsLinkViewOf('market')).toBe('market')
    for (const view of ['skim', 'second', 'find', 'ledger', 'map']) expect(permitsLinkViewOf(view)).toBeNull()
  })

  it('writes the place and reads it back', () => {
    const next = permitsLinkForView(params('tab=permits&city=Austin'), permitsLinkViewOf('kept'))
    expect(next.toString()).toBe('tab=permits&view=investigating')
    expect(readPermitsLink(next).place).toBe('kept')
  })

  it('clears a place with the rest of the tab’s keys', () => {
    expect(permitsLinkCleared(params('tab=permits&view=pursuing')).toString()).toBe('tab=permits')
  })
  it('opens and shuts the sheet of what we want on the address, and leaves the rest alone (punch list #464, step 2)', () => {
    const open = permitsLinkWithSheet(new URLSearchParams('tab=permits&view=second'), true)
    expect(open.toString()).toBe('tab=permits&view=second&sheet=1')
    expect(permitsLinkSheetOpen(open)).toBe(true)
    expect(permitsLinkSheetOpen(new URLSearchParams('tab=permits&sheet=yes'))).toBe(false)
    expect(permitsLinkWithSheet(open, false).toString()).toBe('tab=permits&view=second')
  })
})

describe('the view an address asks of a tab that is already open (finding 870)', () => {
  const asked = (search: string, view: string, home = 'skim') => permitsViewAsked(readPermitsLink(params(search)), view, home)

  it('is the view the address names, whatever view is on screen', () => {
    expect(asked('tab=permits&view=builders&builder=abc', 'skim')).toBe('builders')
    expect(asked('tab=permits&view=builders', 'market')).toBe('builders')
    expect(asked('tab=permits&view=market', 'ledger')).toBe('market')
    expect(asked('tab=permits&view=investigating', 'skim')).toBe('kept')
    expect(asked('tab=permits&view=closed', 'kept', 'kept')).toBe('closed')
  })

  it('leaves alone a view that never rides the address when the address names none', () => {
    for (const view of ['skim', 'second', 'find', 'ledger', 'map']) expect(asked('tab=permits&sheet=1', view)).toBe(view)
  })

  it('sends a view that rides the address home when the address no longer says it, as Back from a company’s page does', () => {
    expect(asked('tab=permits', 'builders')).toBe('skim')
    expect(asked('tab=permits', 'market')).toBe('skim')
    expect(asked('tab=permits', 'pursuing', 'kept')).toBe('kept')
  })

  it('asks for the view its own address was written from, so the tab’s own write moves nothing', () => {
    for (const view of ['skim', 'kept', 'pursuing', 'closed', 'second', 'find', 'builders', 'market', 'ledger', 'map']) {
      const written = permitsLinkForView(params('tab=permits&view=builders&builder=abc&looks=1&city=Austin'), permitsLinkViewOf(view))
      expect(permitsViewAsked(readPermitsLink(written), view, 'skim')).toBe(view)
    }
  })
})

describe('the calling deck’s press on a lead that came from a permit (punch list #465, way in 3)', () => {
  it('opens the company’s profile by the key its name makes, a contact line included', () => {
    expect(leadProfileHref({ source: 'A permit', company_name: 'Sable Creek Construction LLC' })).toBe(builderProfileHref(builderKeyOf('Sable Creek Construction LLC')!))
    expect(leadProfileHref({ source: 'A permit', company_name: 'Dana Whitlock, Sable Creek Construction' })).toBe(leadProfileHref({ source: 'A permit', company_name: 'Sable Creek Construction' }))
  })

  it('is the source a pursue writes on the lead it makes', () => {
    const made = leadFromPermit({ contact: 'Sable Creek Construction', address: '900 Tanner Row', city: 'Austin', zip: '78701', permit_number: 'BP-1', permit_type: 'Commercial building', work_type: 'New commercial', area_sf: null, declared_value: null, project_name: null, filed_on: '2026-11-05', stage: 'applied' }, 'gc', { userId: 'u1', masterUserId: 'u1' })
    expect(made.prospect.source).toBe(PERMIT_LEAD_SOURCE)
    expect(leadProfileHref({ source: made.prospect.source as string, company_name: made.companyName })).toContain('view=builders&builder=')
  })

  it('draws nothing for a lead from anywhere else, or for a name that makes no key', () => {
    expect(leadProfileHref({ source: 'PlanHub', company_name: 'Sable Creek Construction' })).toBeNull()
    expect(leadProfileHref({ source: null, company_name: 'Sable Creek Construction' })).toBeNull()
    expect(leadProfileHref({ company_name: 'Sable Creek Construction' })).toBeNull()
    expect(leadProfileHref({ source: 'A permit', company_name: '' })).toBeNull()
    expect(leadProfileHref({ source: 'A permit', company_name: null })).toBeNull()
  })
})
