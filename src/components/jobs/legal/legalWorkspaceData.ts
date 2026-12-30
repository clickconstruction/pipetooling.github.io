import { conversationRows } from '../../../lib/legal/legalAsks'
import type { LegalEntryRow } from '../../../lib/legal/legalMatters'

export const jobColors = [
  ['var(--text-blue-800)', 'var(--bg-blue-200)'],
  ['var(--text-violet-800)', 'var(--bg-violet-100)'],
  ['var(--text-teal-700)', 'var(--bg-teal-tint)'],
  ['var(--text-amber-800)', 'var(--bg-amber-100)'],
] as const

export function pendingFirmRequests(entries: LegalEntryRow[]) {
  return conversationRows(entries).filter(r => !r.isAnswer && !r.entry.voided_at && r.thread.state === 'open' && r.thread.askedBy === 'firm')
}
