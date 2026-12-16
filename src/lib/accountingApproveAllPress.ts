import type { CSSProperties } from 'react'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from './deadPress'

/**
 * Banking → Accounting's **Approve all** (run 23, the simulator's N). The press is dead while the
 * pending list is still reading, while nothing shown can be approved (every row a conflict, or a
 * search that matches nothing approvable) and while a run is out. It drew full green in the first
 * two, for as long as the person looked, and a literal grey under white words in the third. A dead
 * press takes the theme's grey pair (`deadPress.ts`) in all three. Pure.
 */
export const APPROVE_ALL_FILL = '#059669'

export function approveAllDead(args: { loading: boolean; approvable: number; busy: boolean }): boolean {
  return args.loading || args.busy || args.approvable <= 0
}

/** The fill, the words' colour and the cursor of the press, dead or live. */
export function approveAllPressLook(dead: boolean): Pick<CSSProperties, 'background' | 'color' | 'cursor'> {
  return dead ? { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' } : { background: APPROVE_ALL_FILL, color: '#fff', cursor: 'pointer' }
}
