import { UserRoundPlus } from 'lucide-react'
import { useChecklistAddModal } from '../../contexts/ChecklistAddModalContext'
import type { BidFollowupTask } from '../../lib/bids/bidFollowupTask'
import { phoneTall } from '../../lib/phonePressFloor'

export function AssignBidFollowup({ bid }: { bid: BidFollowupTask }) {
  const task = useChecklistAddModal()
  if (!task) return null
  return (
    <button
      type="button"
      data-bid-action="Board/assign-follow-up"
      aria-haspopup="dialog"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: phoneTall(30),
        padding: '0.25rem 0.65rem', borderRadius: 5, border: '1px solid var(--border-strong)',
        background: 'var(--surface)', color: 'var(--text-blue-800)', cursor: 'pointer',
        fontSize: '0.875rem', fontWeight: 600,
      }}
      onClick={() => task.openAddModal({
        preset: {
          bidFollowup: bid,
          title: `Follow up with ${bid.gc || 'the GC'} and log the outcome on the bid.`,
          links: [],
          asksForPhoto: false,
        },
      })}
    >
      <UserRoundPlus size={16} aria-hidden="true" /> Assign follow-up
    </button>
  )
}
