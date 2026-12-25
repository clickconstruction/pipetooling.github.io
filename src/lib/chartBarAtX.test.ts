import { describe, expect, it } from 'vitest'
import { chartBarAtX, chartBarStep } from './chartBarAtX'

// The pool chart's own numbers: 900 wide with margins of 46 and 8, drawn into 343 px of a 375 px phone.
const pool = (clientX: number, count = 90) => chartBarAtX({ clientX, left: 16, width: 343, viewWidth: 900, padLeft: 46, padRight: 8, count })

describe('chartBarAtX', () => {
  it('picks the bar under the touch', () => {
    // The plot starts 46/900 of the way across and each of 90 bars is 9.4 units wide, about 3.6 px here.
    const barPx = ((900 - 46 - 8) / 90 / 900) * 343
    const plotLeft = 16 + (46 / 900) * 343
    expect(pool(plotLeft + 0.5 * barPx)).toBe(0)
    expect(pool(plotLeft + 10.5 * barPx)).toBe(10)
    expect(pool(plotLeft + 89.5 * barPx)).toBe(89)
  })
  it('picks the nearest bar for a touch in a margin or off the chart', () => {
    expect(pool(16)).toBe(0)
    expect(pool(0)).toBe(0)
    expect(pool(16 + 343)).toBe(89)
    expect(pool(5000)).toBe(89)
  })
  it('picks nothing when there is nothing to pick', () => {
    expect(pool(100, 0)).toBeNull()
    expect(chartBarAtX({ clientX: 100, left: 0, width: 0, viewWidth: 900, padLeft: 46, padRight: 8, count: 90 })).toBeNull()
    expect(chartBarAtX({ clientX: Number.NaN, left: 0, width: 343, viewWidth: 900, padLeft: 46, padRight: 8, count: 90 })).toBeNull()
    expect(chartBarAtX({ clientX: 100, left: 0, width: 343, viewWidth: 50, padLeft: 46, padRight: 8, count: 90 })).toBeNull()
  })
})

describe('chartBarStep', () => {
  it('steps one bar and stops at each end', () => {
    expect(chartBarStep(10, 1, 90)).toBe(11)
    expect(chartBarStep(10, -1, 90)).toBe(9)
    expect(chartBarStep(0, -1, 90)).toBe(0)
    expect(chartBarStep(89, 1, 90)).toBe(89)
  })
  it('lands on the newest bar when nothing is picked yet', () => {
    expect(chartBarStep(null, -1, 90)).toBe(89)
    expect(chartBarStep(null, 1, 90)).toBe(89)
    expect(chartBarStep(null, 1, 0)).toBeNull()
  })
})
