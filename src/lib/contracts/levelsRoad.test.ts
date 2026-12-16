import { describe, expect, it } from 'vitest'
import { canStartBuiltPaper } from './levelsRoad'

describe('who starts a paper built from settings (punch list #457, step 9)', () => {
  it('is a dev', () => {
    expect(canStartBuiltPaper('dev')).toBe(true)
  })

  it('is none of the office’s other three roles, who turn secrecy on with a paper from the library', () => {
    for (const role of ['master_technician', 'assistant', 'controller']) expect(canStartBuiltPaper(role)).toBe(false)
  })

  it('is nobody else, and nobody when the role is not known yet', () => {
    for (const role of ['estimator', 'primary', 'helper', 'subcontractor', 'superintendent', '', null, undefined]) expect(canStartBuiltPaper(role)).toBe(false)
  })
})
