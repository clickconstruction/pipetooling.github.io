/**
 * The reads and the one write behind the list of fixtures with a bundle price not in use (punch list #474, step 2).
 * The rule is `bundlePriceNotInUse.ts`.
 *
 * The reads are not for one bid. Every bundle price on file is read, a few hundred rows, and then the parts of the
 * assemblies that hold one. The match against a bid's lines is the kernel's, made again whenever a line changes.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatErrorMessage } from '../../utils/errorHandling'
import { loadAssemblyItemLinksForTemplates } from '../materials/assemblyItems'
import type { KnownAssembly } from '../materials/priceSheet/sheetFixtures'
import { refusedUpdateMessage, reportRefusedWrite } from '../refusedWrite'
import { fetchAllRows } from '../supabasePaging'
import type { BundlePriceOnBook } from './bundlePriceNotInUse'

// The fake clients of the tests and the tab's own client both fit; the table names are checked by the reads' tests.
type Db = SupabaseClient<any, any, any> // eslint-disable-line @typescript-eslint/no-explicit-any

type PriceRow = { template_id: string; supply_house_id: string; price: number | string; supply_houses: { name: string | null } | null }
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

const LINES = 'bids_takeoff_rough_part_lines'

/** Every bundle price on file, each with its supply house's name. Throws on any page error. */
export async function loadBundlePricesOnBook(db: Db): Promise<BundlePriceOnBook[]> {
  const rows = await fetchAllRows<PriceRow>(
    (from, to) =>
      db.from('material_template_prices').select('template_id, supply_house_id, price, supply_houses(name)').order('id', { ascending: true }).range(from, to) as unknown as Page<PriceRow>,
    'load bundle prices on file',
  )
  return rows.map((r) => ({ templateId: r.template_id, supplyHouseId: r.supply_house_id, supplyHouseName: r.supply_houses?.name?.trim() || 'Supply house', price: Number(r.price) || 0 }))
}

/**
 * The assemblies the tab knows that hold a bundle price, each with its parts. One that nests another assembly is
 * marked, and the rule never matches it. An assembly the tab does not list (another trade's) is left out.
 */
export async function loadQuotedAssemblies(db: Db, prices: readonly BundlePriceOnBook[], known: ReadonlyArray<{ id: string; name: string }>): Promise<KnownAssembly[]> {
  const nameById = new Map(known.map((t) => [t.id, t.name]))
  const byId = new Map<string, KnownAssembly>()
  for (const p of prices) {
    const name = nameById.get(p.templateId)
    if (name != null && !byId.has(p.templateId)) byId.set(p.templateId, { id: p.templateId, name, items: [], nested: false })
  }
  if (byId.size === 0) return []
  for (const it of await loadAssemblyItemLinksForTemplates(db as never, [...byId.keys()])) {
    const a = byId.get(it.template_id)
    if (!a) continue
    if (it.item_type !== 'part' || !it.part_id) a.nested = true
    else a.items.push({ partId: it.part_id, quantity: Number(it.quantity) || 0 })
  }
  return [...byId.values()]
}

export type ReplaceWithBundleInput = {
  bidId: string
  bidVersionId: string | null
  countRowId: string
  templateId: string
  unitPrice: number
  /** The fixture's lines that are in the database, to delete. */
  savedLineIds: readonly string[]
  /** Where the bundle line sits under the fixture. */
  sequenceOrder: number
}

export type ReplaceWithBundleResult =
  /** The bundle line is in and every part line is gone. */
  | { ok: true; lineId: string }
  /** Nothing is as the press wanted. `goneLineIds` names any part line that did go, so the screen can drop it. */
  | { ok: false; reason: string; goneLineIds: string[] }

/**
 * Replace a fixture's part lines with one bundle line at a price: the write the Add Assembly window's save makes
 * with **Use for takeoff**, and the list's **Use** press.
 *
 * The bundle line goes in first. If it is refused nothing has changed. If the part lines then cannot be deleted
 * the bundle line is taken out again, so a fixture is never left with both, and never with neither.
 */
export async function replaceLinesWithBundle(db: Db, input: ReplaceWithBundleInput): Promise<ReplaceWithBundleResult> {
  const { data: made, error: insertError } = await db
    .from(LINES)
    .insert({
      bid_id: input.bidId,
      bid_version_id: input.bidVersionId,
      count_row_id: input.countRowId,
      part_id: null,
      quantity: 1,
      unit_price: Math.max(0, Number(input.unitPrice) || 0),
      sequence_order: input.sequenceOrder,
      source_material_part_price_id: null,
      source_template_id: input.templateId,
      order_increment: null,
      order_increment_unit: null,
    })
    .select('id')
    .single()
  if (insertError || !made) return { ok: false, reason: formatErrorMessage(insertError, 'The bundle line was not saved'), goneLineIds: [] }
  const lineId = (made as { id: string }).id

  const ids = [...new Set(input.savedLineIds)].filter(Boolean)
  if (ids.length === 0) return { ok: true, lineId }
  const { data: gone, error: deleteError } = await db.from(LINES).delete().in('id', ids).select('id')
  const goneLineIds = ((gone ?? []) as { id: string }[]).map((r) => r.id)
  if (!deleteError && goneLineIds.length >= ids.length) return { ok: true, lineId }

  // The part lines stayed, so the bundle line comes out again.
  if (!deleteError) reportRefusedWrite(LINES, 'delete')
  await db.from(LINES).delete().eq('id', lineId)
  return { ok: false, reason: deleteError ? `The part lines could not be replaced: ${formatErrorMessage(deleteError, 'the delete failed')}` : refusedUpdateMessage('takeoff line'), goneLineIds }
}
