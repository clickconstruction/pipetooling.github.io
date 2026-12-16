import { describe, expect, it } from 'vitest'
import { APPROVE_ALL_FILL, approveAllDead, approveAllPressLook } from './accountingApproveAllPress'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from './deadPress'

describe('approveAllDead', () => {
  it('is live only with something to approve, the list read and no run out', () => {
    expect(approveAllDead({ loading: false, approvable: 3, busy: false })).toBe(false)
  })

  it('is dead while the list reads, while nothing shown can be approved and while a run is out', () => {
    expect(approveAllDead({ loading: true, approvable: 3, busy: false })).toBe(true)
    expect(approveAllDead({ loading: false, approvable: 0, busy: false })).toBe(true)
    expect(approveAllDead({ loading: false, approvable: 3, busy: true })).toBe(true)
  })
})

describe('approveAllPressLook', () => {
  it('draws a dead press in the grey pair, never green and never white words on grey', () => {
    expect(approveAllPressLook(true)).toEqual({ background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' })
  })

  it('keeps the live press as it was', () => {
    expect(approveAllPressLook(false)).toEqual({ background: APPROVE_ALL_FILL, color: '#fff', cursor: 'pointer' })
  })
})
