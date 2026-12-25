import { describe, expect, it } from 'vitest'
import { overheadValuePressStyle } from './overheadValuePress'

describe('overheadValuePressStyle', () => {
  it('is a thumb wide and a thumb tall on a phone', () => {
    const phone = overheadValuePressStyle(true)
    expect(phone.minWidth).toBe(44)
    expect(phone.minHeight).toBe(44)
  })

  it('leaves a computer’s press the size of its words', () => {
    expect(overheadValuePressStyle(false)).toEqual({
      border: 'none',
      background: 'none',
      cursor: 'pointer',
      color: 'var(--text-link)',
      textDecoration: 'underline',
      padding: 0,
      font: 'inherit',
      textAlign: 'center',
    })
  })

  it('changes nothing else between the two', () => {
    const { minWidth: _w, minHeight: _h, ...rest } = overheadValuePressStyle(true)
    expect(rest).toEqual(overheadValuePressStyle(false))
  })
})
