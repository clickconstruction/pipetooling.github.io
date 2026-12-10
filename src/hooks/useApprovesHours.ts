/**
 * Whether the signed-in person approves hours (punch list #504, the owner's call 7): a dev and the office do, a
 * master does when on the pay approval list, and nobody else does. The rule is `src/lib/clock/approvesHours.ts`.
 * A master's answer is no until the list is read, and stays no when the read fails.
 */
import { useEffect, useState } from 'react'
import { approvesHoursByRole } from '../lib/clock/approvesHours'
import { loadPayApproved } from '../lib/dashboard/myNumbersIo'
import type { UserRole } from '../types/userRole'

export function useApprovesHours(userId: string | null | undefined, role: UserRole | null | undefined, enabled = true): boolean {
  const byRole = approvesHoursByRole(role)
  const [onList, setOnList] = useState(false)
  const ask = enabled && byRole === 'if_pay_approved' && !!userId

  useEffect(() => {
    if (!ask || !userId) {
      setOnList(false)
      return
    }
    let live = true
    void loadPayApproved(userId)
      .then((yes) => {
        if (live) setOnList(yes)
      })
      .catch(() => {
        if (live) setOnList(false)
      })
    return () => {
      live = false
    }
  }, [ask, userId])

  if (!enabled) return false
  return byRole === 'yes' || (byRole === 'if_pay_approved' && onList)
}
