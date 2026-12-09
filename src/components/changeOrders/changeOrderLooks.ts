import type { CSSProperties } from 'react'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import type { ChangeOrderStepTone } from '../../lib/changeOrders/contractChangeOrders'

/** The fill of a step on the path: green is done, amber is our move, blue is the customer's, red is stopped. */
export const CHANGE_ORDER_TONE_FILL: Record<ChangeOrderStepTone, string> = {
  done: '#15803d',
  ours: '#d97706',
  theirs: '#2563eb',
  dead: '#dc2626',
  ahead: 'var(--border-strong)',
}

/** The colour of the state word beside the path. */
export const CHANGE_ORDER_TONE_WORDS: Record<ChangeOrderStepTone, string> = {
  done: 'var(--text-green-700)',
  ours: 'var(--text-amber-800)',
  theirs: 'var(--text-link)',
  dead: 'var(--text-red-700)',
  ahead: 'var(--text-muted)',
}

/** A row's press: `go` is the filled one for our move, `quiet` the outlined one. 44 px tall at a phone's width. */
export function changeOrderPressStyle(kind: 'go' | 'quiet', narrow: boolean, dead = false): CSSProperties {
  const base: CSSProperties = {
    padding: '0.35rem 0.8rem',
    minHeight: narrow ? 44 : undefined,
    borderRadius: 6,
    fontFamily: 'inherit',
    fontSize: '0.8125rem',
    fontWeight: 600,
    cursor: dead ? 'wait' : 'pointer',
    whiteSpace: 'nowrap',
  }
  if (dead) return { ...base, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid var(--border-strong)' }
  if (kind === 'go') return { ...base, background: '#2563eb', color: 'white', border: '1px solid #2563eb' }
  return { ...base, background: 'var(--surface)', color: 'var(--text-700)', border: '1px solid var(--border-strong)' }
}

/** A door: words that open something, drawn as a link. */
export const CHANGE_ORDER_DOOR_STYLE: CSSProperties = {
  background: 'none',
  border: 'none',
  padding: 0,
  color: 'var(--text-link)',
  fontFamily: 'inherit',
  fontSize: '0.8125rem',
  fontWeight: 600,
  cursor: 'pointer',
  textDecoration: 'none',
}

/**
 * A door on a phone sits in a box a thumb can find (walker finding 1054: the status sheet's foot
 * presses were 16 px tall). A button centres its own words, so it needs the height alone; a link
 * needs the flex box too.
 */
export const CHANGE_ORDER_THUMB_PX = 44
export function changeOrderDoorThumb(narrow: boolean, link = false): CSSProperties {
  if (!narrow) return {}
  return link ? { minHeight: CHANGE_ORDER_THUMB_PX, display: 'inline-flex', alignItems: 'center' } : { minHeight: CHANGE_ORDER_THUMB_PX }
}
