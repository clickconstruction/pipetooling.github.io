import { describe, it, expect } from 'vitest'
import { initialView, readBoardView, matchesTerms, searchRecord, outsideReason } from './consolidatedView'
import { defaults } from './bidVisibility'
import type { BidWithBuilder as Bid } from '../../types/bidWithBuilder'

const archived = {
  project_name: 'Café Finch',
  development: { name: 'Pine Vale' },
  bid_number: '147',
  working_board_archived_at: '2026-04-14T13:00:00Z',
  address: '37 Sparrow Rise',
  estimator: [{ name: 'Kai' }],
  customers: { name: 'Fieldstone Build' },
} as unknown as Bid
describe('Consolidated Bid Board', () => {
  it('combines terms across fields, including stage and status, without matching sent to unsent', () => {
    const { fields } = searchRecord(archived, {})
    for (const query of [
      'b147',
      '147',
      'cafe   finch',
      'Pine Kai',
      'Sparrow archived',
      'Fieldstone unsent',
      '#147',
    ])
      expect(matchesTerms(fields, query), query).toBe(true)
    for (const query of ['sent', 'Kai parked', '...', 'b178'])
      expect(matchesTerms(fields, query), query).toBe(false)
    expect(
      matchesTerms(
        searchRecord({ ...archived, outcome: 'won', bid_date_sent: '2026-02-02' }, {}).fields,
        'sent won',
      ),
    ).toBe(true)
  })
  it('starts from a previous visibility choice, then separates saved settings and drops temporary keys', () => {
    const legacy = JSON.stringify({ ...defaults, views: ['parked'] })
    const v = readBoardView(null, legacy)
    expect(v.tab).toBe('Pipeline')
    const prefs = {
      ...v,
      tab: 'Sent bids',
      byPerson: true,
      person: 'est',
      personKey: 'est',
      marked: true,
      robotKey: 'Review',
      sections: { late: false },
    }
    expect(readBoardView(JSON.stringify({ ...prefs, query: 'pine', open: 'abc' }), null)).toEqual(prefs)
    expect(readBoardView(JSON.stringify({ ...prefs, remember: false }), legacy)).toEqual({
      ...initialView(),
      remember: false,
    })
    expect(readBoardView('oops', null)).toEqual(initialView())
    expect(readBoardView('{"tab":"Go/no-go","person":42,"sections":{"x":"no"}}', null)).toEqual(initialView())
  })
  it('explains records filtered out by status, person and marks', () => {
    const why = outsideReason(archived, { ...initialView(), marked: true }, '2026-12-30', false, true, false)
    expect(why).toBe('Archived hidden · Not marked · Person filter')
  })
})
