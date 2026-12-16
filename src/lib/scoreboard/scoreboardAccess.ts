/**
 * The Scoreboard's address and its door (punch list #466): the owner and a dev, as the Bridge.
 *
 * One line decides the door. The page reads it to gate itself, and the Bridge's row of tabs reads it to
 * decide whether to draw the tab, so the row and the page cannot disagree.
 */
import type { UserRole } from '../../types/userRole'
import { isOwnerOrDev } from '../doorRoles'

export const SCOREBOARD_PATH = '/scoreboard'

export function canOpenScoreboard(role: UserRole | null | undefined): boolean {
  return isOwnerOrDev(role)
}
