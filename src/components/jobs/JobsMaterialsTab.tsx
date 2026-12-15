/**
 * Materials on site, the office's tab on the Jobs page (punch list #209): with no job picked, the
 * desk across jobs (containers, lines on site, missing this week with the money, counts due,
 * credits due); with a job (`?job=<id>`), its four sections: On site by container, Movements,
 * Missing, Counts, plus Print labels, Print the manifest and Correct the count. Reads the same store the field tab
 * writes (`lib/materials/onSiteStore.ts`, over the on-site tables). Mounted twice (punch list #304): on Jobs →
 * Materials, and as the office's On site tab on the Materials page, which adds a row's doors and leaves the
 * Drive-folder backfill to Jobs.
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { useAddressGeocodeCoords } from '../../hooks/useAddressGeocodeCoords'
import { normalizeAddressForGeocodeKey } from '../../lib/map/normalizeAddressForGeocode'
import type { OnSiteMapPin } from '../materials/OnSiteMap'
import { MaterialsPressGlyph } from '../materials/MaterialsPress'
import { materialsPressDead, materialsPressStyle } from '../../lib/materials/materialsPressStyle'

const OnSiteMapLazy = lazy(() => import('../materials/OnSiteMap'))
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import BoxPhotoRefileStrip from '../materials/BoxPhotoRefileStrip'
import { useOnSiteDesk, useOnSiteJob, useOnSiteStoreVersion } from '../../hooks/useOnSiteStore'
import OfflineRetryPanel from '../OfflineRetryPanel'
import OnSiteJobsNotLoaded from '../materials/OnSiteJobsNotLoaded'
import { missingWeekIsPartial, missingWeekNote } from '../../lib/materials/missingWeekWords'
import { deskJobsNotLoadedWords, deskRowNotLoadedWords, SITE_NOT_LOADED_WORDS, SITES_NOT_LOADED_WORDS } from '../../lib/materials/onSiteReadFailed'
import { EmptyState } from '../EmptyState'
import { OFFLINE_READ_MESSAGE, recoveryFailureFromError } from '../../lib/offlineRecoveryState'
import { boxCountDue, containerLines, countDiffs, daysSince, groupByPlace, lastCountWords, lastCountedAt, lastCountedByBox, linesOf, missingMoney, partKey, REASON_WORDS, STALE_COUNT_DAYS, type Container, type ContainerLine } from '../../lib/materials/onSite'
import { addContainer, addDelivery, addMovement, addPlace, bookPricesState, jobIdsWithData, jobLedgerCapped, listContainers, listMovements, listPhotos, listPlaces, MOVEMENTS_LIMIT, newId, priceForJob, priceOfJob, rememberPrice, retireContainer, retryBookPrices, setOnSiteErrorHandler, unretireContainer, unsortedContainer, jobLoadState, loadDesk, loadJob } from '../../lib/materials/onSiteStore'
import { BOOK_PRICE_FRESH_DAYS, priceTitle, priceWords } from '../../lib/materials/bookPrice'
import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort, todayYmdInAppTz } from '../../utils/dateUtils'
import { broughtBackWords, UNDO_RETIRE_MS, undoRetireLabel, unretireVerdict } from '../../lib/materials/unretire'
import { RETIRE_ALL_TITLE, retireAllConfirmLabel, retireAllConfirmWords, retireAllOutcomeWords, retireAllPlan, retireAllUndoHeldWords, retireAllUndoneWords, retireAllWords } from '../../lib/materials/retireAll'
import RetiredBoxesFold from '../materials/RetiredBoxesFold'
import { invoiceNumber, landableLines, landedFromInvoice, linePrice, manifestComparison, readInvoiceText, SAMPLE_INVOICE_TEXT, type LoneFigureIs, type ParsedLine } from '../../lib/materials/manifest'
import { deliveryAgainWords, deliveryOutcomeWords, deliveryPartWords, notReadHead, refusedLineWords, LONE_FIGURE_WORDS } from '../../lib/materials/deliveryWords'
import { countedLabel } from '../../lib/batchWords'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { jobMaterialsSummaryFor, staleWords } from '../../lib/materials/onSiteSummary'
import { onSiteJobHead, onSiteJobNumber, onSiteJobWords, type OnSiteJobNamed } from '../../lib/materials/onSiteJobWords'
import { buildDeskPhone, type DeskPhoneFilter } from '../../lib/materials/deskPhone'
import MaterialsDeskPhone from '../materials/MaterialsDeskPhone'
import { SectionPhoneFoot, SectionPhoneMore, SectionPhoneRow } from '../materials/SectionPhoneRow'
import { sectionPhoneLine } from '../materials/sectionPhoneStyles'
import { SECTION_PHONE_PAGE, cannotFindPhoneRow, comparisonPhoneRow, countDiffPhoneRow, deliveryPhoneRow, historyPhoneRow, movementSign, movementWhereWords, pagePhoneRows, quietPartsLabel, splitComparison } from '../../lib/materials/jobSectionsPhone'
import { DESK_PICK_PLACEHOLDER, deskPickOptions } from '../../lib/materials/deskJobPick'
import { SearchableSelect } from '../SearchableSelect'
import { flowFigure, officeFlow } from '../../lib/materials/flowRow'
import { groupDeskBySite, sitePartRows, spellingsWords } from '../../lib/materials/siteRollup'
import { tieCanon } from '../../lib/materials/partTies'
import { usePartTies } from '../../hooks/usePartTies'
import { onHandNames, onHandNameWords } from '../../lib/materials/onSiteNames'
import { useOnSiteSites } from '../../hooks/useOnSiteSites'
import { usePaintedMapsLayer } from '../../hooks/usePaintedMapsLayer'
import { openPaintedMap } from '../../lib/paintedMap/paintedMapDoor'
import SiteMaterialsView from '../materials/SiteMaterialsView'
import { photoMarkWords } from '../../lib/materials/photo'
import { BoxPhotos, CameraGlyph } from '../materials/PhotoPress'
import TakesPanel from '../materials/TakesPanel'
import { takesBefore, takesBeforeLabel, takesOf } from '../../lib/materials/takes'
import { FlowRow, FlowTiles, type FlowPill } from '../materials/FlowRow'
import MaterialsPrintSheet from '../materials/MaterialsPrintSheet'
import { jobPrintSheet } from '../../lib/materials/printSheet'
import { notPrintedRunToPrint, reservedRunToPrint } from '../../lib/materials/reservedPrint'
import { Sheet } from '../tally/OnSiteSheet'
import { AddPartSheet } from '../tally/AddPartSheet'
import { ADD_PART_FAILED, ADD_PART_PRESS, FIRST_PART_COUNT_LABEL, FIRST_PART_NEEDS_WORDS, addBoxWithPartLabel, addPartDoneWords, addPartPressLabel, addPartRows, boxKeptPartHeldWords, boxWithPartDoneWords, firstPartCount, firstPartOf, type AddPartPick } from '../../lib/materials/addPart'
import OnSiteBoxRow from '../tally/OnSiteBoxRow'
import { boxScreenFromMaterials } from '../../lib/materials/boxRow'
import { searchPartsBook } from '../../lib/materials/addPartIo'
import ManifestPrintModal from '../materials/ManifestPrintModal'
import LabelsPrintModal from '../materials/LabelsPrintModal'
import PrintStickersModal, { type StickerRunToPrint } from '../materials/PrintStickersModal'
import ReservedPrintPresses from '../materials/ReservedPrintPresses'
import StickerRunsFold from '../materials/StickerRunsFold'
import StickersOnBoxes from '../materials/StickersOnBoxes'
import { ON_BOXES_LABEL, onBoxesPrefill, onBoxesToast } from '../../lib/materials/stickersOnBoxes'
import OnSiteMoveJobModal from '../materials/OnSiteMoveJobModal'
import { canMoveOnSite, MOVE_JOB_LABEL, MOVE_JOB_WHO, type MoveJobChoice } from '../../lib/materials/onSiteMoveJob'
import BoxNamePreview from '../materials/BoxNamePreview'
import { isOfficeRole } from '../../lib/doorRoles'
import { canMintStickers, PRINT_STICKERS_LABEL, STICKER_MINT_WHO } from '../../lib/materials/stickerRun'
import { BoxWindow } from '../materials/BoxTabs'
import { useChecklistAddModal } from '../../contexts/ChecklistAddModalContext'
import { WHERE_IS_IT_PRESS, whereIsBoxTitle } from '../../lib/materials/whereIsBox'
import { PLACE_WAY_OPEN_PRESS, PLACE_WAY_PAINT_PRESS, PLACE_WAY_TAKE_OFF_PRESS } from '../../lib/materials/placeWay'
import { openPlaceWay, paintPlaceWay, takeOffPlaceWay } from '../materials/placeWayPaint'
import { BOX_KIND_CHOICES, boxKindWords, editBoxTitle, type BoxKindChoice } from '../../lib/materials/editBox'
import { addPressLabel, boxNameVerdict, nextFreeName, siteBoxesFor } from '../../lib/materials/boxName'
import { BOX_LINE_FIELD_LABEL, BOX_LINE_FROM_PARTS, BOX_LINE_MAX, addedLineVerdict, boxLineOf, lineFieldValue, nameWordsNote, type BoxLine } from '../../lib/materials/boxLine'
import { readLastBoxKind, rememberBoxKind } from '../../lib/materials/boxKindMemory'
import { useSiteBoxNames } from '../../hooks/useSiteBoxNames'
import { useJobStickers } from '../../hooks/useJobStickers'
import { reservedLineWords, reservedShortWords, stickerMarksWords } from '../../lib/materials/stickerPlace'
import { formatErrorMessage, errorKindOf } from '../../utils/errorHandling'
import { driveFolderBackfillOutcome, driveFoldersMadeWords, jobDriveLinksPatch, planDriveFolderBackfill, type JobDriveFolders, type JobDriveLinksPatch } from '../../lib/jobs/jobDriveFolders'
import { makeJobDriveFolders } from '../../lib/jobs/jobDriveFoldersIo'
import { MoneyText } from '../Money'

export type MaterialsJob = { id: string; hcp_number: string | null; /** The number the app gave a job with no HCP number (v2.7162): the desk reads the job by it. */ click_number?: string | null; job_name: string | null; customer_name?: string | null; job_address?: string | null; /** The job's Google Drive folder, where its invoices and photos live (jobs_ledger.google_drive_link). */ google_drive_link?: string | null }

/** The Materials page's Print sheet as a job's section takes it (v2.8282): the page says when it is open, the section draws it on the job. */
export type MaterialsPrintSheetDoor = { open: boolean; onClose: () => void; /** Print for another job: the page opens what its Print labels press opens. */ onAnotherJob: () => void }

type Props = {
  jobs: MaterialsJob[]
  byUserId: string | null
  byName: string
  onOpenJobDetail: (jobId: string) => void
  /** The desk's Drive-folder backfill, which plans over `jobs` as the live jobs. Off where `jobs` is every job (the Materials page's mount). */
  driveBackfill?: boolean
  /** A row's doors on the desk (the Materials page's mount): Labels for the job's boxes, and the job on the phone screen. */
  rowDoors?: { onLabels: (jobId: string) => void }
  /** The signed-in role (punch list #329, v2.7272): Print future stickers is live for the roles `sticker_can_mint` allows and dead with its reason for the rest. */
  role?: string | null
  /** A phone on the Materials page (v2.8282): a job's section is drawn for one, and its print presses live in the page's Print sheet. Off on Jobs → Materials, which has no such sheet. */
  phone?: boolean
  printSheet?: MaterialsPrintSheetDoor
}

const BLUE = '#2563eb'
/** The green pill's views: the list of boxes, the parts across them, the map. */
const ON_SITE_VIEWS = ['list', 'parts', 'map'] as const
/** Unsorted has no line of its own: its row reads its parts. */
const NO_BOX_LINE: BoxLine = { text: '', by: 'none' }
const btn: CSSProperties = { minHeight: 36, padding: '0 0.75rem', borderRadius: 8, borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', font: 'inherit', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }
const btnPrimary: CSSProperties = { ...btn, background: BLUE, borderColor: BLUE, color: '#fff' }
/** A quiet press (v2.7305): a line of words under a list, for a rare act — the whole-job move. Dead, it keeps the muted colour and loses its underline. */
/** The job's number in the page's head, the press that opens the job window: the head's own type, with the dotted line a box's name wears. */
const headPress: CSSProperties = { font: 'inherit', color: 'var(--text-strong)', background: 'none', border: 'none', padding: 0, margin: 0, cursor: 'pointer', textAlign: 'left', textDecoration: 'underline', textDecorationStyle: 'dotted', textDecorationColor: 'var(--border-strong)', textUnderlineOffset: '0.2em' }
const quietPress: CSSProperties = { background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer', textDecoration: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: '0.2em', textAlign: 'left' }
const quietPressDead: CSSProperties = { ...quietPress, color: 'var(--text-muted)', cursor: 'default', textDecoration: 'none' }
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.8rem' }
/** History's two filters on a phone (v2.8292): a thumb's height, side by side on a row of their own under the heading. */
const HISTORY_FILTER_PHONE: CSSProperties = { minHeight: 40, flex: '1 1 45%', minWidth: 0, marginLeft: 0, fontSize: '0.875rem' }
/** A delivery line on the table with the id its Delivered row lands under (v2.7267). */
type DeliveryLine = ParsedLine & { id: string }
const sec: CSSProperties = { background: 'var(--surface)', borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)', borderRadius: 10, overflowX: 'auto', overflowY: 'hidden', minWidth: 0 }
const secH: CSSProperties = { margin: 0, padding: '0.6rem 0.9rem', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-strong)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }
const th: CSSProperties = { textAlign: 'left', padding: '0.4rem 0.6rem', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }
const td: CSSProperties = { padding: '0.28rem 0.6rem', fontSize: '0.85rem', borderBottom: '1px solid var(--border)', verticalAlign: 'middle' }
const num: CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const chip = (tone: 'amber' | 'red' | 'green' | 'blue' | 'dim'): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  padding: '0 0.45rem',
  borderRadius: 999,
  fontSize: '0.72rem',
  fontWeight: 600,
  borderWidth: 1,
  borderStyle: 'solid',
  whiteSpace: 'nowrap',
  ...(tone === 'amber' ? { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)', borderColor: 'var(--text-amber-800)' } : tone === 'red' ? { background: 'var(--bg-red-100)', color: 'var(--text-red-700)', borderColor: 'var(--text-red-700)' } : tone === 'green' ? { background: 'var(--bg-green-100)', color: 'var(--text-green-700)', borderColor: 'var(--text-green-700)' } : tone === 'blue' ? { background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', borderColor: 'var(--text-blue-700)' } : { color: 'var(--text-muted)', borderColor: 'var(--border)' }),
})

function money(n: number): string {
  return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
/** A day and a time small enough that two lines sit in one row's height, or inline after a name. */
function Stamp({ iso, inline }: { iso: string; inline?: boolean }) {
  const d = new Date(iso)
  const day = d.toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' })
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  if (inline) return <span style={{ ...muted, fontSize: '0.72rem' }}>{day} {time}</span>
  return <span style={{ display: 'inline-grid', lineHeight: 1.1, fontSize: '0.72rem', color: 'var(--text-700)', textAlign: 'right' }}><span>{day}</span><span style={muted}>{time}</span></span>
}
/** Dollars at full size, cents smaller: $444<small>.95</small>. For a label or a cell; `money()` for a sentence. */
function Money({ n }: { n: number }) {
  const s = money(n)
  const dot = s.lastIndexOf('.')
  return (
    <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {s.slice(0, dot)}
      <span style={{ fontSize: '0.72em', opacity: 0.85 }}>{s.slice(dot)}</span>
    </span>
  )
}
function when(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}
function jobLabel(j: MaterialsJob | undefined, id: string): string {
  if (!j) return `job ${id.slice(0, 8)}`
  return onSiteJobWords(j)
}
/** A line's price on its job: the job's site's answers and ties are in the rule (punch list #342). */
function unitPrice(jobId: string, line: Pick<ContainerLine, 'partKey'>): number | null {
  return priceOfJob(jobId, line.partKey)
}
/** Beside a priced figure: where the price came from and the day it was checked (call 5); amber when the book's check is older than 90 days. */
function PriceChip({ jobId, partKey: key }: { jobId: string; partKey: string }) {
  const pick = priceForJob(jobId, key)
  if (!pick) return null
  const today = todayYmdInAppTz()
  return <span style={chip(pick.stale ? 'amber' : 'dim')} title={priceTitle(pick, today)}>{priceWords(pick, today)}</span>
}
/** The parts book's read failed: the money reads the invoice prices alone until a retry succeeds. */
function BookPricesLine() {
  const { error, loading } = bookPricesState()
  if (!error) return null
  return (
    <div style={{ ...muted, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', padding: '0 0.9rem 0.5rem' }}>
      <span>The parts book’s prices could not be read: {error} The money reads the invoice prices alone.</span>
      <button type="button" style={{ ...btn, minHeight: 28, fontSize: '0.75rem' }} disabled={loading} onClick={() => void retryBookPrices()}>{loading ? 'Reading…' : 'Read the parts book again'}</button>
    </div>
  )
}

export default function JobsMaterialsTab({ jobs, byUserId, byName, onOpenJobDetail, driveBackfill = true, rowDoors, role = null, phone = false, printSheet }: Props) {
  /** The Open a job pick's wrapper: the empty state's press puts the focus on its trigger. */
  const openJobRef = useRef<HTMLDivElement>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  useOnSiteStoreVersion()
  const { showToast } = useToastContext()
  useEffect(() => { setOnSiteErrorHandler((m, tone) => showToast(m, tone)) }, [showToast])
  const desk = useOnSiteDesk()
  const jobId = searchParams.get('job')
  /** A site's materials on one screen (punch list #330): `?site=<development id>`, a state of the desk. */
  const siteId = searchParams.get('site')
  const now = new Date()
  const setJob = (id: string | null) =>
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      if (id) next.set('job', id)
      else next.delete('job')
      next.delete('site')
      return next
    })
  const setSite = (id: string | null) =>
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      if (id) next.set('site', id)
      else next.delete('site')
      next.delete('job')
      return next
    })

  const withData = jobIdsWithData()
  const sites = useOnSiteSites(withData, desk.loaded)
  // A job the page's list does not hold (paid in full, closed) is read by id, so the desk still names it.
  const [extraJobs, setExtraJobs] = useState<MaterialsJob[]>([])
  const withDataKey = withData.join('|')
  useEffect(() => {
    const missing = withDataKey.split('|').filter((id) => id && !jobs.some((j) => j.id === id) && !extraJobs.some((j) => j.id === id))
    if (missing.length === 0) return
    void supabase
      .from('jobs_ledger')
      .select('id, hcp_number, click_number, job_name, job_address, google_drive_link')
      .in('id', missing)
      .then(({ data }) => {
        if (data && data.length) setExtraJobs((prev) => [...prev, ...(data as MaterialsJob[]).filter((d) => !prev.some((p) => p.id === d.id))])
      })
  }, [jobs, extraJobs, withDataKey])
  /** The links the Drive-folders press wrote this visit, by job (v2.6054): the page's list is read once, so the desk and the job view patch their copy. */
  const [madeLinks, setMadeLinks] = useState<Record<string, JobDriveLinksPatch>>({})
  /** The desk's whole-job move (v2.7305): opened from a site row that holds more than one job with boxes, the source picked from that site's jobs. */
  const [deskMove, setDeskMove] = useState<{ sources: MoveJobChoice[] } | null>(null)
  /** The phone's desk (v2.8291): which of its three figures is narrowing the list. A visit's state, never kept. */
  const [deskFilter, setDeskFilter] = useState<DeskPhoneFilter>('all')
  const canMove = canMoveOnSite(role)
  const onFoldersMade = (id: string, patch: JobDriveLinksPatch) => setMadeLinks((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  const withLinks = (j: MaterialsJob): MaterialsJob => (madeLinks[j.id] ? { ...j, ...madeLinks[j.id] } : j)
  const allJobs = [...jobs, ...extraJobs].map(withLinks)
  /** Every job the page knows, named as the desk names it, for the move window's same-site list and search. */
  const moveJobs: MoveJobChoice[] = allJobs.map((j) => ({ id: j.id, label: jobLabel(j, j.id) }))

  /** A job's page on this same mount, as a link: the tab stays, the site goes. */
  const jobHref = (id: string) => {
    const next = new URLSearchParams(searchParams)
    next.delete('site')
    next.set('job', id)
    return `?${next.toString()}`
  }

  if (siteId && !jobId) {
    const siteJobs = withData.filter((id) => sites.siteOfJob.get(id) === siteId).map((id) => ({ id, label: jobLabel(allJobs.find((j) => j.id === id), id) }))
    return (
      <div style={{ display: 'grid', gap: '0.9rem' }}>
        <OfflineRetryPanel failure={desk.error ? recoveryFailureFromError(desk.raw, 'The materials desk did not load.') : null} onRetry={desk.retry} surface="materials-site" idempotent />
        {/* A read that failed is not an empty site (v2.7175): which job is on which site, and each job's own boxes. */}
        <OfflineRetryPanel failure={sites.failed ? recoveryFailureFromError(sites.failed, SITE_NOT_LOADED_WORDS, SITE_NOT_LOADED_WORDS) : null} onRetry={sites.retry} surface="materials-site-jobs" offlineMessage={SITE_NOT_LOADED_WORDS} idempotent />
        <OnSiteJobsNotLoaded jobIds={siteJobs.map((j) => j.id)} surface="materials-site-job" />
        {sites.failed && siteJobs.length === 0 ? null : (
        <SiteMaterialsView
          site={{ id: siteId, name: sites.siteNames.get(siteId) ?? 'This site' }}
          jobs={siteJobs}
          showMoney
          onBack={() => setSite(null)}
          backLabel="Materials desk"
          boxHref={jobHref}
          developmentHref={`/developments/${siteId}`}
          canTie
          canSeePeople={isOfficeRole(role)}
          canAnswerPresses={role === 'dev'}
          canSetLedgerValue={role === 'dev' || role === 'controller'}
          byName={byName}
          loading={(desk.loading && !desk.loaded) || !sites.loaded}
        />
        )}
      </div>
    )
  }

  if (!jobId) {
    // A job whose own read failed keeps its reason (v2.7175): its row says so in place of figures, which would read as a job with nothing on site.
    const rows = withData.map((id) => {
      const st = jobLoadState(id)
      // A lost signal reads the read's own sentence; the store's says *nothing was saved*, which is a write's.
      return { id, job: allJobs.find((j) => j.id === id), sum: jobMaterialsSummaryFor(id, now), failed: st.error ? (errorKindOf(st.raw) === 'network' ? OFFLINE_READ_MESSAGE : st.error) : null }
    })
    rows.sort((a, b) => Number(Boolean(b.failed)) - Number(Boolean(a.failed)) || b.sum.missingMoneyWeek - a.sum.missingMoneyWeek || b.sum.missingLines - a.sum.missingLines || b.sum.stale.length - a.sum.stale.length)
    const groups = groupDeskBySite(rows.map((r) => r.id), sites.siteOfJob, sites.siteNames)
    const anySite = groups.some((g) => g.kind === 'site')
    const rowOf = (id: string) => rows.find((r) => r.id === id)!
    const cols = rowDoors ? 7 : 6
    /** Open a job (v2.7310): the searchable list, the jobs with a box first. On a phone it is a full-width press that says its own name. */
    const openJobPick = (
      <div ref={openJobRef} data-testid="materials-open-job" style={{ minWidth: 0, width: phone ? '100%' : 'min(100%, 420px)' }}>
        <SearchableSelect
          value=""
          onChange={(v) => { if (v) setJob(v) }}
          options={deskPickOptions(jobs, rows.map((r) => r.id))}
          placeholder={phone ? 'Open a job' : 'Choose…'}
          listAriaLabel="Open a job"
          searchPlaceholder={DESK_PICK_PLACEHOLDER}
          listMaxHeightPx={360}
          fillViewportHeight
          listMinWidthPx={320}
          listOptionPadding={phone ? '0.6rem 0.7rem' : '0.4rem 0.6rem'}
          listOptionFontSize={phone ? '0.9rem' : '0.85rem'}
          triggerMinHeightPx={phone ? 44 : 36}
          triggerStyle={phone ? { font: 'inherit', padding: '0 0.75rem', fontWeight: 600, color: 'var(--text-link)', borderRadius: 10 } : { font: 'inherit', padding: '0 0.5rem' }}
        />
      </div>
    )
    // Whether the desk may say how many jobs hold a container (finding 971). Until its read has come back once, no
    // rows means not read, not none: the count and *No job has a container yet* wait, and the loading line or the
    // read's failure stands alone. Rows already in hand are said as they are.
    const deskRead = desk.loaded || rows.length > 0
    if (phone) {
      // A phone (v2.8291): the desk's own figures, laid out for a thumb by `buildDeskPhone`. Three tiles stand where
      // the heading's sentence was, and a row is one press that opens its job. A row's Labels press is in the job's
      // Print sheet, and the whole-job move is under the job's boxes, so neither is drawn here.
      const model = buildDeskPhone({
        jobs: rows.map((r) => {
          const named: OnSiteJobNamed | undefined = r.job
          return {
            id: r.id,
            number: onSiteJobNumber(r.job),
            name: r.job ? (named?.job_name ?? '').trim() || (named?.customer_name ?? '').trim() : `job ${r.id.slice(0, 8)}`,
            boxes: r.sum.containers,
            places: listPlaces(r.id).length,
            due: r.sum.stale.length,
            dueWords: staleWords(r.sum.stale),
            missingLines: r.sum.missingLines,
            missingUnpricedLines: r.sum.missingUnpricedLines,
            missingMoney: r.sum.missingMoneyWeek,
            credits: r.sum.credits,
            failed: r.failed,
          }
        }),
        groups,
        filter: deskFilter,
      })
      return (
        <div style={{ display: 'grid', gap: '0.9rem', minWidth: 0 }} aria-label="Materials desk">
          {desk.loading && !desk.loaded ? <span style={muted}>Loading…</span> : null}
          <OfflineRetryPanel failure={desk.error ? recoveryFailureFromError(desk.raw, 'The materials desk did not load.') : null} onRetry={desk.retry} surface="materials-desk" idempotent />
          <OfflineRetryPanel failure={sites.failed ? recoveryFailureFromError(sites.failed, SITES_NOT_LOADED_WORDS, SITES_NOT_LOADED_WORDS) : null} onRetry={sites.retry} surface="materials-desk-sites" offlineMessage={SITES_NOT_LOADED_WORDS} idempotent />
          {rows.length === 0
            ? (deskRead ? <EmptyState compact main="No job has a container yet." next={{ label: 'Open a job', onPress: () => openJobRef.current?.querySelector('button')?.focus() }} tail="below, then add its first container." /> : null)
            : <MaterialsDeskPhone model={model} onFilter={setDeskFilter} onOpenJob={setJob} onOpenSite={setSite} onReadAgain={(id) => void loadJob(id, { force: true })} />}
          {openJobPick}
        </div>
      )
    }
    return (
      <div style={{ display: 'grid', gap: '0.9rem' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Materials desk</h2>
          {desk.loading && !desk.loaded ? <span style={muted}>Loading…</span> : null}
          <span style={muted}>{deskRead ? `${rows.length} ${rows.length === 1 ? 'job' : 'jobs'} with containers · ` : ''}what is on every site, what went missing this week, which containers have not been counted in {STALE_COUNT_DAYS} days</span>
        </div>
        <OfflineRetryPanel failure={desk.error ? recoveryFailureFromError(desk.raw, 'The materials desk did not load.') : null} onRetry={desk.retry} surface="materials-desk" idempotent />
        <OfflineRetryPanel failure={sites.failed ? recoveryFailureFromError(sites.failed, SITES_NOT_LOADED_WORDS, SITES_NOT_LOADED_WORDS) : null} onRetry={sites.retry} surface="materials-desk-sites" offlineMessage={SITES_NOT_LOADED_WORDS} idempotent />
        <div style={sec}>
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr><th style={{ ...th, minWidth: 240 }}>Job</th><th style={{ ...th, ...num }}>Containers</th><th style={{ ...th, ...num }}>On site, lines</th><th style={{ ...th, ...num }}>Missing this week</th><th style={th}>Counts</th><th style={{ ...th, ...num }}>Credits due</th>{rowDoors ? <th style={th} aria-label="Doors"></th> : null}</tr></thead>
            <tbody>
              {rows.length === 0 ? !deskRead ? null : (
                // The table is wider than a phone: the words keep to the screen's width and stay at its left as the table slides.
                <tr><td style={td} colSpan={cols}><div data-testid="materials-desk-empty" style={{ position: 'sticky', left: 0, width: 'min(100%, calc(100vw - 3rem))' }}><EmptyState compact main="No job has a container yet." next={{ label: 'Open a job', onPress: () => openJobRef.current?.querySelector('button')?.focus() }} tail="below, then add its first container." /></div></td></tr>
              ) : groups.flatMap((g, gi) => {
                const jobRow = (r: (typeof rows)[number], under: boolean) => r.failed ? (
                  <tr key={r.id} data-job-not-loaded={r.id} style={{ background: 'var(--bg-amber-100)' }}>
                    <td style={{ ...td, ...(under ? { paddingLeft: '1.6rem' } : {}), fontWeight: under ? 600 : 700 }}>{jobLabel(r.job, r.id)}</td>
                    <td style={td} colSpan={cols - 1}>
                      <span style={{ display: 'inline-flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--text-amber-700)', fontWeight: 600 }}>{deskRowNotLoadedWords(r.failed)}</span>
                        <button type="button" style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500 }} onClick={() => void loadJob(r.id, { force: true })} aria-label={`Read ${jobLabel(r.job, r.id)} again`}>Read again</button>
                      </span>
                    </td>
                  </tr>
                ) : (
                  <tr key={r.id} style={r.sum.missingLines > 0 ? { background: 'var(--bg-amber-100)' } : under ? { background: 'var(--bg-subtle)' } : undefined}>
                  <td style={{ ...td, ...(under ? { paddingLeft: '1.6rem' } : {}) }}><button type="button" style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: under ? 600 : 700, color: 'var(--text-link)', cursor: 'pointer', textAlign: 'left' }} onClick={() => setJob(r.id)}>{jobLabel(r.job, r.id)}</button></td>
                  <td style={{ ...td, ...num }}>{r.sum.containers}{listPlaces(r.id).length > 1 ? <span style={muted}> · {listPlaces(r.id).length} places</span> : null}</td>
                  <td style={{ ...td, ...num }}>{r.sum.onSiteLines}</td>
                  <td style={{ ...td, ...num, fontWeight: r.sum.missingLines > 0 ? 700 : 400 }}><Money n={r.sum.missingMoneyWeek} />{missingWeekNote(r.sum.missingLines, r.sum.missingUnpricedLines) ? <div style={{ fontSize: '0.72rem', fontWeight: 600, color: missingWeekIsPartial(r.sum.missingLines, r.sum.missingUnpricedLines) ? 'var(--text-amber-700)' : 'var(--text-muted)' }} data-missing-note>{missingWeekNote(r.sum.missingLines, r.sum.missingUnpricedLines)}</div> : null}</td>
                  <td style={td}>{r.sum.stale.length === 0 ? <span style={chip('green')}>all this fortnight</span> : <span style={chip('amber')} title={r.sum.stale.map((c) => `${c.label} ${lastCountedAt(listMovements(r.id), c.id) ? `${daysSince(lastCountedAt(listMovements(r.id), c.id)!.at, now)} d` : 'never'}`).join(' · ')}>{staleWords(r.sum.stale)}</span>}</td>
                  <td style={{ ...td, ...num }}>{r.sum.credits}</td>
                  {rowDoors ? (
                    <td style={{ ...td, whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <span style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                        <button type="button" style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500 }} disabled={!listContainers(r.id).some((c) => !c.retiredAt && c.kind !== 'unsorted')} onClick={() => rowDoors.onLabels(r.id)} aria-label={`Print labels for ${jobLabel(r.job, r.id)}`}>Labels</button>
                        <Link to={`/tally?tab=on-site&job=${r.id}`} style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500, textDecoration: 'none' }}>Open on the phone screen</Link>
                      </span>
                    </td>
                  ) : null}
                </tr>
                )
                if (g.kind === 'job') {
                  const firstLoose = anySite && groups.findIndex((x) => x.kind === 'job') === gi
                  return [
                    ...(firstLoose ? [<tr key="not-on-a-site"><td style={{ ...td, ...muted, fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', background: 'var(--bg-muted)' }} colSpan={cols}>Not on a site</td></tr>] : []),
                    jobRow(rowOf(g.jobId), false),
                  ]
                }
                // A site (punch list #330): one row with its jobs' totals, opening the site's screen; its jobs sit under it.
                const members = g.jobIds.map(rowOf)
                const notLoaded = members.filter((r) => r.failed).length
                const boxes = members.reduce((n, r) => n + r.sum.containers, 0)
                const lines = members.reduce((n, r) => n + r.sum.onSiteLines, 0)
                const missing = members.reduce((n, r) => n + r.sum.missingMoneyWeek, 0)
                const missingLines = members.reduce((n, r) => n + r.sum.missingLines, 0)
                const missingUnpriced = members.reduce((n, r) => n + r.sum.missingUnpricedLines, 0)
                const stale = members.reduce((n, r) => n + r.sum.stale.length, 0)
                const credits = members.reduce((n, r) => n + r.sum.credits, 0)
                return [
                  <tr key={`site:${g.siteId}`} data-site-row={g.siteId} style={missingLines > 0 ? { background: 'var(--bg-amber-100)' } : undefined}>
                    <td style={td}>
                      <button type="button" style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 800, color: 'var(--text-link)', cursor: 'pointer', textAlign: 'left' }} onClick={() => setSite(g.siteId)} title="Everything on this site on one screen, across its jobs">{g.name}</button>
                      <span style={muted}> · {members.length === 1 ? '1 job' : `${members.length} jobs`} · the whole site</span>
                      {notLoaded > 0 ? <span style={{ color: 'var(--text-amber-700)', fontWeight: 600 }}> · {deskJobsNotLoadedWords(notLoaded)}</span> : null}
                      {/* Two jobs hold this site's boxes (v2.7305): the office's press for moving everything one holds to the other, choosing both from the site's jobs. */}
                      {(() => {
                        const sources = members.filter((r) => !r.failed && r.sum.containers > 0).map((r) => ({ id: r.id, label: jobLabel(r.job, r.id) }))
                        if (sources.length < 2) return null
                        return <div><button type="button" style={canMove ? quietPress : quietPressDead} disabled={!canMove} aria-disabled={!canMove} title={canMove ? `Everything one of ${g.name}’s jobs holds on site moved to another of its jobs, every box keeping its code` : MOVE_JOB_WHO} aria-label={canMove ? undefined : `${MOVE_JOB_LABEL} ${MOVE_JOB_WHO}`} onClick={() => setDeskMove({ sources })} data-testid="materials-site-move-job">{MOVE_JOB_LABEL}</button>{canMove ? null : <span style={muted}> {MOVE_JOB_WHO}</span>}</div>
                      })()}
                    </td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{boxes}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{lines}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}><Money n={missing} />{missingWeekNote(missingLines, missingUnpriced) ? <div style={{ fontSize: '0.72rem', fontWeight: 600, color: missingWeekIsPartial(missingLines, missingUnpriced) ? 'var(--text-amber-700)' : 'var(--text-muted)' }} data-missing-note>{missingWeekNote(missingLines, missingUnpriced)}</div> : null}</td>
                    <td style={td}>{stale === 0 ? <span style={chip('green')}>all this fortnight</span> : <span style={chip('amber')}>{stale} due a count</span>}</td>
                    <td style={{ ...td, ...num }}>{credits}</td>
                    {rowDoors ? <td style={td}></td> : null}
                  </tr>,
                  ...members.map((r) => jobRow(r, true)),
                ]
              })}
            </tbody>
          </table>
        </div>
        {/* With no job in hand yet the card would say *Every live job has a Drive folder* of none (finding 971). */}
        {driveBackfill && jobs.length > 0 ? <DriveFolderBackfill jobs={jobs.map(withLinks)} onFoldersMade={onFoldersMade} onOpenJobDetail={onOpenJobDetail} showToast={showToast} /> : null}
        {deskMove ? <OnSiteMoveJobModal sourceJobId={null} sourceChoices={deskMove.sources} jobs={moveJobs} siteOfJob={sites.siteOfJob} role={role} onClose={() => setDeskMove(null)} onMoved={(_from, _to, words) => { showToast(words, 'success'); void loadDesk({ force: true, quiet: true }) }} /> : null}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* v2.7310: a searchable list in place of the native select, which could only scroll; the jobs with a box first. */}
          <span style={muted}>Open a job</span>
          {openJobPick}
        </div>
      </div>
    )
  }

  return <JobView jobId={jobId} siteId={sites.siteOfJob.get(jobId) ?? null} siteName={sites.siteNames.get(sites.siteOfJob.get(jobId) ?? '') ?? null} onOpenSite={setSite} job={allJobs.find((j) => j.id === jobId)} byUserId={byUserId} byName={byName} onBack={() => setJob(null)} onOpenJobDetail={onOpenJobDetail} onFoldersMade={onFoldersMade} showToast={showToast} role={role} moveJobs={moveJobs} siteOfJob={sites.siteOfJob} phone={phone} printSheet={printSheet} />
}

type ToastTone = 'success' | 'info' | 'warning' | 'error'

/**
 * The desk's backfill (v2.6054): the app makes the Drive folders of every live job without one, as a batch that acts
 * on what is clean and lists what it held (`planDriveFolderBackfill`): a job whose link is not a folder is held with
 * the reason and its door, the run keeps going past a job that fails and names it afterwards with its reason.
 */
function DriveFolderBackfill({ jobs, onFoldersMade, onOpenJobDetail, showToast }: { jobs: MaterialsJob[]; onFoldersMade: (id: string, patch: JobDriveLinksPatch) => void; onOpenJobDetail: (id: string) => void; showToast: (m: string, t: ToastTone) => void }) {
  const plan = planDriveFolderBackfill(jobs)
  type Row = { job: MaterialsJob; why: string }
  const [run, setRun] = useState<{ total: number; done: number; failed: Row[]; closed: Row[]; running: boolean } | null>(null)
  const start = async () => {
    const ready = plan.ready
    if (ready.length === 0 || run?.running) return
    let done = 0
    const failed: Row[] = []
    const closed: Row[] = []
    setRun({ total: ready.length, done, failed, closed, running: true })
    for (const job of ready) {
      try {
        const r = await makeJobDriveFolders(job.id)
        onFoldersMade(job.id, jobDriveLinksPatch(r))
        done += 1
        const hold = driveFoldersMadeWords(r).hold
        if (hold) closed.push({ job, why: hold })
      } catch (e) {
        failed.push({ job, why: formatErrorMessage(e, 'The folders were not made.') })
      }
      setRun({ total: ready.length, done, failed: [...failed], closed: [...closed], running: true })
    }
    setRun({ total: ready.length, done, failed, closed, running: false })
    const outcome = driveFolderBackfillOutcome(done, failed.length)
    showToast(outcome.line, outcome.tone)
  }
  const outcome = run && !run.running ? driveFolderBackfillOutcome(run.done, run.failed.length) : null
  const quiet: CSSProperties = { ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500 }
  const rowList = (rows: Row[]) => (
    <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.25rem' }}>
      {rows.map(({ job, why }) => (
        <li key={job.id} style={{ fontSize: '0.85rem' }}>
          <span style={{ fontWeight: 600 }}>{jobLabel(job, job.id)}</span> <span style={muted}>· {why}</span>{' '}
          <button type="button" style={quiet} onClick={() => onOpenJobDetail(job.id)}>Open the job</button>
        </li>
      ))}
    </ul>
  )
  return (
    <div style={sec}>
      <h5 style={secH}>Drive folders<span style={{ marginLeft: 'auto', fontWeight: 500, fontSize: '0.75rem', color: 'var(--text-muted)' }}>The app makes every live job’s folders under Jobs, so nobody makes them by hand and photos can file.</span></h5>
      <div style={{ padding: '0.75rem 0.9rem', display: 'grid', gap: '0.5rem' }}>
        {plan.ready.length === 0 && plan.held.length === 0 ? (
          <p style={{ ...muted, margin: 0 }}>Every live job has a Drive folder.</p>
        ) : (
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" style={{ ...btnPrimary, ...(plan.words.dead ? { opacity: 0.45 } : {}) }} disabled={plan.words.dead || !!run?.running} onClick={() => void start()}>
              {run?.running ? `Making folders… ${run.done + run.failed.length} of ${run.total}` : plan.words.button}
            </button>
            <span style={muted}>{plan.words.foot ?? 'Each job gets its folder under Jobs with Customer Pictures, Plans and Team only inside.'}</span>
          </div>
        )}
        {plan.held.length > 0 ? rowList(plan.held) : null}
        {outcome?.head && run ? (
          <>
            <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-amber-800)' }}>{outcome.head}</p>
            {rowList(run.failed)}
          </>
        ) : null}
        {run && !run.running && run.closed.length > 0 ? (
          <>
            <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-amber-800)' }}>{run.closed.length === 1 ? '1 job got its folders but keeps one the app cannot write in.' : `${run.closed.length} jobs got their folders but keep one the app cannot write in.`}</p>
            {rowList(run.closed)}
          </>
        ) : null}
      </div>
    </div>
  )
}

function JobView({ jobId, siteId, siteName, onOpenSite, job, byUserId, byName, onBack, onOpenJobDetail, onFoldersMade, showToast, role, moveJobs, siteOfJob, phone, printSheet }: { phone: boolean; printSheet: MaterialsPrintSheetDoor | undefined; jobId: string; /** The job's site (punch list #330), when it is on one: By part reads the names joined there, and a line leads to the whole site. */ siteId: string | null; siteName: string | null; onOpenSite: (siteId: string) => void; job: MaterialsJob | undefined; byUserId: string | null; byName: string; onBack: () => void; onOpenJobDetail: (id: string) => void; onFoldersMade: (id: string, patch: JobDriveLinksPatch) => void; showToast: (m: string, t: ToastTone) => void; role: string | null; /** Every job the page knows and which site each is on (v2.7305), for the move window's same-site list and search. */ moveJobs: MoveJobChoice[]; siteOfJob: ReadonlyMap<string, string | null> }) {
  const now = new Date()
  const containers = listContainers(jobId).filter((c) => !c.retiredAt)
  const movements = listMovements(jobId)
  const places = listPlaces(jobId)
  const photos = listPhotos(jobId)
  const lines = containerLines(movements)
  const diffs = countDiffs(movements)
  const sum = jobMaterialsSummaryFor(jobId, now)
  /** The names this job already holds (punch list #330): a delivery line's Part box offers them as the office types, so an invoice's wording lands on the line the crew counts. */
  const namesListId = `on-site-names-${jobId}`
  const knownNames = onHandNames(lines, containers)
  const [section, setSection] = useState<'onsite' | 'missing' | 'deliveries' | 'history'>('onsite')
  /** Take from a box (v2.7828): the box whose takes History is narrowed to, set by a short count's press. */
  const [takesBox, setTakesBox] = useState<string | null>(null)
  /** The green pill's two views: the list of boxes, or the site map (#209: the map is a view of On site, not a fifth step). */
  const [onSiteView, setOnSiteView] = useState<'list' | 'parts' | 'map'>('list')
  // By part (punch list #330): this job's parts as the site's screen rolls them up, with the names a person joined there.
  const partTies = usePartTies(siteId ? { developmentId: siteId } : { jobId })
  const priceOf = (key: string) => priceOfJob(jobId, key)
  const flow = officeFlow(containers, movements, now, priceOf)
  const load = useOnSiteJob(jobId)
  /** The On site list narrowed to what needs a hand: boxes due a count, boxes with a Can't find since their last count. */
  const [onSiteFilter, setOnSiteFilter] = useState<'all' | 'due' | 'cannot'>('all')
  // The manifest: an invoice's text pasted, read into lines, looked over once, landed as a delivery into Unsorted.
  const [invoiceText, setInvoiceText] = useState('')
  const [invoiceNo, setInvoiceNo] = useState('')
  /** Each line carries the id its row lands under (v2.7267), minted when read, so a line sent again is the same row and counts once. */
  const [parsed, setParsed] = useState<DeliveryLine[] | null>(null)
  /** The office's line-by-line answer when not every line landed (v2.7267): what landed, and each refused line's reason by its id. */
  const [answered, setAnswered] = useState<{ source: string; landedIds: string[]; refused: Map<string, string> } | null>(null)
  /** The pasted lines that hold a number and a word and did not read: listed, never dropped in silence. */
  const [notRead, setNotRead] = useState<string[]>([])
  /** What the one figure on a line is, for this paste: the office says, the reader does not guess. */
  const [loneIs, setLoneIs] = useState<LoneFigureIs | null>(null)
  const [landing, setLanding] = useState(false)
  const confirmDialog = useConfirmDialog()
  const { showActionToast } = useToastContext()
  // Send someone to it (punch list #372, step 5): the New task window, where the app has one mounted.
  const addTask = useChecklistAddModal()
  /**
   * Retire every box on this job (v2.7303, the owner's ask of 2026-11-14): the empty boxes go, each box with parts stays
   * with its reason, the press keeps going past a box that fails, and the toast carries Undo for a minute as the phone's
   * Retire does. The office's refusal of a write comes back through the store's own toast, as every press's does.
   */
  const retirePlan = retireAllPlan(containers, lines)
  const retireWords = retireAllWords(retirePlan)
  const onRetireAll = async () => {
    const plan = retireAllPlan(listContainers(jobId), lines)
    if (plan.go.length === 0) return
    if (!(await confirmDialog({ title: RETIRE_ALL_TITLE, message: retireAllConfirmWords(plan), confirmLabel: retireAllConfirmLabel(plan) }))) return
    const retired: Container[] = []
    const failed: Array<{ box: Container; reason: string }> = []
    for (const box of plan.go) {
      try {
        retireContainer(box.id)
        retired.push(box)
      } catch (e) {
        failed.push({ box, reason: formatErrorMessage(e, 'It did not save.') })
      }
    }
    const words = retireAllOutcomeWords({ retired, held: plan.held, failed })
    if (retired.length === 0) {
      showToast(words.line, words.tone)
      return
    }
    showActionToast(words.line, {
      label: undoRetireLabel,
      onClick: () => {
        const all = listContainers(jobId)
        const back: Container[] = []
        const refused: Array<{ box: Container; words: string }> = []
        for (const box of retired) {
          const v = unretireVerdict(all, box.id)
          if (v.ok) {
            unretireContainer(box.id)
            back.push(box)
          } else refused.push({ box, words: v.words })
        }
        if (back.length > 0) showToast(retireAllUndoneWords(back.length), 'success')
        if (refused.length > 0) showToast(retireAllUndoHeldWords(refused), 'warning')
      },
    }, { durationMs: UNDO_RETIRE_MS, type: words.tone })
  }
  const [pasteOpen, setPasteOpen] = useState(false)
  const [agentOpen, setAgentOpen] = useState(false)
  /** The job's Drive folder: where the invoice goes, as every job file does (#164). The app reads it from there. */
  const driveLink = (job?.google_drive_link ?? '').trim()
  const driveIsFolder = /drive\.google\.com\/drive\/(u\/\d+\/)?folders\//.test(driveLink)
  /** The press that makes the job's Drive folders (v2.6054): the app makes them under Jobs and records the links on the job. */
  const [makingFolders, setMakingFolders] = useState(false)
  const [madeFolders, setMadeFolders] = useState<JobDriveFolders | null>(null)
  const makeFolders = async () => {
    if (makingFolders) return
    setMakingFolders(true)
    try {
      const r = await makeJobDriveFolders(jobId)
      setMadeFolders(r)
      onFoldersMade(jobId, jobDriveLinksPatch(r))
      showToast(driveFoldersMadeWords(r).line, 'success')
    } catch (e) {
      showToast(formatErrorMessage(e, 'The folders were not made.'), 'error')
    } finally {
      setMakingFolders(false)
    }
  }
  const madeWords = madeFolders ? driveFoldersMadeWords(madeFolders) : null
  const comparison = manifestComparison(movements, priceOf)
  const boxCount = containers.filter((c) => c.kind !== 'unsorted').length
  const cannotBoxes = containers.filter((c) => c.kind !== 'unsorted' && linesOf(lines, c.id).some((l) => l.cannotFindSinceCount > 0))
  const shownContainers = onSiteFilter === 'all' ? containers : onSiteFilter === 'due' ? containers.filter((c) => sum.stale.some((s) => s.id === c.id)) : cannotBoxes
  /** One row per invoice or PO that landed: the Delivered rows with a source, newest first. */
  const deliveries = (() => {
    const by = new Map<string, { source: string; at: string; by: string; lines: number; qty: number }>()
    for (const m of movements) {
      if (m.reason !== 'delivered' || !m.source) continue
      const d = by.get(m.source) ?? { source: m.source, at: m.at, by: m.byName, lines: 0, qty: 0 }
      d.lines += 1
      d.qty += m.quantity
      if (m.at > d.at) d.at = m.at
      by.set(m.source, d)
    }
    return [...by.values()].sort((a, b) => (a.at < b.at ? 1 : -1))
  })()
  const walkedMoney = comparison.reduce((s, r) => s + (r.money ?? 0), 0)
  const readLines = () => { const read = readInvoiceText(invoiceText); setParsed(read.lines.map((l) => ({ ...l, id: newId() }))); setNotRead(read.notRead); setLoneIs(null); setAnswered(null); const no = invoiceNumber(invoiceText); if (no && !invoiceNo.trim()) setInvoiceNo(no) }
  /** What the press sends: the lines its button counts, no others (a line at 0 or with no name went too, before v2.7250). */
  const ready = parsed ? landableLines(parsed) : []
  // The rows this panel's own press landed are not a landing "before": the office is finishing the same delivery.
  const landedBefore = landedFromInvoice(answered ? movements.filter((m) => !answered.landedIds.includes(m.id)) : movements, invoiceNo)
  const part = answered ? deliveryPartWords(answered.source, answered.landedIds.length, answered.refused.size, ready.length) : null
  const landLines = async () => {
    if (ready.length === 0 || landing) return
    const source = invoiceNo.trim() || 'invoice'
    // The same invoice twice doubles what the job is said to hold, and a count then reads the half as walked away.
    const again = landedBefore ? deliveryAgainWords(source, landedBefore.lines, ready.length) : null
    if (again && !(await confirmDialog({ message: again.message, confirmLabel: again.confirmLabel }))) return
    setLanding(true)
    const un = unsortedContainer(jobId)
    const outcome = await addDelivery({ jobId, toContainerId: un.id, source, byUserId, byName, lines: ready.map((l) => ({ id: l.id, partName: l.name, quantity: l.quantity, note: l.unit ? `${l.unit.toLowerCase()}` : '' })) })
    setLanding(false)
    const keepPrice = (l: DeliveryLine) => {
      const price = linePrice(l, loneIs)
      if (price != null) rememberPrice(partKey(null, l.name), price)
    }
    if (outcome.kind === 'refused' && outcome.rows) {
      // Answered line by line (v2.7267): the lines that landed leave the table, each refused line stays with its reason
      // and keeps its id, so the next press sends those alone and a landed line is never added twice.
      const rows = outcome.rows
      const landedIds = new Set(rows.landed)
      for (const l of ready) if (landedIds.has(l.id)) keepPrice(l)
      setAnswered((prev) => ({ source, landedIds: [...(prev?.landedIds ?? []), ...rows.landed], refused: new Map(rows.refused.map((r) => [r.id, r.message])) }))
      setParsed((parsed ?? []).filter((l) => !landedIds.has(l.id)))
      return
    }
    // A refusal with no line-by-line answer is said by the store with its reason, and the lines stay here to send again.
    const words = deliveryOutcomeWords(outcome.kind, ready.length, source)
    if (!words) return
    for (const l of ready) keepPrice(l)
    setAnswered(null)
    showToast(words.line, words.tone)
    // A line with no count or no name did not go: it stays, with the invoice's number, for the office to finish.
    const left = (parsed ?? []).filter((l) => !(l.quantity > 0 && l.name.trim()))
    setParsed(left.length > 0 ? left : null)
    setLoneIs(null)
    if (left.length > 0) return
    setNotRead([])
    setInvoiceText('')
    setInvoiceNo('')
  }
  const addr = job?.job_address?.trim() ?? ''
  const geocodeAsk = useMemo(() => (addr ? [{ key: normalizeAddressForGeocodeKey(addr), display: addr }] : []), [addr])
  const { coords: jobCoords } = useAddressGeocodeCoords(geocodeAsk, addr.length > 0, 'on-site map')
  const jobCenter = addr ? (jobCoords.get(normalizeAddressForGeocodeKey(addr)) ?? null) : null
  /** The box whose window opened on Where is it? (punch list #372): the same window as Edit, on its third tab. */
  const [whereBoxId, setWhereBoxId] = useState<string | null>(null)
  // The job's painted maps (#345), under the boxes: read only while the map is the view, or a box's Where is it? is open.
  const painted = usePaintedMapsLayer(jobId ? { jobId } : null, (section === 'onsite' && onSiteView === 'map') || whereBoxId != null)
  // A pin is amber when its box is due a count (#398): a line to count, and no count inside 14 days. An empty box is never amber.
  const mapPins: OnSiteMapPin[] = containers.filter((c) => c.lat != null && c.lng != null).map((c) => ({ id: c.id, label: c.label, lat: c.lat as number, lng: c.lng as number, tone: boxCountDue({ kind: c.kind, last: lastCountedAt(movements, c.id), lines: linesOf(lines, c.id) }, now) ? 'amber' : 'ok' }))
  const [reasonFilter, setReasonFilter] = useState<string>('')
  const [whoFilter, setWhoFilter] = useState<string>('')
  const [sinceDays, setSinceDays] = useState<7 | 30>(7)
  /** A phone draws History a page at a time (v2.8292): a job can hold thousands of presses. */
  const [historyShown, setHistoryShown] = useState(SECTION_PHONE_PAGE)
  /** A phone's Missing leads with the parts that have a gap (v2.8292). How many of the rest are drawn: none until their press. */
  const [quietPartsShown, setQuietPartsShown] = useState(0)
  /** The labels window: every box, or one (`only`) from a panel's Label button or the phone's link (`?label=<id>`). */
  const [labelsOpen, setLabelsOpen] = useState<{ only: string | null } | null>(null)
  /** Print the manifest (v2.6366): the window opens on every box, or on the one the phone's link names (`?manifest=`). */
  const [manifestOpen, setManifestOpen] = useState<{ only: string | null } | null>(null)
  /** Print future stickers (punch list #329, v2.7272): a new run, or a run the fold hands back to print again. */
  const [stickersOpen, setStickersOpen] = useState<{ run: StickerRunToPrint | null } | null>(null)
  /** These are on boxes (section 10, PR 10): the form, opened from a named run's row on that run's blank names. */
  const [onBoxesOpen, setOnBoxesOpen] = useState<{ initial: string } | null>(null)
  /** Ticks when a run is minted here, so the Runs fold reads again. */
  const [runsKey, setRunsKey] = useState(0)
  const canMint = canMintStickers(role)
  /** Move everything on site to another job (v2.7305): the window, for the roles that may combine two jobs. */
  const [moveOpen, setMoveOpen] = useState(false)
  const canMove = canMoveOnSite(role)
  const [labelParams, setLabelParams] = useSearchParams()
  useEffect(() => {
    const id = labelParams.get('label')
    const manifestId = labelParams.get('manifest')
    if (!id && !manifestId) return
    // `label=all` (punch list #304): every box's label, as the Print labels press opens it.
    if (id) setLabelsOpen({ only: id === 'all' ? null : id })
    if (manifestId) setManifestOpen({ only: manifestId })
    setLabelParams((p) => { const n = new URLSearchParams(p); n.delete('label'); n.delete('manifest'); return n }, { replace: true })
  }, [labelParams, setLabelParams])
  const [adding, setAdding] = useState(false)
  /** What was typed into the new box's name (punch list #351); null while the site's next free name stands in the field. */
  const [newTyped, setNewTyped] = useState<string | null>(null)
  const [newKind, setNewKind] = useState<BoxKindChoice>(() => readLastBoxKind())
  // The site's boxes for the name rule: the other jobs' from one read, this job's from the store, retired ones too.
  const siteNames = useSiteBoxNames(jobId)
  const siteBoxes = siteBoxesFor(jobId, siteNames.rows, listContainers(jobId))
  // The job's stickers (punch list #329, PR 3): the numbers beside each box's name, and how many are not yet on a box.
  const jobStickers = useJobStickers(jobId, containers.map((c) => c.id))
  const refreshStickers = jobStickers.refresh
  useEffect(() => { if (runsKey > 0) refreshStickers() }, [runsKey, refreshStickers])
  /** Ticks when the *not yet on a box* line is pressed: the Runs fold opens and comes into view. */
  const [runsOpenKey, setRunsOpenKey] = useState(0)
  /** The phone's reserved line (v2.8282): one press over the boxes, opening a sheet with the whole of it. */
  const [reservedOpen, setReservedOpen] = useState(false)
  const nameVerdict = boxNameVerdict(newTyped ?? '', siteBoxes)
  const newShown = newTyped ?? nextFreeName(siteBoxes) ?? ''
  const [newWhere, setNewWhere] = useState('')
  /** What was typed into **What is in it** (punch list #351, PR 2); null while untouched, when the words typed after the name stand in it. */
  const [newLineTyped, setNewLineTyped] = useState<string | null>(null)
  const newLine = addedLineVerdict(newLineTyped, nameVerdict.words)
  const newWordsNote = nameVerdict.ok ? nameWordsNote(nameVerdict.words, newLineTyped) : null
  /** How many (v2.8284): empty is the box alone; filled, the new box takes that many of what **What is in it** names in the same press. */
  const [newHowMany, setNewHowMany] = useState('')
  const newCount = firstPartCount(newHowMany)
  const newFirst = newLine.ok ? firstPartOf(knownNames, newLine.said, newCount) : null
  const newNeedsWords = newCount.kind === 'count' && newLine.ok && !newLine.said
  const addDead = !nameVerdict.ok || !newLine.ok || newCount.kind === 'bad' || newNeedsWords
  /** Add a part's rows (v2.8284): the delivery into the box, and the line's count when the line held none (`addPartRows`). */
  const addPartTo = (box: Pick<Container, 'id'>, part: AddPartPick, n: number) => { for (const row of addPartRows({ jobId, containerId: box.id, part, quantity: n, byUserId, byName, lines, now: new Date() })) addMovement(row) }
  const [newPlaceId, setNewPlaceId] = useState<string>('')
  const [newPlaceName, setNewPlaceName] = useState('')
  const [correcting, setCorrecting] = useState<{ line: ContainerLine; value: string } | null>(null)
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null)
  /** Add a part (v2.8282): the box whose sheet is open, from its card's press or the Edit window's empty Contents tab. */
  const [addPartBoxId, setAddPartBoxId] = useState<string | null>(null)
  /** A box just added here: its card is brought into view once it is drawn, wherever its place puts it in the list. */
  const [newBoxId, setNewBoxId] = useState<string | null>(null)
  const boxIdsKey = containers.map((c) => c.id).join('|')
  useEffect(() => {
    if (!newBoxId) return
    const card = document.querySelector(`[data-box-card="${newBoxId}"]`)
    if (!card) return
    card.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
    setNewBoxId(null)
  }, [newBoxId, boxIdsKey])
  const byLabel = (id: string | null) => containers.find((c) => c.id === id)?.label ?? (id ? 'a retired container' : '')
  const takes = takesOf(movements, photos)
  const people = [...new Set(movements.map((m) => m.byName))].sort()
  const since = new Date(now.getTime() - sinceDays * 86_400_000).toISOString()
  const missingRows = diffs.filter((d) => d.at >= since && d.diff !== 0)
  const cannotRows = movements.filter((m) => m.reason === 'cannot_find' && m.at >= since)
  /** What the reported rows come to, priced: the table's last line and the phone's. */
  const reportedMoney = missingRows.reduce((s, d) => s + (missingMoney(d.diff, unitPrice(jobId, d)) ?? 0), 0) + cannotRows.reduce((s, m) => s + (missingMoney(-m.quantity, unitPrice(jobId, { partKey: partKey(m.partId, m.partName) })) ?? 0), 0)
  /** History's rows: every press, newest first, narrowed by the two filters. */
  const historyRows = [...movements].sort((a, b) => (a.at < b.at ? 1 : -1)).filter((m) => (!reasonFilter || m.reason === reasonFilter) && (!whoFilter || m.byName === whoFilter))

  const head = onSiteJobHead(job, jobLabel(job, jobId))
  /** The flow row's four figures, as the desk's pills and the phone's tiles both draw them. */
  const flowPills: FlowPill[] = [
          { key: 'deliveries', word: 'came in', figure: flowFigure(flow.cameIn), tone: 'in', badge: flow.unsorted > 0 ? { text: flowFigure(flow.unsorted) } : null, on: section === 'deliveries', title: `${flowFigure(flow.cameIn)} pieces came in on ${deliveries.length} ${deliveries.length === 1 ? 'delivery' : 'deliveries'}${flow.unsorted > 0 ? ` · ${flowFigure(flow.unsorted)} waiting in Unsorted` : ''}`, onPress: () => setSection('deliveries') },
          { key: 'onsite', word: 'on site', figure: flowFigure(flow.onSite), tone: 'here', badge: flow.due > 0 ? { text: flowFigure(flow.due) } : null, on: section === 'onsite', title: `${flowFigure(flow.onSite)} pieces on site in ${flow.boxes} ${flow.boxes === 1 ? 'box' : 'boxes'}${flow.due > 0 ? ` · ${flow.due} need a hand` : ''}`, onPress: () => setSection('onsite') },
          { key: 'history', word: 'used', figure: flowFigure(flow.used), tone: 'out', on: section === 'history', title: `${flowFigure(flow.used)} pieces used · ${flowFigure(movements.length)} presses`, onPress: () => setSection('history') },
          { key: 'missing', word: 'missing', figure: flowFigure(flow.missing), tone: 'gap', badge: flow.missingMoney > 0 ? { text: money(flow.missingMoney), red: true } : null, on: section === 'missing', title: flow.missing > 0 ? `${flowFigure(flow.missing)} pieces missing this week · ${money(flow.missingMoney)} walked away` : 'Nothing missing this week', onPress: () => setSection('missing') },
        ]
  const viewWords = (v: (typeof ON_SITE_VIEWS)[number]) => (v === 'list' ? 'List' : v === 'parts' ? 'By part' : mapPins.length ? `Map · ${mapPins.length}` : 'Map')
  const dayWords = (iso: string) => formatWorkDateYmdMonthDayShort(calendarYmdInAppTzFromIso(iso))
  /**
   * The job's reserved stickers in full: the sentence, These are on boxes, Runs and the presses that print them. The
   * desk draws it over the boxes; the phone draws it in a sheet, and `done` closes that sheet as a press is taken.
   */
  const reservedBlock = (done: () => void) => (
            <div style={{ display: 'grid', gap: '0.35rem', minWidth: 0 }} data-testid="materials-stickers-blank">
            <p style={{ ...muted, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span>{[reservedLineWords(jobStickers.reserved, jobStickers.reserved.printedAt ? dayWords(jobStickers.reserved.printedAt) : ''), 'Scan one on the phone to say which box it is on.'].filter(Boolean).join(' ')}</span>
              {/* A named sticker needs no scan: These are on boxes opens on the reserved names when one run holds them, as the fold's own press does. */}
              {jobStickers.reserved.anyNamed ? <button type="button" style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500 }} title="Put a range of the reserved stickers on their boxes in one press, with no scan" onClick={() => { done(); setOnBoxesOpen({ initial: onBoxesPrefill(jobStickers.reserved.names) }) }} data-testid="materials-stickers-on-boxes">{ON_BOXES_LABEL}</button> : null}
              <button type="button" style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500 }} onClick={() => { done(); setRunsOpenKey((k) => k + 1); window.setTimeout(() => document.querySelector('[data-testid="sticker-runs-fold"]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 0) }} data-testid="materials-stickers-runs">Runs</button>
            </p>
            {/* The press that prints them, right where they are named (v2.7523, the owner's ask): one a run, the same stickers and links, nothing minted. Dead with its reason for a role that may not print a run. */}
            <ReservedPrintPresses runs={jobStickers.toPrint} role={role} onPrint={(run) => { done(); setStickersOpen({ run }) }} tid="materials-stickers-print" pressStyle={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0.15rem 0.55rem', fontWeight: 500 }} />
            </div>
  )

  return (
    <div style={{ display: 'grid', gap: '0.9rem' }}>
      {/* One line that flows: the back chevron, then the job with its address (which drops under the name when there is no room). The job's number is the press that opens the job window (the owner's ask of 2026-11-17), where a button stood at the far end of the line. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
        <button type="button" aria-label="Back to the Materials desk" title="Materials desk" style={{ ...btn, width: 36, height: 36, minHeight: 36, padding: 0, justifyContent: 'center', flex: '0 0 auto', lineHeight: 1 }} onClick={onBack}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ display: 'block' }}><path d="M8 1.5 3.5 6 8 10.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div style={{ flex: '1 1 auto', minWidth: 0, display: 'grid', gap: 1 }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
            <button type="button" data-testid="materials-job-open" title="Open the job" aria-label={head.openLabel} style={headPress} onClick={() => onOpenJobDetail(jobId)}>{head.press}</button>
            {head.rest ? ` · ${head.rest}` : null}
          </h2>
          {job?.job_address ? <span style={{ ...muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{job.job_address}</span> : null}
        </div>
      </div>
      {!load.loaded && load.loading ? <p style={{ ...muted, margin: 0 }}>Loading the boxes…</p> : null}
      <OfflineRetryPanel failure={load.error ? recoveryFailureFromError(load.raw, 'The boxes on this job did not load.') : null} onRetry={load.retry} surface="materials-on-site-office" idempotent />
      {/* #297 (v2.6927): the job's box photos still on their way to its Drive folder after a combine or a move, and any held with its reason. */}
      <BoxPhotoRefileStrip jobId={jobId} onToast={showToast} fold={phone} />
      {/* The flow row (#209): the material's path left to right at the pills' height — came in → on site → used → missing — each figure in its colour, a badge where a hand is needed. */}
      {jobLedgerCapped(jobId) ? (
        /* v2.6743: past the store's 5,000-row read the sums are the database's and the lists show the newest rows. */
        <p style={{ ...muted, margin: 0 }} data-testid="materials-capped">This job has more than {MOVEMENTS_LIMIT.toLocaleString('en-US')} ledger rows. History and the boxes show the newest {MOVEMENTS_LIMIT.toLocaleString('en-US')}; the totals come from the database.</p>
      ) : null}
      {phone ? (
        <>
          {/* A phone (v2.8282): the four figures as equal tiles, then the view switch and Add on one row. */}
          <FlowTiles label="Materials on site" pills={flowPills} />
          {section === 'onsite' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }} data-testid="materials-phone-view-row">
              <div role="group" aria-label="How the boxes are shown" style={{ display: 'inline-flex', flex: '0 1 auto', minWidth: 0, borderRadius: 999, borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border-strong)', overflow: 'hidden' }}>
                {ON_SITE_VIEWS.map((v, i) => (
                  <button key={v} type="button" aria-pressed={onSiteView === v} style={{ minHeight: 36, padding: '0 0.7rem', borderWidth: 0, borderRadius: 0, boxShadow: i > 0 ? 'inset 1px 0 0 var(--border-strong)' : 'none', background: onSiteView === v ? 'var(--text-strong)' : 'var(--surface)', color: onSiteView === v ? 'var(--bg-page)' : 'var(--text-strong)', font: 'inherit', fontSize: '0.8rem', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }} onClick={() => setOnSiteView(v)}>{viewWords(v)}</button>
                ))}
              </div>
              {onSiteView === 'list' ? <button type="button" aria-label="Add a container" aria-expanded={adding} style={{ ...materialsPressStyle(36), marginLeft: 'auto' }} onClick={() => setAdding((v) => !v)} data-testid="materials-add-container">+ Container</button> : null}
            </div>
          ) : null}
        </>
      ) : (
      <FlowRow
        role="tabs"
        label="Materials on site"
        pills={flowPills}
        trailing={section === 'onsite' ? ON_SITE_VIEWS.map((v) => (
          <button key={v} type="button" aria-pressed={onSiteView === v} style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.6rem', borderRadius: 999, flex: '0 0 auto', whiteSpace: 'nowrap', ...(onSiteView === v ? { background: 'var(--text-strong)', color: 'var(--bg-page)', borderColor: 'var(--text-strong)' } : {}) }} onClick={() => setOnSiteView(v)}>{viewWords(v)}</button>
        )) : null}
      />
      )}

      {section === 'onsite' && onSiteView === 'list' ? (
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', scrollbarWidth: 'none', flex: '1 1 260px', minWidth: 0, paddingBottom: 2 }}>
            {([['all', `All · ${boxCount}`], ['due', `Due a count · ${sum.stale.length}`], ['cannot', `Can't find · ${cannotBoxes.length}`]] as const).map(([k, label]) => (
              <button key={k} type="button" style={{ ...btn, minHeight: 32, fontSize: '0.8rem', borderRadius: 999, flex: '0 0 auto', whiteSpace: 'nowrap', ...(onSiteFilter === k ? { background: 'var(--text-strong)', color: 'var(--bg-page)', borderColor: 'var(--text-strong)' } : {}), ...(k === 'due' && sum.stale.length === 0 ? { opacity: 0.5 } : {}), ...(k === 'cannot' && cannotBoxes.length === 0 ? { opacity: 0.5 } : {}) }} onClick={() => setOnSiteFilter(k)}>{label}</button>
            ))}
            </div>
            {/* What the desk does to this site's boxes (v2.6890): pills at the filter chips' height, each with a glyph, as the Materials strip draws Scan a label and Print labels. A chip filters; a glyph acts. */}
            {phone ? null : (
            <span style={{ marginLeft: 'auto', display: 'flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'flex-end', flex: '0 1 auto' }} role="group" aria-label="This site's boxes">
              <button type="button" aria-expanded={adding} style={materialsPressStyle(32)} onClick={() => setAdding((v) => !v)} data-testid="materials-add-container"><MaterialsPressGlyph kind="add" />Add a container</button>
              <button type="button" style={{ ...materialsPressStyle(32), ...(boxCount === 0 ? materialsPressDead : {}) }} disabled={boxCount === 0} aria-disabled={boxCount === 0} onClick={() => setLabelsOpen({ only: null })} data-testid="materials-print-labels"><MaterialsPressGlyph kind="print-labels" dead={boxCount === 0} />Print labels</button>
              {/* Stickers before boxes (punch list #329, v2.7272): a run of stickers reserved for this job's boxes to come, live for the roles the database lets mint and dead with the reason for the rest. */}
              <button type="button" style={{ ...materialsPressStyle(32), ...(canMint ? {} : materialsPressDead) }} disabled={!canMint} aria-disabled={!canMint} title={canMint ? 'Print stickers before their boxes are in the app. Each one reserves a name and its own link.' : STICKER_MINT_WHO} aria-label={canMint ? undefined : `${PRINT_STICKERS_LABEL}. ${STICKER_MINT_WHO}`} onClick={() => setStickersOpen({ run: null })} data-testid="materials-print-stickers"><MaterialsPressGlyph kind="print-stickers" dead={!canMint} />{PRINT_STICKERS_LABEL}</button>
              <button type="button" style={{ ...materialsPressStyle(32), ...(boxCount === 0 ? materialsPressDead : {}) }} disabled={boxCount === 0} aria-disabled={boxCount === 0} title="One Letter page a box to laminate and hang on it: the two dates, what is in it, and lines for what is added by hand" onClick={() => setManifestOpen({ only: null })} data-testid="materials-print-manifest"><MaterialsPressGlyph kind="manifest" dead={boxCount === 0} />Print the manifest</button>
            </span>
            )}
          </div>
          {load.loaded && !load.loading && !load.error && isOfficeRole(role) && (
            <BoxNamePreview jobId={jobId} knownSites={siteOfJob} current={listContainers(jobId)} role={role} userId={byUserId} />
          )}
          {/* The job's reserved stickers (punch list #329, PR 3; v2.7487 the names, who and when, and the press that fills them in; v2.7567 what printed, punch list #373): on no box yet, with the Runs fold one press away. */}
          {jobStickers.blank > 0 ? (
            phone ? (
              /* A phone (v2.8282): one line that opens the whole of it, where the sentence and its presses took five rows. */
              <button type="button" aria-haspopup="dialog" style={{ ...btn, width: '100%', minHeight: 44, justifyContent: 'space-between', textAlign: 'left', fontWeight: 600 }} onClick={() => setReservedOpen(true)} data-testid="materials-stickers-reserved-line">
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{reservedShortWords(jobStickers.reserved)}</span>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ display: 'block', flex: '0 0 auto', color: 'var(--text-muted)' }}><path d="M4 1.5 8.5 6 4 10.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            ) : reservedBlock(() => {})
          ) : null}
      {adding ? (
        <div style={{ ...sec, padding: '0.75rem 0.9rem', display: 'flex', gap: '0.5rem', alignItems: 'end', flexWrap: 'wrap' }}>
          <label style={{ display: 'grid', gap: '0.2rem', fontSize: '0.8rem', fontWeight: 600 }}>Its name<input value={newShown} onChange={(e) => setNewTyped(e.target.value)} placeholder="R1" aria-label="Its name" autoCapitalize="characters" autoComplete="off" style={{ minHeight: 36, borderRadius: 8, border: '1px solid var(--border-strong)', padding: '0 0.6rem', font: 'inherit', fontWeight: 800, textTransform: 'uppercase', width: 150, background: 'var(--surface)', color: 'var(--text-strong)' }} /></label>
          <label style={{ display: 'grid', gap: '0.2rem', fontSize: '0.8rem', fontWeight: 600 }}>How it sits<select value={newKind} onChange={(e) => setNewKind(e.target.value as BoxKindChoice)} aria-label="How it sits" style={{ minHeight: 36, borderRadius: 8, border: '1px solid var(--border-strong)', padding: '0 0.4rem', font: 'inherit', background: 'var(--surface)', color: 'var(--text-strong)' }}>{BOX_KIND_CHOICES.map((k) => <option key={k} value={k}>{boxKindWords(k)}</option>)}</select></label>
          <label style={{ display: 'grid', gap: '0.2rem', fontSize: '0.8rem', fontWeight: 600 }}>Which place<select value={newPlaceId} onChange={(e) => { setNewPlaceId(e.target.value); setNewPlaceName('') }} aria-label="Which place" style={{ minHeight: 36, borderRadius: 8, border: '1px solid var(--border-strong)', padding: '0 0.4rem', font: 'inherit', background: 'var(--surface)', color: 'var(--text-strong)', maxWidth: 220 }}><option value="">No place yet</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label style={{ display: 'grid', gap: '0.2rem', fontSize: '0.8rem', fontWeight: 600 }}>Or a new place<input value={newPlaceName} onChange={(e) => setNewPlaceName(e.target.value)} placeholder="Laydown yard" aria-label="A new place" style={{ minHeight: 36, borderRadius: 8, border: '1px solid var(--border-strong)', padding: '0 0.6rem', font: 'inherit', width: 180, background: 'var(--surface)', color: 'var(--text-strong)' }} /></label>
          <label style={{ display: 'grid', gap: '0.2rem', fontSize: '0.8rem', fontWeight: 600 }}>Where exactly<input value={newWhere} onChange={(e) => setNewWhere(e.target.value)} placeholder="by the north stair" aria-label="Where exactly" style={{ minHeight: 36, borderRadius: 8, border: '1px solid var(--border-strong)', padding: '0 0.6rem', font: 'inherit', width: 180, background: 'var(--surface)', color: 'var(--text-strong)' }} /></label>
          <label style={{ display: 'grid', gap: '0.2rem', fontSize: '0.8rem', fontWeight: 600 }}>{BOX_LINE_FIELD_LABEL}<input value={lineFieldValue(newLineTyped, nameVerdict.words)} onChange={(e) => setNewLineTyped(e.target.value)} maxLength={BOX_LINE_MAX + 20} placeholder="You can say later" aria-label={BOX_LINE_FIELD_LABEL} style={{ minHeight: 36, borderRadius: 8, border: '1px solid var(--border-strong)', padding: '0 0.6rem', font: 'inherit', width: 220, background: 'var(--surface)', color: 'var(--text-strong)' }} data-testid="materials-add-line" /></label>
          <label style={{ display: 'grid', gap: '0.2rem', fontSize: '0.8rem', fontWeight: 600 }}>{FIRST_PART_COUNT_LABEL}<input value={newHowMany} onChange={(e) => setNewHowMany(e.target.value)} inputMode="numeric" placeholder="None yet" aria-label={FIRST_PART_COUNT_LABEL} style={{ minHeight: 36, borderRadius: 8, border: '1px solid var(--border-strong)', padding: '0 0.6rem', font: 'inherit', width: 96, background: 'var(--surface)', color: 'var(--text-strong)' }} data-testid="materials-add-how-many" /></label>
          <button type="button" style={{ ...btnPrimary, ...(addDead ? { opacity: 0.45, cursor: 'default' } : {}) }} disabled={addDead} data-testid="materials-add-press" onClick={() => { if (!nameVerdict.ok || !newLine.ok || addDead) return; const loc = newPlaceName.trim() ? addPlace({ jobId, name: newPlaceName }).id : newPlaceId || null; rememberBoxKind(newKind); const made = addContainer({ jobId, label: nameVerdict.name, kind: newKind, where: newWhere, said: newLine.said, locationId: loc }); /* The new box stays in sight (v2.8282): every box is listed again, and its card is scrolled to. */ setOnSiteFilter('all'); setNewBoxId(made.id); setNewTyped(null); setNewWhere(''); setNewLineTyped(null); setNewHowMany(''); setNewPlaceName(''); setAdding(false); if (!newFirst) { showToast(`${nameVerdict.name} added.`, 'success'); return } /* The first part goes in with the same press (v2.8284). A part that fails leaves the box, with the reason. */ try { addPartTo(made, newFirst.part, newFirst.n); showToast(boxWithPartDoneWords(nameVerdict.name, newFirst.n, newFirst.part.partName), 'success') } catch (e) { showToast(boxKeptPartHeldWords(nameVerdict.name, newFirst.n, newFirst.part.partName, formatErrorMessage(e, 'It did not save.')), 'warning') } }}>{newFirst && nameVerdict.ok ? addBoxWithPartLabel(nameVerdict.name, newFirst.n, newFirst.part.partName) : addPressLabel(nameVerdict)}</button>
          <span data-testid="materials-add-say" role={nameVerdict.ok ? undefined : 'alert'} style={{ ...muted, flex: '1 1 100%', ...(nameVerdict.ok ? (nameVerdict.tone === 'wait' ? { color: 'var(--text-amber-800)' } : {}) : { color: 'var(--text-red-700)' }) }}>{nameVerdict.say}{newWordsNote ? ` ${newWordsNote}` : ''}{newLine.ok ? '' : ` ${newLine.words}`}{newCount.kind === 'bad' ? ` ${newCount.words}` : newNeedsWords ? ` ${FIRST_PART_NEEDS_WORDS}` : ''}</span>
        </div>
      ) : null}
          {(
        containers.length === 0 ? (
          // The empty words wait for the read (punch list #398): while it runs, or after it failed, nobody knows the job is empty.
          !load.loaded ? null : (
          <div style={sec} data-testid="materials-empty-job">
            <EmptyState main="No containers on this site yet." next={{ label: 'Add a container', onPress: () => setAdding(true) }} tail="adds the first with its stencil. Then a crew presses Count this box on each, and the first count is the truth." />
          </div>
          )
        ) : (
          <div style={{ display: 'grid', gap: '1rem' }}>
            {groupByPlace(shownContainers, places).map((g) => (
              <div key={g.place?.id ?? (g.containers[0]?.kind === 'unsorted' ? 'unsorted' : 'none')} style={{ display: 'grid', gap: '0.5rem' }}>
                {places.length > 0 && g.containers[0]?.kind !== 'unsorted' ? <h3 style={{ margin: '0.25rem 0 0', fontSize: '0.95rem', color: 'var(--text-strong)' }}>{g.place?.name ?? 'No place yet'} <span style={{ ...muted, fontWeight: 400 }}>· {g.containers.length} {g.containers.length === 1 ? 'container' : 'containers'}</span>{/* The way to a place (punch list #372, step 4): painted once, it serves every box that stands there. */}{g.place ? (() => { const place = g.place; return place.wayMapId ? <span style={{ marginLeft: '0.6rem', display: 'inline-flex', gap: '0.6rem', fontWeight: 400 }}><button type="button" style={quietPress} aria-label={`${PLACE_WAY_OPEN_PRESS} to ${place.name}`} onClick={() => openPlaceWay(place, addr || null, showToast)}>{PLACE_WAY_OPEN_PRESS}</button><button type="button" style={{ ...quietPress, color: 'var(--text-muted)' }} aria-label={`${PLACE_WAY_TAKE_OFF_PRESS} ${place.name}`} title="The place keeps no way. The map itself is kept." onClick={() => void takeOffPlaceWay(place, jobId, showToast)}>{PLACE_WAY_TAKE_OFF_PRESS}</button></span> : <button type="button" style={{ ...quietPress, marginLeft: '0.6rem' }} aria-label={`Paint the way to ${place.name}`} title="Draw the way from the gate to this place once. Anyone who looks for a box here can open it." onClick={() => paintPlaceWay(place, { jobId, label: jobLabel(job, jobId), address: addr || null, center: jobCenter }, showToast)}>{PLACE_WAY_PAINT_PRESS}</button> })() : null}</h3> : null}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(480px, 100%), 1fr))', gap: phone ? '0.5rem' : '0.75rem' }}>
            {g.containers.map((c) => {
              const ls = linesOf(lines, c.id)
              const last = lastCountedAt(movements, c.id)
              const due = boxCountDue({ kind: c.kind, last, lines: ls }, now)
              // What is in it (punch list #351, PR 2): a person's words, or the app's line from the parts. The name opens Edit, which holds the same line.
              const boxLineNow = c.kind === 'unsorted' ? null : boxLineOf(c, lines)
              if (phone) {
                // A phone (v2.8284): one row a box, as the Tally lists them. The row opens the Tally's box screen, which comes back here; a box with no part is pressed to add its first.
                const parts = ls.filter((l) => l.onHand > 0).length
                const cannot = ls.reduce((n, l) => n + l.cannotFindSinceCount, 0)
                return <OnSiteBoxRow key={c.id} box={c} line={boxLineNow ?? NO_BOX_LINE} parts={parts} cannot={cannot} last={last} now={now} stickers={stickerMarksWords(c.label, jobStickers.marksByBox.get(c.id) ?? [])} testId="materials-box-row" {...(c.kind !== 'unsorted' && parts === 0 ? { onPress: () => setAddPartBoxId(c.id), action: ADD_PART_PRESS } : { to: boxScreenFromMaterials(jobId, c.id) })} />
              }
              return (
                <div key={c.id} data-box-card={c.id} style={{ ...sec, borderColor: due ? 'var(--text-amber-800)' : 'var(--border)' }}>
                  <h3 style={secH}>{c.kind === 'unsorted' ? <span style={{ fontSize: '1.2rem', fontWeight: 800 }}>{c.label}</span> : /* The name itself opens Edit (v2.7199, the owner's ask): the box is the thing a person reaches for. */ <button type="button" title={`${editBoxTitle(c)}: its name, its kind and where it stands`} style={{ font: 'inherit', fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-strong)', background: 'none', border: 'none', padding: 0, margin: 0, cursor: 'pointer', textAlign: 'left', textDecoration: 'underline', textDecorationStyle: 'dotted', textDecorationColor: 'var(--border-strong)', textUnderlineOffset: '0.2em' }} onClick={() => setEditingBoxId(c.id)} data-testid="materials-box-name">{c.label}</button>}{stickerMarksWords(c.label, jobStickers.marksByBox.get(c.id) ?? []) ? <span style={{ ...muted, fontWeight: 600 }} title="The stickers on it" data-testid="materials-box-stickers">· {stickerMarksWords(c.label, jobStickers.marksByBox.get(c.id) ?? [])}</span> : null}<span style={{ fontWeight: 500 }}>{c.kind === 'unsorted' ? 'delivered, not assigned storage' : `${boxKindWords(c.kind).toLowerCase()}${c.where ? ` · ${c.where}` : ''}`}</span><span style={{ marginLeft: 'auto', ...muted, ...(due ? { color: 'var(--text-amber-700)', fontWeight: 600 } : {}) }}>{c.kind === 'unsorted' ? '' : lastCountWords(last, now)}</span>{c.kind !== 'unsorted' ? <button type="button" aria-label={`Print the label for ${c.label}`} title={`Print the label for ${c.label}: the stencil, the code and its lines to write on`} style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500, flex: '0 0 auto' }} onClick={() => setLabelsOpen({ only: c.id })}>Label</button> : null}{c.kind !== 'unsorted' ? <button type="button" aria-label={editBoxTitle(c)} title={`${editBoxTitle(c)}: its name, its kind and its where line`} style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500, flex: '0 0 auto' }} onClick={() => setEditingBoxId(c.id)}>Edit</button> : null}{c.kind !== 'unsorted' ? <button type="button" aria-label={whereIsBoxTitle(c.label)} title={`${whereIsBoxTitle(c.label)} What the app knows, its pin on the map and the way to it`} style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500, flex: '0 0 auto' }} onClick={() => { setWhereBoxId(c.id); setEditingBoxId(c.id) }} data-testid="materials-box-where">{WHERE_IS_IT_PRESS}</button> : null}{/* Add a part (v2.8282): the sheet the phone's box screen opens, so the desk is not a dead end for whoever stands at the box. */}{c.kind !== 'unsorted' ? <button type="button" aria-label={addPartPressLabel(c.label)} title={`${addPartPressLabel(c.label)}: pick it from this job, the parts book or type its name`} style={{ ...btn, minHeight: 28, fontSize: '0.75rem', padding: '0 0.55rem', fontWeight: 500, flex: '0 0 auto' }} onClick={() => setAddPartBoxId(c.id)} data-testid="materials-box-add-part">{ADD_PART_PRESS}</button> : null}{boxLineNow?.text ? <p style={{ margin: 0, padding: '0.45rem 0.9rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }} data-testid="materials-box-line" data-by={boxLineNow.by}><span style={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{boxLineNow.text}</span>{boxLineNow.by === 'app' ? <span style={{ ...muted, fontSize: '0.75rem' }}>{BOX_LINE_FROM_PARTS}</span> : <span style={{ ...muted, fontSize: '0.75rem' }}>in a person’s words</span>}</p> : null}
                  {(() => { const ps = photos.filter((p) => p.containerId === c.id); return ps.length ? <span title={ps.map((p) => p.fileName).join('\n')} style={{ ...muted, display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 500 }}><CameraGlyph /> {photoMarkWords(ps, now)}</span> : null })()}</h3>
                  {(() => { const ps = photos.filter((p) => p.containerId === c.id); return ps.length ? <div style={{ padding: '0.5rem 0.9rem 0.25rem' }}><BoxPhotos photos={ps} canAct={false} size={44} /></div> : null })()}
                  <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                    <thead><tr><th style={{ ...th, minWidth: 150 }}>Part</th><th style={{ ...th, ...num }}>On hand</th><th style={th}>Last count</th><th style={{ ...th, width: 160 }}></th></tr></thead>
                    <tbody>
                      {ls.length === 0 ? <tr><td style={td} colSpan={4}><span style={muted}>Empty.</span></td></tr> : null}
                      {ls.map((l) => {
                        const flagged = l.cannotFindSinceCount > 0 || (l.lastCountDiff ?? 0) < 0
                        const editing = correcting?.line.partKey === l.partKey && correcting.line.containerId === l.containerId
                        return (
                          <tr key={l.partKey} style={flagged ? { background: 'var(--bg-amber-100)' } : undefined}>
                            <td style={td}>{l.partName}{l.manufacturer ? <span style={muted}> · {l.manufacturer}</span> : null}{!l.partId ? <span style={{ ...muted, fontSize: '0.7rem', marginLeft: '0.35rem' }} title="Typed on site, not yet tied to a part in the parts book">typed</span> : null}</td>
                            <td style={{ ...td, ...num, fontWeight: 700 }}>{l.onHand}</td>
                            <td style={td}>{l.lastCountDiff == null ? <span style={muted}>never</span> : l.lastCountDiff === 0 ? <span style={chip('green')}>right</span> : l.lastCountDiff < 0 ? <span style={chip('amber')}>{-l.lastCountDiff} missing</span> : <span style={chip('blue')}>{l.lastCountDiff} found</span>}{l.cannotFindSinceCount > 0 ? <> <span style={chip('amber')}>{l.cannotFindSinceCount} can't find</span></> : null}</td>
                            <td style={{ ...td, ...num }}>
                              {editing ? (
                                <span style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center' }}>
                                  <input type="number" value={correcting.value} aria-label="The corrected count" onChange={(e) => setCorrecting({ line: l, value: e.target.value })} style={{ width: 56, minHeight: 32, borderRadius: 6, border: '1px solid var(--border-strong)', padding: '0 0.4rem', font: 'inherit', textAlign: 'right', background: 'var(--surface)', color: 'var(--text-strong)' }} />
                                  <button type="button" style={{ ...btnPrimary, minHeight: 32, ...(correcting.value.trim() === '' ? { opacity: 0.45 } : {}) }} disabled={correcting.value.trim() === ''} onClick={() => { const n = Math.max(0, Math.round(Number(correcting.value))); addMovement({ jobId, partId: l.partId, partName: l.partName, manufacturer: l.manufacturer, quantity: n, reason: 'counted', fromContainerId: l.containerId, toContainerId: null, note: 'office correction', byUserId, byName }); setCorrecting(null); showToast(`${l.partName} in ${c.label} set to ${n}, as an office correction.`, 'success') }}>{correcting.value.trim() === '' ? 'Save' : `Save ${Math.max(0, Math.round(Number(correcting.value)))}`}</button>
                                  <button type="button" aria-label="Cancel" title="Cancel" style={{ ...btn, minHeight: 32, minWidth: 32, padding: 0, fontWeight: 500 }} onClick={() => setCorrecting(null)}>×</button>
                                </span>
                              ) : (
                                <button type="button" style={{ ...btn, minHeight: 30, fontSize: '0.75rem', fontWeight: 500 }} title="Correct the count: an office count on this line, kept as a row with a note" onClick={() => setCorrecting({ line: l, value: String(l.onHand) })}>Correct…</button>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            })}
                </div>
              </div>
            ))}
          </div>
        )
          )}
          {/* Retire every box on this job (v2.7303): the empty ones go, the ones with parts are named beside the press and stay. The row is drawn only while the job has a live box. */}
          {boxCount > 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }} data-testid="retire-all-row">
              <button type="button" style={{ ...btn, ...(retireWords.dead ? materialsPressDead : {}) }} disabled={retireWords.dead} aria-disabled={retireWords.dead} title="Retire every empty box on this job at once. A box with parts in it stays, with its reason." onClick={() => void onRetireAll()} data-testid="retire-all">{retireWords.button}</button>
              {retireWords.foot ? <span style={muted} data-testid="retire-all-foot">{retireWords.foot}</span> : null}
            </div>
          ) : null}
          {/* The way back from a retire (v2.6406): the fold lists retired boxes with Bring back, or the reason a stencil is taken. */}
          <RetiredBoxesFold containers={listContainers(jobId)} stamp={(iso) => <Stamp iso={iso} inline />} onBringBack={(c) => { const v = unretireVerdict(listContainers(jobId), c.id); if (!v.ok) { showToast(v.words, 'warning'); return } unretireContainer(c.id); showToast(broughtBackWords(c), 'success') }} />
          {/* Runs of blank stickers printed for this job (punch list #329, v2.7272): each with its range, its counts, who and when, and Reprint / Print the rest. */}
          <StickerRunsFold jobId={jobId} refreshKey={runsKey} openKey={runsOpenKey} onPrint={(run, stickers, title) => setStickersOpen({ run: { run, stickers, title } })} onPlaceRange={(_run, blankNames) => setOnBoxesOpen({ initial: onBoxesPrefill(blankNames) })} />
          {/* A count recorded under the wrong job (v2.7305): everything this job holds on site moved to the right one, every box keeping its code, through the rule the whole-job combine uses. A quiet press, since it re-homes every printed box at once; dead with its reason for the roles that may not combine. */}
          {containers.length > 0 || movements.length > 0 ? (
            <p style={{ ...muted, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" style={canMove ? quietPress : quietPressDead} disabled={!canMove} aria-disabled={!canMove} title={canMove ? 'Everything this job holds on site moved to the job it belongs on, every box keeping its code and its history' : MOVE_JOB_WHO} aria-label={canMove ? undefined : `${MOVE_JOB_LABEL} ${MOVE_JOB_WHO}`} onClick={() => setMoveOpen(true)} data-testid="materials-move-job">{MOVE_JOB_LABEL}</button>
              {canMove ? null : <span>{MOVE_JOB_WHO}</span>}
            </p>
          ) : null}
        </div>
      ) : null}

      {section === 'missing' ? (
        <div style={{ display: 'grid', gap: '0.9rem' }}>
          <div style={sec}>
            <h5 style={secH}>Bought · reported · left · walked away<span style={{ marginLeft: 'auto', fontWeight: 500, fontSize: '0.75rem', color: 'var(--text-muted)' }}>per part across the job, at the parts book’s price with the day it was checked, or the invoice’s where the book’s is older than {BOOK_PRICE_FRESH_DAYS} days or missing</span></h5>
            <BookPricesLine />
{phone ? (
              // A phone (v2.8292): a row a part. What walked away is the figure, the table's two bold columns are the first line, and what was reported is said only where there is something to say.
              comparison.length === 0 ? (
                <div style={{ padding: '0.5rem 0.9rem' }}><EmptyState compact main="No deliveries or presses on this job yet." next={{ label: 'Deliveries', onPress: () => setSection('deliveries') }} tail="lands the first invoice as a delivery, and the crew’s presses fill the rest." /></div>
              ) : (
                <div data-testid="materials-phone-comparison">
                  {(() => {
                    // The parts with a gap lead, and the rest wait behind one press: the reports under this list were a hundred rows down.
                    const { gap, quiet } = splitComparison(comparison)
                    const more = quietPartsShown > 0 ? pagePhoneRows(quiet, quietPartsShown) : null
                    const drawn = more ? [...gap, ...more.rows] : gap
                    return (
                      <>
                        {gap.length === 0 ? <div style={{ padding: '0.5rem 0.9rem' }}><EmptyState compact main="Nothing has walked away on this job." /></div> : null}
                        {drawn.map((r, i) => {
                    const p = comparisonPhoneRow(r)
                    return (
                      <SectionPhoneRow key={p.key} first={i === 0 && gap.length > 0} title={p.title} maker={p.maker} figure={p.figure} edge={p.marked ? 'amber' : null}>
                        <span style={sectionPhoneLine}>{p.held}</span>
                        {p.reported ? <span style={sectionPhoneLine}>{p.reported}</span> : null}
                        <span style={sectionPhoneLine}>
                          {p.money != null ? <><Money n={p.money} /> <PriceChip jobId={jobId} partKey={r.partKey} /> · </> : p.noPrice ? 'no price · ' : null}
                          {p.lastCountAt ? <>last count <Stamp iso={p.lastCountAt} inline /></> : <span style={chip('amber')}>never counted</span>}
                        </span>
                      </SectionPhoneRow>
                    )
                  })}
                        {!more && quiet.length > 0 ? <SectionPhoneMore label={quietPartsLabel(quiet.length)} onPress={() => setQuietPartsShown(SECTION_PHONE_PAGE)} /> : null}
                        {more?.moreLabel ? <SectionPhoneMore label={more.moreLabel} onPress={() => setQuietPartsShown(more.next)} /> : null}
                      </>
                    )
                  })()}
                  <SectionPhoneFoot words="Walked away, priced"><Money n={walkedMoney} /></SectionPhoneFoot>
                </div>
              )
) : (
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              <thead><tr><th style={{ ...th, minWidth: 180 }}>Part</th><th style={{ ...th, ...num }}>Bought</th><th style={{ ...th, ...num }}>Added on site</th><th style={{ ...th, ...num }}>Used</th><th style={{ ...th, ...num }}>Returned</th><th style={{ ...th, ...num }}>Taken, damaged</th><th style={{ ...th, ...num }}>Can’t find</th><th style={{ ...th, ...num }}>Left</th><th style={{ ...th, ...num }}>Walked away</th><th style={{ ...th, ...num }}>Money</th><th style={{ ...th, ...num }}>Last count</th></tr></thead>
              <tbody>
                {comparison.length === 0 ? <tr><td style={td} colSpan={11}><EmptyState compact main="No deliveries or presses on this job yet." next={{ label: 'Deliveries', onPress: () => setSection('deliveries') }} tail="lands the first invoice as a delivery, and the crew’s presses fill the rest." /></td></tr> : null}
                {comparison.map((r) => (
                  <tr key={r.partKey} style={r.walkedAway > 0 ? { background: 'var(--bg-amber-100)' } : undefined}>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{r.partName}{r.manufacturer ? <span style={muted}> · {r.manufacturer}</span> : null}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{r.bought}</td>
                    <td style={{ ...td, ...num }}>{r.addedOnSite || ''}</td>
                    <td style={{ ...td, ...num }}>{r.used || ''}</td>
                    <td style={{ ...td, ...num }}>{r.returned || ''}</td>
                    <td style={{ ...td, ...num }}>{r.takenOrDamaged || ''}</td>
                    <td style={{ ...td, ...num }}>{r.cannotFind || ''}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{r.left}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{r.walkedAway > 0 ? r.walkedAway : <span style={chip('green')}>0</span>}</td>
                    <td style={{ ...td, ...num }}>{r.money != null ? <><Money n={r.money} /> <PriceChip jobId={jobId} partKey={r.partKey} /></> : r.walkedAway > 0 ? <span style={muted}>no price</span> : ''}</td>
                    <td style={{ ...td, ...num }}>{r.lastCountAt ? <Stamp iso={r.lastCountAt} /> : <span style={chip('amber')}>never</span>}</td>
                  </tr>
                ))}
                {comparison.length ? <tr><td style={{ ...td, fontWeight: 700 }} colSpan={9}>Walked away, priced</td><td style={{ ...td, ...num, fontWeight: 700 }}><Money n={walkedMoney} /></td><td style={td}></td></tr> : null}
              </tbody>
            </table>
)}
            <p style={{ ...muted, margin: 0, padding: '0.5rem 0.9rem 0.75rem' }}>Walked away is bought plus added, minus used, returned, taken and left. It is only as true as the Used presses and the last count: a box nobody counted can hide a gap, and an honest count shows it.</p>
          </div>
        <div style={sec}>
          <h3 style={secH}>Reported this week · counts that came up short, and every Can't find<span style={{ marginLeft: 'auto', display: 'inline-flex', gap: '0.3rem' }}>{([7, 30] as const).map((d) => <button key={d} type="button" style={{ ...btn, minHeight: phone ? 36 : 28, fontSize: '0.75rem', ...(sinceDays === d ? { background: 'var(--text-strong)', color: 'var(--bg-page)', borderColor: 'var(--text-strong)' } : {}) }} onClick={() => setSinceDays(d)}>{d} days</button>)}</span></h3>
{phone ? (
            // A phone (v2.8292): a row a report. A short count's figure is what is missing, a Can't find's is its count, and the press to the takes before a short count is in its row.
            <div data-testid="materials-phone-reported">
              {missingRows.length === 0 && cannotRows.length === 0 ? <div style={{ padding: '0.5rem 0.9rem' }}><EmptyState compact main={`Nothing missing in the last ${sinceDays} days.`} /></div> : null}
              {[...missingRows.map((d) => countDiffPhoneRow(d, byLabel(d.containerId))), ...cannotRows.map((m) => cannotFindPhoneRow(m, byLabel(m.fromContainerId), partKey(m.partId, m.partName)))].map((p, i) => {
                const price = unitPrice(jobId, { partKey: p.partKey })
                const m = missingMoney(p.moneyQty, price)
                const before = p.kind === 'short' && p.boxId ? takesBefore(takes, p.boxId, p.at).length : 0
                return (
                  <SectionPhoneRow key={p.key} first={i === 0} title={p.title} maker={p.maker} figure={p.figure} edge={p.kind === 'short' ? 'amber' : p.kind === 'cannot' ? 'red' : null}>
                    {p.facts ? <span style={sectionPhoneLine}>{p.facts}</span> : null}
                    {m != null ? <span style={sectionPhoneLine}><Money n={m} /> <PriceChip jobId={jobId} partKey={p.partKey} /></span> : price == null ? <span style={sectionPhoneLine}>no price</span> : null}
                    <span style={sectionPhoneLine}>{p.byName} <Stamp iso={p.at} inline />{p.note ? ` · ${p.note}` : ''}</span>
                    {before > 0 && p.boxId ? <button type="button" style={{ display: 'block', minHeight: 36, marginTop: 2, background: 'none', border: 'none', padding: 0, color: 'var(--text-link)', textDecoration: 'underline', font: 'inherit', fontSize: '0.8rem', cursor: 'pointer', textAlign: 'left' }} onClick={() => { setTakesBox(p.boxId); setSection('history') }} data-testid="missing-takes-door">{takesBeforeLabel(before)}</button> : null}
                  </SectionPhoneRow>
                )
              })}
              <SectionPhoneFoot words={`In the last ${sinceDays} days`}><MoneyText text={money(reportedMoney)} /></SectionPhoneFoot>
            </div>
) : (
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr><th style={th}>Part</th><th style={th}>Container</th><th style={{ ...th, ...num }}>Expected</th><th style={{ ...th, ...num }}>Counted</th><th style={{ ...th, ...num }}>Missing</th><th style={{ ...th, ...num }}>Money</th><th style={th}>Who, when</th></tr></thead>
            <tbody>
              {missingRows.length === 0 && cannotRows.length === 0 ? <tr><td style={td} colSpan={7}><EmptyState compact main={`Nothing missing in the last ${sinceDays} days.`} /></td></tr> : null}
              {missingRows.map((d) => {
                const price = unitPrice(jobId, d)
                const m = missingMoney(d.diff, price)
                return (
                  <tr key={d.movementId} style={d.diff < 0 ? { background: 'var(--bg-amber-100)' } : undefined}>
                    <td style={td}>{d.partName}{d.manufacturer ? <span style={muted}> · {d.manufacturer}</span> : null}</td>
                    <td style={td}>{byLabel(d.containerId)}</td>
                    <td style={{ ...td, ...num }}>{d.expected}</td>
                    <td style={{ ...td, ...num }}>{d.counted}</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{d.diff < 0 ? -d.diff : <span style={chip('blue')}>{d.diff} found</span>}</td>
                    <td style={{ ...td, ...num }}>{m == null ? <span style={muted}>{price == null ? 'no price' : ''}</span> : <><Money n={m} /> <PriceChip jobId={jobId} partKey={d.partKey} /></>}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>
                      {d.byName} <Stamp iso={d.at} inline />
                      {/* Take from a box (v2.7828): a count that came up short opens the takes that left the box before it, with their pictures. */}
                      {d.diff < 0 && takesBefore(takes, d.containerId, d.at).length > 0 ? <><br /><button type="button" style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-link)', textDecoration: 'underline', font: 'inherit', fontSize: '0.8rem', cursor: 'pointer' }} onClick={() => { setTakesBox(d.containerId); setSection('history') }} data-testid="missing-takes-door">{takesBeforeLabel(takesBefore(takes, d.containerId, d.at).length)}</button></> : null}
                    </td>
                  </tr>
                )
              })}
              {cannotRows.map((m) => {
                const pk = partKey(m.partId, m.partName)
                const price = unitPrice(jobId, { partKey: pk })
                const mm = missingMoney(-m.quantity, price)
                return (
                  <tr key={m.id} style={{ background: 'var(--bg-red-100)' }}>
                    <td style={td}>{m.partName}{m.manufacturer ? <span style={muted}> · {m.manufacturer}</span> : null}</td>
                    <td style={td}>{byLabel(m.fromContainerId)}</td>
                    <td style={{ ...td, ...num }}>—</td>
                    <td style={{ ...td, ...num }}>—</td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{m.quantity} <span style={chip('red')}>can't find</span></td>
                    <td style={{ ...td, ...num }}>{mm == null ? <span style={muted}>no price</span> : <><Money n={mm} /> <PriceChip jobId={jobId} partKey={pk} /></>}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{m.byName} <Stamp iso={m.at} inline />{m.note ? <span style={muted}> · {m.note}</span> : null}</td>
                  </tr>
                )
              })}
              <tr><td style={{ ...td, fontWeight: 700 }} colSpan={5}>In the last {sinceDays} days</td><td style={{ ...td, ...num, fontWeight: 700 }}><MoneyText text={money(reportedMoney)} /></td><td style={td}></td></tr>
            </tbody>
          </table>
)}
        </div>
        </div>
      ) : null}

      {section === 'deliveries' ? (
        <div style={{ display: 'grid', gap: '0.9rem' }}>
          <div style={sec}>
            <h5 style={secH}>Land an invoice as a delivery<span style={{ marginLeft: 'auto', fontWeight: 500, fontSize: '0.75rem', color: 'var(--text-muted)' }}>The invoice lives in the job’s Drive folder. Paste its text here and look the lines over before they land.</span></h5>
            <div style={{ padding: '0.75rem 0.9rem', display: 'grid', gap: '0.6rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                {driveLink ? (
                  <a href={driveLink} target="_blank" rel="noopener noreferrer" style={{ ...btnPrimary, minHeight: 40, textDecoration: 'none' }}>Add the invoice to the job’s Drive folder</a>
                ) : (
                  <>
                    <button type="button" style={{ ...btnPrimary, minHeight: 40 }} disabled={makingFolders} onClick={() => void makeFolders()}>{makingFolders ? 'Making the folders…' : 'Make the job’s Drive folders'}</button>
                    <button type="button" style={{ ...btn, fontWeight: 500 }} onClick={() => onOpenJobDetail(jobId)}>Paste a link instead</button>
                  </>
                )}
                <button type="button" style={{ ...btn, fontWeight: 500 }} onClick={() => setPasteOpen((v) => !v)}>{pasteOpen ? 'Hide the text' : 'Paste the text instead'}</button>
                <button type="button" style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-link)', textDecoration: 'underline', font: 'inherit', cursor: 'pointer' }} onClick={() => setAgentOpen(true)}>Or have your agent do it via MCP</button>
                <label style={{ ...muted, display: 'flex', alignItems: 'center', gap: '0.4rem', marginLeft: 'auto' }}>Invoice #<input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="INV-48812" aria-label="Invoice number" style={{ minHeight: 32, borderRadius: 6, border: '1px solid var(--border-strong)', padding: '0 0.5rem', font: 'inherit', width: 130, background: 'var(--surface)', color: 'var(--text-strong)' }} /></label>
              </div>
              <p style={{ ...muted, margin: 0 }}>{driveLink ? (driveIsFolder ? 'The folder opens in Drive. Drop the invoice there, PDF or photo, so it is kept with the job. The app does not read the file yet. Paste the invoice’s text to land its lines.' : 'The job’s Drive link is not a folder. Edit the job and paste its folder link, then drop the invoice there.') : 'This job has no Drive folder yet. One press makes it under Jobs with Customer Pictures, Plans and Team only inside. The office sees it and the app files photos there.'}</p>
              {madeWords && madeFolders ? (
                <p style={{ ...muted, margin: 0 }}>
                  {madeWords.line}{' '}
                  <a href={madeFolders.folder.url} target="_blank" rel="noopener noreferrer">Job folder</a>
                  {madeFolders.pictures.url ? <> · <a href={madeFolders.pictures.url} target="_blank" rel="noopener noreferrer">Customer Pictures</a></> : null}
                  {madeFolders.plans.url ? <> · <a href={madeFolders.plans.url} target="_blank" rel="noopener noreferrer">Plans</a></> : null}
                  {madeWords.hold ? <span style={{ display: 'block', color: 'var(--text-amber-800)', fontWeight: 600 }}>{madeWords.hold}</span> : null}
                </p>
              ) : null}
              {pasteOpen ? <textarea value={invoiceText} onChange={(e) => { setInvoiceText(e.target.value); setParsed(null); setNotRead([]); setAnswered(null) }} rows={7} placeholder={'25  EA  3/4" copper 90   4.70   117.50\n4   EA  3/4" ball valve  18.60   74.40'} aria-label="The invoice’s text" style={{ width: '100%', boxSizing: 'border-box', borderRadius: 8, border: '1px solid var(--border-strong)', padding: '0.5rem 0.7rem', font: 'inherit', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.8rem', background: 'var(--surface)', color: 'var(--text-strong)' }} /> : null}
              {pasteOpen ? (
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button type="button" style={{ ...btnPrimary, ...(invoiceText.trim() ? {} : { opacity: 0.45 }) }} disabled={!invoiceText.trim()} onClick={readLines}>Read the lines</button>
                  <button type="button" style={{ ...btn, fontWeight: 500 }} onClick={() => { setInvoiceText(SAMPLE_INVOICE_TEXT); setParsed(null); setNotRead([]); setAnswered(null) }}>Try a sample invoice</button>
                </div>
              ) : null}
              {parsed && notRead.length > 0 ? (
                <div data-testid="delivery-not-read" style={{ border: '1px solid var(--border-strong)', background: 'var(--bg-amber-100)', borderRadius: 8, padding: '0.5rem 0.7rem' }}>
                  <div style={{ fontWeight: 700, color: 'var(--text-amber-800)' }}>{notReadHead(notRead.length)}</div>
                  <ul style={{ margin: '0.3rem 0 0', paddingLeft: '1.1rem', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.8rem' }}>
                    {notRead.map((l, i) => (
                      <li key={i}>
                        {l}{' '}
                        <button type="button" style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-link)', textDecoration: 'underline', font: 'inherit', fontFamily: 'inherit', cursor: 'pointer' }} onClick={() => { setParsed([...(parsed ?? []), { id: newId(), quantity: 0, name: l, unit: null, unitPrice: null, raw: l }]); setNotRead(notRead.filter((_, j) => j !== i)) }}>Add it as a line</button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {parsed ? (
                parsed.length === 0 ? (
                  <p style={{ ...muted, margin: 0 }}>No line read as a quantity and a part. A line reads when it starts with a count, like “25 EA 3/4 copper 90”, or ends with one.</p>
                ) : (
                  <>
                    <datalist id={namesListId} data-testid="delivery-known-names">
                      {knownNames.map((n) => <option key={n.key} value={n.partName}>{onHandNameWords(n)}</option>)}
                    </datalist>
                    <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                      <thead><tr><th style={{ ...th, ...num }}>Qty</th><th style={th}>Unit</th><th style={th}>Part, as the invoice names it</th><th style={{ ...th, ...num }}>Price</th><th style={th}></th></tr></thead>
                      <tbody>
                        {parsed.map((l, i) => (
                          <tr key={l.id}>
                            <td style={{ ...td, ...num }}><input type="number" value={l.quantity} aria-label="Quantity" onChange={(e) => setParsed(parsed.map((x, j) => (j === i ? { ...x, quantity: Math.max(0, Math.round(Number(e.target.value))) } : x)))} style={{ width: 64, minHeight: 30, borderRadius: 6, border: '1px solid var(--border-strong)', padding: '0 0.4rem', font: 'inherit', textAlign: 'right', background: 'var(--surface)', color: 'var(--text-strong)' }} /></td>
                            <td style={{ ...td, ...muted }}>{l.unit ?? ''}</td>
                            <td style={td}>
                              <input value={l.name} aria-label="Part" list={namesListId} onChange={(e) => setParsed(parsed.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} style={{ width: '100%', boxSizing: 'border-box', minHeight: 30, borderRadius: 6, border: '1px solid var(--border-strong)', padding: '0 0.5rem', font: 'inherit', background: 'var(--surface)', color: 'var(--text-strong)' }} />
                              {answered?.refused.has(l.id) ? <div data-testid="delivery-line-refused" style={{ marginTop: '0.2rem', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-red-700)' }}>{refusedLineWords(answered.refused.get(l.id) ?? '')}</div> : null}
                            </td>
                            <td style={{ ...td, ...num }}>{linePrice(l, loneIs) != null ? <MoneyText text={money(linePrice(l, loneIs)!)} /> : l.loneFigure != null ? <span style={{ color: 'var(--text-amber-700)', fontWeight: 600 }} title={LONE_FIGURE_WORDS.title}><MoneyText text={money(l.loneFigure)} />?</span> : <span style={muted}>—</span>}</td>
                            <td style={{ ...td, ...num }}><button type="button" aria-label="Leave this line out" title="Leave this line out" style={{ ...btn, minHeight: 30, minWidth: 30, padding: 0, fontWeight: 500 }} onClick={() => setParsed(parsed.filter((_, j) => j !== i))}>×</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {parsed.some((l) => l.unitPrice == null && l.loneFigure != null) ? (
                      <div data-testid="delivery-lone-figure" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--text-amber-800)', fontWeight: 600 }}>{LONE_FIGURE_WORDS.ask}</span>
                        {(['each', 'total'] as const).map((k) => (
                          <button key={k} type="button" aria-pressed={loneIs === k} style={{ ...btn, minHeight: 32, fontWeight: loneIs === k ? 700 : 500, ...(loneIs === k ? { borderColor: 'var(--text-link)', color: 'var(--text-link)' } : {}) }} onClick={() => setLoneIs(loneIs === k ? null : k)}>{LONE_FIGURE_WORDS[k]}</button>
                        ))}
                        {loneIs == null ? <span style={muted}>{LONE_FIGURE_WORDS.unsaid}</span> : null}
                      </div>
                    ) : null}
                    {part ? (
                      <div data-testid="delivery-part" role="status" style={{ border: '1px solid var(--border-strong)', background: 'var(--bg-red-100)', borderRadius: 8, padding: '0.5rem 0.7rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-red-800)' }}>{part.head}</div>
                        <div style={{ ...muted, marginTop: '0.2rem' }}>{part.next}</div>
                      </div>
                    ) : null}
                    {landedBefore ? <p data-testid="delivery-landed-before" style={{ margin: 0, color: 'var(--text-amber-800)', fontWeight: 600 }}>{deliveryAgainWords(invoiceNo.trim(), landedBefore.lines, ready.length).note}</p> : null}
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <button type="button" style={{ ...btnPrimary, minHeight: 40, ...(ready.length === 0 || landing ? { opacity: 0.45 } : {}) }} disabled={ready.length === 0 || landing} onClick={() => void landLines()}>{countedLabel('Add', ready.length, ['line', 'lines'])} to Unsorted as a delivery</button>
                      <span style={muted}>Each line becomes a Delivered row with the invoice as its source. A crew puts them in cages from Unsorted.{parsed.length > ready.length ? ` ${parsed.length - ready.length === 1 ? '1 line has' : `${parsed.length - ready.length} lines have`} no count or no name and ${parsed.length - ready.length === 1 ? 'stays' : 'stay'} here.` : ''}</span>
                    </div>
                  </>
                )
              ) : null}
            </div>
          </div>
          <div style={sec}>
            <h5 style={secH}>Deliveries so far<span style={{ marginLeft: 'auto', fontWeight: 500, fontSize: '0.75rem', color: 'var(--text-muted)' }}>one row per invoice or PO that landed</span></h5>
{phone ? (
              // A phone (v2.8292): a row an invoice or a PO that landed, its pieces as the figure.
              deliveries.length === 0
                ? <p style={{ ...muted, margin: 0, padding: '0.6rem 0.9rem' }}>No delivery has landed yet. Paste an invoice above, or add a part on the phone from the box it went in.</p>
                : <div data-testid="materials-phone-deliveries">{deliveries.map((d, i) => { const p = deliveryPhoneRow(d, when(d.at)); return <SectionPhoneRow key={p.key} first={i === 0} title={p.title} figure={p.figure}><span style={sectionPhoneLine}>{p.facts}</span></SectionPhoneRow> })}</div>
) : (
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              <thead><tr><th style={th}>Source</th><th style={th}>When</th><th style={th}>By</th><th style={{ ...th, ...num }}>Lines</th><th style={{ ...th, ...num }}>Pieces</th></tr></thead>
              <tbody>
                {deliveries.length === 0 ? <tr><td style={td} colSpan={5}><span style={muted}>No delivery has landed yet. Paste an invoice above, or add a part on the phone from the box it went in.</span></td></tr> : null}
                {deliveries.map((d) => (
                  <tr key={d.source}><td style={{ ...td, fontWeight: 700 }}>{d.source}</td><td style={td}>{when(d.at)}</td><td style={td}>{d.by}</td><td style={{ ...td, ...num }}>{d.lines}</td><td style={{ ...td, ...num }}>{d.qty}</td></tr>
                ))}
              </tbody>
            </table>
)}
          </div>
        </div>
      ) : null}

      {section === 'history' ? (
        <div style={sec} data-testid="materials-takes">
          <h3 style={secH}>Takes · parts taken out of a box, with a photo before and after
            {takesBox ? <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 500, fontSize: '0.8rem' }}>Only {byLabel(takesBox)}<button type="button" style={{ ...btn, minHeight: 28, fontSize: '0.75rem' }} onClick={() => setTakesBox(null)}>Show every box</button></span> : null}
          </h3>
          <div style={{ padding: '0.75rem 0.9rem' }}>
            <TakesPanel takes={takesBox ? takes.filter((t) => t.containerId === takesBox) : takes} all={takes} labelOf={byLabel} filters />
          </div>
        </div>
      ) : null}

      {section === 'history' ? (
        <div style={sec}>
          <h3 style={secH}>History · every press, newest first
            <select aria-label="Filter by reason" value={reasonFilter} onChange={(e) => setReasonFilter(e.target.value)} style={{ marginLeft: 'auto', minHeight: 30, borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', font: 'inherit', fontSize: '0.8rem', fontWeight: 500, ...(phone ? HISTORY_FILTER_PHONE : {}) }}>
              <option value="">Every reason</option>
              {Object.entries(REASON_WORDS).map(([k, w]) => <option key={k} value={k}>{w.past}</option>)}
            </select>
            <select aria-label="Filter by person" value={whoFilter} onChange={(e) => setWhoFilter(e.target.value)} style={{ minHeight: 30, borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', font: 'inherit', fontSize: '0.8rem', fontWeight: 500, ...(phone ? HISTORY_FILTER_PHONE : {}) }}>
              <option value="">Everyone</option>
              {people.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </h3>
{phone ? (
            // A phone (v2.8292): a row a press, newest first, a page at a time. A job can hold thousands, and a phone should not draw them all at once.
            (() => {
              const page = pagePhoneRows(historyRows, historyShown)
              return (
                <div data-testid="materials-phone-history">
                  {page.rows.map((m, i) => {
                    const p = historyPhoneRow(m, byLabel)
                    return (
                      <SectionPhoneRow key={p.key} first={i === 0} title={p.title} figure={p.figure}>
                        <span style={sectionPhoneLine}>{p.what}{p.creditDue ? <> <span style={chip('blue')}>credit due</span></> : null}{p.where ? (p.where.startsWith('→') ? ` ${p.where}` : ` · ${p.where}`) : ''}</span>
                        <span style={sectionPhoneLine}>{p.byName} · {when(p.at)}{p.note ? ` · ${p.note}` : ''}</span>
                      </SectionPhoneRow>
                    )
                  })}
                  {page.moreLabel ? <SectionPhoneMore label={page.moreLabel} onPress={() => setHistoryShown(page.next)} /> : null}
                </div>
              )
            })()
) : (
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr><th style={th}>When</th><th style={th}>What</th><th style={th}>Part</th><th style={{ ...th, ...num }}>Qty</th><th style={th}>Where</th><th style={th}>Who</th><th style={th}>Note</th></tr></thead>
            <tbody>
              {historyRows.map((m) => {
                const sign = movementSign(m.reason)
                const where = movementWhereWords(m, byLabel)
                return (
                  <tr key={m.id}>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{when(m.at)}</td>
                    <td style={td}>{REASON_WORDS[m.reason].past}{m.reason === 'returned' ? <> <span style={chip('blue')}>credit due</span></> : null}</td>
                    <td style={td}>{m.partName}</td>
                    <td style={{ ...td, ...num }}>{sign}{m.quantity}</td>
                    <td style={td}>{where}</td>
                    <td style={td}>{m.byName}</td>
                    <td style={{ ...td, ...muted }}>{m.reason === 'taken' ? '' : m.note}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
)}
        </div>
      ) : null}

      {section === 'onsite' && onSiteView === 'parts' ? (
        <div style={sec} data-testid="job-by-part">
          <h5 style={secH}>
            Every part on this job
            <span style={{ marginLeft: 'auto', fontWeight: 500, fontSize: '0.75rem', color: 'var(--text-muted)' }}>one row per part with its total and the boxes that hold it · two names are one row when their words are the same{siteId ? ', or when someone joined them on the site’s screen' : ''}</span>
          </h5>
          {siteId && siteName ? (
            <div style={{ ...muted, padding: '0.4rem 0.9rem', borderBottom: '1px solid var(--border)' }}>
              This job is on {siteName}.{' '}
              <button type="button" style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer' }} onClick={() => onOpenSite(siteId)}>Open the whole site</button>
            </div>
          ) : null}
          {(() => {
            const rows = sitePartRows([{ jobId, label: jobLabel(job, jobId), containers, places, lines, lastCounted: lastCountedByBox(movements) }], now, tieCanon(partTies.ties))
            if (rows.length === 0) return load.loaded ? <EmptyState compact main="No part is on hand on this job yet." tail="A crew counts parts into a box on the phone’s On site tab." /> : <p style={{ ...muted, margin: 0, padding: '0.75rem 0.9rem' }}>Reading the boxes…</p>
            return (
              <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                <thead><tr><th style={{ ...th, minWidth: 220 }}>Part</th><th style={{ ...th, ...num }}>On hand</th><th style={th}>In</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key} style={r.cannotFind > 0 || r.short > 0 ? { background: 'var(--bg-amber-100)' } : undefined}>
                      <td style={td}><span style={{ fontWeight: 600 }}>{r.name}</span>{r.manufacturer ? <span style={muted}> · {r.manufacturer}</span> : null}{spellingsWords(r) ? <span style={muted}> · {spellingsWords(r)}</span> : null}</td>
                      <td style={{ ...td, ...num, fontWeight: 700 }}>{r.total.toLocaleString('en-US')}</td>
                      <td style={td}>
                        <span style={{ display: 'inline-flex', gap: '0.3rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          {r.boxes.map((b) => <span key={`${b.containerId}:${b.spelling}`} style={chip('dim')}>{b.label} · {b.onHand.toLocaleString('en-US')}</span>)}
                          {r.cannotFind > 0 ? <span style={chip('amber')}>{r.cannotFind} can't find</span> : null}
                          {r.short > 0 ? <span style={chip('amber')}>{r.short} short at a count</span> : null}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          })()}
        </div>
      ) : null}

      {section === 'onsite' && onSiteView === 'map' ? (
        <div style={{ ...sec, padding: '0.75rem 0.9rem', display: 'grid', gap: '0.5rem' }}>
          <p style={{ margin: 0, ...muted }}>{mapPins.length ? `${mapPins.length} of ${containers.filter((c) => c.kind !== 'unsorted').length} boxes pinned by the crew. Amber pins are due a count.` : 'No box is pinned yet. A crew pins a box from its screen on the phone, where they stand.'}</p>
          <Suspense fallback={<p style={muted}>Loading the map…</p>}>
            <OnSiteMapLazy center={jobCenter} pins={mapPins} height={560} painted={painted.maps} onPaintedTap={(id) => openPaintedMap(id)} />
          </Suspense>
        </div>
      ) : null}


      {agentOpen ? (
        <div style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem' }} onClick={() => setAgentOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Have your agent land it" style={{ ...sec, overflow: 'auto', width: 'min(560px, 100%)', maxHeight: 'min(90vh, 100%)', padding: '1rem 1.25rem', display: 'grid', gap: '0.75rem', boxShadow: '0 12px 32px rgba(0,0,0,0.3)' }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Have your agent land it</h2>
            <ol style={{ margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '0.45rem', fontSize: '0.9rem' }}>
              <li>Connect the agent to the dev MCP server: Settings → Your account → Dev MCP keys → Issue a key.</li>
              <li>Tell it in words: <i>“Land invoice 48812 on job 972 from the PDF in my downloads.”</i></li>
              <li>It reads the file, calls <code>plan_delivery</code> and shows you the lines. You say yes. It calls <code>apply_delivery</code> with the plan’s hash, and the lines land in Unsorted with the invoice as their source, the same as the button here, each row signed with the agent’s name.</li>
            </ol>
            <p style={{ ...muted, margin: 0 }}>The verbs: <code>read_on_site(job)</code> for the containers, the lines and what is missing; <code>plan_delivery</code> → <code>apply_delivery</code> for an invoice or a PO; <code>plan_count</code> → <code>apply_count</code> for a count or an office correction; <code>plan_movement</code> → <code>apply_movement</code> for a press on a line; <code>plan_container</code> → <code>apply_container</code> for a cage or box. Each plan is a dry run you read first; apply writes only while the box is as the plan saw it.</p>
            <button type="button" style={{ ...btn, justifySelf: 'end' }} onClick={() => setAgentOpen(false)}>Close</button>
          </div>
        </div>
      ) : null}
      {phone && reservedOpen && jobStickers.blank > 0 ? createPortal(<Sheet title="Reserved stickers" onClose={() => setReservedOpen(false)}>{reservedBlock(() => setReservedOpen(false))}</Sheet>, document.body) : null}
      {/* The page's Print sheet on this job (v2.8282): a door to the windows below, and to another job's labels. */}
      {printSheet?.open ? (
        <MaterialsPrintSheet
          sheet={jobPrintSheet({ job, boxCount, runs: jobStickers.toPrint, role, dayWords })}
          onClose={printSheet.onClose}
          onRow={(row) => {
            const act = row.act
            if (act.kind === 'another-job') {
              printSheet.onAnotherJob()
              return
            }
            printSheet.onClose()
            if (act.kind === 'labels') setLabelsOpen({ only: null })
            else if (act.kind === 'manifest') setManifestOpen({ only: null })
            else if (act.kind === 'stickers') setStickersOpen({ run: null })
            else if (act.kind === 'reserved') {
              const r = jobStickers.toPrint.find((x) => x.run.id === act.runId)
              if (r) setStickersOpen({ run: act.waiting ? notPrintedRunToPrint(r) : reservedRunToPrint(r) })
            }
          }}
        />
      ) : null}
      {labelsOpen ? <LabelsPrintModal jobLabel={jobLabel(job, jobId)} containers={containers.filter((c) => c.kind !== 'unsorted')} lines={lines} places={places} only={labelsOpen.only} onClose={() => setLabelsOpen(null)} /> : null}
      {moveOpen ? <OnSiteMoveJobModal sourceJobId={jobId} jobs={moveJobs} siteOfJob={siteOfJob} role={role} onClose={() => setMoveOpen(false)} onMoved={(_from, _to, words) => { showToast(words, 'success'); /* The runs fold and the sticker numbers keep their own reads (v2.7329): the run went with the boxes. */ setRunsKey((k) => k + 1) }} /> : null}
      {onBoxesOpen ? <StickersOnBoxes jobId={jobId} jobLabel={jobLabel(job, jobId)} places={places} initialNames={onBoxesOpen.initial} onClose={() => setOnBoxesOpen(null)} onPlaced={(_answer, outcome) => { showToast(onBoxesToast(outcome), outcome.tone === 'success' ? 'success' : 'warning'); /* The new boxes, the fold's counts and the names beside each box are read again. */ void loadJob(jobId, { force: true }); setRunsKey((k) => k + 1) }} /> : null}
      {stickersOpen ? <PrintStickersModal jobId={jobId} jobLabel={jobLabel(job, jobId)} role={role} run={stickersOpen.run} onClose={() => setStickersOpen(null)} onMinted={() => setRunsKey((k) => k + 1)} onPrinted={() => setRunsKey((k) => k + 1)} /> : null}
      {(() => { const box = editingBoxId ? containers.find((c) => c.id === editingBoxId) : null; return box ? <BoxWindow key={`${box.id}:${whereBoxId === box.id ? 'where' : 'cage'}`} container={box} containers={containers} siteBoxes={siteBoxes} places={places} lines={lines} byName={byName} byUserId={byUserId} where={{ jobCenter, jobAddress: addr, photos, painted: painted.maps, onOpenWay: (id) => { setEditingBoxId(null); setWhereBoxId(null); openPaintedMap(id, addr || null) }, onSendSomeone: addTask ? (task) => { setEditingBoxId(null); setWhereBoxId(null); addTask.openAddModal({ preset: task }) } : undefined }} startTab={whereBoxId === box.id ? 'where' : 'cage'} onAddPart={() => { setEditingBoxId(null); setWhereBoxId(null); setAddPartBoxId(box.id) }} onClose={() => { setEditingBoxId(null); setWhereBoxId(null) }} onSaved={(words) => { setEditingBoxId(null); setWhereBoxId(null); showToast(words, 'success') }} /> : null })()}
      {(() => {
        const box = addPartBoxId ? containers.find((c) => c.id === addPartBoxId) : null
        if (!box) return null
        // The same sheet and the same row as the phone's box screen: delivered into the box, added on site, in this person's name.
        return createPortal(
          <AddPartSheet
            container={box}
            names={knownNames}
            searchParts={searchPartsBook}
            onClose={() => setAddPartBoxId(null)}
            onAdd={(part, n) => {
              try {
                addPartTo(box, part, n)
                setAddPartBoxId(null)
                showToast(addPartDoneWords(n, part.partName, box.label), 'success')
              } catch (e) {
                showToast(formatErrorMessage(e, ADD_PART_FAILED), 'error')
              }
            }}
            onAddAnother={(part, n) => {
              // The sheet stays for the next part and says what went in; a write that fails says why and the part stays picked.
              try {
                addPartTo(box, part, n)
                return true
              } catch (e) {
                showToast(formatErrorMessage(e, ADD_PART_FAILED), 'error')
                return false
              }
            }}
          />,
          document.body,
        )
      })()}
      {manifestOpen ? <ManifestPrintModal jobLabel={jobLabel(job, jobId)} site={job?.job_address?.trim() ?? ''} containers={containers} lines={lines} movements={movements} places={places} only={manifestOpen.only} onClose={() => setManifestOpen(null)} /> : null}
    </div>
  )
}

/** The half sheet per container: the stencil big, the job, a QR that is a plain link to the container's screen. Always light, for paper. */
