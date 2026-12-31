// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { sampleDemandLetterFields } from '../journeys/paperSamples'
import { buildDemandLetterEmailHtml, buildDemandLetterPrintHtml } from './demandLetter'

const today = '2026-12-15'

it.each([false, true])('only the narrow screen preview repeats the correct headings beside each invoice (paid %s)', paid => {
  const fields = sampleDemandLetterFields(today)
  const first = fields.statement![0]!
  const payment = paid ? 500 : 0
  fields.statement = [first, { ...first, invoiceNumber: '#2002', paid: String(payment), balance: String(Number(first.total) - payment) }]
  fields.outstanding = String(Number(first.total) * 2 - payment)
  const email = buildDemandLetterEmailHtml(fields, today)
  const preview = buildDemandLetterPrintHtml(fields, today, '2002')
  expect(preview).toContain(`<body>${email}</body>`)
  expect(email).not.toContain('@media screen')
  const doc = new DOMParser().parseFromString(preview, 'text/html')
  const table = doc.querySelector('table[data-demand-statement-table]')!
  const headings = Array.from(table.querySelectorAll('th'), th => th.textContent)
  const style = document.createElement('style')
  style.textContent = doc.querySelector('style')!.textContent
  document.head.append(style)
  try {
    const rules = Array.from(style.sheet!.cssRules)
    const narrow = rules.find(rule => rule.cssText.startsWith('@media screen and (max-width: 640px)')) as CSSMediaRule
    const phone = rules.find(rule => rule.cssText.startsWith('@media screen and (max-width: 400px)')) as CSSMediaRule
    const limit = phone.cssRules[0] as CSSStyleRule
    expect(table.matches(limit.selectorText)).toBe(true)
    expect(limit.style.getPropertyValue('max-width')).toBe('18em')
    expect(rules.filter(rule => !rule.cssText.startsWith('@media screen')).every(rule => !rule.cssText.includes('data-demand-statement-table'))).toBe(true)
    // Resolve the generated labels against the real cells. A payment moves Sent under Invoice.
    const labels = Array.from(narrow.cssRules).reverse() as CSSStyleRule[]
    const label = (cell: Element) => {
      const target = cell.querySelector('div') ?? cell
      const rule = labels.find(r => r.selectorText.endsWith('::before') && r.style.content && target.matches(r.selectorText.replace('::before', '')))
      return rule?.style.content.replace(/"/g, '').trim()
    }
    const rows = table.querySelectorAll('tbody tr')
    for (const row of [rows[0]!, rows[1]!]) {
      expect(Array.from(row.children, label)).toEqual(headings)
      expect(labels.some(r => r.style.getPropertyValue('flex-basis') === '100%' && row.children[1]!.matches(r.selectorText))).toBe(true)
    }
    expect(Array.from(rows[2]!.children, label)).toEqual([undefined, undefined])
  } finally {
    style.remove()
  }
})
