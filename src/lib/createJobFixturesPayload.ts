/**
 * A job's Specific Work rows from an estimate's lines: the pure half of `createJobFromEstimateSubmit.ts`, which
 * exports both names again. It has a file of its own because that file imports the generated database types and a
 * client, and the change orders list's kernel reaches this through `changeOrderOnJob.ts`: on the edge the list would
 * carry the whole types file with it (`edgeUploadGraph.test.ts`, punch list #491 PR 9).
 */
import type { EstimateLineItemNormalized } from './estimateLineItemNormalize'

export type CreateJobFixtureRpcRow = {
  name: string
  count: number
  line_unit_price: number | null
  line_description: string | null
  sequence_order: number
}

/** Maps normalized estimate lines to RPC `p_fixtures` rows (Specific Work). */
export function fixturesPayloadForCreateJobFromEstimate(
  lines: EstimateLineItemNormalized[],
): CreateJobFixtureRpcRow[] {
  const out: CreateJobFixtureRpcRow[] = []
  lines.forEach((row, idx) => {
    const li = (row.line_item ?? '').trim()
    const desc = (row.description ?? '').trim()
    const name = li || desc || (row.amount_cents > 0 ? 'Item' : '')
    if (!name) return

    const line_description = li !== '' ? (desc || null) : null
    const unitDollars = row.unit_price_cents / 100
    const line_unit_price =
      Number.isFinite(unitDollars) ? Math.round(unitDollars * 100) / 100 : null

    out.push({
      name,
      count: row.quantity,
      line_unit_price,
      line_description,
      sequence_order: idx,
    })
  })
  return out
}
