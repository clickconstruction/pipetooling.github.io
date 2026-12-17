import { estimate, stages, type Bid } from './board'
import { tools, type View } from './tabs'
export { type Tool } from './tabs'
// Only the five original stages carry progress. A tool without a recorded
// stage still opens its editor without claiming the bid has reached it.
export const columns = [...tools, stages[4]].map((label) => {
  const index = label === 'Plans' ? 0 : stages.findIndex((s) => s === label)
  return { label, index, tool: tools.find((t) => t === label) }
})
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
  planKey?: string
  sample?: boolean
  builder?: string | null
  due?: string | null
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
    sample: true,
    id: b.id,
    name: b.name,
    number: 'B-' + b.id,
    builder: b.builder,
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

export function initialVersion(t: Target, tool: View) {
  const has = (s: Sheet) =>
    tool === 'Counts' || tool === 'Labor' || tool === 'Plans'
      ? s.counts.length
      : tool === 'Takeoffs'
        ? s.parts.length
        : s.books.length
  const at = t.sheets.findIndex((s) => has(s))
  return at < 0 ? 0 : at
}
