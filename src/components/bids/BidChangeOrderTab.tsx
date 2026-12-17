import { bidNumberMatchesQuery } from '../../lib/ledgerDisplayPrefixes'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useToastContext } from '../../contexts/ToastContext'
import { formatErrorMessage } from '../../utils/errorHandling'
import { resolveEstimateMasterUserId } from '../../lib/estimateMasterUser'
import type { User } from '@supabase/supabase-js'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { bidDisplayName, formatDateYYMMDD } from '../../lib/bids/bidFormatting'
import { buildChangeOrderHtml, buildChangeOrderText, type ChangeOrderFormData } from '../../lib/bidDocuments/changeOrder'
import { bridgedChangeOrderRow, buildBridgedChangeOrderDraft, describeCostImpactReadout, describeCostLinesReadout, formNetChangeCents, formatSignedDollars, parseCostImpact, sanitizeSignedMoneyTyping, signedMoneyToCents } from '../../lib/bidDocuments/changeOrderBridge'
import { costLinesNetCents, formatCostLineQuantity, pricedCostLines, toBePricedCostLines, toBePricedItemWords } from '../../lib/bidDocuments/changeOrderLines'
import { summarizeChangeOrderContract } from '../../lib/bidDocuments/changeOrderContract'
import { loadBidChangeOrders } from '../../lib/bidDocuments/changeOrderContractIo'
import { contractChangeOrders, type ChangeOrderPress, type ContractChangeOrderLine, type ContractChangeOrderRow } from '../../lib/changeOrders/contractChangeOrders'
import { changeOrderGoogleDocCopyUrl, savedChangeOrderDoc } from '../../lib/changeOrders/changeOrderGoogleDoc'
import { formFromSavedChangeOrder } from '../../lib/changeOrders/changeOrderWriteAgain'
import { jobDoorWords, type ContractStripJob } from '../../lib/changeOrders/changeOrderContractStrip'
import { putOnJobConfirmWords, putOnJobDoneWords, putOnJobPayload, putOnJobPlan } from '../../lib/changeOrders/changeOrderOnJob'
import { loadBidJobs, putChangeOrderOnJob } from '../../lib/changeOrders/changeOrderOnJobIo'
import { withToldWords } from '../../lib/jobChanges/tellJob'
import { billItLineIds, type ChangeOrderBilling } from '../../lib/changeOrders/changeOrderBilling'
import { changeOrderIdsOnJob, loadChangeOrderBilling } from '../../lib/changeOrders/changeOrderBillingIo'
import { useOpenJobOnBill } from '../../hooks/useOpenJobOnBill'
import { postSendEstimate } from '../../lib/estimates/sendEstimateIo'
import { ContractChangeOrdersCard } from '../changeOrders/ContractChangeOrdersCard'
import { changeOrderPressStyle } from '../changeOrders/changeOrderLooks'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { formatLongDate, sanitizeScheduleDaysTyping, scheduleDaysTyped, scheduleDaysWords, scheduleSectionText } from '../../lib/bidDocuments/changeOrderSchedule'
import { blankChangeOrderForm, clearChangeOrderFormDraft, isUntouchedChangeOrderForm, readChangeOrderFormDraft, writeChangeOrderFormDraft } from '../../lib/bidDocuments/changeOrderFormDraft'
import { BidChangeOrderCostLines } from './BidChangeOrderCostLines'
import { BidChangeOrderContractSummary } from './BidChangeOrderContractSummary'
import { recordNavClick } from '../../lib/navClickTelemetry'
import { addressLines } from '../../lib/bidDocuments/htmlDoc'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { copyRichHtmlToClipboard } from '../../lib/copyRichHtmlToClipboard'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useBidPreview } from '../../contexts/BidPreviewModalContext'
import { bidDetailCloseXStyle, bidDetailCloseFloatMobileStyle } from '../../lib/bids/bidStyles'
import { BidWorkflowTabTitleWithPreview } from './BidWorkflowTabTitleWithPreview'
import { BidPickerStandardList } from './BidPickerStandardList'
import { bidPickerEmptyWords } from '../../lib/bids/bidPickerEmptyWords'
import { BidPickerSearchRow } from './BidPickerSearchRow'
import { formatCompactNoteDateTime, localCalendarDayKey, todayYmdInAppTz } from '../../utils/dateUtils'
import { MoneyText } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

type BidChangeOrderTabProps = {
  bids: BidWithBuilder[]
  onlyMyBids: boolean
  setOnlyMyBids: (next: boolean) => void
  isMyBid: (bid: BidWithBuilder) => boolean
  authUser: User | null
  selectedBid: BidWithBuilder | null
  onSelectBid: (bid: BidWithBuilder) => void
  /** Closes the bid from its own ×. Left out where the screen around it has the one way back (AI mode). */
  onClose?: () => void
  onEditBid: (bid: BidWithBuilder) => void
}

export function BidChangeOrderTab({ bids, onlyMyBids, setOnlyMyBids, isMyBid, authUser, selectedBid, onSelectBid, onClose, onEditBid }: BidChangeOrderTabProps) {
  const tabLedgerPrefixMap = useLedgerPrefixMap()
  const narrowViewport640 = useNarrowViewport640()
  const bidPreview = useBidPreview()
  const [changeOrderSearchQuery, setChangeOrderSearchQuery] = useState('')
  /** Bids → Estimates bridge (CO train v2.1835): create a signable CO draft from this form. */
  const [sendingForSignature, setSendingForSignature] = useState(false)
  const navigate = useNavigate()
  const openJobOnBill = useOpenJobOnBill()
  const { role } = useAuth()
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  /** Whether the form is open on a bid that already has change orders. Unset, it is open only on a bid with none. */
  const [formOpenByBid, setFormOpenByBid] = useState<Record<string, boolean>>({})
  /** The row of the list whose press is running. */
  const [rowBusyKey, setRowBusyKey] = useState<string | null>(null)

  /**
   * Confirm sheet for the bridge (decision 17, 2026-09-05; J16-2): "Send for
   * signature →" opens this instead of inserting. It shows the parsed fields
   * and asks for the net change to the contract as a number — prefilled when
   * the free text parses — so the draft is created with a real total and line.
   * Cancel writes nothing.
   */
  const [bridgeSheet, setBridgeSheet] = useState<{ bid: BidWithBuilder; form: ChangeOrderFormData; netChange: string } | null>(null)

  const openBridgeSheet = (bid: BidWithBuilder, form: ChangeOrderFormData) => {
    if (!authUser?.id || sendingForSignature) return
    // Priced lines are the cost: their sum is the net, and the sheet shows it instead of asking.
    const parsed = pricedCostLines(form.costLines ?? []).length > 0 ? costLinesNetCents(form.costLines ?? []) : parseCostImpact(form.impactOnCost)
    setBridgeSheet({ bid, form, netChange: parsed === null ? '' : (parsed / 100).toFixed(2) })
  }

  const sendForSignature = async (bid: BidWithBuilder, form: ChangeOrderFormData, netChangeCents: number) => {
    if (!authUser?.id || sendingForSignature) return
    setSendingForSignature(true)
    try {
      const masterUserId =
        bid.customers?.master_user_id ?? (await resolveEstimateMasterUserId(authUser.id, role))
      if (!masterUserId) {
        showToast('Could not determine the account owner for this change order.', 'error')
        return
      }
      const prior = priorChangeOrders?.bidId === bid.id ? priorChangeOrders : null
      const draft = buildBridgedChangeOrderDraft({
        form,
        netChangeCents,
        // An unread list of earlier change orders gives no summary: a wrong revised price is worse than none.
        contract: prior && prior.failure === null ? summarizeChangeOrderContract({ bid, prior: prior.rows, thisCents: netChangeCents }) : null,
        projectName: bid.project_name,
      })
      const { data, error } = await supabase
        .from('estimates')
        // The row is the bridge kernel's, which the dev seat's apply_change_order inserts too (v2.9502).
        .insert(bridgedChangeOrderRow({ bid: { id: bid.id, address: bid.address, customer_id: bid.customers?.id ?? null }, masterUserId, createdBy: authUser.id, draft }))
        .select('estimate_number')
        .single()
      if (error) throw error
      const num = (data as { estimate_number: number } | null)?.estimate_number
      setBridgeSheet(null)
      // The typed form now lives in the draft: drop the copy kept on this device, so coming back
      // to the tab starts a fresh change order and not a second copy of this one.
      clearChangeOrderFormDraft(authUser.id, bid.id)
      setChangeOrderFormByBid((prev) => {
        const next = { ...prev }
        delete next[bid.id]
        return next
      })
      setFormSavedAt((prev) => ({ ...prev, [bid.id]: '' }))
      recordNavClick(authUser.id, role, 'change_order_bridged', num != null ? `/estimates/${num}` : '/estimates')
      showToast(
        netChangeCents === 0
          ? 'Change order draft created at $0. It is in the list on this bid. Press Finish and send to add cost lines and send it.'
          : `Change order draft created, net change ${formatSignedDollars(netChangeCents)}. It is in the list on this bid. Press Finish and send to review the line and send it.`,
        'success',
      )
      // The draft shows as a row of the list on this bid (punch list #491): read the list again and fold the form.
      setFormOpenByBid((prev) => ({ ...prev, [bid.id]: false }))
      setPriorReadTick((t) => t + 1)
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not create the change order draft'), 'error')
    } finally {
      setSendingForSignature(false)
    }
  }
  const [changeOrderFormByBid, setChangeOrderFormByBid] = useState<Record<string, ChangeOrderFormData>>({})
  const [changeOrderCopySuccess, setChangeOrderCopySuccess] = useState(false)
  /** When each bid's form was last kept on this device in this visit; '' when the device refused the write. */
  const [formSavedAt, setFormSavedAt] = useState<Record<string, string>>({})
  /** The form a press on Clear the form just emptied, held so one more press puts it back. */
  const [clearedForm, setClearedForm] = useState<{ bidId: string; form: ChangeOrderFormData } | null>(null)

  /**
   * The change orders already written on the selected bid, read once a bid is picked: the contract
   * summary adds the signed ones up, and their count gives this change order its number.
   */
  const [priorChangeOrders, setPriorChangeOrders] = useState<{ bidId: string; rows: ContractChangeOrderRow[]; billing: Record<string, ChangeOrderBilling> | null; failure: string | null } | null>(null)
  const [priorReadTick, setPriorReadTick] = useState(0)
  const selectedBidId = selectedBid?.id ?? null
  useEffect(() => {
    if (!selectedBidId) return
    let live = true
    loadBidChangeOrders(selectedBidId)
      .then(async (rows) => {
        // Where each one that is on a job stands with its bill (PR 8). A second fact: it answers null, never throws.
        const billing = await loadChangeOrderBilling(changeOrderIdsOnJob(rows))
        if (live) setPriorChangeOrders({ bidId: selectedBidId, rows, billing, failure: null })
      })
      .catch((e: unknown) => {
        if (live) setPriorChangeOrders({ bidId: selectedBidId, rows: [], billing: null, failure: formatErrorMessage(e, 'The read did not finish.') })
      })
    return () => {
      live = false
    }
  }, [selectedBidId, priorReadTick])

  /** The jobs made from the selected bid (punch list #491, PR 3): with exactly one, **Put on job** needs no search. */
  const [bidJobs, setBidJobs] = useState<{ bidId: string; jobs: ContractStripJob[] } | null>(null)
  useEffect(() => {
    if (!selectedBidId) return
    let live = true
    // A door, not the list: a read that fails leaves Put on job opening the change order's page, as before.
    loadBidJobs(selectedBidId)
      .then((jobs) => {
        if (live) setBidJobs({ bidId: selectedBidId, jobs })
      })
      .catch(() => {
        if (live) setBidJobs({ bidId: selectedBidId, jobs: [] })
      })
    return () => {
      live = false
    }
  }, [selectedBidId, priorReadTick])

  return (
    <div>
      {!selectedBid && (
        <BidPickerSearchRow query={changeOrderSearchQuery} onQueryChange={setChangeOrderSearchQuery} onlyMyBids={onlyMyBids} onOnlyMyBidsChange={setOnlyMyBids} searchesBidNumber={false} />
      )}
      {!selectedBid ? (
        (() => {
          const q = changeOrderSearchQuery.toLowerCase()
          const scoped = onlyMyBids ? bids.filter(isMyBid) : bids
          const filtered = scoped.filter((b) => {
            if (!q) return true
            const name = bidDisplayName(b).toLowerCase()
            const cust = (b.customers?.name ?? '').toLowerCase()
            const gc = (b.bids_gc_builders?.name ?? '').toLowerCase()
            return bidNumberMatchesQuery(b, q, tabLedgerPrefixMap) || name.includes(q) || cust.includes(q) || gc.includes(q)
          })
          return (
            <BidPickerStandardList
              bids={filtered}
              searching={changeOrderSearchQuery.trim() !== ''}
              prefixMap={tabLedgerPrefixMap}
              onSelectBid={onSelectBid}
              empty={bidPickerEmptyWords({ total: bids.length, onlyMyBids, mine: scoped.length, query: changeOrderSearchQuery, clearQuery: () => setChangeOrderSearchQuery(''), showEveryBid: () => setOnlyMyBids(false) })}
            />
          )
        })()
      ) : (() => {
        const bid = selectedBid
        const customerName = bid.customers?.name ?? bid.bids_gc_builders?.name ?? '—'
        const customerAddress = bid.customers?.address ?? bid.bids_gc_builders?.address ?? '—'
        const projectNameVal = bid.project_name ?? '—'
        const projectAddressVal = bid.address ?? '—'
        const defaultResponseDate = (() => {
          const d = new Date()
          d.setDate(d.getDate() + 7)
          return localCalendarDayKey(d)
        })()
        const contactName = (authUser?.user_metadata as { full_name?: string } | undefined)?.full_name ?? authUser?.email ?? ''
        const blank = blankChangeOrderForm({ contactPerson: contactName, responseRequestDate: defaultResponseDate })
        const existing = changeOrderFormByBid[bid.id]
        // Until something is typed in this visit, the form is whatever this device kept for the bid.
        const stored = !existing && authUser?.id ? readChangeOrderFormDraft(authUser.id, bid.id, blank) : null
        const form = existing ?? stored?.form ?? blank
        const keepOnDevice = (next: ChangeOrderFormData) => {
          if (!authUser?.id) return
          const savedAt = new Date().toISOString()
          const held = writeChangeOrderFormDraft(authUser.id, bid.id, next, savedAt)
          setFormSavedAt((prev) => ({ ...prev, [bid.id]: held ? savedAt : '' }))
        }
        const updateChangeOrderForm = (updates: Partial<ChangeOrderFormData>) => {
          setChangeOrderFormByBid((prev) => {
            const current = prev[bid.id] ?? form
            return { ...prev, [bid.id]: { ...current, ...updates } }
          })
          keepOnDevice({ ...form, ...updates })
          if (clearedForm) setClearedForm(null)
        }
        const clearForm = () => {
          setClearedForm({ bidId: bid.id, form })
          setChangeOrderFormByBid((prev) => ({ ...prev, [bid.id]: blank }))
          if (authUser?.id) clearChangeOrderFormDraft(authUser.id, bid.id)
          setFormSavedAt((prev) => ({ ...prev, [bid.id]: '' }))
        }
        const putClearedFormBack = () => {
          if (!clearedForm || clearedForm.bidId !== bid.id) return
          setChangeOrderFormByBid((prev) => ({ ...prev, [bid.id]: clearedForm.form }))
          keepOnDevice(clearedForm.form)
          setClearedForm(null)
        }
        const formUntouched = isUntouchedChangeOrderForm(form)
        const formSavedAtIso = formSavedAt[bid.id] ?? stored?.savedAt ?? ''
        const bidSubmittedDateFromBid = bid.bid_date_sent ? (bid.bid_date_sent as string).slice(0, 10) : ''
        const submittedToFromBid = (bid as { submitted_to?: string | null }).submitted_to ?? ''
        const formWithBidData = { ...form, bidSubmittedDate: bidSubmittedDateFromBid, companyName: 'Click Plumbing and Electrical', submittedTo: submittedToFromBid }
        const prior = priorChangeOrders?.bidId === bid.id ? priorChangeOrders : null
        const priorRead = prior !== null && prior.failure === null
        const contractSummary = summarizeChangeOrderContract({ bid, prior: prior?.rows ?? [], thisCents: formNetChangeCents(form) })
        // The document prints the summary only once the earlier change orders are read.
        const docInfo = { contract: priorRead ? contractSummary : null, number: priorRead ? contractSummary.number : null, dateIssued: todayYmdInAppTz() }
        const combinedHtml = buildChangeOrderHtml(customerName, customerAddress, projectNameVal, projectAddressVal, formWithBidData, docInfo)
        const combinedText = buildChangeOrderText(customerName, customerAddress, projectNameVal, projectAddressVal, formWithBidData, docInfo)
        const copyToClipboard = () => {
          void copyRichHtmlToClipboard(combinedHtml, combinedText).then(() => {
            setChangeOrderCopySuccess(true)
            setTimeout(() => setChangeOrderCopySuccess(false), 2000)
          })
        }
        const googleDocsCopyUrl = changeOrderGoogleDocCopyUrl({ serviceTypeName: bid.service_type?.name, projectName: projectNameVal })

        // ---- The list of this bid's change orders (punch list #491) ----
        const savedRows = priorRead ? prior.rows : []
        const hasSaved = savedRows.length > 0
        // The form is open on a bid with no change order, as it always was. On a bid with one it waits behind + New change order.
        const formOpen = formOpenByBid[bid.id] ?? !hasSaved
        const openForm = () => setFormOpenByBid((prev) => ({ ...prev, [bid.id]: true }))
        // The one job made from this bid, when there is exactly one: a signed change order goes on it in one press.
        const jobPlan = bidJobs?.bidId === bid.id ? putOnJobPlan(bidJobs.jobs) : null
        const oneJob = jobPlan?.kind === 'one' ? jobPlan.job : null
        const oneJobWords = oneJob ? jobDoorWords(oneJob, tabLedgerPrefixMap) : null
        const list = contractChangeOrders({
          bid,
          rows: savedRows,
          jobWords: oneJobWords,
          billing: priorRead ? prior.billing : null,
          // A form typed and not saved shows as a row of its own while the form is folded.
          device: !formOpen && !formUntouched ? { description: form.detailedDescriptionOfChange, netCents: formNetChangeCents(form), savedAt: formSavedAtIso } : null,
        })
        const openChangeOrder = (line: ContractChangeOrderLine) => {
          if (line.row) navigate(`/estimates/${line.row.estimate_number}`)
          else openForm()
        }
        const remind = async (line: ContractChangeOrderLine) => {
          if (!line.row || rowBusyKey) return
          const to = line.row.customer_email?.trim() || 'the customer'
          const yes = await confirmDialog({
            title: `Remind ${to}?`,
            message: `This emails change order ${line.number} to ${to} again. They get the same letter and the same link to sign.`,
            confirmLabel: 'Send the reminder',
          })
          if (!yes) return
          setRowBusyKey(line.key)
          try {
            const post = await postSendEstimate({ estimateId: line.row.id, mode: 'remail' })
            if (post.kind === 'no-session') {
              showToast('The reminder did not go: you are not signed in.', 'error')
            } else if (post.kind !== 'reply' || !post.httpOk || !post.json.ok) {
              showToast(`The reminder did not go. ${post.kind === 'reply' ? post.json.error || '' : ''}`.trim(), 'error')
            } else if (post.json.emailed) {
              showToast(`Reminder sent to ${post.json.sent_to?.trim() || to}, same link.`, 'success')
            } else {
              showToast(`The reminder did not go. ${post.json.warning || post.json.email_error || ''}`.trim(), 'error')
            }
          } catch (e) {
            showToast(formatErrorMessage(e, 'The reminder did not go'), 'error')
          } finally {
            setRowBusyKey(null)
          }
        }
        const writeAgain = async (line: ContractChangeOrderLine) => {
          if (!line.row) return
          if (!formUntouched) {
            const yes = await confirmDialog({
              title: 'Replace what is typed in the form?',
              message: `The form holds a change order you started. Writing change order ${line.number} again puts its words in the form instead.`,
              confirmLabel: 'Replace the form',
              danger: true,
            })
            if (!yes) return
          }
          const next = formFromSavedChangeOrder(line.row, blank)
          setChangeOrderFormByBid((prev) => ({ ...prev, [bid.id]: next }))
          keepOnDevice(next)
          if (clearedForm) setClearedForm(null)
          openForm()
          showToast(`The words of change order ${line.number} are in the form. Price it again, then create the draft.`, 'success')
        }
        const putOnJob = async (line: ContractChangeOrderLine) => {
          if (!line.row || !oneJob || !oneJobWords || rowBusyKey) return
          const estimate = { id: line.row.id, line_items_snapshot: line.row.line_items_snapshot, total_cents: line.row.total_cents }
          const payload = putOnJobPayload(estimate)
          const yes = await confirmDialog(putOnJobConfirmWords({ number: line.number, jobWords: oneJobWords, lineCount: payload.fixtures.length, netCents: payload.netCents }))
          if (!yes) return
          setRowBusyKey(line.key)
          try {
            const told = await putChangeOrderOnJob({ estimate, jobId: oneJob.id })
            showToast(withToldWords(putOnJobDoneWords(line.number, oneJobWords), told), 'success')
            // The list is read again, so the row moves to Done.
            setPriorReadTick((t) => t + 1)
          } catch (e) {
            showToast(formatErrorMessage(e, 'The change order did not go on the job'), 'error')
          } finally {
            setRowBusyKey(null)
          }
        }
        const pressRow = (line: ContractChangeOrderLine, press: ChangeOrderPress) => {
          switch (press.kind) {
            case 'keep_writing':
              openForm()
              return
            case 'finish_and_send':
              if (line.row) navigate(`/estimates/${line.row.estimate_number}`)
              return
            case 'put_on_job':
              if (!line.row) return
              // With one job on the bid the press puts it there. With none or several, the change order's page
              // opens its Create job window on this mark, where a job is made or found.
              if (oneJob) void putOnJob(line)
              else navigate(`/estimates/${line.row.estimate_number}?createJob=1`)
              return
            case 'bill_it':
            case 'open_bill':
              // The job opens on its Bill tab. Bill it ticks the change order's lines that are on no bill yet.
              if (line.row?.job_ledger_id) openJobOnBill(line.row.job_ledger_id, billItLineIds(line.billing), () => setPriorReadTick((t) => t + 1))
              return
            case 'remind':
              void remind(line)
              return
            case 'write_again':
              void writeAgain(line)
              return
          }
        }
        const copySavedDoc = (line: ContractChangeOrderLine) => {
          if (!line.row) return
          const here = line.row.id
          // The saved copy prints the form's three sections. The summary waits for the earlier change orders, as the form's does.
          const contractOf = priorRead && prior ? { bid, others: prior.rows.filter((r) => r.id !== here) } : null
          const doc = savedChangeOrderDoc({ row: line.row, number: line.number, customerName, customerAddress, projectLabel: projectNameVal, projectAddress: projectAddressVal, companyName: 'Click Plumbing and Electrical', dateIssued: todayYmdInAppTz(), contract: contractOf })
          void copyRichHtmlToClipboard(doc.html, doc.text).then(() => {
            showToast(`Change order ${line.number} is copied. Paste it into the Google Doc that opens.`, 'success')
            openInExternalBrowser(googleDocsCopyUrl)
          })
        }
        return (
          <div
            style={{
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '1.5rem 2rem',
              background: 'var(--surface)',
              marginBottom: '1.5rem',
              ...(narrowViewport640 ? { position: 'relative' } : {}),
            }}
          >
            {onClose && narrowViewport640 ? (
              <button
                type="button"
                onClick={onClose}
                title="Close"
                aria-label="Close"
                style={bidDetailCloseFloatMobileStyle}
              >
                ×
              </button>
            ) : null}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
              <BidWorkflowTabTitleWithPreview
                bid={bid}
                previewEnabled={bidPreview != null}
                onOpenPreview={() => bidPreview?.openBidPreviewFromBid(bid)}
              />
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="button" onClick={() => onEditBid(bid)} title="Edit bid" style={{ padding: '0.5rem 1rem', background: 'var(--bg-blue-tint)', border: '1px solid #3b82f6', borderRadius: 4, color: 'var(--text-blue-700)', cursor: 'pointer' }}>Edit bid</button>
                {onClose && !narrowViewport640 ? (
                  <button
                    type="button"
                    onClick={onClose}
                    title="Close"
                    aria-label="Close"
                    style={bidDetailCloseXStyle}
                  >
                    ×
                  </button>
                ) : null}
              </div>
            </div>
            {prior === null ? (
              <div role="status" data-testid="co-list-reading" style={{ marginBottom: '1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Reading the change orders on this bid…</div>
            ) : null}
            {hasSaved ? (
              <ContractChangeOrdersCard
                title="Change orders on this bid"
                list={list}
                onRetryBilling={prior?.billing === null ? () => {
                  setPriorChangeOrders(null)
                  setPriorReadTick((t) => t + 1)
                } : undefined}
                onPress={pressRow}
                onOpen={openChangeOrder}
                onCopyDoc={copySavedDoc}
                busyKey={rowBusyKey}
                head={
                  formOpen ? null : (
                    <button type="button" onClick={openForm} style={changeOrderPressStyle('quiet', narrowViewport640)}>
                      + New change order
                    </button>
                  )
                }
              />
            ) : null}
            {prior !== null && formOpen ? (
              <>
            {hasSaved ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem' }}>New change order</h3>
                <button type="button" onClick={() => setFormOpenByBid((prev) => ({ ...prev, [bid.id]: false }))} style={{ ...changeOrderPressStyle('quiet', narrowViewport640), marginLeft: 'auto' }}>
                  Close the form
                </button>
              </div>
            ) : null}
            {(() => {
              // The form is kept on this device as it is typed. Say so where it can be seen, with
              // the press that empties it and, right after that press, the one that puts it back.
              const press = { padding: '0.3rem 0.75rem', background: 'var(--bg-muted)', color: 'var(--text-700)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.8125rem' } as const
              const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', fontSize: '0.8125rem', color: 'var(--text-muted)' } as const
              if (clearedForm?.bidId === bid.id && formUntouched) {
                return (
                  <div role="status" data-testid="co-form-kept" style={row}>
                    <span>The form is cleared.</span>
                    <button type="button" onClick={putClearedFormBack} style={press}>Put it back</button>
                  </div>
                )
              }
              if (formUntouched) return null
              return (
                <div role="status" data-testid="co-form-kept" style={row}>
                  {formSavedAtIso ? (
                    <span>
                      {existing ? 'Kept on this device as you type, last at' : 'Picked up what you typed on this device, last at'}{' '}
                      <WorkedOutValue>{formatCompactNoteDateTime(formSavedAtIso)}</WorkedOutValue>
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-amber-800)' }}>This device is not keeping the form. Copy the document before you leave the page.</span>
                  )}
                  <button type="button" onClick={clearForm} style={press}>Clear the form</button>
                </div>
              )
            })()}
            <div style={{ marginBottom: '1rem' }}>
              <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Customer</div>
              <div>{customerName}</div>
              {addressLines(customerAddress).map((line, i) => <div key={i} style={{ color: 'var(--text-muted)' }}>{line}</div>)}
            </div>
            <div style={{ marginBottom: '1.5rem' }}>
              <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Project</div>
              <div>{projectNameVal}</div>
              {addressLines(projectAddressVal).map((line, i) => <div key={i} style={{ color: 'var(--text-muted)' }}>{line}</div>)}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div>
                <span style={{ fontSize: '0.875rem', color: 'var(--text-700)' }}>Bid was submitted: {formatDateYYMMDD(bid.bid_date_sent)}{bid.bid_date_sent && <span style={{ marginLeft: '0.25rem', color: 'var(--text-muted)' }}>{'"' + ((bid.bid_date_sent as string).slice(0, 10)) + '"'}</span>}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.875rem', whiteSpace: 'nowrap' }}>The bid was submitted to</label>
                <span style={{ flex: 1, padding: '0.5rem 0', fontSize: '0.875rem', color: 'var(--text-700)' }}>{(bid as { submitted_to?: string | null }).submitted_to || '—'}</span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Edit bid to change</span>
              </div>
              {/* v2.4453: the label-and-field rows wrap, and their labels may break, so on a phone the
                  field drops below its label. Held on one line, the date row pushed the page 105 px sideways. */}
              <div>
                <div style={{ fontWeight: 500, fontSize: '0.875rem', marginBottom: '0.5rem' }}>Company Information: Click Plumbing and Electrical</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <label style={{ fontSize: '0.875rem' }}>Project Lead Contact</label>
                  <input type="text" value={form.contactPerson} onChange={(e) => updateChangeOrderForm({ contactPerson: e.target.value })} placeholder="e.g. yourname@clickplumbing.com" style={{ flex: 1, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box' }} />
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.875rem' }}>Project Lead Contact Phone/Email</label>
                  <input type="text" value={form.phoneEmail} onChange={(e) => updateChangeOrderForm({ phoneEmail: e.target.value })} placeholder="e.g. 512 360 0599" style={{ flex: 1, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box' }} />
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.875rem' }}>Response request date (1 week by default)</label>
                <input type="date" value={form.responseRequestDate} onChange={(e) => updateChangeOrderForm({ responseRequestDate: e.target.value })} style={{ flex: 1, maxWidth: 180, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label htmlFor={`co-description-${bid.id}`} style={{ display: 'block', marginBottom: 4, fontWeight: 500, fontSize: '0.875rem' }}>Detailed Description of the Change</label>
                <textarea id={`co-description-${bid.id}`} value={form.detailedDescriptionOfChange} onChange={(e) => updateChangeOrderForm({ detailedDescriptionOfChange: e.target.value })} rows={6} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box', resize: 'vertical' }} />
                <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: 4, fontSize: '0.8125rem', color: 'var(--text-600)' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistDetailedDesc ?? false} onChange={(e) => updateChangeOrderForm({ checklistDetailedDesc: e.target.checked })} style={{ marginTop: 2 }} /><span>A clear, specific explanation of what is being added, deleted, or modified</span></label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistExactWork ?? false} onChange={(e) => updateChangeOrderForm({ checklistExactWork: e.target.checked })} style={{ marginTop: 2 }} /><span>The exact work involved (e.g., &quot;Replace standard drywall with fire-rated drywall in corridor walls&quot;)</span></label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistReferences ?? false} onChange={(e) => updateChangeOrderForm({ checklistReferences: e.target.checked })} style={{ marginTop: 2 }} /><span>References to relevant drawings, specifications, or sections of the original contract</span></label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistSupportingDetails ?? false} onChange={(e) => updateChangeOrderForm({ checklistSupportingDetails: e.target.checked })} style={{ marginTop: 2 }} /><span>Any supporting details like photos, sketches, or revised plans</span></label>
                </div>
              </div>
              <div>
                <label htmlFor={`co-reason-${bid.id}`} style={{ display: 'block', marginBottom: 4, fontWeight: 500, fontSize: '0.875rem' }}>Reason for the Change</label>
                <textarea id={`co-reason-${bid.id}`} value={form.reasonForChange} onChange={(e) => updateChangeOrderForm({ reasonForChange: e.target.value })} rows={3} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box', resize: 'vertical' }} />
                <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: 4, fontSize: '0.8125rem', color: 'var(--text-600)' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistReasonForChange ?? false} onChange={(e) => updateChangeOrderForm({ checklistReasonForChange: e.target.checked })} style={{ marginTop: 2 }} /><span>Why the change is needed (e.g., unforeseen site conditions, owner-requested upgrade, design error correction, code compliance update, material substitution, or weather delay impact)</span></label>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 500, fontSize: '0.875rem' }}>Impact on Cost (Contract Sum Adjustment)</label>
                <BidChangeOrderCostLines lines={form.costLines ?? []} onChange={(costLines) => updateChangeOrderForm({ costLines })} />
                <textarea aria-label="Notes on cost" placeholder="Notes on cost, or the whole breakdown as text" value={form.impactOnCost} onChange={(e) => updateChangeOrderForm({ impactOnCost: e.target.value })} rows={4} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box', resize: 'vertical' }} />
                {(() => {
                  // v2.2911 (J16-F2): say what the typed text becomes — the number that
                  // rides to Estimates as the draft's total, not a line buried in a note.
                  // Priced lines speak first (their sum is the net); the typed text is read only without them.
                  const readout = describeCostLinesReadout(form.costLines ?? []) ?? describeCostImpactReadout(form.impactOnCost)
                  if (!readout) return null
                  return (
                    <div
                      role="status"
                      style={{ marginTop: '0.35rem', fontSize: '0.8125rem', color: readout.cents === null ? 'var(--text-amber-800)' : 'var(--text-700)', display: 'flex', gap: '0.4rem', alignItems: 'baseline', flexWrap: 'wrap' }}
                    >
                      {readout.cents !== null ? (
                        <strong style={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.9375rem' }}><MoneyText text={formatSignedDollars(readout.cents)} /></strong>
                      ) : null}
                      <span>{readout.sentence}</span>
                    </div>
                  )
                })()}
                <BidChangeOrderContractSummary
                  summary={contractSummary}
                  loading={prior === null}
                  failure={prior?.failure ?? null}
                  onRetry={() => {
                    setPriorChangeOrders(null)
                    setPriorReadTick((t) => t + 1)
                  }}
                  onEditBid={() => onEditBid(bid)}
                />
                <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: 4, fontSize: '0.8125rem', color: 'var(--text-600)' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistCostBreakdown ?? false} onChange={(e) => updateChangeOrderForm({ checklistCostBreakdown: e.target.checked })} style={{ marginTop: 2 }} /><span>Breakdown of costs (labor, materials, equipment, subcontractors, overhead, profit, taxes, insurance, bonds, etc.)</span></label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistNetChange ?? false} onChange={(e) => updateChangeOrderForm({ checklistNetChange: e.target.checked })} style={{ marginTop: 2 }} /><span>Net change amount (increase, decrease, or no change)</span></label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistUpdatedTotal ?? false} onChange={(e) => updateChangeOrderForm({ checklistUpdatedTotal: e.target.checked })} style={{ marginTop: 2 }} /><span>Updated total contract price after the change</span></label>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 500, fontSize: '0.875rem' }}>Impact on Schedule (Contract Time Adjustment)</label>
                {(() => {
                  // The two facts the checklist below asks for, typed once and drawn as values;
                  // they print as their own lines above the narrative.
                  const days = scheduleDaysTyped(form.scheduleDays)
                  const revised = formatLongDate(form.revisedCompletionDate)
                  const field = { padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box', background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit' } as const
                  return (
                    <div data-testid="co-schedule-facts" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '0.5rem' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                        <label htmlFor={`co-days-${bid.id}`} style={{ fontSize: '0.875rem', minWidth: '11rem' }}>Days added or removed</label>
                        <input
                          id={`co-days-${bid.id}`}
                          type="text"
                          inputMode="numeric"
                          value={form.scheduleDays ?? ''}
                          onChange={(e) => updateChangeOrderForm({ scheduleDays: sanitizeScheduleDaysTyping(e.target.value) })}
                          placeholder="14 or -3"
                          title="Whole days. A minus takes days off, and 0 says the time does not change."
                          style={{ ...field, width: '6.5rem', textAlign: 'right' }}
                        />
                        {days !== null ? <WorkedOutValue>{scheduleDaysWords(days)}</WorkedOutValue> : null}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                        <label htmlFor={`co-revised-date-${bid.id}`} style={{ fontSize: '0.875rem', minWidth: '11rem' }}>Revised completion date</label>
                        <input
                          id={`co-revised-date-${bid.id}`}
                          type="date"
                          value={form.revisedCompletionDate ?? ''}
                          onChange={(e) => updateChangeOrderForm({ revisedCompletionDate: e.target.value })}
                          style={{ ...field, maxWidth: 180 }}
                        />
                        {revised !== null ? <WorkedOutValue>{revised}</WorkedOutValue> : null}
                      </div>
                    </div>
                  )
                })()}
                <textarea aria-label="Notes on schedule" placeholder="Why the time changes" value={form.impactOnSchedule} onChange={(e) => updateChangeOrderForm({ impactOnSchedule: e.target.value })} rows={4} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.875rem', boxSizing: 'border-box', resize: 'vertical' }} />
                <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: 4, fontSize: '0.8125rem', color: 'var(--text-600)' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistScheduleDuration ?? false} onChange={(e) => updateChangeOrderForm({ checklistScheduleDuration: e.target.checked })} style={{ marginTop: 2 }} /><span>Number of additional (or reduced) days</span></label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistRevisedDate ?? false} onChange={(e) => updateChangeOrderForm({ checklistRevisedDate: e.target.checked })} style={{ marginTop: 2 }} /><span>Revised substantial completion date or milestones</span></label>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}><input type="checkbox" checked={form.checklistScheduleJustification ?? false} onChange={(e) => updateChangeOrderForm({ checklistScheduleJustification: e.target.checked })} style={{ marginTop: 2 }} /><span>Justification for the time impact (often supported by schedule analysis)</span></label>
                </div>
              </div>
            </div>
            <div style={{ marginTop: '1.5rem', marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Combined document (copy to send)</label>
              {/* eslint-disable-next-line react/no-danger -- app-generated document HTML; user-entered fields are escaped by the tested changeOrder builder */}
              <div key={`combined-preview-co-${bid.id}-${bid.bid_date_sent ?? ''}-${(bid as { submitted_to?: string | null }).submitted_to ?? ''}-${form.contactPerson}-${form.phoneEmail}-${form.responseRequestDate}-${form.detailedDescriptionOfChange}-${form.reasonForChange}-${form.impactOnCost}-${JSON.stringify(form.costLines ?? [])}-${form.impactOnSchedule}-${form.scheduleDays ?? ''}-${form.revisedCompletionDate ?? ''}-${priorRead ? prior.rows.length : 'unread'}`} style={{ width: '100%', minHeight: 360, padding: '0.75rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontFamily: 'inherit', fontSize: '0.875rem', boxSizing: 'border-box', whiteSpace: 'pre-wrap' }} dangerouslySetInnerHTML={{ __html: combinedHtml }} />
              {/* v2.2911 (J16-F1): each action says whether it leaves a record — two make paper, one makes a change order. */}
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', maxWidth: '13rem' }}>
                  <button type="button" onClick={copyToClipboard} style={{ padding: '0.5rem 1rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}>{changeOrderCopySuccess ? 'Copied!' : 'Copy to clipboard'}</button>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.3 }}>Paper copy only. It leaves no record in the app.</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', maxWidth: '13rem' }}>
                  <button type="button" onClick={() => { copyToClipboard(); openInExternalBrowser(googleDocsCopyUrl) }} style={{ padding: '0.5rem 1rem', background: 'var(--bg-muted)', color: 'var(--text-700)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer', fontSize: 'inherit' }}>Open in Google Docs</button>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.3 }}>Paper copy in Docs. It leaves no record in the app.</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', maxWidth: '15rem' }}>
                  <button
                    type="button"
                    disabled={sendingForSignature}
                    title="Review what will be created and enter the net change. The draft then shows in the list on this bid"
                    onClick={() => openBridgeSheet(bid, form)}
                    style={{ padding: '0.5rem 1rem', background: '#15803d', color: 'white', border: 'none', borderRadius: 4, cursor: sendingForSignature ? 'wait' : 'pointer' }}
                  >
                    {sendingForSignature ? 'Creating…' : 'Send for signature →'}
                  </button>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-700)', lineHeight: 1.3 }}>Creates a tracked change order the GC signs online — the only one of the three that leaves a record.</span>
                </div>
              </div>
            </div>
              </>
            ) : null}
          </div>
        )
      })()}
      {bridgeSheet ? (() => {
        // Priced lines on the form fix the net: it is their sum, shown and not typed.
        const itemized = pricedCostLines(bridgeSheet.form.costLines ?? [])
        const openItems = toBePricedCostLines(bridgeSheet.form.costLines ?? [])
        const cents = itemized.length > 0 ? costLinesNetCents(bridgeSheet.form.costLines ?? []) : signedMoneyToCents(bridgeSheet.netChange)
        const rowsShown: Array<[string, string]> = [
          ['Description of change', bridgeSheet.form.detailedDescriptionOfChange.trim() || '—'],
          ['Reason for change', bridgeSheet.form.reasonForChange.trim() || '—'],
          ['Impact on schedule', scheduleSectionText(bridgeSheet.form) || '—'],
          ['Response requested by', bridgeSheet.form.responseRequestDate.trim() || '—'],
          ...(itemized.length > 0
            ? ([['Cost lines', itemized.map((l, i) => `${l.item || 'Line ' + (i + 1)}: ${formatCostLineQuantity(l.quantity)} × ${formatSignedDollars(l.unitPriceCents)} = ${formatSignedDollars(l.amountCents)}`).join('\n')]] as Array<[string, string]>)
            : []),
          [itemized.length > 0 ? 'Notes on cost' : 'Impact on cost (as typed)', bridgeSheet.form.impactOnCost.trim() || '—'],
        ]
        const close = () => {
          if (!sendingForSignature) setBridgeSheet(null)
        }
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="co-bridge-sheet-title"
            onClick={close}
            style={{ position: 'fixed', inset: 0, zIndex: 1300, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem', boxSizing: 'border-box' }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ background: 'var(--surface)', color: 'var(--text-strong)', borderRadius: 8, width: 'min(560px, 100%)', maxHeight: 'min(92vh, 100%)', overflow: 'auto', padding: '1.25rem 1.5rem', boxSizing: 'border-box', boxShadow: '0 10px 40px rgba(0,0,0,0.25)' }}
            >
              <h3 id="co-bridge-sheet-title" style={{ margin: '0 0 0.35rem', fontSize: '1.0625rem' }}>Create a change order draft in Estimates?</h3>
              <p style={{ margin: '0 0 0.85rem', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                Nothing is saved until you confirm. The draft is kept in Estimates, prefilled from this form and linked to {bidDisplayName(bridgeSheet.bid)}. It shows in the list on this bid, where Finish and send opens it. You can still edit every line there before sending it for signature.
              </p>
              <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: '0.75rem', rowGap: '0.4rem', fontSize: '0.8125rem' }}>
                {rowsShown.map(([k, v]) => (
                  <div key={k} style={{ display: 'contents' }}>
                    <dt style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{k}</dt>
                    <dd style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-700)' }}>{v}</dd>
                  </div>
                ))}
              </dl>
              {itemized.length > 0 ? (
                <p data-testid="co-sheet-net" style={{ margin: '1rem 0 0', fontSize: '0.8125rem' }}>
                  <span style={{ fontWeight: 600 }}>Net change to contract</span>{' '}
                  <strong style={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.9375rem' }}><MoneyText text={formatSignedDollars(cents ?? 0)} /></strong>{' '}
                  <span style={{ color: 'var(--text-muted)' }}>the sum of the cost lines above</span>
                </p>
              ) : (
                <label style={{ display: 'block', marginTop: '1rem', fontSize: '0.8125rem' }}>
                  <span style={{ fontWeight: 600 }}>Net change to contract ($)</span>
                  <span style={{ marginLeft: '0.35rem', color: 'var(--text-muted)' }}>increase positive, credit negative; blank = $0 (schedule-only)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    value={bridgeSheet.netChange}
                    onChange={(e) => setBridgeSheet((prev) => (prev ? { ...prev, netChange: sanitizeSignedMoneyTyping(e.target.value) } : prev))}
                    placeholder="e.g. 2450.00 or -390"
                    style={{ display: 'block', width: '100%', marginTop: '0.35rem', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.9375rem', boxSizing: 'border-box', background: 'var(--surface)', color: 'var(--text-strong)' }}
                  />
                </label>
              )}
              <p style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                {itemized.length > 0
                  ? <MoneyText text={`The draft is created with ${itemized.length === 1 ? '1 cost line' : itemized.length + ' cost lines'} that ${itemized.length === 1 ? 'comes' : 'come'} to ${formatSignedDollars(cents ?? 0)}.`} />
                  : cents === null
                  ? 'Enter a number, or leave it blank for a $0 draft.'
                  : cents === 0
                    ? 'The draft is created at $0 with no cost lines — add them in Estimates if the price changes.'
                    : <MoneyText text={`The draft is created with one line for ${formatSignedDollars(cents)}; the typed breakdown rides along as its description.`} />}
              </p>
              {openItems.length > 0 ? (
                <div role="alert" data-testid="co-sheet-to-be-priced" style={{ marginTop: '0.85rem', padding: '0.6rem 0.75rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.8125rem', color: 'var(--text-amber-800)', lineHeight: 1.45 }}>
                  <div style={{ fontWeight: 600 }}>{openItems.length === 1 ? '1 item is still to be priced' : `${openItems.length} items are still to be priced`}</div>
                  <ul style={{ margin: '0.25rem 0 0.35rem', paddingLeft: '1.1rem' }}>
                    {openItems.map((l) => (
                      <li key={l.id}>{toBePricedItemWords(l)}</li>
                    ))}
                  </ul>
                  <div>The customer signs for the amount above only. These ride in the description of change under Not yet priced, so price them here first if you can.</div>
                </div>
              ) : null}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.1rem' }}>
                <button
                  type="button"
                  onClick={close}
                  disabled={sendingForSignature}
                  style={{ padding: '0.5rem 1rem', background: 'var(--surface)', color: 'var(--text-strong)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={sendingForSignature || cents === null}
                  onClick={() => {
                    if (cents === null) return
                    void sendForSignature(bridgeSheet.bid, bridgeSheet.form, cents)
                  }}
                  style={{ padding: '0.5rem 1rem', background: '#15803d', color: 'white', border: 'none', borderRadius: 4, cursor: sendingForSignature || cents === null ? 'not-allowed' : 'pointer' }}
                >
                  {sendingForSignature ? 'Creating…' : 'Create draft →'}
                </button>
              </div>
            </div>
          </div>
        )
      })() : null}
    </div>
  )
}
