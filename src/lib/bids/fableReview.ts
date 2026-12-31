import type { AstraEstimate } from './astraBid'
export type Item = AstraEstimate['items'][number]
type Count = { fixture: string; count: number | null; unit?: string | null }
export type Pick = { item: string; unit: string; qty: number; note: string; question: string; rate: number }
export type Draft = { lines: Pick[]; at: string }
export type History = {
  estimate?: AstraEstimate
  id: string
  at: string
  total: number
  digest: string
  reviews: Draft[]
}
export type Status = {
  state: 'empty' | 'available' | 'running' | 'held' | 'waiting' | 'changed' | 'done'
  automatic?: boolean
  partial?: {
    scales?: string
    items: { plot?: string; item: string; qty: number; unit: string; page: number; source: string; amount: number | null }[]
    building: number
    travel: number
    hours: number
  }
  event?: string
  job?: string
  digest?: string
  closed?: boolean
  assisted?: boolean
  astraState?: string
  reason?: string
  astra?: AstraEstimate
  fable?: AstraEstimate
  counts?: Count[]
  reviews?: Draft[]
}
export type Row = { item: string; unit: string; rate: number; mine?: number; astra: Item[]; fable: Item[] }
export type Side = 'astra' | 'fable'
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
export const rounded = (n: number) => Math.round(n * 100) / 100
export function sum(items: Item[], field: 'qty' | 'hours' | 'amount') {
  return items.length ? rounded(items.reduce((s, i) => s + i[field], 0)) : undefined
}
export function gap(row: Row) {
  return rounded((sum(row.astra, 'amount') ?? 0) - (sum(row.fable, 'amount') ?? 0))
}
export function flag(row: Row) {
  if (!row.astra.length || !row.fable.length) return 'Check scope'
  const a = sum(row.astra, 'qty'),
    f = sum(row.fable, 'qty')
  if (a !== f) return 'Quantity'
  if (row.mine != null && a !== row.mine) return 'Both differ from you'
  if ([...row.astra, ...row.fable].some((i) => i.match === 'proxy')) return 'Substitute rate'
  if (sum(row.astra, 'hours') !== sum(row.fable, 'hours')) return 'Labor hours'
  if (gap(row)) return 'Cost'
  return ''
}
// Use the same installed catalog entry and unit. Never silently match a similarly spelled fixture.
// Only exact, unambiguous names carry over from the selected worksheet.
export function comparison(astra: AstraEstimate, fable: AstraEstimate, counts: Count[]) {
  const groups = new Map<string, Row>()
  for (const side of ['astra', 'fable'] as const) {
    for (const x of (side === 'astra' ? astra : fable).items) {
      const key = JSON.stringify([x.entry, x.unit, x.rate])
      let row = groups.get(key)
      if (!row) {
        row = { item: x.entry, unit: x.unit, rate: x.rate, astra: [], fable: [] }
        groups.set(key, row)
      }
      row[side].push(x)
    }
  }
  const rows = Array.from(groups.values())
  for (const c of counts) {
    if (!c.fixture || c.count == null || !Number.isFinite(Number(c.count))) continue
    const matches = rows.filter(
      (row) =>
        [row.item, ...row.astra.map((x) => x.item), ...row.fable.map((x) => x.item)].some(
          (n) => norm(n) === norm(c.fixture),
        ) && (c.unit ? norm(c.unit) === row.unit : row.unit === 'ea'),
    )
    if (matches.length === 1) matches[0]!.mine = rounded((matches[0]!.mine ?? 0) + Number(c.count))
  }
  return rows.sort((x, y) => Number(!!flag(y)) - Number(!!flag(x)) || Math.abs(gap(y)) - Math.abs(gap(x)))
}
export const holds: Record<string, string> = {
  access: 'Ask a developer to check the Anthropic connection and Fable access.',
  billing: 'The Anthropic account needs a billing check.',
  limit: 'Usage limit reached. Try again later.',
  eligibility: 'Confirm assignment, Bid beside me and current plans. Check the request limit before trying again.',
  changed: 'The plan or assignment changed. Refresh Robot Review and check the plan set.',
  rates: 'The travel or installed rates differ. Review the stored estimates separately.',
  plans: 'Check access to one PDF with up to 16 pages and 12 MB.',
  unpriced: 'Check Robot Default rates, mileage and unmapped items. An incomplete price cannot be compared.',
  timeout: 'The request timed out. Check status before retrying.',
  incomplete: 'Fable did not return a complete takeoff. No total was saved.',
  output_limit: 'Fable ran out of room for the takeoff. Ask a developer to check the output limit before retrying.',
  declined: 'Fable declined the request. Check the plans with your estimator.',
  expired: 'The batch expired before Fable finished. Check the plan set before retrying.',
  cancelled: 'The batch was cancelled. No total was saved.',
  provider: 'The provider could not complete the request. Check availability before retrying.',
  invalid: 'The takeoff did not pass validation. Check the plans before retrying.',
  request: 'The provider declined this plan request. Check the PDF and model settings.',
}
