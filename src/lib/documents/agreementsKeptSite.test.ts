import { describe, expect, it } from 'vitest'
import { AGREEMENTS_SITE_KEPT_KEY, agreementsKeptSite } from './agreementsLedger'
import { DRAFT_PREFIX } from '../reloadDraft'

describe('the site kept for a page opened again (card #439)', () => {
  const pick = { address: '118 Old Quarry Trail, Sampleton, TX', keys: ['118 old quarry trail sampleton tx'], development: { id: 'd1', name: 'Quarry Ridge' } }

  it('reads a whole pick back as it was', () => {
    expect(agreementsKeptSite(pick)).toEqual(pick)
    expect(agreementsKeptSite({ ...pick, development: null })).toEqual({ ...pick, development: null })
  })

  it('reads anything that is not a whole pick as none', () => {
    expect(agreementsKeptSite(null)).toBeNull()
    expect(agreementsKeptSite('118 Old Quarry Trail')).toBeNull()
    expect(agreementsKeptSite({ ...pick, address: ' ' })).toBeNull()
    expect(agreementsKeptSite({ ...pick, keys: [] })).toBeNull()
    expect(agreementsKeptSite({ ...pick, keys: ['k', 7] })).toBeNull()
  })

  it('drops a development that is not whole, and keeps the site', () => {
    expect(agreementsKeptSite({ ...pick, development: { id: 'd1' } })).toEqual({ ...pick, development: null })
  })

  it('is kept under the tab drafts’ own prefix, so it is cleared with them', () => {
    expect(AGREEMENTS_SITE_KEPT_KEY.startsWith(DRAFT_PREFIX)).toBe(true)
  })
})
