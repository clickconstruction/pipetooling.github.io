import { describe, expect, it } from 'vitest'
import { bidFollowupTask, canWorkBidFollowup, withBidFollowupLink } from './bidFollowupTask'

describe('Bid follow-up tasks', () => {
  it.each(['estimator', 'assistant', 'controller', 'master_technician', 'dev'])('allows %s', role => {
    expect(canWorkBidFollowup(role)).toBe(true)
  })
  it.each(['primary', 'superintendent', 'helpers', 'subcontractor', null])('excludes %s', role => {
    expect(canWorkBidFollowup(role)).toBe(false)
  })
  it('preserves extra links, quotes the bid id and keeps link syntax out of imported names', () => {
    const bid = bidFollowupTask('bid&1', '', 'A [2] {shop}')
    expect(withBidFollowupLink(bid, 'See [1]', ['https://example.com'])).toEqual({
      title: '{{2:A 2 shop}} — See [1]',
      links: ['https://example.com', '/bids?bidId=bid%261&tab=submission-followup'],
    })
  })
})
