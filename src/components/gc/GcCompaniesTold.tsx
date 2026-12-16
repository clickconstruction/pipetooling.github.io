import { companiesToldOrNot, type CompanyChangeKind, type CompanyChangeReceipt } from '../../lib/gc/changesToTell'
import type { GcProject, GcState } from '../../lib/gc/types'

/**
 * A change reaches the job's people, the trade's side (punch list #494, PR 5c): the office's line on one change, under a
 * change order's row and an answered RFI's. Before **Tell the trades** told a company it should reach, *Not told yet.*
 * (v2.9644). After it, *Told 2 companies on Dec 9. 1 has seen it.*, then the companies that have not pressed **We saw
 * it** in their portal, then any company still to tell. Nothing on a change that reaches no trade company.
 */
export function GcCompaniesTold({ state, project, kind, changeId, receipts }: { state: GcState; project: GcProject; kind: CompanyChangeKind; changeId: string; receipts: readonly CompanyChangeReceipt[] }) {
  const line = companiesToldOrNot(state, project, { kind, changeId }, receipts)
  if (!line) return null
  return (
    <div data-companies-told={changeId} style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
      {line.words}
      {line.waiting ? ` ${line.waiting}` : ''}
      {line.notTold ? ` ${line.notTold}` : ''}
    </div>
  )
}
