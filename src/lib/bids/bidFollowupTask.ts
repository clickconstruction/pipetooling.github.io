import { bidsTabOpenFor, canOpenBids } from './bidsTabAccess'
import { submissionFollowupBidShareUrl } from '../submissionFollowupBidShareUrl'

export type BidFollowupTask = { label: string; url: string; gc: string }

export function canWorkBidFollowup(role: string | null | undefined) {
  return canOpenBids(role) && bidsTabOpenFor('submission-followup', role)
}

// The project and GC are display text, never checklist link instructions.
function plain(text?: string | null) {
  return (text ?? '').replace(/[{}[\]]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function bidFollowupTask(id: string, number: string, name?: string | null, gc?: string | null): BidFollowupTask {
  return {
    label: [plain(number), plain(name)].filter(Boolean).join(' · ') || 'Open bid',
    url: submissionFollowupBidShareUrl(id),
    gc: plain(gc),
  }
}

// Keep any extra link numbers the sender inserted in the instructions intact.
export function withBidFollowupLink(bid: BidFollowupTask, words: string, links: string[]) {
  const all = [...links, bid.url]
  return { title: `{{${all.length}:${bid.label}}} — ${words}`, links: all }
}
