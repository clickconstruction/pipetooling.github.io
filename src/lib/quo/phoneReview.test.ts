import { expect, it, describe } from 'vitest'
import { canReadCallLog, logParams, initialFilters, callLength, callbackAge, callSuggestion, reviewHref } from './phoneReview'
describe('Company call review', () => {
  it.each(['master_technician', 'dev'] as const)('offers call history to %s', (role) => expect(canReadCallLog(role)).toBe(true))
  it.each(['assistant', 'estimator', 'controller', 'primary', 'helpers', 'superintendent', 'subcontractor', null] as const)(
    'keeps history out of %s',
    (role) => expect(canReadCallLog(role)).toBe(false),
  )
  it('uses company midnight through the last calendar day across a spring clock change', () => {
    const cursor = { at: '2026-03-08T15:00:00Z', id: 'older' }
    expect(logParams({ ...initialFilters, start: '2026-03-08', end: '2026-03-08', q: '  Dana ', direction: 'out' }, cursor)).toEqual({
      ...cursor,
      since: '2026-03-08T06:00:00.000Z',
      before: '2026-03-09T05:00:00.000Z',
      q: 'Dana',
      direction: 'out',
      kind: null,
      line: null,
    })
  })
  it('preserves absent duration and opens the exact line', () => {
    expect(callLength(null)).toBe('Duration unknown')
    expect(callLength(61)).toBe('1m 1s')
    expect(reviewHref('contact', 'line')).toBe('/messages?thread=contact&at=line')
    expect(callbackAge('2026-01-01T00:00:00Z', Date.parse('2026-01-01T01:12:00Z'))).toBe('1h 12m')
  })
  it('keeps evidence and limits the proposed task', () => {
    expect(callSuggestion(null)).toBeNull()
    expect(callSuggestion('Nothing more.')).toBeNull()
    expect(callSuggestion('Dana: Please call me back.')).toEqual({ quote: 'Dana: Please call me back.', what: 'Please call me back.' })
  })
})
