import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useConfirmDialog } from '../contexts/ConfirmDialogContext'
import { useToastContext } from '../contexts/ToastContext'
import { formatErrorMessage } from '../utils/errorHandling'
import { JOB_NOTE_DELETED_WORDS, TEST_NOTE_DELETE_PRESS, jobNoteDeleteConfirm, jobNoteDeleteProblem, noteAnswerCounts, noteDeleteWhy, testNoteDeleteDrawn } from '../lib/notes/testNoteDelete'
import { deleteTestJobNote } from '../lib/notes/testNoteDeleteIo'
import type { JobEstimateAuthor } from '../lib/jobs/jobPeople'
import { JobPeopleNames } from './jobs/JobPeopleNames'
import { useNarrowViewport640 } from '../hooks/useNarrowViewport640'
import { activityPillStyle, activityPillsOnOneRow, ONE_ROW_PILLS } from '../lib/phonePress'
import { ScrollableTabStrip } from './ScrollableTabStrip'
import { getDispatchNoteDisplayMeta, formatDispatchNoteTimeChicago } from '../utils/dispatchNoteDisplay'
import type { UserRole } from '../hooks/useAuth'
import { displayReportTemplateName } from '../lib/reportTemplateDisplayName'
import { allReportFieldLinesForThread } from '../lib/reportForViewFromJobLedgerRow'
import { eventRenderMeta } from '../lib/jobActivityEvent'
import {
  ACTIVITY_FILTERS,
  JOB_ACTIVITY_FILTERS,
  resolveActivityFilter,
  visibleActivityFilters,
  type JobActivityFilter,
} from '../lib/jobActivityFilter'
import { useJobActivityFilterAccess } from '../hooks/useJobActivityFilterAccess'
import type { JobActivityMessage } from '../lib/jobs/jobActivityMessages'
import { countJobUpdates, filterJobUpdates, mergeJobUpdates } from '../lib/jobs/jobUpdatesCustomerLines'
import { JobUpdatesCustomerLine } from './jobs/JobUpdatesCustomerLine'
import { JOB_BOX_KINDS, type JobBoxKind } from '../lib/messages/jobBox'
import { KIND_LOOK, RING } from './gc/messages/reply/kindLook'
import { formatDecimalWorkHoursToHhMm } from '../lib/formatDecimalWorkHoursHhMm'
import {
  scheduleFormatDateLongNoWeekday,
  scheduleFormatWindow,
} from '../lib/jobScheduleChicago'
import { clampCompletenessPct } from '../lib/jobs/jobCompleteness'
import { pctNoteRequired, validatePctCommit } from '../lib/jobs/stagesPctNote'
import { recordedPercentProvenance } from '../lib/jobPercentProvenance'
import { PercentProvenanceChip } from './jobs/PercentProvenanceChip'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'
import { ReportPhotosStrip } from './reports/ReportPhotosStrip'
import { canTagInJobNotes } from '../lib/jobs/noteTags'
import { noteComposerLook } from '../lib/jobs/noteComposerLook'
import { useJobNoteTags } from '../hooks/useJobNoteTags'
import { useNoteTagBox } from './jobs/NoteTagBox'
import { TaggedNoteBody } from './jobs/TaggedNoteBody'
import { ReportPhotoCount } from './reports/ReportPhotoCount'
import { useReportPhotoCounts } from '../hooks/useReportPhotoCounts'
import { useMarkedPhotoNotes } from '../hooks/useMarkedPhotoNotes'
import { markedNoteIds } from '../lib/photos/jobPhotoNotes'
import { MarkedPhotoOnNote } from './photos/MarkedPhotoOnNote'
import type { ClockTripTag } from '../lib/trips/jobTrips'
import { TripClockTag } from './trips/TripClockTag'
import type { JobThreadNoteRow, JobThreadActivityItem } from '../lib/jobThreadActivityItem'

/** A note's row and an Activity item. The types live in `src/lib/jobThreadActivityItem.ts`, so the Activity kernels can name them without reading this panel (punch list #434). */
export type { JobThreadNoteRow, JobThreadActivityItem }

export type JobThreadStampActions = {
  onArrived: () => void
  onLeaving: () => void
}

/** `window.dispatchEvent(new CustomEvent(JOB_THREAD_COMPOSE_EVENT, { detail: { mode: 'note' | 'pct' } }))` — from the job window's phone bar. */
export const JOB_THREAD_COMPOSE_EVENT = 'pipetooling:job-thread-compose'

type JobThreadNotesPanelProps = {
  /** Merged notes + job field reports (Job detail modal / Job Mode). When set, `notes` is ignored. */
  activity?: JobThreadActivityItem[]
  /** Note-only (e.g. Job detail modal). Used when `activity` is omitted. */
  notes?: JobThreadNoteRow[]
  /** What each clock line wears on a job whose site has trips (punch list #379), by the line's key. Left out, no line changes. */
  clockTripTags?: ReadonlyMap<string, ClockTripTag>
  loading: boolean
  canPost: boolean
  draft: string
  onDraftChange: (v: string) => void
  onSubmit: () => void
  /**
   * Tagging a teammate (punch list #363): the Pipeline job these notes belong to. With it and `onSubmitTagged` the
   * box offers the list of names, and a posted note draws its chips and who it waits on. Absent on an estimate's notes.
   */
  tagJobId?: string | null
  /** The reader, whose own tags draw amber and read as you. Handed in by the host, which already holds it. */
  tagViewerId?: string | null
  /** The post when the box can tag: the ids of the teammates picked in the words. Used in place of `onSubmit`. */
  onSubmitTagged?: (taggedUserIds: string[]) => void
  submitting: boolean
  emptyLabel?: string
  /** Centered heading when `showSectionTitle` is true. */
  sectionTitle?: string
  /** When false, hide the centered section title (e.g. Job detail modal). */
  showSectionTitle?: boolean
  /** When false, no placeholder row when there are no notes yet. */
  showEmptyPlaceholder?: boolean
  /** When false, hide the visible "Add a note" label; textarea keeps placeholder / aria-label. */
  showComposerLabel?: boolean
  /** Quick stamps for job ledger thread notes (typically Job Detail modal via **`jobThreadStampActions`**). */
  jobThreadStampActions?: JobThreadStampActions
  /** Passed to {@link displayReportTemplateName} for report row titles and ReportViewModal. */
  viewerRole?: UserRole | null
  /**
   * Deleting a test job's note (punch list #443, row 13): the job's names, so a dev reads **Delete…** on each note,
   * live on a ZZ test job and dead with its reason on any other. Left out, no note offers a delete.
   */
  noteDeleteJob?: { job_name?: string | null; customer_name?: string | null } | null
  /** Called once a note is deleted, so the host reads its notes again. */
  onNoteDeleted?: () => void
  /** Pipeline % complete (jobs_ledger.pct_complete); null when never set. Enables the "Set % complete" control. */
  pctComplete?: number | null
  /** Whether the viewer may edit the percent (dev / master / assistant / primary). */
  canEditPct?: boolean
  /** True while the percent commit is in flight. */
  pctSaving?: boolean
  /**
   * Commit a new percent plus the accompanying note text. The parent posts a
   * thread note ("N% complete — <note>") and writes jobs_ledger.pct_complete.
   * Required when `canEditPct` is set.
   */
  onCommitPct?: (value: number, note: string) => void | Promise<void>
  /**
   * Leave Report from the job window (punch list #135, v2.5688): when given, a
   * ＋ Report chip in the pills' own family sits right after the Reports pill
   * and opens the per-job report form. The host refreshes the feed on save.
   */
  onLeaveReport?: () => void
  /** People assigned to the job (jobs_ledger_team_members). Shown top-left. */
  teamMembers?: Array<{ user_id: string; name: string | null }>
  /** The author of the signed estimate the job came from (v2.6694): the E chip beside their name on the people line. */
  estimateAuthor?: JobEstimateAuthor | null
  /**
   * Residential R2: Text and Email to the job's customer beside the note, through a kinds row over the composer (the
   * job's window, for the office team). Note is this composer, as it was; Text and Email draw `render`'s box in its place.
   */
  customerBox?: { render: (kind: 'text' | 'email') => ReactNode }
  /**
   * The tech's door to the customer (v2.5527): the job's lines with its customer, from `customerLinesForJobUpdates`,
   * listed in orange beside the activity under a Customer pill. Null while the read is out. Left out, no pill: the
   * office's surfaces, and anyone who reads no lines.
   */
  customerLines?: readonly JobActivityMessage[] | null
  /**
   * The host draws the card this panel sits in (the job window's Activity fold on a phone). On a phone the card is
   * then the one box: the panel and the composer are flat and the note box runs the card's inner width
   * (`noteComposerLook`). Left out, and at a desk, the panel keeps its own box.
   */
  hostCard?: boolean
}

const ACTIVITY_LIST_MAX_HEIGHT = 'min(280px, 45vh)'

function JobThreadStampButtons({
  actions,
  submitting,
  minHeight,
}: {
  actions: JobThreadStampActions
  submitting: boolean
  /** A thumb's height on a phone; left out at a desk. */
  minHeight?: number
}) {
  const base = {
    ...(minHeight ? { minHeight } : null),
    padding: '0.35rem 0.65rem',
    fontSize: '0.8125rem',
    fontWeight: 600,
    borderRadius: 4,
    flexShrink: 0,
    cursor: submitting ? ('not-allowed' as const) : ('pointer' as const),
  }
  const arrivedStyle = submitting
    ? { ...base, border: '1px solid var(--border)', background: 'var(--bg-muted)', color: 'var(--text-faint)' }
    : { ...base, border: '1px solid #166534', background: '#15803d', color: '#ffffff' }
  const leavingStyle = submitting
    ? { ...base, border: '1px solid var(--border)', background: 'var(--bg-muted)', color: 'var(--text-faint)' }
    : { ...base, border: '1px solid #f59e0b', background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' }
  return (
    <>
      <button
        type="button"
        disabled={submitting}
        style={arrivedStyle}
        onClick={actions.onArrived}
        aria-label="Post arrived at job note"
      >
        Arrived
      </button>
      <button
        type="button"
        disabled={submitting}
        style={leavingStyle}
        onClick={actions.onLeaving}
        aria-label="Post leaving job note"
      >
        Leaving
      </button>
    </>
  )
}

export function JobThreadNotesPanel({
  activity: activityProp,
  notes,
  clockTripTags,
  loading,
  canPost,
  draft,
  onDraftChange,
  onSubmit,
  tagJobId = null,
  tagViewerId = null,
  onSubmitTagged,
  submitting,
  emptyLabel = 'No activity yet.',
  sectionTitle = 'Job activity / notes',
  showSectionTitle = true,
  showEmptyPlaceholder = true,
  showComposerLabel = true,
  jobThreadStampActions,
  noteDeleteJob = null,
  onNoteDeleted,
  viewerRole,
  pctComplete,
  canEditPct = false,
  pctSaving = false,
  onCommitPct,
  onLeaveReport,
  teamMembers,
  estimateAuthor = null,
  customerBox,
  customerLines,
  hostCard = false,
}: JobThreadNotesPanelProps) {
  // The phone's look (2026-11-21): one box where the host draws the card, the short hint, 16 px words, a thumb's presses.
  const narrow = useNarrowViewport640()
  const look = noteComposerLook({ phone: narrow, hostCard })
  const pressHeight = look.pressMinHeight != null ? { minHeight: look.pressMinHeight } : null
  const [boxKind, setBoxKind] = useState<JobBoxKind>('note')
  const [pctEditorOpen, setPctEditorOpen] = useState(false)
  const [pctDraft, setPctDraft] = useState(pctComplete ?? 0)
  // Who set the recorded % (v2.2852): the crew, when the newest report with a % says the same number; else the office.
  const pctProvenance = useMemo(
    () =>
      recordedPercentProvenance(
        pctComplete,
        (activityProp ?? []).flatMap((i) => (i.kind === 'report' ? [{ created_at: i.report.created_at, field_values: i.report.field_values ?? null }] : [])),
      ),
    [pctComplete, activityProp],
  )
  const [pctNoteError, setPctNoteError] = useState<string | null>(null)
  const openPctEditor = useCallback(() => {
    setPctDraft(pctComplete ?? 0)
    setPctNoteError(null)
    setPctEditorOpen(true)
  }, [pctComplete])
  // Punch list #30, PR 2b: the job window's phone bar asks the composer for the note box or the
  // % editor through a window event, since the bar sits outside this pane.
  useEffect(() => {
    const onCompose = (e: Event) => {
      const mode = (e as CustomEvent<{ mode?: 'note' | 'pct' }>).detail?.mode
      if (mode === 'pct') {
        if (canEditPct) openPctEditor()
        return
      }
      noteBodyRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      noteBodyRef.current?.focus()
    }
    window.addEventListener(JOB_THREAD_COMPOSE_EVENT, onCompose)
    return () => window.removeEventListener(JOB_THREAD_COMPOSE_EVENT, onCompose)
  }, [canEditPct, openPctEditor])
  const cancelPctEditor = useCallback(() => {
    setPctEditorOpen(false)
    setPctNoteError(null)
  }, [])
  // Close once a commit finishes (pctSaving true → false).
  const wasPctSaving = useRef(pctSaving)
  useEffect(() => {
    if (wasPctSaving.current && !pctSaving) {
      setPctEditorOpen(false)
      setPctNoteError(null)
    }
    wasPctSaving.current = pctSaving
  }, [pctSaving])
  const commitPctEditor = useCallback(() => {
    const check = validatePctCommit(pctDraft, draft)
    if (!check.ok) {
      setPctNoteError(check.error)
      return
    }
    setPctNoteError(null)
    void onCommitPct?.(pctDraft, draft)
  }, [pctDraft, draft, onCommitPct])
  const noteBodyRef = useRef<HTMLTextAreaElement>(null)
  // Tagging a teammate (punch list #363): the list above the box, and the tags on the job's posted notes.
  const viewerId = tagViewerId ?? null
  // Deleting a test job's note (punch list #443, row 13): a dev's take-back of Post note, on a ZZ test job alone.
  const confirmDialog = useConfirmDialog()
  const { showToast } = useToastContext()
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null)
  const noteDeleteDrawn = testNoteDeleteDrawn(viewerRole) && !!tagJobId && noteDeleteJob != null
  const noteDeleteProblem = noteDeleteDrawn ? jobNoteDeleteProblem(noteDeleteJob) : ''
  const deleteNote = async (noteId: string, authorName: string) => {
    if (!tagJobId || noteDeleteProblem || deletingNoteId) return
    if (!(await confirmDialog({ ...jobNoteDeleteConfirm(authorName), danger: true }))) return
    setDeletingNoteId(noteId)
    try {
      await deleteTestJobNote(noteId, tagJobId)
      showToast(JOB_NOTE_DELETED_WORDS, 'success')
      onNoteDeleted?.()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The note was not deleted.'), 'error')
    } finally {
      setDeletingNoteId(null)
    }
  }
  const tagging = Boolean(tagJobId && onSubmitTagged)
  const noteTags = useJobNoteTags(tagJobId, (activityProp ?? notes ?? []).length)
  // A note a tag names as its answer stays, and its press says so before it is pressed (finding 273). The answers are
  // counted from the tags read above for the chips: no read of the press's own.
  const noteAnswers = useMemo(() => noteAnswerCounts(noteTags), [noteTags])
  const tagBox = useNoteTagBox({ jobId: tagJobId ?? '', draft, setDraft: onDraftChange, inputRef: noteBodyRef, enabled: tagging && canPost && canTagInJobNotes(viewerRole), place: 'above', bigAt: look.pressMinHeight != null })
  const sendNote = () => {
    if (tagging && onSubmitTagged) {
      onSubmitTagged(tagBox.taggedIds(draft.trim()))
      tagBox.reset()
    } else onSubmit()
  }
  const activityScrollRef = useRef<HTMLDivElement>(null)

  const syncNoteTextareaHeight = useCallback(() => {
    const el = noteBodyRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [])

  useEffect(() => {
    if (!canPost) return
    syncNoteTextareaHeight()
  }, [canPost, draft, submitting, syncNoteTextareaHeight])

  const activity: JobThreadActivityItem[] = useMemo(
    () =>
      activityProp ??
      (notes ?? []).map((n) => ({
        kind: 'note' as const,
        note: n,
      })),
    [activityProp, notes],
  )
  // The reports' photos (punch list #229, PR 3): one count read for the thread's reports; a badge on the item, the
  // compact strip under its lines when it has any.
  const reportIds = useMemo(() => activity.flatMap((i) => (i.kind === 'report' ? [i.report.id] : [])), [activity])
  const photoCounts = useReportPhotoCounts(reportIds)
  // A marked copy rides on its note (punch list #497, PR 2): one read for the notes whose words are a marked copy's.
  const markedIds = useMemo(() => markedNoteIds(activity.flatMap((i) => (i.kind === 'note' ? [i.note] : []))), [activity])
  const markedPhotos = useMarkedPhotoNotes(markedIds)

  const [chosenFilter, setActivityFilter] = useState<JobActivityFilter>('all')
  const filterEnabled = activityProp != null
  // The chips this viewer is drawn (2026-11-20): Reports and Billing only for a person who reads them on this job.
  const filterAccess = useJobActivityFilterAccess(filterEnabled ? tagJobId : null, viewerRole, tagViewerId)
  // The customer's lines (v2.5527) join the activity by time, under their own pill.
  const withCustomer = filterEnabled && customerLines !== undefined
  const entries = useMemo(
    () => mergeJobUpdates(activity, withCustomer ? (customerLines ?? []) : []),
    [activity, withCustomer, customerLines],
  )
  // Per-bucket counts for the filter pills — same array the filter reads, so a
  // pill's number always matches what clicking it shows.
  const activityCounts = useMemo(
    () => (filterEnabled ? countJobUpdates(entries) : null),
    [filterEnabled, entries],
  )
  const everyFilter: { value: JobActivityFilter; label: string }[] = withCustomer ? JOB_ACTIVITY_FILTERS : ACTIVITY_FILTERS
  const filters = useMemo(
    () => visibleActivityFilters(everyFilter, filterAccess, activityCounts),
    [everyFilter, filterAccess, activityCounts],
  )
  // A chosen filter whose chip is not drawn for this viewer reads as All.
  const activityFilter = resolveActivityFilter(chosenFilter, filters)
  const visibleEntries = useMemo(
    () => (filterEnabled ? filterJobUpdates(entries, activityFilter) : entries),
    [filterEnabled, entries, activityFilter],
  )
  // If the selected bucket empties out (items reloaded, note deleted), fall
  // back to All rather than stranding the user on a blank feed behind a pill
  // that is now demoted to non-clickable.
  useEffect(() => {
    if (activityFilter === 'all') return
    if (activityCounts && activityCounts[activityFilter] === 0) setActivityFilter('all')
  }, [activityCounts, activityFilter])

  const activityTailKey = useMemo(() => {
    const lastEntry = visibleEntries[visibleEntries.length - 1]
    if (!lastEntry) return ''
    if (lastEntry.kind === 'customer') return `m:${lastEntry.line.id}`
    const last = lastEntry.item
    if (last.kind === 'note') return `n:${last.note.id}`
    if (last.kind === 'report') return `r:${last.report.id}`
    if (last.kind === 'clock_session') return `c:${last.clock.dedupeKey}`
    if (last.kind === 'event') return `e:${last.event.dedupeKey}`
    return `s:${last.schedule.dedupeKey}`
  }, [visibleEntries])

  // Re-pin the list to newest whenever the tail changes.
  useLayoutEffect(() => {
    if (loading) return
    const el = activityScrollRef.current
    if (!el) return
    requestAnimationFrame(() => {
      const box = activityScrollRef.current
      if (!box) return
      box.scrollTop = box.scrollHeight
    })
  }, [loading, visibleEntries.length, activityTailKey])

  // The pills at 32 px on a phone (punch list #189, PR 3), the office's small chip at a desk.
  const narrowForPills = narrow
  const pillsOnOneRow = activityPillsOnOneRow({ narrow: narrowForPills, withCustomer })
  const pillStyle = pillsOnOneRow
    ? { ...activityPillStyle(narrowForPills), padding: ONE_ROW_PILLS.pill, flexShrink: 0 }
    : activityPillStyle(narrowForPills)

  // The pills, drawn once for either row below.
  const pillRow: ReactNode = filterEnabled ? (
    <>
      {everyFilter.map((f) => {
        const drawn = filters.some((v) => v.value === f.value)
        // A chip this viewer is not drawn leaves no gap. The ＋ Report door keeps the Reports pill's place for a
        // hand who leaves reports and reads only their own.
        if (!drawn && !(f.value === 'reports' && onLeaveReport)) return null
        const active = activityFilter === f.value
        const count = f.value === 'all' ? null : (activityCounts?.[f.value] ?? 0)
        // Empty buckets demote to quiet non-clickable text (the v2.1475
        // Reports-pill pattern): present so the vocabulary stays fixed,
        // silent so rows with real activity pop. All is always clickable.
        const empty = f.value !== 'all' && count === 0
        // The door after the word (v2.5688): the ＋ Report chip, in the pills' own height and
        // radius with blue words, right after the Reports pill — the filter, then the act.
        const withChip = (pill: ReactNode): ReactNode =>
          f.value === 'reports' && onLeaveReport
            ? [
                drawn ? pill : null,
                <button
                  key="leave-report"
                  type="button"
                  onClick={onLeaveReport}
                  aria-label="Leave Report"
                  title="Leave Report"
                  style={{
                    ...pillStyle,
                    cursor: 'pointer',
                    border: '1px solid var(--border-blue)',
                    background: 'var(--surface)',
                    color: 'var(--text-link)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  ＋ Report
                </button>,
              ]
            : pill
        if (empty) {
          return withChip(
            <button
              key={f.value}
              data-tabkey={f.value}
              type="button"
              role="tab"
              aria-selected={false}
              aria-disabled
              title={`No ${f.label.toLowerCase()} yet`}
              style={{
                ...pillStyle,
                cursor: 'default',
                border: '1px solid transparent',
                background: 'transparent',
                color: 'var(--text-faint)',
                ...(pillsOnOneRow ? { padding: ONE_ROW_PILLS.word } : null),
              }}
            >
              {f.label}
            </button>
          )
        }
        return withChip(
          <button
            key={f.value}
            data-tabkey={f.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setActivityFilter(f.value)}
            style={{
              ...pillStyle,
              cursor: 'pointer',
              border: `1px solid ${active ? '#2563eb' : 'var(--border-strong)'}`,
              background: active ? '#2563eb' : 'var(--surface)',
              color: active ? '#fff' : 'var(--text-muted)',
            }}
          >
            {f.label}
            {count != null ? (
              <span
                style={{
                  marginLeft: pillsOnOneRow ? ONE_ROW_PILLS.countGap : '0.3rem',
                  fontWeight: 700,
                  color: active ? '#fff' : 'var(--text-link)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {count}
              </span>
            ) : null}
          </button>
        )
      })}
      {pctComplete != null ? (
        <span
          title="Pipeline % complete for this job"
          style={{ marginLeft: 'auto', fontSize: '0.8125rem', color: 'var(--text-700)', whiteSpace: 'nowrap' }}
        >
          {pctComplete}% complete
          {activityProp ? <PercentProvenanceChip source={pctProvenance.source} reportedOn={pctProvenance.reportedOn} /> : null}
        </span>
      ) : null}
    </>
  ) : null

  return (
    <div
      data-note-panel={look.flat ? 'flat' : 'boxed'}
      style={
        look.flat
          ? // The host's card is the box: no border, no fill and no side padding of the panel's own.
            { padding: '0.25rem 0 0' }
          : {
              padding: '0.75rem',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 6,
            }
      }
    >
      {(teamMembers && teamMembers.length > 0) || showSectionTitle ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
          {teamMembers && teamMembers.length > 0 ? (
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-700)' }}>
              <JobPeopleNames team={teamMembers} author={estimateAuthor} />
            </span>
          ) : null}
          {showSectionTitle ? (
            <span style={{ marginLeft: 'auto', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-700)' }}>
              {sectionTitle}
            </span>
          ) : null}
        </div>
      ) : null}
      {filterEnabled ? (
        pillsOnOneRow ? (
          // One row (2026-11-20): a tech's four pills and Customer ran 55 px past a phone's card, so Customer sat
          // alone on a second row. Trimmed to stand whole at 390 px, and sliding when the row is longer still.
          <div style={{ marginBottom: '0.5rem' }}>
            <ScrollableTabStrip
              role="tablist"
              ariaLabel="Filter activity"
              align="start"
              fadeColor="var(--surface)"
              gap={ONE_ROW_PILLS.gap}
              fadeSlack={ONE_ROW_PILLS.fadeSlack}
              activeKey={activityFilter}
            >
              {pillRow}
            </ScrollableTabStrip>
          </div>
        ) : (
          <div
            role="tablist"
            aria-label="Filter activity"
            style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.25rem', marginBottom: '0.5rem' }}
          >
            {pillRow}
          </div>
        )
      ) : null}
      {loading ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: '0 0 0.75rem 0' }}>Loading…</p>
      ) : (
        <div
          ref={activityScrollRef}
          data-activity-scroll=""
          style={{
            maxHeight: ACTIVITY_LIST_MAX_HEIGHT,
            overflowY: 'auto',
            // A crisp edge under the list (v2.1768): without it a half-scrolled
            // entry visually merged into the composer right below. A flat composer draws that one line itself,
            // right on the list's foot, so it lies over the last entry's own rule instead of doubling it.
            ...(look.flat ? null : { borderBottom: '1px solid var(--border)', paddingBottom: '0.35rem', marginBottom: '0.25rem' }),
            minHeight: 0,
          }}
        >
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {visibleEntries.length === 0 ? (
              showEmptyPlaceholder ? (
                <li style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>{emptyLabel}</li>
              ) : null
            ) : (
              visibleEntries.map((entry) => {
                if (entry.kind === 'customer') return <JobUpdatesCustomerLine key={`m-${entry.line.id}`} line={entry.line} />
                const item = entry.item
                if (item.kind === 'schedule_block') {
                  const s = item.schedule
                  const { weekdayTimeChicago, daysAgoLabel } = getDispatchNoteDisplayMeta(s.sortAt)
                  const dateLine = scheduleFormatDateLongNoWeekday(s.work_date)
                  const windowLine = scheduleFormatWindow(s.time_start, s.time_end)
                  return (
                    <li
                      key={s.dedupeKey}
                      style={{
                        padding: '0.5rem 0',
                        borderBottom: '1px solid var(--border)',
                        fontSize: '0.8125rem',
                        borderLeft: '3px solid var(--border-green)',
                        paddingLeft: '0.5rem',
                        marginLeft: 0,
                      }}
                    >
                      <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>
                        <span
                          style={{
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            color: 'var(--text-green-700)',
                            marginRight: '0.35rem',
                            verticalAlign: 'middle',
                          }}
                        >
                          Schedule
                        </span>
                        <span style={{ marginLeft: '0.35rem' }}>
                          {weekdayTimeChicago} · {daysAgoLabel}
                        </span>
                      </div>
                      <div style={{ color: 'var(--text-600)', marginBottom: 4, fontSize: '0.8125rem' }}>
                        {dateLine} · {windowLine}
                        {s.assigneeLabels ? (
                          <span style={{ color: 'var(--text-muted)' }}>{` · ${s.assigneeLabels}`}</span>
                        ) : null}
                      </div>
                      <div style={{ color: 'var(--text-gray-800)', whiteSpace: 'pre-wrap' }}>{s.note}</div>
                    </li>
                  )
                }
                if (item.kind === 'clock_session') {
                  const c = item.clock
                  const { weekdayTimeChicago, daysAgoLabel } = getDispatchNoteDisplayMeta(c.sortAt)
                  const inLabel = c.clockedInAt ? formatDispatchNoteTimeChicago(c.clockedInAt) : '—'
                  const outLabel = c.clockedOutAt ? formatDispatchNoteTimeChicago(c.clockedOutAt) : null
                  const durLabel = c.durationHours != null ? formatDecimalWorkHoursToHhMm(c.durationHours) : null
                  // On a job whose site has trips (punch list #379): the trip's tag, or the quiet chip for a day at home for the site.
                  const tripTag = clockTripTags?.get(c.dedupeKey)
                  return (
                    <li
                      key={c.dedupeKey}
                      style={{
                        padding: '0.5rem 0',
                        borderBottom: '1px solid var(--border)',
                        fontSize: '0.8125rem',
                        borderLeft: '3px solid var(--border-indigo)',
                        paddingLeft: '0.5rem',
                        marginLeft: 0,
                      }}
                    >
                      <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>
                        <span
                          style={{
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            color: 'var(--text-indigo-800)',
                            marginRight: '0.35rem',
                            verticalAlign: 'middle',
                          }}
                        >
                          Clock
                        </span>
                        <strong style={{ color: 'var(--text-strong)' }}>{c.personName}</strong>
                        <span style={{ marginLeft: '0.5rem' }}>
                          {weekdayTimeChicago} · {daysAgoLabel}
                        </span>
                        {tripTag ? <TripClockTag tag={tripTag} /> : null}
                      </div>
                      <div style={{ color: 'var(--text-600)', fontSize: '0.8125rem' }}>
                        {outLabel
                          ? `${inLabel} → ${outLabel}${durLabel ? ` · ${durLabel}` : ''}`
                          : `${inLabel} → still on the clock`}
                        {c.status === 'pending' ? (
                          <span
                            style={{
                              marginLeft: '0.4rem',
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              color: 'var(--text-amber-800)',
                              background: 'var(--bg-amber-100)',
                              border: '1px solid var(--border-amber-soft)',
                              borderRadius: 4,
                              padding: '0 0.3rem',
                              verticalAlign: 'middle',
                            }}
                          >
                            Pending approval
                          </span>
                        ) : null}
                      </div>
                      {c.note ? (
                        <div style={{ color: 'var(--text-gray-800)', whiteSpace: 'pre-wrap', marginTop: 4 }}>{c.note}</div>
                      ) : null}
                    </li>
                  )
                }
                if (item.kind === 'event') {
                  const ev = item.event
                  const meta = eventRenderMeta(ev.type)
                  const { weekdayTimeChicago, daysAgoLabel } = getDispatchNoteDisplayMeta(ev.occurredAt)
                  return (
                    <li
                      key={ev.dedupeKey}
                      style={{
                        padding: '0.5rem 0',
                        borderBottom: '1px solid var(--border)',
                        fontSize: '0.8125rem',
                        borderLeft: `3px solid ${meta.borderColor}`,
                        paddingLeft: '0.5rem',
                        marginLeft: 0,
                      }}
                    >
                      <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>
                        <span
                          style={{
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            color: meta.tagColor,
                            marginRight: '0.35rem',
                            verticalAlign: 'middle',
                          }}
                        >
                          {meta.tag}
                        </span>
                        <strong style={{ color: 'var(--text-strong)' }}>{ev.actorName?.trim() || 'System'}</strong>
                        <span style={{ marginLeft: '0.5rem' }}>
                          {weekdayTimeChicago} · {daysAgoLabel}
                        </span>
                      </div>
                      <div style={{ color: 'var(--text-gray-800)', whiteSpace: 'pre-wrap' }}>{ev.summary}</div>
                    </li>
                  )
                }
                if (item.kind === 'note') {
                  const n = item.note
                  const authorName = n.author?.name?.trim() || 'Unknown'
                  const { weekdayTimeChicago, daysAgoLabel } = getDispatchNoteDisplayMeta(n.created_at)
                  const noteDeleteWhyNot = noteDeleteDrawn ? noteDeleteWhy(noteDeleteProblem, noteAnswers.get(n.id)) : ''
                  return (
                    <li
                      key={`n-${n.id}`}
                      style={{
                        padding: '0.5rem 0',
                        borderBottom: '1px solid var(--border)',
                        fontSize: '0.8125rem',
                      }}
                    >
                      <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>
                        <strong style={{ color: 'var(--text-strong)' }}>{authorName}</strong>
                        <span style={{ marginLeft: '0.5rem' }}>
                          {weekdayTimeChicago} · {daysAgoLabel}
                        </span>
                        {noteDeleteDrawn ? (
                          <>
                            <button
                              type="button"
                              data-testid="job-note-delete"
                              aria-label={`${TEST_NOTE_DELETE_PRESS} ${authorName}’s note`}
                              title={noteDeleteWhyNot || 'Delete this note. Only a developer sees this press.'}
                              aria-disabled={!!noteDeleteWhyNot || deletingNoteId != null}
                              onClick={() => { if (!noteDeleteWhyNot && !deletingNoteId) void deleteNote(n.id, authorName) }}
                              style={{ marginLeft: '0.5rem', background: 'none', border: 'none', padding: 0, fontFamily: 'inherit', fontSize: 'inherit', textDecoration: 'underline', color: noteDeleteWhyNot ? 'var(--text-faint)' : 'var(--text-red-600)', cursor: noteDeleteWhyNot || deletingNoteId ? 'default' : 'pointer' }}
                            >
                              {deletingNoteId === n.id ? 'Deleting…' : TEST_NOTE_DELETE_PRESS}
                            </button>
                            {noteDeleteWhyNot ? <span style={{ marginLeft: '0.35rem', color: 'var(--text-faint)' }} data-testid="job-note-delete-why">{noteDeleteWhyNot}</span> : null}
                          </>
                        ) : null}
                      </div>
                      <div style={{ color: 'var(--text-gray-800)', whiteSpace: 'pre-wrap' }}>
                        <TaggedNoteBody body={n.body} tags={noteTags.get(n.id)} postedIso={n.created_at} viewerId={viewerId} />
                      </div>
                      {markedPhotos.get(n.id) ? <MarkedPhotoOnNote photo={markedPhotos.get(n.id)!} /> : null}
                    </li>
                  )
                }
                const r = item.report
                const { weekdayTimeChicago, daysAgoLabel } = getDispatchNoteDisplayMeta(r.created_at)
                const fieldLines = allReportFieldLinesForThread(r)
                return (
                  <li
                    key={`r-${r.id}`}
                    style={{
                      padding: '0.5rem 0',
                      borderBottom: '1px solid var(--border)',
                      fontSize: '0.8125rem',
                      borderLeft: '3px solid #93c5fd',
                      paddingLeft: '0.5rem',
                      marginLeft: 0,
                    }}
                  >
                    <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>
                      <span
                        style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          color: 'var(--text-link)',
                          marginRight: '0.35rem',
                          verticalAlign: 'middle',
                        }}
                      >
                        Report
                      </span>
                      <strong style={{ color: 'var(--text-strong)' }}>{r.created_by_name?.trim() || 'Unknown'}</strong>
                      <span style={{ marginLeft: '0.5rem' }}>
                        {weekdayTimeChicago} · {daysAgoLabel}
                      </span>
                      <ReportPhotoCount count={photoCounts.get(r.id)} style={{ marginLeft: '0.5rem' }} />
                    </div>
                    <div style={{ color: 'var(--text-gray-800)' }}>
                      <span style={{ fontWeight: 600 }}>{displayReportTemplateName(r.template_name, viewerRole)}</span>
                      {fieldLines.length > 0 ? (
                        <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {fieldLines.map((l, i) => (
                            <div key={`${l.label}-${i}`} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                              {l.label ? (
                                <>
                                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{l.label}</span>
                                  {' — '}
                                </>
                              ) : null}
                              <span>{l.value}</span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      {photoCounts.get(r.id) ? <ReportPhotosStrip reportId={r.id} compact /> : null}
                    </div>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      )}
      {canPost && (
        <div
          data-note-composer=""
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            ...(look.flat
              ? // One hairline above, and nothing else: the card around the panel is the box.
                { marginTop: -1, borderTop: '1px solid var(--border)', paddingTop: '0.6rem' }
              : {
                  marginTop: '0.5rem',
                  // The composer is its own quiet card (v2.1768) so it never reads
                  // as part of the feed's last entry.
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: '0.6rem',
                }),
          }}
        >
          {customerBox && (
            <div role="radiogroup" aria-label="Write as" style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
              {JOB_BOX_KINDS.map((k) => (
                <button
                  key={k.kind}
                  type="button"
                  role="radio"
                  aria-checked={boxKind === k.kind}
                  title={k.tip}
                  onClick={() => setBoxKind(k.kind)}
                  style={{ ...KIND_LOOK[k.kind], borderWidth: 1, borderStyle: 'solid', borderRadius: 6, padding: '0.2rem 0.7rem', fontSize: '0.82rem', cursor: 'pointer', ...pressHeight, ...(pressHeight ? { minWidth: 56 } : null), ...(boxKind === k.kind ? RING : null) }}
                >
                  {k.label}
                </button>
              ))}
            </div>
          )}
          {customerBox && boxKind !== 'note' ? (
            customerBox.render(boxKind)
          ) : pctEditorOpen && canEditPct ? (
            /* % complete editor takes over the composer area: slider on top, then
               [note field | Cancel | Set to N%]. A note is required below 100%. */
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                // The wrapper card (v2.1768) already borders and pads the area.
                padding: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-700)' }}>Set % complete</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={pctDraft}
                    disabled={pctSaving}
                    onChange={(e) => setPctDraft(clampCompletenessPct(e.target.value) ?? 0)}
                    aria-label="Percent complete"
                    style={{ width: 56, padding: '0.2rem 0.35rem', fontSize: '0.8125rem', border: '1px solid var(--border)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-strong)', textAlign: 'right' }}
                  />
                  <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>%</span>
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                list="job-thread-pct-ticks"
                value={pctDraft}
                disabled={pctSaving}
                onChange={(e) => setPctDraft(Number(e.target.value))}
                aria-label="Percent complete slider"
                style={{ width: '100%', accentColor: '#3b82f6', cursor: pctSaving ? 'not-allowed' : 'pointer' }}
              />
              <datalist id="job-thread-pct-ticks">
                {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                {[0, 25, 50, 75, 100].map((m) => (
                  <span key={m}>{m}%</span>
                ))}
              </div>
              {pctNoteError ? (
                <p style={{ color: 'var(--text-red-700)', fontSize: '0.75rem', margin: 0 }}>{pctNoteError}</p>
              ) : null}
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={draft}
                  disabled={pctSaving}
                  onChange={(e) => onDraftChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      commitPctEditor()
                    }
                  }}
                  maxLength={2000}
                  placeholder={pctNoteRequired(pctDraft) ? 'Add a note (required)…' : 'Add a note (optional)…'}
                  aria-label="Note for percent change"
                  style={{ flex: '1 1 8rem', minWidth: 0, padding: '0.4rem 0.5rem', fontSize: look.boxFontSize, border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-strong)', boxSizing: 'border-box', ...pressHeight }}
                />
                <button
                  type="button"
                  onClick={cancelPctEditor}
                  disabled={pctSaving}
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.8125rem', background: 'var(--surface)', color: 'var(--text-700)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: pctSaving ? 'not-allowed' : 'pointer', flexShrink: 0, ...pressHeight }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={commitPctEditor}
                  disabled={pctSaving}
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.8125rem', fontWeight: 600, background: pctSaving ? DEAD_PRESS_FILL : '#2563eb', color: pctSaving ? DEAD_PRESS_TEXT : 'white', border: 'none', borderRadius: 4, cursor: pctSaving ? 'not-allowed' : 'pointer', flexShrink: 0, ...pressHeight }}
                >
                  {pctSaving ? 'Setting…' : `Set to ${pctDraft}%`}
                </button>
              </div>
            </div>
          ) : (
            <>
              {showComposerLabel ? (
                <label htmlFor="job-thread-note-body" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>
                  Add a note
                </label>
              ) : null}
              {/* The picked names and the list of names sit above the box (punch list #363), clear of a phone's keyboard. */}
              <div style={{ position: 'relative' }}>
                {tagBox.list}
                {tagBox.chips}
              </div>
              {/* The mark in the words (punch list #375) is drawn under the box, so the box is see-through and this holds its background. */}
              <div style={{ position: 'relative', background: 'var(--surface)', borderRadius: 8 }}>
              {tagBox.mark}
              <textarea
                ref={noteBodyRef}
                id="job-thread-note-body"
                aria-label={showComposerLabel ? undefined : 'Add a note'}
                value={draft}
                onChange={(e) => tagBox.onText(e.target.value, e.target.selectionStart)}
                onClick={(e) => tagBox.onText(e.currentTarget.value, e.currentTarget.selectionStart)}
                onKeyDown={(e) => {
                  // The list takes its own keys first: Enter picks a name and Escape shuts the list.
                  if (tagBox.onKeyDown(e)) return
                  if (e.key !== 'Enter' || e.shiftKey) return
                  e.preventDefault()
                  if (submitting || draft.trim().length === 0) return
                  sendNote()
                }}
                disabled={submitting}
                maxLength={2000}
                rows={1}
                placeholder={look.placeholder}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.6rem',
                  // Room for descenders (v2.1768) — at rows=1 the placeholder's
                  // g/p glyphs clipped against the border. A thumb's height on a phone.
                  minHeight: look.pressMinHeight ?? '2.4rem',
                  fontSize: look.boxFontSize,
                  lineHeight: 1.4,
                  border: '1px solid var(--border-strong)',
                  borderRadius: 8,
                  background: 'transparent',
                  color: 'var(--text-strong)',
                  boxSizing: 'border-box',
                  resize: 'none',
                  maxHeight: '10rem',
                  overflowY: 'auto',
                  position: 'relative',
                  display: 'block',
                }}
              />
              </div>
              {/* Flat, wrapping action row: stamps / % complete on the left,
                  Post note pushed right. "Set % complete" opens the editor above (replacing this composer). */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '0.5rem',
                  width: '100%',
                }}
              >
                {jobThreadStampActions ? (
                  <JobThreadStampButtons actions={jobThreadStampActions} submitting={submitting} minHeight={look.pressMinHeight ?? undefined} />
                ) : null}
                {canEditPct ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {/* Percent readout lives at the top right of the filter row; keep it here only when that row is hidden. */}
                    {pctComplete != null && !filterEnabled ? (
                      <span style={{ fontSize: '0.8125rem', color: 'var(--text-700)' }}>{pctComplete}% complete</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={openPctEditor}
                      style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', fontWeight: 600, background: 'none', color: 'var(--text-link)', border: '1px solid #2563eb', borderRadius: 4, cursor: 'pointer', whiteSpace: 'nowrap', ...pressHeight }}
                    >
                      Set % complete
                    </button>
                  </span>
                ) : null}
                {tagBox.atButton}
                <button
                  type="button"
                  onClick={sendNote}
                  disabled={submitting || draft.trim().length === 0}
                  style={{
                    padding: '0.35rem 0.75rem',
                    fontSize: '0.8125rem',
                    background: submitting || draft.trim().length === 0 ? DEAD_PRESS_FILL : '#2563eb',
                    color: submitting || draft.trim().length === 0 ? DEAD_PRESS_TEXT : 'white',
                    border: 'none',
                    borderRadius: 4,
                    cursor: submitting || draft.trim().length === 0 ? 'not-allowed' : 'pointer',
                    flexShrink: 0,
                    marginLeft: 'auto',
                    whiteSpace: 'nowrap',
                    ...pressHeight,
                  }}
                >
                  {submitting ? 'Posting…' : 'Post note'}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
