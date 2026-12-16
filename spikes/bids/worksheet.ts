import { estimate, type Bid } from './board'
export const tools = ['Counts', 'Takeoffs', 'Pricing'] as const
export type Tool = (typeof tools)[number]
export type Fixture = {
  name: string
  qty: number
  unit: string
  tag: string
  page: string
  group: string
  kind: string
}
export type Part = {
  name: string
  qty: number
  price: number | null
  countIndex: number | null
}
export type Rate = { price: number | null; fixed: boolean; source: string }
export type Sheet = {
  label: string
  counts: Fixture[]
  parts: Part[]
  books: { name: string; rates: Rate[] }[]
}
export type Target = {
  id: number
  name: string
  number: string
  sheets: Sheet[]
}

export function sampleTarget(b: Bid): Target {
  const { rate, sink } = estimate(b)
  const counts = ['Water closet', 'Lavatory', 'Floor drain', 'Mop sink'].map(
    (name, i) => ({
      name,
      qty: [b.fixtures - 12, 6, 6, Number(sink)][i]!,
      tag: ['WC-1', 'LV-1', 'FD-1', 'MS-1'][i]!,
      page: 'P2.1',
      unit: 'ea',
      group: 'Plumbing',
      kind: '',
    }),
  )
  return {
    id: b.id,
    name: b.name,
    number: 'B-' + b.id,
    sheets: [
      {
        label: 'Sample · Base bid',
        counts,
        parts: [
          { name: 'Closet flange', qty: 1, price: 12, countIndex: 0 },
          { name: 'Supply stop', qty: 2, price: 8.25, countIndex: 1 },
          { name: 'Drain body', qty: 1, price: 74, countIndex: 2 },
        ],
        books: [
          {
            name: 'Sample prices',
            rates: [null, rate, null, sink ? 860 : null].map((price) => ({
              price,
              fixed: false,
              source: price === null ? '' : 'Sample',
            })),
          },
        ],
      },
    ],
  }
}

export function newRate(): Rate {
  return { price: null, fixed: false, source: '' }
}
export function addLine(s: Sheet, t: Tool) {
  if (t === 'Takeoffs') {
    s.parts.push({ name: '', qty: 1, price: null, countIndex: null })
    return
  }
  s.counts.push({
    name: '',
    qty: 1,
    unit: 'ea',
    tag: '',
    page: '',
    group: '',
    kind: '',
  })
  for (const book of s.books) book.rates.push(newRate())
}
export function removeLine(s: Sheet, t: Tool, i: number) {
  if (t === 'Takeoffs') {
    s.parts.splice(i, 1)
    return
  }
  if (t === 'Pricing') return
  s.counts.splice(i, 1)
  for (const b of s.books) b.rates.splice(i, 1)
  s.parts = s.parts.filter((p) => p.countIndex !== i)
  for (const p of s.parts)
    if (p.countIndex !== null && p.countIndex > i) p.countIndex--
}
export function updateRate(
  s: Sheet,
  book: number,
  i: number,
  patch: Partial<Rate>,
) {
  if (!s.books.length)
    s.books.push({ name: 'Local prices', rates: s.counts.map(newRate) })
  const item = s.books[book]!.rates[i]!
  Object.assign(item, patch, { source: 'Local edit' })
}
export function needed(s: Sheet, p: Part) {
  // Same positive count multiplier as bidTakeoffHelpers. Unassigned rows use one.
  const qty = p.countIndex === null ? 1 : (s.counts[p.countIndex]?.qty ?? 1)
  return (qty > 0 ? qty : 1) * p.qty
}
export function extended(qty: number, r: Rate) {
  return r.price === null ? null : r.price * (r.fixed ? 1 : qty)
}
export function initialVersion(t: Target, tool: Tool) {
  const has = (s: Sheet) =>
    tool === 'Counts'
      ? s.counts.length
      : tool === 'Takeoffs'
        ? s.parts.length
        : s.books.length
  const at = t.sheets.findIndex((s) => has(s))
  return at < 0 ? 0 : at
}
