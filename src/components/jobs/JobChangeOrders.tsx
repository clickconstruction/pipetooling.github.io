import { useState } from 'react'
import { Money } from '../Money'
import { EmptyState } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ContractChangeOrdersCard } from '../changeOrders/ContractChangeOrdersCard'
import { changeOrderPressStyle } from '../changeOrders/changeOrderLooks'
import { useChangeOrderRemind } from '../changeOrders/useChangeOrderRemind'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import type { JobChangeOrdersRead } from '../../hooks/useJobChangeOrders'
import { useJobChangeTold } from '../../hooks/useJobChangeTold'
import { readsEveryChangeReceipt } from '../../lib/jobChanges/changeReceiptLines'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { jobHasMoneyLine, jobMoneyLines, newChangeOrderHref, type JobChangeOrderMoney } from '../../lib/changeOrders/jobChangeOrders'
import { billItLineIds } from '../../lib/changeOrders/changeOrderBilling'
import type { ChangeOrderPress, ContractChangeOrderLine } from '../../lib/changeOrders/contractChangeOrders'

/**
 * The job's money line (punch list #491, PR 4), above Specific Work: the contract, the change orders on the
 * job and what the job is now, one fact a line. *Now* is the job's own total. A signed change order that is
 * not on the job yet stands under it in amber, and one out for signature in grey. One on the job with a line
 * on no sent bill stands there in amber too (punch list #511): it is inside *Now* and still to bill.
 * Draws nothing on a job with no change order that is signed, on the job or sent.
 */
export function JobChangeOrdersMoneyLine({ money, billingUnavailable }: { money: JobChangeOrderMoney | null; billingUnavailable?: boolean }) {
  if (!money || !jobHasMoneyLine(money)) return null
  return (
    <div
      data-testid="job-co-money"
      aria-label="The job's price and its change orders"
      style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '2px 14px', padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', fontSize: '0.84rem', marginBottom: '0.75rem' }}
    >
      {jobMoneyLines(money).map((l) => {
        const rule = l.total ? { borderTop: '1px solid var(--border-strong)', paddingTop: 3, marginTop: 2 } : null
        const words = l.tone === 'ours' ? 'var(--text-amber-800)' : l.tone === 'quiet' ? 'var(--text-muted)' : undefined
        return [
          <span key={`${l.key}-label`} data-line={l.key} style={{ ...rule, color: words, fontWeight: l.tone === 'ours' ? 600 : undefined }}>
            {l.label}
          </span>,
          <span key={`${l.key}-value`} style={{ ...rule, textAlign: 'right', fontWeight: l.tone === 'quiet' ? 500 : 700, color: words ?? 'var(--text-strong)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            <Money amount={l.cents === null ? null : l.cents / 100} sign={l.signed ? 'both' : 'loss'} />
          </span>,
        ]
      })}
      {billingUnavailable ? (
        <span style={{ gridColumn: '1 / -1', color: 'var(--text-amber-800)' }}>Billing unavailable. Retry below in Change orders.</span>
      ) : null}
    </div>
  )
}

/**
 * What a row's bill press asks of the Bill tab it sits on (punch list #511). The person is already in the job's
 * window, so nothing opens: **Bill it** ticks the change order's lines that are on no bill, and the bill's door
 * goes to the bill in the list below.
 */
export type JobChangeOrderBillAct = { kind: 'bill_it'; lineIds: string[] } | { kind: 'open_bill'; billIds: string[] }

export type JobChangeOrdersCardProps = {
  read: JobChangeOrdersRead
  /** The bid the job came from, or null. */
  bidId: string | null
  /** Leave the job window for a page of the app: the window saves and closes first. */
  onLeave: (href: string) => void
  /** **Bill it** and the door to a bill: the Bill tab owns its ticks and its bills, so it does the act. */
  onBill: (act: JobChangeOrderBillAct) => void
  /** The job, and the reader's role: the office and the estimators read who was told of a signed change order and who has seen it. Either left out, no row says it. */
  jobId?: string | null
  role?: string | null
}

/**
 * The Change orders card on a job (punch list #491, PR 4), under Specific Work: the same rows Bids draws, each
 * with its path and its one next press. The sum is the money line above, so the card draws none. A job with no
 * change order keeps one folded line that says how to write the first. A row on the job says where its money
 * stands (punch list #511): *not billed yet* under Needs you with **Bill it**, or *Billed* with the door to its bill.
 * A change order the customer signed says who on the job was told and who has seen it (punch list #494), with the
 * call beside each name that has not.
 */
export function JobChangeOrdersCard({ read, bidId, onLeave, onBill, jobId = null, role = null }: JobChangeOrdersCardProps) {
  const narrow = useNarrowViewport640()
  const { busyKey, remind } = useChangeOrderRemind()
  const [emptyOpen, setEmptyOpen] = useState(false)
  const list = read.result?.list ?? null
  // The receipts are read once the job has a change order, and again whenever the change orders are.
  const told = useJobChangeTold(jobId, readsEveryChangeReceipt(role) && (list?.savedCount ?? 0) > 0, read.result)
  const newHref = newChangeOrderHref(bidId)

  const press = (line: ContractChangeOrderLine, p: ChangeOrderPress) => {
    if (!line.row) return
    switch (p.kind) {
      case 'finish_and_send':
        onLeave(`/estimates/${line.row.estimate_number}`)
        return
      case 'put_on_job':
        // The change order's page opens its Create job window on this mark.
        onLeave(`/estimates/${line.row.estimate_number}?createJob=1`)
        return
      case 'remind':
        void remind(line).then(read.reload)
        return
      case 'bill_it':
        onBill({ kind: 'bill_it', lineIds: billItLineIds(line.billing) })
        return
      case 'open_bill':
        onBill({ kind: 'open_bill', billIds: line.billing && (line.billing.kind === 'draft' || line.billing.kind === 'billed') ? line.billing.bills.map((b) => b.id) : [] })
        return
      default:
        return
    }
  }

  if (read.failure && !list) {
    return (
      <div data-testid="job-co-failed" style={{ marginTop: '0.75rem' }}>
        <OfflineRetryPanel failure={read.failure} onRetry={read.reload} surface="job-change-orders" idempotent busy={read.reading} />
      </div>
    )
  }
  if (!list) {
    return read.reading ? (
      <div role="status" data-testid="job-co-reading" style={{ marginTop: '0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
        Reading the change orders on this job…
      </div>
    ) : null
  }

  if (list.savedCount === 0) {
    const words = bidId
      ? emptyWords({ kind: 'data', noun: 'change orders', page: { label: 'Bids → Change Order', tail: "writes one on this job's bid." } })
      : emptyWords({ kind: 'data', noun: 'change orders', page: { label: 'Estimates', tail: 'has New change order. Apply it to this job once the customer signs.' } })
    return (
      <section data-testid="job-co-empty" aria-label="Change orders on this job" style={{ marginTop: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', overflow: 'hidden' }}>
        <button
          type="button"
          aria-expanded={emptyOpen}
          onClick={() => setEmptyOpen((o) => !o)}
          style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: narrow ? 44 : undefined, padding: '7px 12px', background: 'none', border: 'none', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-strong)', textAlign: 'left', cursor: 'pointer' }}
        >
          <span aria-hidden="true">{emptyOpen ? '▾' : '▸'}</span>
          Change orders on this job <span style={{ fontWeight: 600, fontSize: '0.75rem', color: 'var(--text-muted)' }}>0</span>
        </button>
        {emptyOpen ? (
          <div style={{ borderTop: '1px solid var(--border)' }}>
            <EmptyState compact {...emptyWordsWithPress(words, { onPress: () => onLeave(newHref) })} />
          </div>
        ) : null}
      </section>
    )
  }

  return (
    <div data-testid="job-co-card" style={{ marginTop: '0.75rem' }}>
      {read.failure ? <OfflineRetryPanel failure={read.failure} onRetry={read.reload} surface="job-change-orders" idempotent busy={read.reading} /> : null}
      <ContractChangeOrdersCard
        title="Change orders on this job"
        list={list}
        onRetryBilling={read.billingUnavailable ? read.reload : undefined}
        sum={false}
        onPress={press}
        onOpen={(line) => {
          if (line.row) onLeave(`/estimates/${line.row.estimate_number}`)
        }}
        busyKey={busyKey}
        // A signed change order's receipts are kept under the estimate's own id.
        toldFor={(line) => told.toldFor('change_order_signed', line.row?.id)}
        head={
          <button type="button" onClick={() => onLeave(newHref)} style={changeOrderPressStyle('quiet', narrow)}>
            + New change order
          </button>
        }
      />
    </div>
  )
}
