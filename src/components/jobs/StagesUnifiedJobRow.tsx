/**
 * A job-backed row of the unified Pipeline table (Stages tab decomposition PR 10, v2.3548):
 * `job`, `job_with_merged_billed` and `job_with_primary_rtb` — the job row that may carry a
 * bundled bill line. Moved verbatim out of `JobsStagesUnifiedTable.tsx`, which builds the
 * `t` context once per render from its post-default props and its helpers. The key the
 * table gives it is `stagesUnifiedRowKey` (lib), unchanged from before the split.
 */
import { StagesUncollectibleStamp } from './StagesUncollectibleStamp'
import StagesProgressPaymentCell from './StagesProgressPaymentCell'
import ViewBillWithPdfTail from './ViewBillWithPdfTail'
import { isReviewWithoutBill, type StageRow } from '../../lib/jobsStagesBoard'
import type { Database } from '../../types/database'
import { recordViewerNavClick } from '../../lib/navClickViewer'
import type { StagesUnifiedRowContext } from './JobsStagesUnifiedTable'
import { Fragment } from 'react'
import { JobsStagesActivityBox } from './JobsStagesActivityBox'
import { STAGES_EDIT_MODE_RAIL_WIDTH, stagesOpenRowStyle, accountManOnlyStripeStyle, renderJobAddressWithMap, renderStagesEditModeRail, renderStagesJobColumnEstimateFooter, renderStagesJobHcpSubline, renderStagesProjectBannerRow, renderStagesSeeAllButton, renderStagesThreadExpandButton, shouldSuppressStagesRowJobThreadToggle, stagesRowHasProjectBanner, stagesActionMoveStackStyle } from './jobsStagesRowShared'
import { ShareJobButton } from './ShareJobButton'
import { StagesAiaG702Button, StagesChecklistDoorButton, StagesHazmatFeeButton, StagesLienInstrumentsButton, StagesLienReleaseButton, StagesJobFolderButton, StagesPhotosButton, StagesRowIcons, StagesTestReportButton } from './StagesRowActionButtons'
import { pipelineChecklistDoor } from '../../lib/jobs/pipelineChecklistDoor'
import { StagesCrewLine } from './StagesCrewLine'
import { StagesExpandedThreadRow } from './StagesExpandedThreadRow'
import { formatTimeSince, formatUsdNoCents } from '../../lib/jobs/jobFormatting'
import { jobBillingUnallocatedDollars, type InvoiceWithJob } from '../../lib/jobsStagesBoard'
import { progressPaymentForJob } from '../../lib/jobs/progressPaymentForJob'
import { billMarkFor } from '../../lib/jobs/jobMoneyBar'
import { showAiaG702G703 } from '../../lib/aiaG702G703Eligibility'
import { stagesAddedStampLabel } from '../../lib/jobsStagesSortMode'
import { stagesBillSentPctAlert } from '../../lib/jobs/stagesBillSentPctAlert'
import { datesBlockBilledYmd } from '../../lib/jobs/stagesRowDoors'
import { Money } from '../Money'

type JobsLedgerInvoice = Database['public']['Tables']['jobs_ledger_invoices']['Row']

export type StagesUnifiedJobRowKind = Extract<StageRow, { kind: 'job' | 'job_with_merged_billed' | 'job_with_primary_rtb' }>

export function StagesUnifiedJobRow({ row, t }: { row: StagesUnifiedJobRowKind; t: StagesUnifiedRowContext }) {
  const billLine = t.billedBillLine?.(row) ?? null
  const stamp = t.rowStamp?.(row.job) ?? null
  const {
    actionLabel,
    onJobAction,
    onInvoiceAction,
    onViewBill,
    onJobSendBack,
    onInvoiceSendBack,
    showRemaining,
    showTimeOpen,
    sendBackBelowRemaining,
    jobSendBackLabel,
    invoiceBundleActionLabel,
    showClickTooling,
    onOpenLienTooling,
    onOpenLienRelease,
    lienReleaseJobIds,
    demandOutJobIds,
    onJobMoveToCollections,
    onJobMarkUncollectible,
    stagesJobFlashId,
    stagesEditMode,
    renderStagesOpenDetailJobName,
    stagesStatusUpdatingId,
    pctCompleteSavingId,
    updateJobPctComplete,
    openEdit,
    setAiaG702StagesJob,
    canCreateHazmatFee,
    offerHazmatFee,
    openHazmatFee,
    hazmatFeeJobIds,
    submitJobThreadNoteWithBody,
    loadJobThreadNotesForJob,
    expandedJobThreadId,
    toggleStagesJobThreadExpanded,
    authRole,
    stagesInvoiceUpdatingId,
    openTestReportFor,
    stagesRowSharedCtx,
    renderStagesFieldAndBillingLines,
    renderJobCustomerLine,
    renderStagesJobCellActivityFooter,
    renderStagesQuickActionsStack,
    renderJobNoteLine,
    unifiedStagesColCount,
    flashRowStyle,
    stagesSecondaryOutlineButtonBase,
    stagesCellButtonStyle,
    threadRowShared,
    wideViewport,
  } = t
  const j = row.job
  const bundleInv =
    row.kind === 'job_with_merged_billed' || row.kind === 'job_with_primary_rtb'
      ? row.inv
      : null
  const bundleInvWithJob: InvoiceWithJob | null =
    bundleInv != null ? { ...bundleInv, job: j } : null
  const progress = progressPaymentForJob(j, stagesRowSharedCtx.crewByJobId.get(j.id) ?? null)
  const bundleRowKey =
    bundleInv != null
      ? row.kind === 'job_with_primary_rtb'
        ? `job-${j.id}-rtb-${bundleInv.id}`
        : `job-${j.id}-billed-${bundleInv.id}`
      : `job-${j.id}`
  return (
    <Fragment key={bundleRowKey}>
    <tr
      data-navtrack="pipeline-row"
      data-navbuttons=""
      onClickCapture={recordViewerNavClick}
      data-stages-invoice-id={bundleInv != null ? bundleInv.id : undefined}
      data-stages-job-id={j.id}
      data-stages-row-stamped={stamp ? '' : undefined}
      aria-expanded={expandedJobThreadId === j.id}
      style={{
        borderBottom: stagesRowHasProjectBanner(j.project_id, j.project) ? 'none' : '1px solid var(--border-job-row)',
        ...(expandedJobThreadId === j.id ? stagesOpenRowStyle : {}),
        ...(bundleInv != null ? flashRowStyle(bundleInv.id) : {}),
        ...(stagesJobFlashId === j.id
          ? { backgroundColor: 'var(--bg-amber-100)', outline: '2px solid #f59e0b', outlineOffset: -2, transition: 'background-color 0.35s ease' }
          : {}),
      }}
      onClick={(e) => {
        if (shouldSuppressStagesRowJobThreadToggle(e.target)) return
        toggleStagesJobThreadExpanded(j.id)
      }}
    >
      <td
        style={{
          padding: '0.75rem',
          ...(stagesEditMode ? { paddingLeft: `calc(0.75rem + ${STAGES_EDIT_MODE_RAIL_WIDTH}px)` } : {}),
          verticalAlign: 'top',
          position: 'relative',
        }}
      >
        {stagesEditMode ? renderStagesEditModeRail(j, openEdit) : null}
        {/* v2.1530: the quick-action stack moved here from the Activity cell. */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.35rem' }}>
        {renderStagesQuickActionsStack(j)}
        <div style={{ flex: 1, minWidth: 0 }}>
        <StagesCrewLine job={j} />
        {renderStagesJobHcpSubline(j, { marginTop: '0.15rem' }, t.stagesSortMode === 'added' ? stagesAddedStampLabel(j.created_at) : null)}
        {renderStagesFieldAndBillingLines(j, { datesBilledYmd: t.billedLienRunway && bundleInv ? datesBlockBilledYmd(bundleInv) : null })}
        </div>
        </div>
      </td>
      <td style={{ padding: '0.75rem', ...accountManOnlyStripeStyle(j) }}>
        {/* Wide screens: identity keeps its natural width and the Job
            activity box (v2.1587) absorbs the cell's dead middle. */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', justifyContent: 'space-between' }}>
        {/* The identity block never claims more than it uses (v2.5630): a browser that sizes it to the unwrapped width of the
            customer line with its globe, bubble and owner-sees chip, then wraps the line anyway, left dead space before the
            activity box; the cap holds it to what Chromium already wraps at, and the box takes the rest. */}
        <div style={{ minWidth: 0, maxWidth: 'min(100%, 30rem)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.1rem', flexWrap: 'wrap' }}>
          {renderStagesOpenDetailJobName(j)}
          {/* The activity box already carries the trail on wide screens —
          the chevron+count beside the name is redundant there (v2.1588);
          row click still expands the thread either way. */}
          {!wideViewport ? renderStagesThreadExpandButton(stagesRowSharedCtx, j.id) : null}
        </div>
        {renderJobAddressWithMap(stagesRowSharedCtx, j)}
        {renderJobCustomerLine(j)}
        {bundleInv != null && row.kind === 'job_with_merged_billed' ? (
          // The "Billed line: $X open" text was redundant with the
          // Progress column (v2.1155) — the See all pill (the Reports pill
          // until v2.4324) sits here instead; on a wide screen the activity
          // box's strip is the door, so nothing draws.
          !wideViewport ? (
            <div style={{ marginTop: '0.25rem' }}>
              {renderStagesSeeAllButton(stagesRowSharedCtx, j)}
            </div>
          ) : null
        ) : bundleInv != null ? (
          <div
            style={{ fontSize: '0.75rem', color: 'var(--text-blue-800)', marginTop: '0.25rem' }}
            title="Single billing line for this job (Stripe or external send)"
          >
            Billing line: <Money amount={Number(bundleInv.amount)} symbol="" />
          </div>
        ) : null}
        {renderStagesJobColumnEstimateFooter(j.linkedEstimateForStages)}
        {renderStagesJobCellActivityFooter(j, bundleInv ?? undefined, { hideSeeAllButton: row.kind === 'job_with_merged_billed' || wideViewport })}
        </div>
        {wideViewport ? (
          <JobsStagesActivityBox
            job={j}
            ctx={stagesRowSharedCtx}
            loadActivityForJob={loadJobThreadNotesForJob}
            submitNoteWithBody={submitJobThreadNoteWithBody}
          />
        ) : null}
        </div>
      </td>
      <td style={{ padding: '0.75rem', textAlign: 'center', verticalAlign: 'middle' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
          {!bundleInv ? (
            <>
              <StagesProgressPaymentCell
                model={progress.model}
                view={progress.view}
                checklist={stagesRowSharedCtx.checklistMarksFor?.(j) ?? null}
                onChecklistPress={stagesRowSharedCtx.openChecklistDoor ? () => stagesRowSharedCtx.openChecklistDoor?.(j) : undefined}
                pctComplete={j.pct_complete ?? null}
                billSentAlert={stagesBillSentPctAlert(j)}
                pctSaving={pctCompleteSavingId === j.id}
                onPctCommit={(n) => updateJobPctComplete(j.id, n, j.pct_complete ?? null)}
                onNoBidValueClick={() => openEdit(j, { fixturesSectionHighlight: true })}
                onStageClick={() => openEdit(j, { fixturesSectionHighlight: true })}
                footnote={showRemaining ? (() => {
                  const u = jobBillingUnallocatedDollars(j)
                  return u > 0 ? (
                    <span title="Left on the job after draft and billed invoice lines">{`${formatUsdNoCents(u)} unallocated`}</span>
                  ) : null
                })() : null}
              />
              {t.billedLienRunway?.(row)}
              {billLine?.extras}
              {renderJobNoteLine(j)}
              {stamp ? <StagesUncollectibleStamp facts={stamp} /> : null}
            </>
          ) : (
            <>
              <StagesProgressPaymentCell
                model={progress.model}
                view={progress.view}
                checklist={stagesRowSharedCtx.checklistMarksFor?.(j) ?? null}
                onChecklistPress={stagesRowSharedCtx.openChecklistDoor ? () => stagesRowSharedCtx.openChecklistDoor?.(j) : undefined}
                billMark={bundleInv.status === 'billed' && row.kind === 'job_with_merged_billed' ? billMarkFor(progress.view, { billId: bundleInv.id, fixtures: j.fixtures ?? [], invoices: j.invoices ?? [], payments: j.payments ?? [] }) : null}
                pctComplete={j.pct_complete ?? null}
                billSentAlert={stagesBillSentPctAlert(j)}
                pctSaving={pctCompleteSavingId === j.id}
                onPctCommit={(n) => updateJobPctComplete(j.id, n, j.pct_complete ?? null)}
                onNoBidValueClick={() => openEdit(j, { fixturesSectionHighlight: true })}
                onStageClick={() => openEdit(j, { fixturesSectionHighlight: true })}
                footnote={
                  row.kind === 'job_with_merged_billed'
                    ? // A merged row exists only for a job with exactly one sent bill
                      // (`buildBilledStageRows`), so the legend above already prints its
                      // paid and open; two or more sent bills draw one bill row each,
                      // which carry the This bill line (v2.4349).
                      null
                    : (
                        <span title="Amount on this billing line">{`${formatUsdNoCents(Number(bundleInv.amount))} remainder`}</span>
                      )
                }
              />
              {t.billedLienRunway?.(row)}
              {billLine?.extras}
              {renderJobNoteLine(j)}
              {stamp ? <StagesUncollectibleStamp facts={stamp} /> : null}
            </>
          )}
        </div>
      </td>
      <td style={{ padding: '0.75rem', verticalAlign: 'top' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
          {onViewBill && bundleInvWithJob != null && row.kind === 'job_with_merged_billed' ? (
            <ViewBillWithPdfTail
              onViewBill={() => onViewBill(bundleInvWithJob)}
              invoice={{ id: bundleInvWithJob.id, job_id: bundleInvWithJob.job_id }}
            />
          ) : null}
          {onViewBill && !bundleInv && (j.invoices ?? []).filter((i) => i.status === 'billed').length === 1 ? (
            (() => {
              const b = (j.invoices ?? []).filter((i) => i.status === 'billed')
              return (
                <ViewBillWithPdfTail
                  onViewBill={() => onViewBill({ ...b[0], job: j } as InvoiceWithJob)}
                  invoice={{ id: b[0]!.id, job_id: b[0]!.job_id }}
                />
              )
            })()
          ) : null}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
            {actionLabel && bundleInvWithJob != null ? (
              <button
                type="button"
                onClick={() => onInvoiceAction(bundleInvWithJob)}
                disabled={
                  stagesStatusUpdatingId === j.id ||
                  stagesInvoiceUpdatingId === bundleInvWithJob.id
                }
                title="Billing action for this invoice line (job + invoice merged row)"
                style={{
                  padding: '0.35rem 0.75rem',
                  paddingLeft: '0.6rem',
                  fontSize: '0.8125rem',
                  background: '#2563eb',
                  color: 'white',
                  border: 'none',
                  borderLeft: '4px solid #16a34a',
                  borderRadius: 4,
                  cursor:
                    stagesStatusUpdatingId === j.id ||
                    stagesInvoiceUpdatingId === bundleInvWithJob.id
                      ? 'not-allowed'
                      : 'pointer',
                }}
              >
                {stagesStatusUpdatingId === j.id ||
                stagesInvoiceUpdatingId === bundleInvWithJob.id
                  ? '…'
                  : actionLabel}
              </button>
            ) : actionLabel && !isReviewWithoutBill(row) ? (
              <button
                type="button"
                onClick={() => onJobAction(j)}
                disabled={stagesStatusUpdatingId === j.id}
                style={{
                  padding: '0.35rem 0.75rem',
                  fontSize: '0.8125rem',
                  background: '#2563eb',
                  color: 'white',
                  border: 'none',
                  borderRadius: 4,
                  cursor: stagesStatusUpdatingId === j.id ? 'not-allowed' : 'pointer',
                }}
              >
                {stagesStatusUpdatingId === j.id ? '…' : actionLabel}
              </button>
            ) : null}
            {showTimeOpen && (
              <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', display: 'block', textAlign: 'center', minWidth: '5rem' }} title="Time since job created">
                Open {formatTimeSince(j.created_at ?? null)}
              </span>
            )}
            {!sendBackBelowRemaining && onJobSendBack && (
              <button
                type="button"
                onClick={() => onJobSendBack(j)}
                disabled={stagesStatusUpdatingId === j.id}
                style={{
                  ...stagesSecondaryOutlineButtonBase,
                  cursor: stagesStatusUpdatingId === j.id ? 'not-allowed' : 'pointer',
                }}
              >
                {j.collections_process && sendBackBelowRemaining ? 'Manage Collections' : jobSendBackLabel}
              </button>
            )}
            {!sendBackBelowRemaining && onInvoiceSendBack && bundleInvWithJob != null && (
              <button
                type="button"
                onClick={() => onInvoiceSendBack(bundleInvWithJob)}
                disabled={stagesInvoiceUpdatingId === bundleInvWithJob.id}
                title="Remove billing line (partial invoice)"
                style={{
                  ...stagesSecondaryOutlineButtonBase,
                  cursor: stagesInvoiceUpdatingId === bundleInvWithJob.id ? 'not-allowed' : 'pointer',
                }}
              >
                {j.collections_process && sendBackBelowRemaining ? 'Manage Collections' : invoiceBundleActionLabel}
              </button>
            )}
          </div>
          {/* marginTop tops the outer stack's 0.25rem gap up to the status
              buttons' own 0.5rem rhythm — equal air above Edit Job (v2.1688). */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'stretch', marginTop: '0.25rem' }}>
            {/* One big Edit Job target (owner call, v2.1686) — replaces the
                partial-invoice / Edit / Job detail icon trio. Job detail
                stays a click away via the job name; partial invoicing
                lives on the Bill tab (and the mobile card menu). */}
            <button
              type="button"
              onClick={() => openEdit(j)}
              title="Open the Edit tab for this job"
              style={{ ...stagesSecondaryOutlineButtonBase, alignSelf: 'center', width: 'auto', minWidth: '6rem', padding: '0.3rem 1.25rem', cursor: 'pointer', color: 'var(--text-700)' }}
            >
              Edit
            </button>
            <StagesRowIcons>
                <ShareJobButton
                  jobId={j.id}
                  fields={{ hcpNumber: j.hcp_number, jobName: j.job_name, jobAddress: j.job_address }}
                />
                <StagesJobFolderButton folderUrl={j.google_drive_link} onOpenTab={() => openEdit(j, { initialTab: 'documents' })} />
                {t.openJobPhotos ? <StagesPhotosButton picturesUrl={j.job_pictures_link} folderUrl={j.google_drive_link} onOpen={() => t.openJobPhotos!(j)} /> : null}
                {(() => {
                  // The checklist door (punch list #246): the job's standing across its stages, from the marks the board already holds.
                  const openDoor = stagesRowSharedCtx.openChecklistDoor
                  const door = openDoor ? pipelineChecklistDoor(j.fixtures ?? [], stagesRowSharedCtx.checklistMarksFor?.(j) ?? null) : null
                  return openDoor && door && door.kind !== 'none' ? <StagesChecklistDoorButton door={door} onClick={() => openDoor(j)} /> : null
                })()}
                {showClickTooling && (
                  <StagesTestReportButton onClick={() => openTestReportFor(j)} />
                )}
                {onOpenLienRelease ? <StagesLienReleaseButton onClick={() => onOpenLienRelease({ job: j, invoice: bundleInv ?? null })} hasRelease={lienReleaseJobIds?.has(j.id) === true} /> : null}
                {onOpenLienTooling &&
                  (() => {
                    let invForLien: JobsLedgerInvoice | null = bundleInv ?? null
                    if (!invForLien) {
                      const billedOnly = (j.invoices ?? []).filter((i) => i.status === 'billed')
                      invForLien = billedOnly.length === 1 ? billedOnly[0]! : null
                    }
                    return (
                      <StagesLienInstrumentsButton onClick={() => onOpenLienTooling({ job: j, invoice: invForLien })} demandOut={demandOutJobIds?.has(j.id) === true} />
                    )
                  })()}
                {showAiaG702G703(authRole, j) ? <StagesAiaG702Button onClick={() => setAiaG702StagesJob(j)} /> : null}
                {canCreateHazmatFee && offerHazmatFee ? <StagesHazmatFeeButton onClick={() => openHazmatFee(j)} hasFee={hazmatFeeJobIds?.has(j.id) === true} /> : null}
            </StagesRowIcons>
            {/* v2.4147 (owner): Send back and Collections live under the icons, stacked
                full width — off the Progress cell, where they sat under the lien runway. */}
            {((sendBackBelowRemaining && (bundleInv ? bundleInvWithJob != null : onJobSendBack != null)) || onJobMoveToCollections || onJobMarkUncollectible) ? (
              <div style={stagesActionMoveStackStyle}>
                {sendBackBelowRemaining && !bundleInv && onJobSendBack ? (
                  <button
                    type="button"
                    onClick={() => onJobSendBack(j)}
                    disabled={stagesStatusUpdatingId === j.id}
                    style={{ ...stagesCellButtonStyle, flex: '0 0 auto', width: 'auto', padding: '0.25rem 0.7rem', cursor: stagesStatusUpdatingId === j.id ? 'not-allowed' : 'pointer' }}
                  >
                    {j.collections_process && sendBackBelowRemaining ? 'Manage Collections' : jobSendBackLabel}
                  </button>
                ) : null}
                {sendBackBelowRemaining && bundleInv && bundleInvWithJob != null ? (
                  <button
                    type="button"
                    onClick={() => onInvoiceSendBack(bundleInvWithJob)}
                    disabled={stagesInvoiceUpdatingId === bundleInv.id}
                    title="Remove this billing line (partial invoice row)"
                    style={{ ...stagesCellButtonStyle, flex: '0 0 auto', width: 'auto', padding: '0.25rem 0.7rem', cursor: stagesInvoiceUpdatingId === bundleInv.id ? 'not-allowed' : 'pointer' }}
                  >
                    {j.collections_process && sendBackBelowRemaining ? 'Manage Collections' : invoiceBundleActionLabel}
                  </button>
                ) : null}
                {onJobMoveToCollections ? (
                  <button
                    type="button"
                    onClick={() => onJobMoveToCollections(j)}
                    title="Flag this job as difficult to collect (moves to the Collections section; stays Billed)"
                    style={{ ...stagesCellButtonStyle, flex: '0 0 auto', width: 'auto', padding: '0.25rem 0.7rem', color: 'var(--text-red-600)', border: '1px solid #dc2626', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Collections
                  </button>
                ) : null}
                {onJobMarkUncollectible && j.status === 'billed' && !isReviewWithoutBill(row) ? (
                  <button
                    type="button"
                    onClick={() => onJobMarkUncollectible(j)}
                    title="Give up on collecting this job: it stays in Collections, stamped with your reason, and leaves every total and the Lien desk"
                    style={{ ...stagesCellButtonStyle, flex: '0 0 auto', width: 'auto', padding: '0.25rem 0.7rem', color: 'var(--text-red-700)', border: '1px solid #b91c1c', fontWeight: 600 }}
                  >
                    Uncollectible…
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </td>
    </tr>
    {expandedJobThreadId === j.id && <StagesExpandedThreadRow {...threadRowShared} job={j} colSpan={unifiedStagesColCount} />}
    {renderStagesProjectBannerRow(j.project_id, j.project, unifiedStagesColCount)}
    </Fragment>
  )
}
