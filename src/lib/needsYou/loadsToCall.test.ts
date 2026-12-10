import { describe, expect, it } from 'vitest'
import type { DeliveryLoad } from '../materials/deliveriesByDay'
import { LOADS_TO_CALL_ACTION, LOADS_TO_CALL_HREF, loadsToCall, loadsToCallDetail, loadsToCallSeverity, loadsToCallTitle } from './loadsToCall'

/** Tue Dec 8 2026. Every name and place is made up. */
const TODAY = '2026-12-08'

function load(over: Partial<DeliveryLoad> & { id: string }): DeliveryLoad {
  return { source: 'wait', title: 'Cast iron, level 2', job: 'Cedar Hollow Lofts', jobId: 'job-cedar', projectId: null, lineIds: [], from: 'Larkspur Supply', orderedOn: '2026-12-01', expectedOn: TODAY, shippedOn: null, arrival: null, holds: [], rep: null, ...over }
}

describe('loads that need a call (punch list #502, decision 10)', () => {
  it('counts what the Deliveries tab puts under Needs a call, and nothing else', () => {
    const d = loadsToCall(
      [
        load({ id: 'late', title: 'ZZ Test water heaters', expectedOn: '2026-12-05' }),
        load({ id: 'holds', title: 'ZZ Test cast iron', holds: [{ name: 'Rough-in', start: '2026-12-09' }] }),
        load({ id: 'due', title: 'ZZ Test trim' }),
        load({ id: 'ahead', title: 'ZZ Test tubs', expectedOn: '2026-12-11' }),
        load({ id: 'noDay', title: 'ZZ Test valves', expectedOn: null }),
        load({ id: 'in', title: 'ZZ Test copper', arrival: { on: TODAY, at: null, answer: 'all', missing: '' } }),
      ],
      TODAY,
    )
    expect(d.rows.map((r) => r.title)).toEqual(['ZZ Test cast iron', 'ZZ Test water heaters'])
    expect(d.holding).toBe(1)
  })

  it('says how many, names the first, and says what holds work', () => {
    expect(loadsToCallTitle(1)).toBe('A load needs a call')
    expect(loadsToCallTitle(3)).toBe('3 loads need a call')
    const one = loadsToCall([load({ id: 'late', title: 'ZZ Test water heaters', expectedOn: '2026-12-05' })], TODAY)
    expect(loadsToCallDetail(one)).toMatch(/^ZZ Test water heaters, .+\. Open Deliveries to call who brings it\.$/)
    expect(loadsToCallDetail(one)).not.toContain('more')
    expect(loadsToCallSeverity(one)).toBe('amber')
    const two = loadsToCall([load({ id: 'late', title: 'ZZ Test water heaters', expectedOn: '2026-12-05' }), load({ id: 'holds', title: 'ZZ Test cast iron', holds: [{ name: 'Rough-in', start: '2026-12-09' }] })], TODAY)
    expect(loadsToCallDetail(two)).toMatch(/^ZZ Test cast iron, .+\. 1 more\. One holds work that starts by the next working day\. Open Deliveries to call who brings it\.$/)
    expect(loadsToCallSeverity(two)).toBe('red')
  })

  it('draws no mark of a value in the card’s plain words', () => {
    const d = loadsToCall([load({ id: 'late', title: 'ZZ Test water heaters', expectedOn: '2026-12-05' })], TODAY)
    expect(loadsToCallDetail(d)).not.toMatch(/[{}⟦⟧]|\[\[/)
  })

  it('says nothing when no load needs a call', () => {
    const none = loadsToCall([load({ id: 'due' })], TODAY)
    expect(none).toEqual({ rows: [], holding: 0 })
    expect(loadsToCallDetail(none)).toBe('')
  })

  it('opens the list and calls nobody', () => {
    expect(LOADS_TO_CALL_ACTION).toBe('Open Deliveries')
    expect(LOADS_TO_CALL_HREF).toBe('/materials?tab=deliveries')
  })
})
