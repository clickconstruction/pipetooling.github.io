/**
 * A sub's compliance pills (punch list #521): one per document type, then where they stand against the Book's
 * General Conditions. The desk's Compliance cell and a phone's card and sheet draw the same pills from here, so a
 * phone cannot fall a pill behind. The caller draws the row they wrap in.
 */
import type { CSSProperties } from 'react'
import type { ComplianceBadge } from '../../lib/people/subCompliance'
import type { SubsHqRow } from '../../lib/people/subsHqRows'

export const BADGE_STYLE: Record<ComplianceBadge['state'], { background: string; color: string }> = {
  ok: { background: 'var(--bg-green-tint)', color: 'var(--text-green-600)' },
  expiring: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' },
  expired: { background: 'var(--bg-red-tint)', color: 'var(--text-red-700)' },
  missing: { background: 'var(--bg-neutral-100)', color: 'var(--text-muted)' },
}

const PILL: CSSProperties = { fontSize: '0.7rem', fontWeight: 650, borderRadius: 999, padding: '0.08rem 0.5rem', whiteSpace: 'nowrap' }

/** True when the sub has a pill to draw: a card with none draws no row for them. */
export function hasComplianceBadges(row: Pick<SubsHqRow, 'badges' | 'generalConditions'>): boolean {
  return row.badges.length > 0 || row.generalConditions !== 'none'
}

export function SubComplianceBadges({ row }: { row: Pick<SubsHqRow, 'badges' | 'generalConditions'> }) {
  const gc = row.generalConditions
  return (
    <>
      {row.badges.map((b) => (
        <span key={b.key} style={{ ...BADGE_STYLE[b.state], ...PILL }}>
          {b.label}
        </span>
      ))}
      {gc !== 'none' && (
        <span
          data-gen-cond={gc}
          title={
            gc === 'current'
              ? 'Signed the current General Conditions'
              : gc === 'behind'
                ? 'Signed an older General Conditions than the Contract Book — send the update from the library'
                : 'Never signed the General Conditions — the portal asks at their next work order'
          }
          style={{ ...BADGE_STYLE[gc === 'current' ? 'ok' : gc === 'behind' ? 'expiring' : 'missing'], ...PILL }}
        >
          Gen. Cond. {gc === 'current' ? '✓' : gc === 'behind' ? 'behind' : 'unsigned'}
        </span>
      )}
    </>
  )
}
