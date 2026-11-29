import { replyFootScroll } from '../../../lib/messages/threadWindowFrame'

/**
 * Brings the reply box's foot, the row with the send press, into the thread's column (finding 319). It acts only
 * where the column scrolls (a phone), only while the box holds the focus, and only by the px the foot is under. It
 * never scrolls up. Answers whether it moved the column.
 *
 * `ownPress` (finding 415): the person just pressed something in the box that made it taller, a kind chip. That is
 * as sure a sign they are in the box as the focus, and on an iPhone a tapped chip takes no focus, so the focus is
 * not asked for. Everything else holds.
 */
export function showReplyFoot(box: HTMLElement | null, how: { ownPress?: boolean } = {}): boolean {
  const column = box?.closest<HTMLElement>('[data-thread-column]')
  if (!box || !column) return false
  if (!/auto|scroll/.test(getComputedStyle(column).overflowY)) return false
  if (!how.ownPress && !box.contains(document.activeElement)) return false
  const by = replyFootScroll(column.getBoundingClientRect().bottom, box.getBoundingClientRect().bottom)
  if (by === 0) return false
  column.scrollTop += by
  return true
}
