import { describe, expect, it } from 'vitest'
import { PHONE_STACK_TABLE_CSS } from './phoneStackTable'

describe('PHONE_STACK_TABLE_CSS', () => {
  it('only speaks at phone width, and only to a table that asks', () => {
    expect(PHONE_STACK_TABLE_CSS.startsWith('@media (max-width: 640px) {')).toBe(true)
    const selectors = PHONE_STACK_TABLE_CSS.replace(/^@media[^{]*\{/, '').match(/[^{}]+(?=\{)/g) ?? []
    expect(selectors.length).toBeGreaterThan(5)
    for (const list of selectors) for (const one of list.split(',')) expect(one.trim()).toMatch(/^table\[data-phone-stack\]/)
  })

  it('opens and closes the same number of blocks', () => {
    expect(PHONE_STACK_TABLE_CSS.match(/\{/g)).toHaveLength(PHONE_STACK_TABLE_CSS.match(/\}/g)!.length)
  })

  it('parts the rows with one line, and draws no line under a cell', () => {
    expect(PHONE_STACK_TABLE_CSS).toContain('border-bottom: 1px solid var(--border); }')
    expect(PHONE_STACK_TABLE_CSS).toContain('border: 0 !important;')
  })

  it('draws a fact after its column’s name', () => {
    expect(PHONE_STACK_TABLE_CSS).toContain("td[data-label]::before { content: attr(data-label) ' ';")
  })
})
