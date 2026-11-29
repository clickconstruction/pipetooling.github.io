/**
 * What a hook reads of `components/estimates/QuickEstimateWizard.tsx`, at home under `src/lib` so the hook reads no component
 * (punch list #434). That file exports them again.
 */

/** Roles whose dashboards can carry the Quick Estimate button. */
export const QUICK_ESTIMATE_ROLES = [
  'dev',
  'master_technician',
  'primary',
  'estimator',
  'superintendent',
  'subcontractor',
] as const

export function isQuickEstimateRole(role: string | null | undefined): boolean {
  return role != null && (QUICK_ESTIMATE_ROLES as readonly string[]).includes(role)
}
