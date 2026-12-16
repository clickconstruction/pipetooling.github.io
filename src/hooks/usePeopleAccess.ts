import { useCallback, useEffect, useState } from 'react'
import { canOpenDayBook } from '../lib/people/dayBookAccess'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'

/**
 * Owns the access-control flags for the People page. Loads the current user's
 * role and pay/cost-matrix permissions, then exposes the resulting capability
 * flags. The parent component destructures the returned object and derives any
 * additional flags from these values.
 *
 * `activityViewer` (the People page only): also resolve who may open App Activity — a dev, or
 * a user listed in `user_app_activity_viewers` — off the role this hook already reads. Every
 * other caller leaves it off and the table is never read.
 *
 * The role read goes through the retry wrapper, and a read that still fails is kept as `accessFailure` with its
 * kind and its reason (finding 582). `accessResolved` still turns true then, as it always did, so a caller that
 * only waits on it is unchanged; a caller that must not take a failed read for *no role* reads `accessFailure`
 * too, and `retryAccess` reads again. A person with no row is an answer, not a failure.
 */
export function usePeopleAccess(authUserId: string | undefined, options?: { activityViewer?: boolean }) {
  const wantsActivityViewer = options?.activityViewer === true
  const [canAccessPay, setCanAccessPay] = useState(false)
  const [canAccessVehicles, setCanAccessVehicles] = useState(false)
  const [canAccessHours, setCanAccessHours] = useState(false)
  const [canAccessLicenses, setCanAccessLicenses] = useState(false)
  const [canAccessContracts, setCanAccessContracts] = useState(false)
  const [isDev, setIsDev] = useState(false)
  const [isAssistant, setIsAssistant] = useState(false)
  const [canSeePushStatus, setCanSeePushStatus] = useState(false)
  /**
   * People → Day book (to-dos/day-book). Every office role may open it and read
   * their own days; picking another person and seeing amounts follows the payroll
   * gate (dev, controller, pay-approved master). The RPC enforces the same rule
   * server-side, so these only shape the toolbar.
   */
  const [canSeeDayBook, setCanSeeDayBook] = useState(false)
  const [canPickDayBookPerson, setCanPickDayBookPerson] = useState(false)
  /** People → Who's where (v2.3607): every office role — it used to share the Day book flag (split in v2.3732). */
  const [canSeeWhosWhere, setCanSeeWhosWhere] = useState(false)
  /**
   * True once the flags above reflect the signed-in user (v2.2882). Every flag
   * starts false, so a URL gate that reads them before this flips would bounce
   * a dev's cold deep link to Users — gate only after `accessResolved`.
   */
  const [accessResolved, setAccessResolved] = useState(false)
  /** True once `isActivityViewer` reflects the signed-in user; the Activity tab shows Loading… until then. */
  const [activityAccessResolved, setActivityAccessResolved] = useState(false)
  const [isActivityViewer, setIsActivityViewer] = useState(false)
  /** The role read failed after its retries: its kind and its reason. Null while it reads and once it has answered. */
  const [accessFailure, setAccessFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [again, setAgain] = useState(0)
  /** Read the role again after a failure. The flags stay unresolved until it answers. */
  const retryAccess = useCallback(() => {
    setAccessFailure(null)
    setAccessResolved(false)
    setAgain((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    function settleActivityViewer(isViewer: boolean) {
      if (cancelled) return
      setIsActivityViewer(isViewer)
      setActivityAccessResolved(true)
    }
    if (wantsActivityViewer) {
      setActivityAccessResolved(false)
      if (!authUserId) setIsActivityViewer(false)
    }
    async function loadActivityViewer(role: string | null) {
      if (!authUserId) return
      if (role === 'dev') {
        settleActivityViewer(false)
        return
      }
      try {
        const row = await withSupabaseRetry(
          async () =>
            await supabase.from('user_app_activity_viewers').select('viewer_user_id').eq('viewer_user_id', authUserId).maybeSingle(),
          'activity viewer check'
        )
        settleActivityViewer(!!row)
      } catch {
        settleActivityViewer(false)
      }
    }
    async function loadPayAccess() {
      if (!authUserId) return
      // Both reads retry, and a read that still fails throws: it is a failure, never *no role* (finding 582).
      const [me, approved] = await Promise.all([
        withSupabaseRetry(async () => await supabase.from('users').select('role').eq('id', authUserId).maybeSingle(), 'read role'),
        withSupabaseRetry(async () => await supabase.from('pay_approved_masters').select('master_id'), 'read pay approval list'),
      ])
      if (cancelled) return
      const role = (me as { role?: string } | null)?.role ?? null
      applyRole(
        role,
        new Set(((approved ?? []) as Array<{ master_id: string }>).map((r) => r.master_id)),
      )
      setAccessFailure(null)
      setAccessResolved(true)
      if (wantsActivityViewer) await loadActivityViewer(role)
    }
    function applyRole(role: string | null, approvedIds: Set<string>) {
      if (!authUserId) return
      if (role === 'dev' || role === 'controller' || role === 'assistant' || role === 'master_technician') {
        setCanSeeWhosWhere(true)
      }
      // Day book: devs and controllers only (owner decision 2, 2026-09-22, v2.3732); the RPC
      // refuses every other role, so these only shape the tab and its doors.
      if (canOpenDayBook(role)) {
        setCanSeeDayBook(true)
        setCanPickDayBookPerson(true)
      }
      if (role === 'dev') {
        setCanAccessPay(true)
        setCanAccessVehicles(true)
        setCanAccessHours(true)
        setCanAccessLicenses(true)
        setCanAccessContracts(true)
        setIsDev(true)
        setCanSeePushStatus(true)
        return
      }
      if (role === 'controller') {
        // Assistant-like + dev-level financial visibility (v2.662): full pay/hours access,
        // but not dev admin (isDev stays false).
        setCanAccessPay(true)
        setCanAccessVehicles(true)
        setCanAccessHours(true)
        setCanAccessLicenses(true)
        setCanAccessContracts(true)
        setCanSeePushStatus(true)
        return
      }
      if (role === 'assistant') {
        setIsAssistant(true)
        // Vehicles split off the pay gate (v2.1650, owner decision): fleet
        // management is assistant work and the table RLS always admitted
        // is_assistant() — only the tab was hidden by the v2.660 pay bundle.
        setCanAccessVehicles(true)
        setCanAccessHours(true)
        setCanAccessLicenses(true)
        setCanAccessContracts(true)
        setCanSeePushStatus(true)
        return
      }
      if (role === 'master_technician') {
        setCanSeePushStatus(true)
        setCanAccessContracts(true)
        if (approvedIds.has(authUserId)) {
          setCanAccessPay(true)
          setCanAccessVehicles(true)
          setCanAccessHours(true)
          setCanAccessLicenses(true)
        }
      }
    }
    loadPayAccess().catch((e: unknown) => {
      if (cancelled) return
      // A failed role read leaves the pay flags as they were and says why. `accessResolved` turns true as it did
      // before the read retried, so a caller that only waits on it still stops waiting.
      setAccessFailure(recoveryFailureFromError(e, 'Could not read what you can open.'))
      setAccessResolved(true)
      // The Activity tab still has to stop loading.
      if (wantsActivityViewer) settleActivityViewer(false)
    })
    return () => {
      cancelled = true
    }
  }, [authUserId, wantsActivityViewer, again])

  return {
    canAccessPay,
    canAccessVehicles,
    canAccessHours,
    canAccessLicenses,
    canAccessContracts,
    isDev,
    isAssistant,
    canSeePushStatus,
    canSeeDayBook,
    canPickDayBookPerson,
    canSeeWhosWhere,
    accessResolved,
    accessFailure,
    retryAccess,
    canSeeActivityTab: isDev || isActivityViewer,
    activityAccessResolved,
  }
}
