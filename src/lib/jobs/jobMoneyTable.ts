/**
 * "Where the money went" — the one table that replaces the Team / Sub Labor
 * lines and the four ledger accordion totals on the Costs tab (v2.3361). Pure:
 * six sources in, rows with a share of the direct total out, largest first,
 * zero rows kept (they carry the doors — "+ Add other charge" lives under
 * Other). Each row names the accordion it opens.
 */

/**
 * The four folds of a job's Materials. Its home is here, beside the kernel that names which one a row opens
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/jobs/useJobCostSnapshot.ts` exports it again.
 */
export type MaterialsAccordionKey = 'supply' | 'mercury' | 'tally' | 'billed'

/** `tag:<id>` is a cost-line slice of the card charges (⛽ Fuel & gas, punch list #52). */
export type MoneyRowKey = 'supply' | 'team' | 'card' | 'sub' | 'tally' | 'other' | 'inkind' | 'total' | `tag:${string}`
export type MoneyRow = {
  key: MoneyRowKey
  label: string
  sub: string
  hours: number | null
  usd: number
  sharePct: number | null
  state: 'ok' | 'loading' | 'failed'
  accordion: MaterialsAccordionKey | null
}

export type MoneyInputs = {
  supplyUsd: number; supplyCount: number; supplyFailed: boolean
  teamUsd: number; teamHours: number; teamPeople: number; teamLoading: boolean; teamFailed: boolean
  cardUsd: number; cardCount: number; cardFailed: boolean
  /** Cost-line slices of `cardUsd` (already clamped to it) — each its own row, taken out of Card charges. */
  cardCostLines?: ReadonlyArray<{ tagId: string; name: string; icon: string; usd: number }>
  subUsd: number; subCount: number; subLoading: boolean; subFailed: boolean
  tallyUsd: number; tallyCount: number; tallyFailed: boolean
  otherUsd: number; otherCount: number
  /** What a partner gave instead of money and the office put on this job (punch list #301); the row shows only when there is some. */
  inKindUsd?: number; inKindCount?: number
}

const n = (v: number): number => (Number.isFinite(v) ? v : 0)
const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`

export function buildMoneyRows(i: MoneyInputs): MoneyRow[] {
  // The slices only when the card charges loaded: a failed read has no slices to draw.
  const slices = i.cardFailed ? [] : (i.cardCostLines ?? []).filter((l) => n(l.usd) > 0)
  const slicedUsd = slices.reduce((s, l) => s + n(l.usd), 0)
  const rows: MoneyRow[] = [
    { key: 'supply', label: 'Supply house invoices', sub: plural(i.supplyCount, 'line'), hours: null, usd: n(i.supplyUsd), sharePct: null, state: i.supplyFailed ? 'failed' : 'ok', accordion: 'supply' },
    { key: 'team', label: 'Team labor', sub: plural(i.teamPeople, 'person', 'people'), hours: n(i.teamHours), usd: n(i.teamUsd), sharePct: null, state: i.teamLoading ? 'loading' : i.teamFailed ? 'failed' : 'ok', accordion: null },
    { key: 'card', label: slices.length > 0 ? 'Other card charges' : 'Card charges', sub: plural(i.cardCount, 'charge'), hours: null, usd: n(i.cardUsd) - slicedUsd, sharePct: null, state: i.cardFailed ? 'failed' : 'ok', accordion: 'mercury' },
    ...slices.map((l): MoneyRow => ({ key: `tag:${l.tagId}`, label: `${l.icon} ${l.name}`, sub: 'on the card', hours: null, usd: n(l.usd), sharePct: null, state: 'ok', accordion: 'mercury' })),
    { key: 'sub', label: 'Sub labor', sub: plural(i.subCount, 'sheet'), hours: null, usd: n(i.subUsd), sharePct: null, state: i.subLoading ? 'loading' : i.subFailed ? 'failed' : 'ok', accordion: null },
    { key: 'tally', label: 'Parts from tally', sub: plural(i.tallyCount, 'part'), hours: null, usd: n(i.tallyUsd), sharePct: null, state: i.tallyFailed ? 'failed' : 'ok', accordion: 'tally' },
    { key: 'other', label: 'Other job charges', sub: i.otherCount > 0 ? plural(i.otherCount, 'line') : '+ Add other charge below', hours: null, usd: n(i.otherUsd), sharePct: null, state: 'ok', accordion: 'billed' },
    ...((i.inKindCount ?? 0) > 0 ? [{ key: 'inkind', label: 'Given in kind', sub: plural(i.inKindCount ?? 0, 'line'), hours: null, usd: n(i.inKindUsd ?? 0), sharePct: null, state: 'ok', accordion: null } satisfies MoneyRow] : []),
  ]
  const total = rows.reduce((s, r) => s + (r.state === 'ok' ? r.usd : 0), 0)
  for (const r of rows) r.sharePct = total > 0 && r.state === 'ok' && r.usd > 0 ? (r.usd / total) * 100 : null
  rows.sort((a, b) => b.usd - a.usd)
  rows.push({ key: 'total', label: 'Direct cost to date', sub: rows.some((r) => r.state !== 'ok') ? 'some sources did not load' : '', hours: n(i.teamHours), usd: total, sharePct: null, state: 'ok', accordion: null })
  return rows
}
