import type { HoursApprovedNudge } from '../../lib/people/payWeekLinks'
import { HoursApprovedNudgeChip } from './HoursApprovedNudgeChip'
import { HOURS_TAB_SECTION_ANCHOR_STYLE } from './peopleHoursTabShared'

/**
 * People → Hours, the pay tools: the chip that points from an approval to Draft Payroll, and Review Hours.
 * A desk draws them over the sections. A phone draws them under its switch on all three views (punch list #523),
 * since hours are approved on *Who's in* and *Approvals* and nothing is paid before they are. Marked `data-pay-window`,
 * so on a phone its presses stand a fingertip tall.
 */
export function PeopleHoursPayTools({
  nudge,
  onOpenDraftPayroll,
  onDismissNudge,
  onReviewHours,
  gap,
}: {
  /** Approvals since the chip last cleared; null draws no chip. */
  nudge: HoursApprovedNudge | null
  onOpenDraftPayroll: () => void
  onDismissNudge: () => void
  onReviewHours: () => void
  /** The space under the tools, the Hours sections' own gap. */
  gap: string
}) {
  return (
    <div data-pay-window>
      {nudge ? <HoursApprovedNudgeChip nudge={nudge} onOpen={onOpenDraftPayroll} onDismiss={onDismissNudge} /> : null}
      <div id="people-hours-pay-tools" style={{ ...HOURS_TAB_SECTION_ANCHOR_STYLE, marginBottom: gap }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={onReviewHours}
            style={{
              padding: '0.35rem 0.75rem',
              border: '1px solid var(--border-strong)',
              borderRadius: 4,
              background: 'var(--surface)',
              cursor: 'pointer',
              fontSize: '0.875rem',
              fontWeight: 500,
            }}
          >
            Review Hours <span style={{ color: 'var(--text-green-600)' }}>✓</span>
          </button>
        </div>
      </div>
    </div>
  )
}
