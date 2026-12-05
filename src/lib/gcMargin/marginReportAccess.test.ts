import { describe, expect, it } from 'vitest'
import { canOpenMarginReport } from './marginReportAccess'

describe('who opens a GC margin report', () => {
  it('is the owner and a dev', () => {
    expect(canOpenMarginReport('master_technician')).toBe(true)
    expect(canOpenMarginReport('dev')).toBe(true)
  })
  it('is nobody else: no finance figure reaches a teammate through it', () => {
    for (const role of ['controller', 'assistant', 'estimator', 'superintendent', 'primary', 'helpers', 'subcontractor', 'customer', '', null, undefined]) {
      expect(canOpenMarginReport(role)).toBe(false)
    }
  })
})
