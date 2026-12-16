import { batchOutcomeWords, batchWords, type BatchOutcome, type BatchWords } from '../batchWords'
import { countRowName, findSameItemsAssembly, type AssemblyItem, type KnownAssembly } from '../materials/priceSheet/sheetFixtures'
import { val } from '../valuesInPlace'

/**
 * The fixtures of a bid whose bundle price is not in use (punch list #474, step 2).
 *
 * A fixture qualifies when its part lines match an assembly on file exactly, part for part and quantity for
 * quantity, and a supply house has quoted that assembly whole. Its lines then add up one way and the house's
 * price says another, and nothing on the takeoff shows it. The list names each one with both figures and one
 * press, which replaces the part lines with one bundle line: the write the Add Assembly window's save makes.
 *
 * The match is by parts, never by memory. Nothing ties a fixture to the assembly saved from it, so a fixture
 * whose lines were changed since no longer matches and drops off the list. That is right: the house quoted the
 * old parts.
 *
 * The person, 2026-12-02: nothing changes by itself, and the batch press takes every fixture with one bundle
 * price, with both figures on each row. A fixture with two prices is held for her to pick.
 */

/** One of the bid's fixture rows, as Takeoffs lists them. */
export type NotInUseFixture = { id: string; fixture: string; groupTag?: string | null; count: number }

/** One line under a fixture. A bundle line has no part and an assembly. A blank line has neither. */
export type NotInUseLine = { countRowId: string; partId: string | null; sourceTemplateId: string | null; quantity: number; unitPrice: number }

/** One bundle price on file: a supply house's quote for an assembly whole. */
export type BundlePriceOnBook = { templateId: string; supplyHouseId: string; supplyHouseName: string; price: number }

/** A house's price for the fixture's assembly. */
export type NotInUsePrice = { supplyHouseId: string; supplyHouseName: string; price: number }

export type NotInUseRow = {
  countRowId: string
  /** The fixture as the tab names it, with its area: `WC · Restroom A`. */
  fixture: string
  /** How many of the fixture the bid counts. Both figures are for one. */
  count: number
  partLineCount: number
  /** What the part lines add up to for one fixture, to the cent. */
  partsEach: number
  /** Part lines at no price. A house's whole price often reads high beside lines like these. */
  unpricedLines: number
  assemblyId: string
  assemblyName: string
  /** Every house's price, the lowest first. */
  prices: NotInUsePrice[]
  /** The price the batch press takes: the assembly's only one. Null when two or more houses quote it. */
  only: NotInUsePrice | null
}

const cents = (n: number): number => Math.round((Number(n) || 0) * 100)
/** Quantities are held to four places on a line, so two that read the same are the same. */
const qty = (n: number): number => Math.round((Number(n) || 0) * 10000) / 10000

function mergedItems(lines: readonly NotInUseLine[]): AssemblyItem[] {
  const byPart = new Map<string, number>()
  for (const l of lines) if (l.partId) byPart.set(l.partId, (byPart.get(l.partId) ?? 0) + (Number(l.quantity) || 0))
  return [...byPart.entries()].map(([partId, quantity]) => ({ partId, quantity: qty(quantity) }))
}

/**
 * The rows of the list, in the bid's own order.
 *
 * Left off: a fixture with no part lines, a fixture that already holds a bundle line, an assembly that nests
 * another, and a price that is not above zero. A blank line a person has not filled yet is not counted.
 */
export function bundlePricesNotInUse(input: {
  fixtures: readonly NotInUseFixture[]
  lines: readonly NotInUseLine[]
  assemblies: readonly KnownAssembly[]
  prices: readonly BundlePriceOnBook[]
}): NotInUseRow[] {
  const pricesByAssembly = new Map<string, NotInUsePrice[]>()
  for (const p of input.prices) {
    if (!(Number(p.price) > 0)) continue
    const list = pricesByAssembly.get(p.templateId) ?? []
    if (list.some((x) => x.supplyHouseId === p.supplyHouseId)) continue
    list.push({ supplyHouseId: p.supplyHouseId, supplyHouseName: p.supplyHouseName, price: Number(p.price) })
    pricesByAssembly.set(p.templateId, list)
  }
  const quoted: KnownAssembly[] = input.assemblies
    .filter((a) => pricesByAssembly.has(a.id))
    .map((a) => ({ ...a, items: a.items.map((i) => ({ partId: i.partId, quantity: qty(i.quantity) })) }))
  if (quoted.length === 0) return []

  const linesByRow = new Map<string, NotInUseLine[]>()
  for (const l of input.lines) {
    if (!l.partId && !l.sourceTemplateId) continue
    const list = linesByRow.get(l.countRowId)
    if (list) list.push(l)
    else linesByRow.set(l.countRowId, [l])
  }

  const rows: NotInUseRow[] = []
  for (const f of input.fixtures) {
    const lines = linesByRow.get(f.id) ?? []
    if (lines.length === 0 || lines.some((l) => !l.partId)) continue
    const match = findSameItemsAssembly(mergedItems(lines), quoted)
    if (!match) continue
    const prices = [...(pricesByAssembly.get(match.id) ?? [])].sort((a, b) => a.price - b.price || a.supplyHouseName.localeCompare(b.supplyHouseName))
    rows.push({
      countRowId: f.id,
      fixture: countRowName(f),
      count: Number(f.count) || 0,
      partLineCount: lines.length,
      partsEach: lines.reduce((sum, l) => sum + cents((Number(l.quantity) || 0) * (Number(l.unitPrice) || 0)), 0) / 100,
      unpricedLines: lines.filter((l) => cents(l.unitPrice) === 0).length,
      assemblyId: match.id,
      assemblyName: match.name,
      prices,
      only: prices.length === 1 ? (prices[0] ?? null) : null,
    })
  }
  return rows
}

/** The rows the batch press takes: the ones with one bundle price. */
export function notInUseReady(rows: readonly NotInUseRow[]): NotInUseRow[] {
  return rows.filter((r) => r.only != null)
}

/** The quiet row's words, the count marked as a value. Null when no fixture qualifies, where no row is drawn. */
export function notInUseHeadline(rows: readonly NotInUseRow[]): string | null {
  const n = rows.length
  if (n === 0) return null
  return n === 1 ? `${val('count', '1')} fixture has a bundle price that is not in use.` : `${val('count', String(n))} fixtures have a bundle price that is not in use.`
}

/** The line under the headline, which says why these fixtures are here. */
export function notInUseWhy(rows: readonly NotInUseRow[]): string {
  return rows.length === 1
    ? 'Its part lines match an assembly on file that a supply house has quoted whole.'
    : 'Each one’s part lines match an assembly on file that a supply house has quoted whole.'
}

/** The batch press: it takes the fixtures with one price and holds the rest, each with its reason on its row. */
export function notInUseBatchWords(rows: readonly NotInUseRow[]): BatchWords {
  const ready = notInUseReady(rows).length
  return batchWords({
    verb: 'Use',
    ready,
    held: rows.length - ready,
    heldWhy: { one: 'has more than one price', many: 'have more than one price' },
    noun: 'bundle price',
  })
}

/** The line under the batch press when it holds any: how many stay, and why they are still here. Null when it holds none. */
export function notInUseHeldFoot(rows: readonly NotInUseRow[]): string | null {
  const held = rows.length - notInUseReady(rows).length
  if (held === 0) return null
  return held === 1 ? '1 fixture is held. It stays here for you to pick its price.' : `${held} fixtures are held. They stay here for you to pick their prices.`
}

/** Why a row is not in the batch. */
export const NOT_IN_USE_HELD_WHY = 'Held from the batch. More than one supply house quotes it, so pick the price here.'

/** What a press does, said once under the list. */
export const NOT_IN_USE_FOOT = 'A press replaces that fixture’s part lines with one bundle line at the price. Nothing changes until you press.'

/** A sent bid keeps the prices it was sent with, as the line of today’s book prices does. */
export function notInUseLockedWords(sentDay: string | null): string {
  return `${sentDay ? `Sent ${sentDay}.` : 'Sent.'} Press Revise on Pricing to use one.`
}

/** How the house's price sits beside the part lines: above, below or the same, with the gap as a value. */
export function notInUseGap(row: Pick<NotInUseRow, 'partsEach'>, price: number): { direction: 'more' | 'less' | 'same'; amount: number } {
  const gap = cents(price) - cents(row.partsEach)
  return { direction: gap > 0 ? 'more' : gap < 0 ? 'less' : 'same', amount: Math.abs(gap) / 100 }
}

/** The part lines of a row as the words before their sum: `4 part lines add up to`, with the ones at no price said when there are any. */
export function notInUsePartLineWords(row: Pick<NotInUseRow, 'partLineCount' | 'unpricedLines'>): { lines: string; unpriced: string | null } {
  const lines = row.partLineCount === 1 ? '1 part line adds up to' : `${row.partLineCount} part lines add up to`
  const unpriced = row.unpricedLines === 0 ? null : row.unpricedLines === 1 ? '1 has no price yet' : `${row.unpricedLines} have no price yet`
  return { lines, unpriced }
}

/** After the batch ran past its failures: what took and what did not. */
export function notInUseOutcome(done: number, failed: number): BatchOutcome {
  return batchOutcomeWords({ verb: 'change', past: 'changed', done, failed, noun: 'fixture' })
}
