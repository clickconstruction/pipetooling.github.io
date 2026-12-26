import { describe, expect, it } from 'vitest'
import { PEOPLE_TYPED_BOX_PHONE_CSS } from './peopleTypedBoxPhone'
import { PAY_WINDOW_PHONE_CSS } from '../pay/payWindowPhone'

describe('PEOPLE_TYPED_BOX_PHONE_CSS', () => {
  it('is one rule, held to a phone’s width', () => {
    expect(PEOPLE_TYPED_BOX_PHONE_CSS.startsWith('@media (max-width: 640px) {')).toBe(true)
    expect(PEOPLE_TYPED_BOX_PHONE_CSS.match(/@media/g)).toHaveLength(1)
  })

  it('gives a typed box, a pick list and a note box 16 px, over a size written on the box', () => {
    expect(PEOPLE_TYPED_BOX_PHONE_CSS).toContain('select, textarea { font-size: 16px !important; }')
    expect(PEOPLE_TYPED_BOX_PHONE_CSS).toContain('input:not(')
  })

  it('leaves a tick, a file press, a slider and a colour well alone', () => {
    for (const kind of ['checkbox', 'radio', 'file', 'range', 'color']) expect(PEOPLE_TYPED_BOX_PHONE_CSS).toContain(`:not([type='${kind}'])`)
  })

  it('names no panel, so it reaches a window drawn outside the page’s element', () => {
    expect(PEOPLE_TYPED_BOX_PHONE_CSS).not.toContain('[data-')
  })

  it('asks the size the pay windows already had', () => {
    expect(PAY_WINDOW_PHONE_CSS).toContain('font-size: 16px !important')
  })
})
