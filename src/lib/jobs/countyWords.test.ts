import { describe, expect, it } from 'vitest'
import { countyBare, countyWords } from './countyWords'

// Made-up counties.
describe('a county’s name, said once (finding 877)', () => {
  it('adds the word to a bare name and leaves a name that already has it', () => {
    expect(countyWords('Alder')).toBe('Alder County')
    expect(countyWords('Alder County')).toBe('Alder County')
    expect(countyWords('  alder county ')).toBe('alder County')
    expect(countyWords('Alder COUNTY')).toBe('Alder County')
  })

  it('gives the bare name for a paper that prints the word itself', () => {
    expect(countyBare('Alder County')).toBe('Alder')
    expect(countyBare(' Alder ')).toBe('Alder')
    // A county whose name ends in the letters is not cut, and a two-word name keeps both words.
    expect(countyBare('Countyline')).toBe('Countyline')
    expect(countyBare('Fort Alder County')).toBe('Fort Alder')
  })

  it('says nothing for no county', () => {
    expect([countyWords(''), countyWords('   '), countyWords(null), countyWords(undefined), countyBare(null)]).toEqual(['', '', '', '', ''])
    // The word alone is no name.
    expect(countyWords('County')).toBe('County County')
  })
})
