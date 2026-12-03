import { describe, expect, it } from 'vitest'
import { lookAlikesHref, marketHref, permitsLinkCleared, permitsLinkForView, permitsLinkSheetOpen, permitsLinkViewOf, permitsLinkWithLooks, permitsLinkWithSheet, readPermitsLink } from './permitsLink'

const params = (search: string) => new URLSearchParams(search)

describe('lookAlikesHref', () => {
  it('opens Builders with the chip on, in the city named', () => {
    expect(lookAlikesHref('San Antonio')).toBe('/prospects?tab=permits&view=builders&looks=1&city=San+Antonio')
    expect(readPermitsLink(params(lookAlikesHref('San Antonio').split('?')[1] ?? ''))).toEqual({ builders: true, market: false, place: null, looks: true, city: 'San Antonio' })
  })

  it('names no city when none is given, or one the pull does not read', () => {
    expect(lookAlikesHref(null)).toBe('/prospects?tab=permits&view=builders&looks=1')
    expect(lookAlikesHref('Kyle')).toBe('/prospects?tab=permits&view=builders&looks=1')
  })
})

describe('readPermitsLink', () => {
  it('opens on Skim with no chip when the address asks for nothing', () => {
    expect(readPermitsLink(params('tab=permits'))).toEqual({ builders: false, market: false, place: null, looks: false, city: null })
  })

  it('reads Builders, the chip and the city', () => {
    expect(readPermitsLink(params('tab=permits&view=builders'))).toEqual({ builders: true, market: false, place: null, looks: false, city: null })
    expect(readPermitsLink(params('tab=permits&view=builders&looks=1&city=austin'))).toEqual({ builders: true, market: false, place: null, looks: true, city: 'Austin' })
  })

  it('reads no chip off Builders, and no city the pull does not read', () => {
    expect(readPermitsLink(params('tab=permits&looks=1')).looks).toBe(false)
    expect(readPermitsLink(params('tab=permits&view=ledger&looks=1'))).toEqual({ builders: false, market: false, place: null, looks: false, city: null })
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
    expect(readPermitsLink(params('tab=permits&view=market&city=austin'))).toEqual({ builders: false, market: true, place: null, looks: false, city: 'Austin' })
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
