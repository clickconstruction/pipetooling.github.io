import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { GC_PICKS_UNREAD_ACTION, gcPicksUnread, gcPicksUnreadDetail, gcPicksUnreadHref, gcPicksUnreadTitle } from './gcPicksUnread'

// Every company and day here is made up.
const picks = [
  { id: 'p2', send_id: 's2', sent_at: '2026-11-28T16:00:00Z' },
  { id: 'p1', send_id: 's1', sent_at: '2026-11-26T15:00:00Z' },
]
const sends = [
  { id: 's1', builder_key: 'sub-nda', customer_id: 'c1' },
  { id: 's2', builder_key: 'sub-nda', customer_id: 'c2' },
]
const customers = [
  { id: 'c1', name: 'ZZ Test Northgate Builders' },
  { id: 'c2', name: ' ZZ Test Tidewater Homes ' },
]

describe('a GC sent their picks (punch list #404, step 10)', () => {
  it('lists the picks nobody has read, the longest wait first, each with its GC and its builder', () => {
    expect(gcPicksUnread(picks, sends, customers).rows).toEqual([
      { pickId: 'p1', builderId: 'sub-nda', builderName: 'Sub NDA', customerName: 'ZZ Test Northgate Builders', sentAt: '2026-11-26T15:00:00Z' },
      { pickId: 'p2', builderId: 'sub-nda', builderName: 'Sub NDA', customerName: 'ZZ Test Tidewater Homes', sentAt: '2026-11-28T16:00:00Z' },
    ])
    expect(gcPicksUnread([], sends, customers).rows).toEqual([])
  })

  it('keeps a send of picks whose builder or GC cannot be read, so the count never hides one', () => {
    const rows = gcPicksUnread([...picks, { id: 'p3', send_id: 'gone', sent_at: '2026-11-27T12:00:00Z' }, { id: 'p4', send_id: 's4', sent_at: '2026-11-29T12:00:00Z' }], [...sends, { id: 's4', builder_key: 'a-builder-since-removed', customer_id: null }], customers).rows
    expect(rows.map((r) => r.pickId)).toEqual(['p1', 'p3', 'p2', 'p4'])
    expect(rows[1]).toMatchObject({ builderId: '', builderName: '', customerName: '' })
    expect(rows[3]).toMatchObject({ builderId: '', builderName: '', customerName: '' })
  })

  it('says who sent them, for which builder and when, and what the press does', () => {
    const one = gcPicksUnread([picks[1]!], sends, customers)
    expect(gcPicksUnreadTitle(1)).toBe('A GC sent their picks')
    expect(gcPicksUnreadDetail(one)).toBe('ZZ Test Northgate Builders sent their picks for the Sub NDA on Nov 26. The picks set nothing. Open the builder to read them.')
    const two = gcPicksUnread(picks, sends, customers)
    expect(gcPicksUnreadTitle(2)).toBe('2 sends of picks to read')
    expect(gcPicksUnreadDetail(two)).toBe('ZZ Test Northgate Builders sent their picks for the Sub NDA on Nov 26. 1 more. The picks set nothing. Open the builder to read them.')
    // A GC or a builder that could not be read is not named, and the sentence still stands.
    expect(gcPicksUnreadDetail(gcPicksUnread([{ id: 'p3', send_id: 'gone', sent_at: '2026-11-27T18:00:00Z' }], [], []))).toBe('A GC sent their picks on Nov 27. The picks set nothing. Open the builder to read them.')
    expect(gcPicksUnreadDetail({ rows: [] })).toBe('')
    expect(GC_PICKS_UNREAD_ACTION).toBe('Open the builder')
    for (const words of [gcPicksUnreadTitle(1), gcPicksUnreadTitle(2), gcPicksUnreadDetail(one), gcPicksUnreadDetail(two)]) expect(plainWordsFailures(words)).toEqual([])
  })

  it('opens the builder on its Share side, where Picks sent to you stands, and the tab with no builder', () => {
    expect(gcPicksUnreadHref('sub-nda')).toBe('/documents?tab=builder&builder=sub-nda&side=share')
    expect(gcPicksUnreadHref('')).toBe('/documents?tab=builder')
    expect(gcPicksUnreadHref(null)).toBe('/documents?tab=builder')
  })
})
