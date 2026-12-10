/**
 * A Specific Work line wears the number of the change order it came from (punch list #511, from card #491's
 * second pass: *A Specific Work line that came from one wears its number*).
 *
 * A line remembers its change order in `jobs_ledger_fixtures.source_estimate_id`, set when the change order goes
 * on the job (`apply_estimate_to_job`, v2.9555). The number is the change order's number on its contract, the one
 * the job's list reads (`jobChangeOrders`), so a line reads *CO 2* here as its row does on the card under it.
 *
 * No claim where nothing is known: a line that remembers nothing wears nothing, and so does a line whose change
 * order the list did not read. A change order put on its job before v2.9555 left no line that remembers it.
 */
import type { ContractChangeOrderLine } from './contractChangeOrders'

export type LineChangeOrderTag = {
  /** The change order's row. */
  estimateId: string
  /** Its number on the contract. */
  number: number
  /** What the line wears: "CO 2". */
  label: string
  /** The sentence behind the label, for a hover and a screen reader. */
  title: string
  /** The change order's page. */
  href: string
}

type TagLine = Pick<ContractChangeOrderLine, 'number' | 'what'> & { row: { id: string; estimate_number: number } | null }

/** The tag each line wears, by the line's id. Lines that came from no change order on the list are left out. */
export function lineChangeOrderTags(
  fixtures: ReadonlyArray<{ id: string; source_estimate_id?: string | null }>,
  lines: ReadonlyArray<TagLine> | null | undefined,
): Map<string, LineChangeOrderTag> {
  const out = new Map<string, LineChangeOrderTag>()
  if (!lines || lines.length === 0) return out
  const byEstimate = new Map<string, TagLine>()
  for (const line of lines) if (line.row && !byEstimate.has(line.row.id)) byEstimate.set(line.row.id, line)
  for (const fixture of fixtures) {
    const estimateId = fixture.source_estimate_id
    if (!estimateId) continue
    const line = byEstimate.get(estimateId)
    if (!line || !line.row) continue
    const what = line.what.trim()
    out.set(fixture.id, {
      estimateId,
      number: line.number,
      label: `CO ${line.number}`,
      title: what ? `This line came from change order ${line.number}: ${what}` : `This line came from change order ${line.number}`,
      href: `/estimates/${line.row.estimate_number}`,
    })
  }
  return out
}
