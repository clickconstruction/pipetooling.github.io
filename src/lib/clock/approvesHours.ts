/**
 * Who approves hours, by role (punch list #504, the owner's call 7): a dev, the office, and a master on the pay
 * approval list. The amber line of a clock in away from the job is drawn for these people and nobody else.
 * The same three the Dashboard names `canApproveHours`. Pure: the list's read is the caller's.
 */
import type { UserRole } from '../../types/userRole'
import { isAssistantLike } from '../subcontractorLikeRole'

export type ApprovesHours = 'yes' | 'no' | 'if_pay_approved'

export function approvesHoursByRole(role: UserRole | null | undefined): ApprovesHours {
  if (role === 'dev' || isAssistantLike(role)) return 'yes'
  return role === 'master_technician' ? 'if_pay_approved' : 'no'
}
