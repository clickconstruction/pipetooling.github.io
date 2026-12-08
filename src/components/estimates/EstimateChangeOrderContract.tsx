import { useMemo } from 'react'
import { useToastContext } from '../../contexts/ToastContext'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { useChangeOrderContract } from '../../hooks/useChangeOrderContract'
import { contractDoors, lineOnContract, siblingChips } from '../../lib/changeOrders/changeOrderContractStrip'
import { changeOrderGoogleDocCopyUrl, savedChangeOrderDoc } from '../../lib/changeOrders/changeOrderGoogleDoc'
import { contractChangeOrders } from '../../lib/changeOrders/contractChangeOrders'
import { copyRichHtmlToClipboard } from '../../lib/copyRichHtmlToClipboard'
import { changeOrderDocDisplayTitle } from '../../lib/estimateChangeOrder'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ChangeOrderContractStrip } from '../changeOrders/ChangeOrderContractStrip'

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
}

const COMPANY = 'Click Plumbing and Electrical'

/**
 * The *This contract* strip on a change order's page in Estimates (punch list #491, PR 2). It reads the
 * contract the change order sits on and hands the strip its doors, its sum, its chips and the Google Doc copy.
 */
export function EstimateChangeOrderContract({ row, doc, title, customerName, customerAddress, forAddress, finalCopyUrl, onAddFinalCopy }: EstimateChangeOrderContractProps) {
  const { showToast } = useToastContext()
  const prefixes = useLedgerPrefixMap()
  // The change order's own standing is the reason to read the contract again.
  const stamp = `${row.status ?? ''}|${row.total_cents ?? ''}|${row.job_ledger_id ?? ''}`
  const contract = useChangeOrderContract({ off: false, estimateId: row.id, bidId: row.bid_id, jobLedgerId: row.job_ledger_id, stamp })
  const read = contract.read
  const list = useMemo(() => (read?.bid ? contractChangeOrders({ bid: read.bid, rows: read.rows }) : null), [read])
  // A person who may not read the bid still sees the other change orders, without the contract's sum.
  const chipList = useMemo(() => list ?? (read && read.rows.length > 0 ? contractChangeOrders({ bid: {}, rows: read.rows }) : null), [list, read])
  const doors = useMemo(() => (read ? contractDoors({ bid: read.bid, jobs: read.jobs, site: read.site, prefixes }) : []), [read, prefixes])
  const chips = useMemo(() => (chipList ? siblingChips(chipList, row.id) : []), [chipList, row.id])

  const copyDoc = () => {
    const number = chipList ? (lineOnContract(chipList, row.id)?.number ?? null) : null
    const projectLabel = (read?.bid?.project_name ?? '').trim() || changeOrderDocDisplayTitle(title) || '—'
    const projectAddress = (read?.bid?.address ?? '').trim() || forAddress.trim()
    const built = savedChangeOrderDoc({ row: doc, number, customerName: customerName || '—', customerAddress, projectLabel, projectAddress, companyName: COMPANY })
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
      finalCopyUrl={finalCopyUrl.trim() || null}
      onAddFinalCopy={onAddFinalCopy}
      onCopyDoc={copyDoc}
    />
  )
}
