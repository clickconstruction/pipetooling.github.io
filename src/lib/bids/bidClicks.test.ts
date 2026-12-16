// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { bidPress, newBidVisit, bidVisits } from './bidClicks'

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const other = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const scope = { tab: 'pricing', bidId: id } as const

function press(html: string) {
  const div = document.createElement('div')
  div.innerHTML = html
  return bidPress(div.querySelector('.click'), scope)
}

describe('Bids button history', () => {
  it('uses the clicked bid, including an icon inside a shortcut, and never the caption or link', () => {
    const hit = press(`<article data-click-bid="${other}"><button data-bid-action="Board/open-counts" title="Customer"><i class="click">$123</i></button></article>`)
    expect(hit).toEqual({ target: 'pricing/Board/open-counts', bidId: other })
    expect(press('<button data-tabkey="takeoffs" class="click">Other</button>')).toEqual({ target: 'pricing/Tabs/takeoffs', bidId: id })
    expect(press('<button data-click-bid="" data-bid-action="Board/new-bid" class="click" />')?.bidId).toBe('-')
  })

  it('ignores untagged, invalid, disabled, viewer and free-text controls', () => {
    for (const html of [
      '<a class="click" href="/private">Private</a>',
      '<button class="click" data-bid-action="a customer"/>',
      '<button class="click" data-tabkey="private"/>',
      '<button class="click" disabled data-tabkey="pricing"/>',
      '<div data-skip-bid-clicks><button class="click" data-tabkey="pricing"/></div>',
      '<div data-bid-action="Board/toggle-row"><input class="click" value="123"/></div>',
    ]) expect(press(html)).toBeNull()
  })

  it('restores rapid presses by visit and sequence despite reversed arrival, clock skew, gaps and other users', () => {
    const next = newBidVisit(other)
    const user = { user_id: 'a', role: 'estimator' }
    const first = { ...user, ...next({ bidId: id, target: 'pricing/Tabs/counts' }, 1800000000000) }
    const away = { ...user, ...next({ bidId: other, target: 'counts/Picker/select-bid' }, 1800000000000) }
    const last = { ...user, ...next({ bidId: id, target: 'counts/Counts/import' }, 1799999999999) }
    const visits = bidVisits([last, away, first, { ...first, user_id: 'b' }, { ...last, from_path: null }], id)
    expect(visits).toHaveLength(2)
    expect(visits[0]?.steps.map(s => [s.step, s.action])).toEqual([[1, 'counts'], [3, 'import']])
    expect(visits[1]?.user).toBe('b')
  })
})
