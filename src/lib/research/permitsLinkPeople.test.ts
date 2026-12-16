import { describe, expect, it } from 'vitest'
import { permitsLinkCleared, permitsLinkForView, permitsLinkWithBuilder, permitsLinkWithLooks, permitsLinkWithPeople, permitsLinkWithPerson, personProfileHref, readPeopleLink, readPermitsLink } from './permitsLink'

const params = (q: string) => new URLSearchParams(q)

describe('the People side of Builders on the address (punch list #465, step 4)', () => {
  it('reads the side and a person, only on Builders', () => {
    expect(readPeopleLink(params('tab=permits&view=builders'))).toEqual({ people: false, person: null })
    expect(readPeopleLink(params('tab=permits&view=builders&who=people'))).toEqual({ people: true, person: null })
    expect(readPeopleLink(params('tab=permits&view=builders&who=people&person=danawhitlock'))).toEqual({ people: true, person: 'danawhitlock' })
    expect(readPeopleLink(params('tab=permits&view=market&who=people&person=danawhitlock'))).toEqual({ people: false, person: null })
    expect(readPeopleLink(params('tab=permits&who=people'))).toEqual({ people: false, person: null })
  })

  it('reads a person with no side named as the People side, and a blank person as none', () => {
    expect(readPeopleLink(params('tab=permits&view=builders&person=danawhitlock'))).toEqual({ people: true, person: 'danawhitlock' })
    expect(readPeopleLink(params('tab=permits&view=builders&who=people&person=%20'))).toEqual({ people: true, person: null })
    expect(readPeopleLink(params('tab=permits&view=builders&who=companies'))).toEqual({ people: false, person: null })
  })

  it('turns the switch, which closes a page and drops the chip', () => {
    expect(permitsLinkWithPeople(params('tab=permits&view=builders&looks=1'), true).toString()).toBe('tab=permits&view=builders&who=people')
    expect(permitsLinkWithPeople(params('tab=permits&view=builders&who=people&person=danawhitlock'), false).toString()).toBe('tab=permits&view=builders')
    expect(permitsLinkWithPeople(params('tab=permits&view=builders&builder=abc'), true).toString()).toBe('tab=permits&view=builders&who=people')
    expect(permitsLinkWithPeople(params('tab=permits'), true).toString()).toBe('tab=permits&view=builders&who=people')
  })

  it("opens a person's page on the People side, and closes it back to the list", () => {
    const open = permitsLinkWithPerson(params('tab=permits&view=builders&looks=1&builder=abc'), 'danawhitlock')
    expect(open.toString()).toBe('tab=permits&view=builders&who=people&person=danawhitlock')
    expect(permitsLinkWithPerson(open, null).toString()).toBe('tab=permits&view=builders&who=people')
  })

  it("gives a person's page a link of its own", () => {
    const href = personProfileHref('danawhitlock')
    expect(href).toBe('/prospects?tab=permits&view=builders&who=people&person=danawhitlock')
    expect(readPeopleLink(params(href.split('?')[1] ?? ''))).toEqual({ people: true, person: 'danawhitlock' })
    expect(readPermitsLink(params(href.split('?')[1] ?? ''))).toMatchObject({ builders: true, builder: null })
  })

  it("opens a company from a person's page in the page's place, and keeps the side for the way back", () => {
    const company = permitsLinkWithBuilder(params('tab=permits&view=builders&who=people&person=danawhitlock'), 'haldencommercial')
    expect(company.toString()).toBe('tab=permits&view=builders&who=people&builder=haldencommercial')
    expect(permitsLinkWithBuilder(company, null).toString()).toBe('tab=permits&view=builders&who=people')
  })

  it('leaves the side alone when the chip turns, and drops both keys off Builders', () => {
    expect(permitsLinkWithLooks(params('tab=permits&view=builders&who=people'), false).toString()).toBe('tab=permits&view=builders&who=people')
    expect(permitsLinkForView(params('tab=permits&view=builders&who=people&person=danawhitlock'), 'market').toString()).toBe('tab=permits&view=market')
    expect(permitsLinkForView(params('tab=permits&view=builders&who=people&person=danawhitlock'), 'builders').toString()).toBe('tab=permits&view=builders&who=people&person=danawhitlock')
    expect(permitsLinkForView(params('tab=permits&view=builders&who=people'), null).toString()).toBe('tab=permits')
    expect(permitsLinkCleared(params('tab=permits&view=builders&who=people&person=danawhitlock')).toString()).toBe('tab=permits')
  })
})
