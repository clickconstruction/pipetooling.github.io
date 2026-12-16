import { useCallback, useMemo, useState } from 'react'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useToastContext } from '../../contexts/ToastContext'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { useChangeOrderContract } from '../../hooks/useChangeOrderContract'
import { useOpenJobOnBill } from '../../hooks/useOpenJobOnBill'
import { BILLING_UNKNOWN, billItLineIds, billingDetailWords, openBillLabel } from '../../lib/changeOrders/changeOrderBilling'
import { bidDoorWords, contractDoors, contractNoPrice, jobDoorWords, lineOnContract, siblingChips } from '../../lib/changeOrders/changeOrderContractStrip'
import { canPutOnBid, putOnBidConfirmWords, putOnBidHeldWords, putOnJobConfirmWords, putOnJobDoneWords, putOnJobPayload, putOnJobPlan } from '../../lib/changeOrders/changeOrderOnJob'
import { putChangeOrderOnBid, putChangeOrderOnJob, searchBidsToPutOn, type BidPick } from '../../lib/changeOrders/changeOrderOnJobIo'
import { withToldWords } from '../../lib/jobChanges/tellJob'
import { changeOrderGoogleDocCopyUrl, savedChangeOrderDoc } from '../../lib/changeOrders/changeOrderGoogleDoc'
import { contractChangeOrders } from '../../lib/changeOrders/contractChangeOrders'
import { copyRichHtmlToClipboard } from '../../lib/copyRichHtmlToClipboard'
import { changeOrderDocDisplayTitle } from '../../lib/estimateChangeOrder'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { formatErrorMessage } from '../../utils/errorHandling'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { ChangeOrderContractStrip } from '../changeOrders/ChangeOrderContractStrip'
import { PutOnBidSearch } from '../changeOrders/PutOnBidSearch'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { changeOrderPressStyle } from '../changeOrders/changeOrderLooks'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'

export type EstimateChangeOrderContractProps = {
  /** The change order's own row, as the page holds it. */
  row: { id: string; bid_id: string | null; job_ledger_id: string | null; status: string | null; total_cents: number | null }
  /** The words and the lines to copy: the form's on a draft, the saved row's once it is sent. */
  doc: { change_order_fields: unknown; line_items_snapshot: unknown }
  title: string
  customerName: string
  customerAddress: string
  /** The address the estimate is written for, used when the change order names no bid. */
  forAddress: string
  /** The link kept in the attached-document field, or '' when none is. */
  finalCopyUrl: string
  /** A draft: the press that takes the person to the box the final copy's link goes in. */
  onAddFinalCopy?: () => void
  /** The change order went on a job or on a bid: the page reads its row again. */
  onChanged: () => void
  /** Open the page's Create job window, for a signed change order whose bid has no one job to pick. */
  onOpenCreateJob: () => void
}

const COMPANY = 'Click Plumbing and Electrical'

/**
 * The *This contract* strip on a change order's page in Estimates (punch list #491, PR 2). It reads the
 * contract the change order sits on and hands the strip its doors, its sum, its chips and the Google Doc copy.
 */
export function EstimateChangeOrderContract({ row, doc, title, customerName, customerAddress, forAddress, finalCopyUrl, onAddFinalCopy, onChanged, onOpenCreateJob }: EstimateChangeOrderContractProps) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const narrow = useNarrowViewport640()
  const [busy, setBusy] = useState(false)
  const prefixes = useLedgerPrefixMap()
  // The change order's own standing is the reason to read the contract again.
  const stamp = `${row.status ?? ''}|${row.total_cents ?? ''}|${row.job_ledger_id ?? ''}`
  const contract = useChangeOrderContract({ off: false, estimateId: row.id, bidId: row.bid_id, jobLedgerId: row.job_ledger_id, stamp })
  const read = contract.read
  const list = useMemo(() => (read?.bid ? contractChangeOrders({ bid: read.bid, rows: read.rows, billing: read.billing }) : null), [read])
  // A person who may not read the bid still sees the other change orders, without the contract's sum.
  const chipList = useMemo(() => list ?? (read && read.rows.length > 0 ? contractChangeOrders({ bid: {}, rows: read.rows, billing: read.billing }) : null), [list, read])
  const doors = useMemo(() => (read ? contractDoors({ bid: read.bid, jobs: read.jobs, site: read.site, prefixes }) : []), [read, prefixes])
  const chips = useMemo(() => (chipList ? siblingChips(chipList, row.id) : []), [chipList, row.id])

  const number = chipList ? (lineOnContract(chipList, row.id)?.number ?? null) : null

  const copyDoc = () => {
    const projectLabel = (read?.bid?.project_name ?? '').trim() || changeOrderDocDisplayTitle(title) || '—'
    const projectAddress = (read?.bid?.address ?? '').trim() || forAddress.trim()
    // The form's three sections ride along: the day, the contract summary over the bid's other change orders, the terms.
    const contractOf = read?.bid ? { bid: read.bid, others: read.rows.filter((r) => r.id !== row.id) } : null
    const built = savedChangeOrderDoc({ row: doc, number, customerName: customerName || '—', customerAddress, projectLabel, projectAddress, companyName: COMPANY, dateIssued: todayYmdInAppTz(), contract: contractOf })
    const url = changeOrderGoogleDocCopyUrl({ serviceTypeName: read?.bid?.service_type_name, projectName: projectLabel })
    copyRichHtmlToClipboard(built.html, built.text)
      .then(() => {
        showToast(number ? `Change order ${number} is copied. Paste it into the Google Doc that opens.` : 'The change order is copied. Paste it into the Google Doc that opens.', 'success')
        openInExternalBrowser(url)
      })
      .catch((e: unknown) => {
        showToast(formatErrorMessage(e, 'The change order was not copied'), 'error')
      })
  }

  const signedOffJob = row.status === 'customer_accepted' && !row.job_ledger_id
  const plan = read ? putOnJobPlan(read.bidJobs) : null
  const oneJob = plan?.kind === 'one' ? plan.job : null
  const oneJobWords = oneJob ? jobDoorWords(oneJob, prefixes) : null

  const putOnJob = async () => {
    if (!oneJob || !oneJobWords || busy) return
    const payload = putOnJobPayload({ line_items_snapshot: doc.line_items_snapshot, total_cents: row.total_cents })
    const words = putOnJobConfirmWords({ number, jobWords: oneJobWords, lineCount: payload.fixtures.length, netCents: payload.netCents })
    if (!(await confirmDialog(words))) return
    setBusy(true)
    try {
      const told = await putChangeOrderOnJob({ estimate: { id: row.id, line_items_snapshot: doc.line_items_snapshot, total_cents: row.total_cents }, jobId: oneJob.id })
      showToast(withToldWords(putOnJobDoneWords(number, oneJobWords), told), 'success')
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The change order did not go on the job'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const bidWordsOf = useCallback((bid: BidPick) => bidDoorWords(bid, prefixes), [prefixes])
  // A number typed as the rows print it (`BP651`) finds its bid: the search reads the trade's prefix (finding 1072).
  const searchBids = useCallback((query: string) => searchBidsToPutOn(query, prefixes), [prefixes])
  const putOnBid = async (bid: BidPick) => {
    if (busy) return
    const words = putOnBidConfirmWords({ bidWords: bidWordsOf(bid), onJob: Boolean(row.job_ledger_id) })
    if (!(await confirmDialog(words))) return
    setBusy(true)
    try {
      await putChangeOrderOnBid({ estimateId: row.id, bidId: bid.id })
      showToast(`This change order is on ${bidWordsOf(bid)}.`, 'success')
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The change order did not go on the bid'), 'error')
    } finally {
      setBusy(false)
    }
  }

  // Once it is on a job: where its money stands, from the lines it put there (PR 8).
  const openJobOnBill = useOpenJobOnBill()
  const onJob = row.status === 'customer_accepted' && Boolean(row.job_ledger_id)
  const billing = onJob && read?.billing ? (read.billing[row.id] ?? BILLING_UNKNOWN) : null
  const ownJob = onJob && read ? (read.jobs.find((j) => j.id === row.job_ledger_id) ?? null) : null
  const ownJobWords = ownJob ? jobDoorWords(ownJob, prefixes) : 'the job'
  const openBill = () => {
    if (row.job_ledger_id) openJobOnBill(row.job_ledger_id, billItLineIds(billing), contract.retry)
  }
  const owesBill = billing !== null && (billing.kind === 'open' || billing.kind === 'part' || billing.kind === 'draft')
  const billNeedsYou = onJob && read?.billing === null
    ? {
        words: <strong role="alert">Billing unavailable</strong>,
        press: <button type="button" onClick={contract.retry} style={changeOrderPressStyle('quiet', narrow)}>Retry billing</button>,
      }
    : owesBill
    ? {
        words: (
          <>
            <strong>On {ownJobWords}</strong>
            {billing.kind === 'open' ? (
              ' and not billed yet.'
            ) : (
              <>
                , <ValueSentence text={billingDetailWords(billing)} />.
              </>
            )}
          </>
        ),
        press: (
          <button type="button" onClick={openBill} style={changeOrderPressStyle('go', narrow)}>
            {billing.kind === 'draft' ? openBillLabel(billing) : 'Bill it'}
          </button>
        ),
      }
    : null
  const standing =
    billing?.kind === 'billed'
      ? {
          words: (
            <>
              <strong>Billed</strong> <ValueSentence text={billingDetailWords(billing)} />.
            </>
          ),
          press: (
            <button type="button" onClick={openBill} style={changeOrderPressStyle('quiet', narrow)}>
              {openBillLabel(billing)}
            </button>
          ),
        }
      : null

  const needsYou = contract.loading
    ? null
    : !signedOffJob
      ? billNeedsYou
      : oneJobWords
      ? {
          words: (
            <>
              <strong>Signed</strong> and not on {oneJobWords} yet.
            </>
          ),
          press: (
            <button type="button" disabled={busy} onClick={() => void putOnJob()} style={changeOrderPressStyle('go', narrow, busy)}>
              {busy ? 'Working…' : `Put on job ${oneJobWords}`}
            </button>
          ),
        }
      : {
          words: (
            <>
              <strong>Signed</strong> and not on a job yet.
            </>
          ),
          press: (
            <button type="button" onClick={onOpenCreateJob} style={changeOrderPressStyle('go', narrow)}>
              Put on job
            </button>
          ),
        }

  const heldOffBid = putOnBidHeldWords(row.status)
  const noBidPress = row.bid_id ? null : canPutOnBid(row.status) ? (
    <PutOnBidSearch search={searchBids} bidWords={bidWordsOf} onPick={(bid) => void putOnBid(bid)} busy={busy} />
  ) : heldOffBid ? (
    <span style={{ color: 'var(--text-muted)' }}>{heldOffBid}</span>
  ) : null

  return (
    <ChangeOrderContractStrip
      loading={contract.loading}
      failure={contract.failure}
      onRetry={contract.retry}
      doors={doors}
      hasBid={Boolean(row.bid_id)}
      list={list}
      chips={chips}
      showMoney={Boolean(read?.bid)}
      noPrice={contractNoPrice(read?.bid ?? null, list?.sum ?? null)}
      finalCopyUrl={finalCopyUrl.trim() || null}
      onAddFinalCopy={onAddFinalCopy}
      onCopyDoc={copyDoc}
      needsYou={needsYou}
      standing={contract.loading ? null : standing}
      noBidPress={noBidPress}
    />
  )
}
