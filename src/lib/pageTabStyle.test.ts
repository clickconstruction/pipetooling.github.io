import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pageTabStyle, pageTabRowStyle, PAGE_TAB_PEEK } from './pageTabStyle'

describe('pageTabStyle', () => {
  it('at a desk a tab is as it was: 6 px of line and 6 px of padding above and below, and no floor', () => {
    const tab = pageTabStyle(false)
    expect(tab.padding).toBe('6px 1.5rem')
    expect(tab.borderTop).toBe('6px solid transparent')
    expect(tab.borderBottom).toBe('6px solid transparent')
    expect(tab.minHeight).toBeUndefined()
    expect(pageTabStyle(true, false)).toEqual(pageTabStyle(true))
  })

  it('on a phone a tab stands a fingertip tall (finding 463: Documents’ Agreements tab was 42 px at 375 px)', () => {
    expect(pageTabStyle(false, true)).toEqual({ ...pageTabStyle(false), minHeight: 44, boxSizing: 'border-box' })
    expect(pageTabStyle(true, true).backgroundColor).toBe('#2563eb')
  })
})

describe('pageTabRowStyle (finding 628)', () => {
  it('at a desk the row wraps, as it did', () => {
    expect(pageTabRowStyle(false)).toEqual({ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' })
  })

  it('on a phone it is one row that slides sideways, with no scrollbar drawn and no tab’s name broken', () => {
    const row = pageTabRowStyle(true)
    expect(row.flexWrap).toBe('nowrap')
    expect(row.overflowX).toBe('auto')
    expect(row.scrollbarWidth).toBe('none')
    expect(row.whiteSpace).toBe('nowrap')
  })

  it('Documents takes it, keeps its lit tab in view, and every tab says when it is the lit one', () => {
    const src = readFileSync('src/pages/Documents.tsx', 'utf8')
    expect(src).toContain('<div ref={tabRowRef} data-documents-tabs style={{ ...pageTabRowStyle(phoneTabs), marginBottom: \'0.75rem\' }}>')
    expect(src).toContain('useLitPillInView(tabRowRef, `${documentsTab}|${phoneTabs}|')
    // The next tab's name shows beside the lit one, not only its blank padding: more than a tab's 24 px of side padding.
    expect(src).toContain('LIT_CURRENT, PAGE_TAB_PEEK)')
    expect(PAGE_TAB_PEEK).toBeGreaterThan(24 + 4 + 24)
    const tabs = src.match(/style=\{tabStyle\(documentsTab === '[a-z-]+'\)\}/g) ?? []
    const lit = src.match(/style=\{tabStyle\(documentsTab === '([a-z-]+)'\)\} aria-current=\{documentsTab === '\1' \? 'true' : undefined\}/g) ?? []
    expect(tabs.length).toBe(12)
    expect(lit.length).toBe(12)
  })
})
