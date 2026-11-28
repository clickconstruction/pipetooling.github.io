/**
 * The Pipeline board's command bar (Stages tab decomposition PR 3, v2.3533).
 *
 * Moved verbatim out of `JobsStagesTab.tsx` (the rest of region 2 of
 * `docs/JOBS_STAGES_TAB_ARCHITECTURE.md`, after the ⋯ menu left in v2.3532): New Job,
 * Follow-ups with its badge, Forecast, the search box with its two busy hints, the Session
 * notes chip, the # jump chip, the development filter's round house, the applied-filter chips
 * (tap to clear; the hidden-groups chip opens the manage modal instead, v2.1476), and the ⋯ menu
 * handed in as `toolsMenu`. The only state it owns is the search box's focus ring. The chips read
 * the same `filters` object the menu's selects do, so the bar can never show a filter the menu
 * does not have. The development filter is the one filter the bar holds itself
 * (`DevelopmentFilterPress`, round): a grey house beside the #, and with a pick the bar's own blue
 * pill in its place, whose name opens the menu again and whose × clears it.
 */
import { useState, type CSSProperties, type ReactNode } from 'react'
import GcHardHatIcon from '../icons/GcHardHatIcon'
import { DevelopmentFilterPress } from '../developments/DevelopmentFilterPress'
import type { DevelopmentFilterRecord } from '../../lib/developments/developmentFilterMenu'
import AccountManIcon from '../icons/AccountManIcon'
import { STAGES_CONTRACT_FILTER_LABELS } from '../../lib/jobs/jobContractCoverage'
import { STAGES_KIND_FILTER_LABELS } from '../../lib/jobs/jobKind'
import { STAGES_SORT_MODE_ACTIVE_CHIP_LABELS } from '../../lib/jobsStagesSortMode'
import { STAGES_ACCOUNT_MAN_FILTER_NONE, STAGES_GC_FILTER_NO_GC } from '../../lib/jobsStagesBoard'
import { StagesJobNumberJumpChip } from './StagesJobNumberJumpChip'
import type { StagesToolsFilters } from './JobsStagesToolsMenu'
import { ORANGE_UNDER_WORDS, WORDS_ON_ORANGE } from '../../lib/orangeUnderWords'
import { checklistLeftChip } from '../../lib/jobs/pipelineChecklistDoor'

export type JobsStagesCommandBarProps = {
  onNewJob: () => void
  shortNewJobButtonLabel: boolean
  followupQueueCount: number | null
  onOpenFollowups: () => void
  canSeeForecast: boolean
  onOpenForecast: () => void
  /** The Projects board's door (punch list #242): shown to the roles that may open it, a button like Forecast's. */
  canSeeProjects?: boolean
  onOpenProjects?: () => void
  /** Brings the hidden Jobs on a map card back (v2.4518; right of the search box since v2.4522). Null while the card is showing: no button. */
  onShowMap: (() => void) | null
  query: string
  onQueryChange: (value: string) => void
  includeScheduleTimeInSearch: boolean
  scheduleSessionSearchBusy: boolean
  serverSearchBusy: boolean
  /** Null hides the Session notes chip (office roles only). */
  onOpenSessionNotes: (() => void) | null
  onJumpToNumber: (digits: string) => boolean | Promise<boolean | 'failed'>
  filters: StagesToolsFilters
  onClearSort: () => void
  onClearContract: () => void
  /** The job-kind filter's chip (punch list #238); absent where the board has no kind filter. */
  onClearKind?: () => void
  onClearGc: () => void
  /** The development filter's house, beside the #. Null draws none (a caller with no development filter). */
  developmentFilter: StagesDevelopmentFilter | null
  onClearAccountMan: () => void
  onOpenHideGroups: () => void
  /** The Checklist left chip's press (punch list #246, PR 2): on narrows the board to the jobs with a question left, off shows every job. */
  onToggleChecklistLeft?: () => void
  /** The ⋯ tools menu, rendered at the bar's right edge. */
  toolsMenu: ReactNode
}

/** What the development filter's house needs of the board: the rows its menu counts, and what its presses do. */
export type StagesDevelopmentFilter = {
  /** The board's rows before its search and its other filters. */
  records: readonly DevelopmentFilterRecord[]
  onChange: (filter: string) => void
  /** The board is still reading its sections: the menu draws … for a count until every one is in. */
  counting: boolean
  phone: boolean
  /** Told when the menu opens and closes, so the board reads the rest of its sections while it is open. */
  onOpenChange: (open: boolean) => void
  onOpen: (development: { id: string; name: string }) => void
  /** The door to the list in Settings, for the roles that may open it. */
  onManage?: () => void
}

/**
 * An applied filter's chip in the search box. It shrinks to its words' ellipsis when the box is narrower than its
 * chips, which happens only on a phone (v2.7033): there the dev's *5 ZZ test jobs hidden* ran 57 px past a 375 px
 * screen. Its title keeps the whole words.
 */
const stagesActiveFilterChipStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  flexShrink: 1,
  minWidth: '2.75rem',
  maxWidth: 'clamp(6rem, 30vw, 12rem)',
  padding: '0.2rem 0.6rem',
  border: 'none',
  borderRadius: 999,
  background: 'var(--bg-blue-tint)',
  color: 'var(--text-link)',
  fontSize: '0.8125rem',
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
}

export function JobsStagesCommandBar({
  onNewJob,
  shortNewJobButtonLabel,
  followupQueueCount,
  onOpenFollowups,
  canSeeForecast,
  onOpenForecast,
  canSeeProjects = false,
  onOpenProjects,
  onShowMap,
  query,
  onQueryChange,
  includeScheduleTimeInSearch,
  scheduleSessionSearchBusy,
  serverSearchBusy,
  onOpenSessionNotes,
  onJumpToNumber,
  filters,
  onClearSort,
  onClearContract,
  onClearKind,
  onClearGc,
  developmentFilter,
  onClearAccountMan,
  onOpenHideGroups,
  onToggleChecklistLeft,
  toolsMenu,
}: JobsStagesCommandBarProps) {
  const checklistChip = filters.checklistLeft ? checklistLeftChip(filters.checklistLeft.count, filters.checklistLeft.on) : null
  const [focused, setFocused] = useState(false)
  return (
    <div style={{ marginBottom: '1rem' }}>
      <span
        id="stages-search-supplemental-desc"
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          padding: 0,
          margin: -1,
          overflow: 'hidden',
          clip: 'rect(0,0,0,0)',
          whiteSpace: 'nowrap',
          border: 0,
        }}
      >
        When Schedule and time in search is enabled, results can include jobs matched by dispatch schedule or clock
        session notes, people, or dates.
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
      <button
        type="button"
        onClick={onNewJob}
        aria-label="New job"
        style={{
          padding: '0.5rem 1rem',
          background: '#2563eb',
          color: 'white',
          border: 'none',
          borderRadius: 4,
          cursor: 'pointer',
          fontWeight: 500,
          whiteSpace: 'nowrap',
        }}
      >
        {shortNewJobButtonLabel ? 'New' : 'New Job'}
      </button>
      <span style={{ position: 'relative', display: 'inline-flex' }}>
        <button
          type="button"
          onClick={() => onOpenFollowups()}
          aria-label={
            followupQueueCount != null && followupQueueCount > 0
              ? `Open job follow-ups — ${followupQueueCount} outstanding`
              : 'Open job follow-ups'
          }
          style={{
            padding: '0.5rem 0.9rem',
            background: 'var(--bg-amber-tint)',
            color: 'var(--text-amber-800)',
            border: '1px solid var(--border-amber-soft)',
            borderRadius: 4,
            cursor: 'pointer',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          Follow-ups
        </button>
        {followupQueueCount != null && followupQueueCount > 0 ? (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: '-0.5rem',
              right: '-0.5rem',
              fontSize: '0.68rem',
              fontWeight: 800,
              background: ORANGE_UNDER_WORDS,
              color: WORDS_ON_ORANGE,
              borderRadius: 999,
              padding: '0.1rem 0.4rem',
              minWidth: '1.4em',
              textAlign: 'center',
              lineHeight: 1.4,
              border: '2px solid var(--bg-page)',
              pointerEvents: 'none',
            }}
          >
            {followupQueueCount}
          </span>
        ) : null}
      </span>
      {canSeeForecast && (
        <button
          type="button"
          onClick={() => onOpenForecast()}
          title="Open billed dollars bucketed by expected payment date (bill date + customer pay speed)"
          aria-label="Payment forecast"
          style={{
            padding: '0.5rem 0.9rem',
            background: 'var(--bg-green-tint)',
            color: 'var(--text-green-700)',
            border: '1px solid var(--border-green)',
            borderRadius: 4,
            cursor: 'pointer',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          Forecast
        </button>
      )}
      {canSeeProjects && (
        <button
          type="button"
          onClick={() => onOpenProjects?.()}
          title="Every working project as one picture: ahead or behind at this pace, with the expected hours set in the open"
          aria-label="Projects board"
          style={{
            padding: '0.5rem 0.9rem',
            background: 'var(--bg-blue-tint)',
            color: 'var(--text-blue-700)',
            border: '1px solid var(--border-blue)',
            borderRadius: 4,
            cursor: 'pointer',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          Projects
        </button>
      )}
      {/* Unified command bar (v2.1187): search + jump chip + GC filter + tools in one container.
          `.stagesSearchBox` holds its min-width (v2.7014): above a phone the box is never narrower than its chips,
          which never shrink, so the row wraps it onto a line of its own rather than letting the chips and the ⋯ run
          past the page (760 px, once Projects joined the buttons in v2.6330). */}
      <div
        className="stagesSearchBox"
        style={{
          flex: '1 1 16rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          minHeight: '2.5rem',
          padding: '0 0.25rem 0 0.65rem',
          background: 'var(--surface)',
          border: `1px solid ${focused ? '#3b82f6' : 'var(--border-strong)'}`,
          borderRadius: 10,
          boxShadow: focused ? '0 0 0 3px var(--bg-blue-tint)' : 'none',
          boxSizing: 'border-box',
        }}
      >
        <svg
          width={16}
          height={16}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
          style={{ flexShrink: 0, color: 'var(--text-muted)' }}
        >
          <circle cx={11} cy={11} r={7} />
          <line x1={21} y1={21} x2={16.4} y2={16.4} />
        </svg>
        <input
          type="text"
          placeholder={
            includeScheduleTimeInSearch
              ? 'Search HCP, name, address, schedule notes, or clock notes'
              : 'Search HCP, name, address'
          }
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-busy={includeScheduleTimeInSearch && scheduleSessionSearchBusy}
          aria-describedby={
            includeScheduleTimeInSearch ? 'stages-search-supplemental-desc' : undefined
          }
          style={{
            flex: '1 1 6rem',
            minWidth: '3.5rem',
            padding: '0.45rem 0',
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: 'inherit',
            font: 'inherit',
            fontSize: '0.9375rem',
          }}
        />
        {serverSearchBusy ? (
          <span
            style={{
              flexShrink: 0,
              fontSize: '0.75rem',
              color: 'var(--text-muted)',
              whiteSpace: 'nowrap',
            }}
          >
            searching all jobs…
          </span>
        ) : null}
        {includeScheduleTimeInSearch && scheduleSessionSearchBusy ? (
          <span
            style={{
              flexShrink: 0,
              fontSize: '0.75rem',
              color: 'var(--text-muted)',
              whiteSpace: 'nowrap',
            }}
          >
            + schedule &amp; clock…
          </span>
        ) : null}
        {onOpenSessionNotes ? (
          // Session notes door (v2.2683): lives in the command bar beside the
          // search it complements — same round chip grammar as the # jump.
          <button
            type="button"
            onClick={onOpenSessionNotes}
            title="Session notes — every clock session on one line: what people wrote and where the time landed"
            aria-label="Session notes"
            style={{
              width: '2.1rem',
              height: '2.1rem',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid var(--border-strong)',
              borderRadius: 999,
              background: 'var(--surface)',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            {/* Font Awesome Free 7 "clock" (solid) — owner-picked glyph. */}
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width={17} height={17} aria-hidden>
              <path
                fill="currentColor"
                d="M320 64C461.4 64 576 178.6 576 320C576 461.4 461.4 576 320 576C178.6 576 64 461.4 64 320C64 178.6 178.6 64 320 64zM296 184L296 320C296 328 300 335.5 306.7 340L402.7 404C413.7 411.4 428.6 408.4 436 397.3C443.4 386.2 440.4 371.4 429.3 364L344 307.2L344 184C344 170.7 333.3 160 320 160C306.7 160 296 170.7 296 184z"
              />
            </svg>
          </button>
        ) : null}
        <StagesJobNumberJumpChip onJump={onJumpToNumber} />
        {/* The development filter's house: the bar's third round button. With a pick it is the bar's blue pill,
            which shrinks to its words' ellipsis as the applied-filter chips do. */}
        {developmentFilter ? (
          <DevelopmentFilterPress
            shape="round"
            records={developmentFilter.records}
            filter={filters.development}
            onChange={developmentFilter.onChange}
            noun={{ one: 'job', many: 'jobs' }}
            phone={developmentFilter.phone}
            counting={developmentFilter.counting}
            onOpenChange={developmentFilter.onOpenChange}
            onOpen={developmentFilter.onOpen}
            onManage={developmentFilter.onManage}
            style={filters.development ? { flexShrink: 1, minWidth: '2.75rem', maxWidth: 'clamp(6rem, 30vw, 12rem)' } : { flexShrink: 0 }}
          />
        ) : null}
        {/* v2.1232: the GC/development selects moved into the ⋯ tools menu.
            The bar only shows an APPLIED filter, as a tap-to-clear chip —
            hidden active filters would make the board look short. */}
        {filters.sortMode !== 'number' ? (
          <button
            type="button"
            onClick={() => onClearSort()}
            title={
              filters.sortMode === 'progress'
                ? 'Rows are sorted by % complete (0 → 100) — tap to go back to job-number order'
                : filters.sortMode === 'next'
                  ? 'Rows are sorted by the next scheduled visit, finished rows last — tap to go back to job-number order'
                  : 'Rows are sorted by time added (newest first) — tap to go back to job-number order'
            }
            aria-label={`Sorted by ${STAGES_SORT_MODE_ACTIVE_CHIP_LABELS[filters.sortMode]} — tap to restore job-number order`}
            style={stagesActiveFilterChipStyle}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>Sorted: {STAGES_SORT_MODE_ACTIVE_CHIP_LABELS[filters.sortMode]}</span>
            <span aria-hidden style={{ flexShrink: 0 }}>×</span>
          </button>
        ) : null}
        {filters.kind && onClearKind ? (
          <button
            type="button"
            onClick={() => onClearKind()}
            title="Filtered by job kind — tap to clear"
            aria-label={`Clear kind filter: ${STAGES_KIND_FILTER_LABELS[filters.kind]}`}
            style={stagesActiveFilterChipStyle}
          >
            <span aria-hidden style={{ flexShrink: 0 }}>◐</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
              {STAGES_KIND_FILTER_LABELS[filters.kind]}
            </span>
            <span aria-hidden style={{ flexShrink: 0 }}>
              ×
            </span>
          </button>
        ) : null}
        {filters.contract ? (
          <button
            type="button"
            onClick={() => onClearContract()}
            title="Filtered by contract state — tap to clear"
            aria-label={`Clear contract filter: ${STAGES_CONTRACT_FILTER_LABELS[filters.contract]}`}
            style={stagesActiveFilterChipStyle}
          >
            <span aria-hidden style={{ flexShrink: 0 }}>✍</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
              {STAGES_CONTRACT_FILTER_LABELS[filters.contract]}
            </span>
            <span aria-hidden style={{ flexShrink: 0 }}>
              ×
            </span>
          </button>
        ) : null}
        {filters.gc ? (
          <button
            type="button"
            onClick={() => onClearGc()}
            title="Filtered by GC/Builder — tap to clear"
            aria-label={`Clear GC filter: ${
              filters.gc === STAGES_GC_FILTER_NO_GC
                ? 'No GC set'
                : filters.gcOptions.find((o) => o.id === filters.gc)?.name ?? 'GC'
            }`}
            style={stagesActiveFilterChipStyle}
          >
            <GcHardHatIcon size={13} style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
              {filters.gc === STAGES_GC_FILTER_NO_GC
                ? 'No GC set'
                : filters.gcOptions.find((o) => o.id === filters.gc)?.name ?? 'GC'}
            </span>
            <span aria-hidden style={{ flexShrink: 0 }}>
              ×
            </span>
          </button>
        ) : null}
        {filters.accountMan ? (
          <button
            type="button"
            onClick={() => onClearAccountMan()}
            title="Filtered by Account Man — tap to clear"
            aria-label={`Clear Account Man filter: ${
              filters.accountMan === STAGES_ACCOUNT_MAN_FILTER_NONE
                ? 'No Account Man'
                : filters.accountManOptions.find((o) => o.id === filters.accountMan)?.name ?? 'Account Man'
            }`}
            style={stagesActiveFilterChipStyle}
          >
            <span aria-hidden style={{ display: 'inline-flex', flexShrink: 0 }}>
              <AccountManIcon size={13} />
            </span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
              {filters.accountMan === STAGES_ACCOUNT_MAN_FILTER_NONE
                ? 'No Account Man'
                : filters.accountManOptions.find((o) => o.id === filters.accountMan)?.name ?? 'Account Man'}
            </span>
            <span aria-hidden style={{ flexShrink: 0 }}>
              ×
            </span>
          </button>
        ) : null}
        {filters.exclusionCount > 0 ? (
          // Hidden-groups chip (v2.1476): same "the bar only shows an APPLIED
          // filter" rule as the GC/development chips above. Tap opens the
          // manage modal rather than clearing — several hides shouldn't
          // vanish on one accidental tap; "Show everything" lives inside.
          <button
            type="button"
            onClick={() => onOpenHideGroups()}
            title="Some groups are hidden from this board — tap to review"
            aria-label={`${filters.exclusionCount} group${filters.exclusionCount === 1 ? '' : 's'} hidden from the board — review`}
            style={{
              ...stagesActiveFilterChipStyle,
              background: 'var(--bg-red-tint)',
              color: 'var(--text-red-700)',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
              Hiding {filters.exclusionCount} group{filters.exclusionCount === 1 ? '' : 's'}
            </span>
          </button>
        ) : null}
        {checklistChip && onToggleChecklistLeft ? (
          // Checklist left · N (punch list #246, PR 2, v2.6551): the jobs with a question left on a stage
          // checklist. Quiet with the count while off; amber while the board is narrowed to them. One
          // tap each way, since the count is one number and nothing else hides with it.
          <button
            type="button"
            data-testid="stages-checklist-left-chip"
            aria-pressed={checklistChip.on}
            onClick={() => onToggleChecklistLeft()}
            title={checklistChip.title}
            aria-label={checklistChip.aria}
            style={{
              ...stagesActiveFilterChipStyle,
              ...(checklistChip.on
                ? { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' }
                : { background: 'var(--surface)', color: 'var(--text-700)', boxShadow: 'inset 0 0 0 1px var(--border-strong)' }),
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{checklistChip.label}</span>
            {checklistChip.on ? (
              <span aria-hidden style={{ flexShrink: 0 }}>
                ×
              </span>
            ) : null}
          </button>
        ) : null}
        {filters.zzTestJobs ? (
          // A dev's ZZ test jobs (punch list #61, v2.5120): a quiet chip while hidden (the default), an
          // amber one while shown, so a dev never mistakes a board with test jobs for the office's.
          // Tap opens Hide groups…, where the line lives.
          <button
            type="button"
            data-testid="stages-zz-test-jobs-chip"
            onClick={() => onOpenHideGroups()}
            title="ZZ test jobs — tap to show or hide them"
            style={{
              ...stagesActiveFilterChipStyle,
              ...(filters.zzTestJobs.shown
                ? { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' }
                : { background: 'var(--surface)', color: 'var(--text-muted)' }),
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
              {filters.zzTestJobs.shown
                ? 'ZZ test jobs shown'
                : `${filters.zzTestJobs.count} ZZ test job${filters.zzTestJobs.count === 1 ? '' : 's'} hidden`}
            </span>
          </button>
        ) : null}
        <span aria-hidden style={{ flexShrink: 0, width: 1, height: '1.25rem', background: 'var(--border)' }} />
        {toolsMenu}
      </div>
      {/* v2.4522: the way back to a hidden map sits right of the search box, a box of its height. */}
      {onShowMap ? (
        <button
          type="button"
          onClick={onShowMap}
          title="Show Jobs on a map"
          aria-label="Show the map"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            flexShrink: 0,
            minHeight: '2.5rem',
            padding: '0 0.9rem',
            background: 'var(--surface)',
            color: 'var(--text-700)',
            border: '1px solid var(--border-strong)',
            borderRadius: 10,
            boxSizing: 'border-box',
            cursor: 'pointer',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
            <circle cx="12" cy="10" r="2.4" />
          </svg>
          Map
        </button>
      ) : null}
      </div>
    </div>
  )
}
