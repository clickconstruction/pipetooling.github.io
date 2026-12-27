/**
 * The line People → Pay draws for a login with no pay access (punch list #524, way 1). Such a login has Hours
 * and nothing else under Pay, and the page gave no word of why: the owner, on a second login of his own in the
 * assistant role, read the missing Payroll as a fault twice (#516, #524). The line names the login, so the
 * person can tell which one the device holds, and says who Payroll opens for.
 *
 * Pure. The name and the role are marked as values (`val`), so the screen draws them apart from the words.
 */
import type { UserRole } from '../../types/userRole'
import { humanRoleLabel } from '../roleLabels'
import { val } from '../valuesInPlace'

export type PayLoginLineInput = {
  /** The role has been read. Before that every pay flag is false, and the line would lie to a dev. */
  roleRead: boolean
  /** The section on screen is Pay. */
  inPayGroup: boolean
  /** A dev, the controller or a pay-approved leader. */
  canAccessPay: boolean
  /** The login's name on its users row, then its address, whichever there is. */
  name: string | null | undefined
  email: string | null | undefined
  role: UserRole | null
}

/** Who Payroll opens for, in the words the pay guides use. */
export const PAY_LOGIN_WHO_OPENS = 'It opens for a dev, the controller and a pay-approved leader.'

/** The line, or null when there is nothing to say: the role is unread, the section is not Pay, or the login has pay access. */
export function payLoginLine(input: PayLoginLineInput): string | null {
  if (!input.roleRead || !input.inPayGroup || input.canAccessPay || !input.role) return null
  const who = (input.name ?? '').trim() || (input.email ?? '').trim()
  const role = val('role', humanRoleLabel(input.role))
  const signedIn = who ? `Signed in as ${val('who', who)}, ${role}.` : `This login is ${role}.`
  return `${signedIn} Payroll is not on this login. ${PAY_LOGIN_WHO_OPENS}`
}
