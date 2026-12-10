import { companiesToldLine, type CompanyChangeKind, type CompanyChangeReceipt } from '../../lib/gc/changesToTell'
import type { GcState } from '../../lib/gc/types'

/**
 * A change reaches the job's people, the trade's side (punch list #494, PR 5c): the office's line on one change, under a
 * change order's row and an answered RFI's. *Told 2 companies on Dec 9. 1 has seen it.*, then the companies that have
 * not pressed **We saw it** in their portal. Nothing until **Tell the trades** told a company of it.
 */
export function GcCompaniesTold({ state, kind, changeId, receipts }: { state: GcState; kind: CompanyChangeKind; changeId: string; receipts: readonly CompanyChangeReceipt[] }) {
  const line = companiesToldLine(state, { kind, changeId }, receipts)
  if (!line) return null
  return (
    <div data-companies-told={changeId} style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
      {line.words}
      {line.waiting ? ` ${line.waiting}` : ''}
    </div>
  )
}
