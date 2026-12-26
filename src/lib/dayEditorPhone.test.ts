import { describe, expect, it } from 'vitest'
import { DAY_EDITOR_PHONE_CSS } from './dayEditorPhone'

describe('DAY_EDITOR_PHONE_CSS', () => {
  it('is one rule set, held to a phone’s width and to the editor’s own panels', () => {
    expect(DAY_EDITOR_PHONE_CSS.startsWith('@media (max-width: 640px) {')).toBe(true)
    expect(DAY_EDITOR_PHONE_CSS.match(/@media/g)).toHaveLength(1)
    const selectors = DAY_EDITOR_PHONE_CSS.slice(DAY_EDITOR_PHONE_CSS.indexOf('{') + 1).split('}').map((r) => r.split('{')[0]!.trim()).filter(Boolean)
    expect(selectors.length).toBeGreaterThan(5)
    for (const group of selectors) for (const one of group.split(',')) expect(one.trim().startsWith('[data-day-editor]')).toBe(true)
  })

  it('a press stands 44 px tall and wide, and a marked press keeps its box and takes a 44 px reach', () => {
    expect(DAY_EDITOR_PHONE_CSS).toContain('button:not([data-reach]) { min-height: 44px !important; min-width: 44px !important; }')
    expect(DAY_EDITOR_PHONE_CSS).toContain('button[data-reach]::after')
    expect(DAY_EDITOR_PHONE_CSS).toContain('width: 44px; height: 44px;')
  })

  it('a typed box reads 16 px, over a size written on the box', () => {
    expect(DAY_EDITOR_PHONE_CSS).toContain('textarea { font-size: 16px !important; }')
  })

  it('names no band of the Visual view: only a button takes a height', () => {
    expect(DAY_EDITOR_PHONE_CSS).not.toContain('[role')
    expect(DAY_EDITOR_PHONE_CSS).not.toContain(' div')
  })

  it('a session’s times wrap', () => {
    expect(DAY_EDITOR_PHONE_CSS).toContain('.myTimeDaySpanAdjustLink { white-space: normal !important;')
  })
})
