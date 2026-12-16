/**
 * The line above a workflow tab when the open bid is a robot's copy the server holds closed (punch list #468,
 * call 10). *Open robot bid* on the robot's sheet and the bid picker with *Hide robots* off both reach such a
 * copy, and its Counts, Pricing and notes then draw with nothing in them. This says what the bid is and what
 * opens it. It draws nothing for any other bid, and it holds no rule: `sealed_robot_copy_ids()` does.
 */
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { useSealedRobotCopy } from '../../hooks/useSealedRobotCopy'
import { SEALED_COPY_TITLE, sealedCopySourceRef, sealedCopyWords } from '../../lib/bids/robotCopySeal'

export type SealedRobotCopyLineProps = {
  bid: { id: string; twin_source_bid_id?: string | null; project_name?: string | null } | null
  /** The number of the bid the copy was made from, when the page holds that bid. */
  sourceBidNumber?: string | number | null
}

export function SealedRobotCopyLine({ bid, sourceBidNumber = null }: SealedRobotCopyLineProps) {
  const sealed = useSealedRobotCopy(bid)
  if (!sealed) return null
  return (
    <div
      role="note"
      data-testid="sealed-robot-copy"
      style={{ margin: '0 0 0.75rem', padding: '0.6rem 0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-subtle)', color: 'var(--text-base)', fontSize: '0.875rem', lineHeight: 1.45 }}
    >
      <div style={{ fontWeight: 700 }}>{SEALED_COPY_TITLE}</div>
      {sealedCopyWords(sealedCopySourceRef(sourceBidNumber)).map((s, i) => (
        <div key={i} style={{ color: i === 0 ? 'var(--text-base)' : 'var(--text-600)' }}>
          <ValueSentence text={s} />
        </div>
      ))}
    </div>
  )
}
