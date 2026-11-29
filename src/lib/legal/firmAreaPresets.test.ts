import { describe, expect, it } from 'vitest'
import { AREA_PRESETS, andList, applyArea, areaChipWords, areaWords, extendChangeWords, gapChipWords } from './firmAreaPresets'
import { countyChanges, type CountyCover } from './firmCounties'

const cov = (entries: Array<[string, string, string[]?]>): Map<string, CountyCover> => new Map(entries.map(([county, first, also]) => [county, { first, also: also ?? [] }]))

const names: Record<string, string> = { sedge: 'Sedge', alamo: 'Alamo Collections Law' }
const nameOf = (id: string) => names[id] ?? 'another firm'

describe('firmAreaPresets', () => {
  it('names two metros in the map file’s spelling', () => {
    expect(AREA_PRESETS.map((p) => p.key)).toEqual(['austin', 'san_antonio'])
    expect(AREA_PRESETS[0]!.counties).toEqual(['Bastrop', 'Caldwell', 'Hays', 'Travis', 'Williamson'])
    expect(AREA_PRESETS[1]!.counties).toContain('Bexar')
    expect(areaChipWords(AREA_PRESETS[0]!)).toBe('Austin area · 5')
  })

  it('an area colors the free counties, keeps the firm’s own and leaves another firm’s alone', () => {
    // Sedge covers Travis, and covers Caldwell without being first call; Alamo alone covers Hays.
    const draft = cov([['Travis', 'sedge'], ['Hays', 'alamo'], ['Caldwell', 'alamo', ['sedge']]])
    const a = applyArea(draft, AREA_PRESETS[0]!.counties, 'sedge')
    expect(a.colored).toEqual(['Bastrop', 'Williamson'])
    expect(a.kept).toEqual(['Caldwell', 'Travis'])
    expect(a.held).toEqual([{ county: 'Hays', byFirmId: 'alamo' }])
    expect([...a.next.keys()].sort()).toEqual(['Bastrop', 'Caldwell', 'Hays', 'Travis', 'Williamson'])
    expect(a.next.get('Bastrop')).toEqual({ first: 'sedge', also: [] })
    expect(a.next.get('Caldwell')).toEqual({ first: 'alamo', also: ['sedge'] })
    // The draft it was given is untouched.
    expect(draft.size).toBe(3)
  })

  it('the toast says what was added, what was already the firm’s and what another firm holds', () => {
    expect(areaWords('Austin area', { colored: ['Bastrop', 'Caldwell', 'Williamson'], kept: ['Travis'], held: [{ county: 'Hays', byFirmId: 'alamo' }] }, 'Sedge', nameOf)).toBe(
      'Austin area: 3 counties added for Sedge once you save. Travis was already Sedge’s. Hays is Alamo Collections Law’s. Press it on the map to move it.',
    )
    expect(areaWords('Austin area', { colored: [], kept: ['Bastrop', 'Travis'], held: [] }, 'Sedge', nameOf)).toBe('Austin area: nothing new to add for Sedge. Bastrop and Travis were already Sedge’s.')
    expect(areaWords('Austin area', { colored: ['Bastrop'], kept: [], held: [] }, 'Sedge', nameOf)).toBe('Austin area: 1 county added for Sedge once you save.')
  })

  it('lists names the way a sentence does', () => {
    expect(andList([])).toBe('')
    expect(andList(['Bell'])).toBe('Bell')
    expect(andList(['Bell', 'Hays'])).toBe('Bell and Hays')
    expect(andList(['Bell', 'Hays', 'Travis'])).toBe('Bell, Hays and Travis')
  })

  it('the gap chip counts the counties with a case and no firm, and hides at none', () => {
    expect(gapChipWords([])).toBeNull()
    expect(gapChipWords(['Gonzales'])).toBe('Counties with a case and no firm · 1')
  })

  it('what a save will change, from the firm’s side', () => {
    const saved = cov([['Bell', 'sedge'], ['Comal', 'alamo'], ['Travis', 'sedge']])
    const draft = cov([['Bastrop', 'sedge'], ['Comal', 'sedge'], ['Hays', 'sedge'], ['Travis', 'sedge']])
    expect(extendChangeWords(countyChanges(saved, draft), 'sedge', nameOf)).toEqual([
      'Adds Bastrop County and Hays County.',
      'Takes off Bell County.',
      'Moves Comal County from Alamo Collections Law.',
    ])
    expect(extendChangeWords([], 'sedge', nameOf)).toEqual([])
  })

  it('sharing and first call, in sentences (v2.6227)', () => {
    const saved = cov([['Comal', 'alamo'], ['Bexar', 'alamo'], ['Kendall', 'alamo', ['sedge']], ['Medina', 'sedge', ['alamo']]])
    const draft = cov([['Comal', 'alamo', ['sedge']], ['Bexar', 'sedge', ['alamo']], ['Kendall', 'sedge', ['alamo']], ['Medina', 'alamo', ['sedge']]])
    expect(extendChangeWords(countyChanges(saved, draft), 'sedge', nameOf)).toEqual([
      'Shares Bexar County and takes first call from Alamo Collections Law.',
      'Shares Comal County with Alamo Collections Law.',
      'Takes first call in Kendall County from Alamo Collections Law.',
      'Gives first call in Medina County to Alamo Collections Law.',
    ])
  })
})
