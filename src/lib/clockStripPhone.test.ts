import { describe, expect, it } from 'vitest'
import { CLOCK_STRIP_PHONE_CSS } from './clockStripPhone'
import { PHONE_STACK_TABLE_CSS } from './phoneStackTable'

describe('CLOCK_STRIP_PHONE_CSS', () => {
  it('carries the rows rule, so the strip reads as rows on a page that draws no rule of its own', () => {
    expect(CLOCK_STRIP_PHONE_CSS.startsWith(PHONE_STACK_TABLE_CSS)).toBe(true)
  })

  it('every rule of its own is held to a phone’s width and to the strip', () => {
    const own = CLOCK_STRIP_PHONE_CSS.slice(PHONE_STACK_TABLE_CSS.length).trim()
    expect(own.startsWith('@media (max-width: 640px) {')).toBe(true)
    expect(own.match(/@media/g)).toHaveLength(1)
    const selectors = own.slice(own.indexOf('{') + 1).split('}').map((r) => r.split('{')[0]!.trim()).filter(Boolean)
    expect(selectors.length).toBeGreaterThan(8)
    for (const group of selectors) for (const one of group.split(',')) expect(one.trim().startsWith('[data-clock-strip]')).toBe(true)
  })

  it('a press stands 44 px, and a press with a count placed on it keeps its box and takes a 44 px reach', () => {
    expect(CLOCK_STRIP_PHONE_CSS).toContain('[data-clock-strip] button:not([data-reach]) { min-height: 44px !important; min-width: 44px !important; }')
    expect(CLOCK_STRIP_PHONE_CSS).toContain('button[data-reach]::after')
    expect(CLOCK_STRIP_PHONE_CSS).toContain('width: 44px; height: 44px;')
  })

  it('a job’s name and a note wrap, and an empty note draws nothing', () => {
    expect(CLOCK_STRIP_PHONE_CSS).toContain('[data-strip-wrap] { white-space: normal !important;')
    expect(CLOCK_STRIP_PHONE_CSS).toContain('[data-strip-memo][data-memo-blank] { display: none; }')
  })
})
