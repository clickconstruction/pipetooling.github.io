import type { CSSProperties, ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * People → Pay → Payroll: one line under the Pay tabs for all three views (punch list #470). The page draws the
 * view's switch at the left of the line and hands the open view the place beside it. Each view draws its own
 * header there, so the lit part of the switch is the page's name and nothing stands over the view but that line.
 */

/** A view's title, kept for a screen reader while the lit part of the switch says it for the eye. */
export const PAYROLL_TITLE_UNDRAWN: CSSProperties = { position: 'absolute', width: 1, height: 1, margin: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)' }

/**
 * Where a view's header is drawn. The place the page hands in takes it. While the page has not drawn its line
 * yet (`null`) nothing is drawn. A view that is handed no place at all (`undefined`: someone with no switch, or
 * a test) draws `own`, its header as it stands by itself.
 */
export function payrollHeaderPlace(slot: HTMLElement | null | undefined, inLine: ReactNode, own: ReactNode): ReactNode {
  if (slot === undefined) return own
  return slot ? createPortal(inLine, slot) : null
}
