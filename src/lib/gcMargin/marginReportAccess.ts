/**
 * Who opens a GC's margin report (punch list #485, the card's call 6 at its pick): the owner and a dev, alone.
 * The page shows price, cost and profit by job and by company, which the Job window's profit band already shows
 * those two. The controller reads that band too, and is left out here on purpose until the owner says otherwise:
 * the cost of bidding, which is pay, is coming to this page. Nobody else sees the press or the page.
 *
 * Pure. The page gates itself with it (`pageGate`), and every press that leads to the page asks it first.
 */
import { isOwnerOrDev } from '../doorRoles'

export function canOpenMarginReport(role: string | null | undefined): boolean {
  return isOwnerOrDev(role as never)
}
