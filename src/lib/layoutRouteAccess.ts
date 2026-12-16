import type { UserRole } from '../types/userRole'
import { isAssistantLike, isSubcontractorLikeRole } from './subcontractorLikeRole'
import { canAccessBanking } from './bankingAccess'
import { addressIsASiteLink } from './documents/siteLinkAddress'

/**
 * The single source of truth for per-role route access (v2.2325). `Layout.tsx` imports
 * these lists and `isPathAllowedForRole` for both its redirect guard and link-time checks —
 * do not re-declare allowed paths there (the duplicated copies drifted; see ACCESS_CONTROL.md
 * → "Page Access Matrix" for the intended access).
 *
 * Every list matches by root: an entry allows the exact path plus any subpath under it
 * (`/estimates` also allows `/estimates/123`), except `/` which only matches itself.
 */
/** Routes the office cohort reaches only with Banking access (`canAccessBanking`). */
export const BANKING_ONLY_PATHS = ['/banking'] as const

// '/training' (v2.5592): a course page is every signed-in role's; the policy in Settings → Training says who must
// take it, and the Dashboard card's Start sent a helper here, where the guard bounced them home.
// '/my-logbook' (v2.6502) is in every list: any teammate may be shown their logbook, and my_logbook() answers only then.
// '/b' (v2.6796, punch list #294): the box label's QR lands on /b/:code, which forwards to the Tally's On site tab; without it
// here a helper, a primary or a superintendent who scanned a label was sent to the Dashboard instead of the box.
export const SUBCONTRACTOR_PATHS = ['/', '/dashboard', '/my-statement', '/my-logbook', '/calendar', '/checklist', '/settings', '/tally', '/b', '/help', '/training', '/job-mode/schedule', '/job-mode/inbox', '/job-mode/customers'] as const

export const PRIMARY_PATHS = [
  '/dashboard',
  '/my-statement',
  '/my-logbook',
  '/materials',
  '/estimates',
  '/documents',
  '/jobs',
  '/bids',
  // '/workflows' dropped (v2.2836): the project_workflow_steps SELECT policy had no primary
  // branch, so /workflows/:id was structurally empty for primaries and nothing linked to it.
  // 20260906010000_role_sweep_predicates (v2.2920) added that branch (adopted/shared project or
  // step assignee); re-adding the route is a separate nav decision — nothing links to it yet.
  '/calendar',
  '/checklist',
  // Tier-2 #41: primaries are in the roadmap RLS edit set (is_checklist_tech_tree_staff_or_primary).
  '/roadmap',
  '/settings',
  '/tally',
  '/b',
  '/help',
  '/training',
  '/job-mode/schedule',
  '/job-mode/inbox',
  '/job-mode/customers',
] as const

export const SUPERINTENDENT_PATHS = [
  '/dashboard',
  '/my-logbook',
  '/projects',
  // The Projects board (punch list #242): his projects' pace and the expected hours the office set.
  '/projects-board',
  '/workflows',
  '/jobs',
  '/schedule-dispatch',
  '/bids',
  '/materials',
  '/estimates',
  '/documents',
  '/calendar',
  '/checklist',
  '/settings',
  '/tally',
  '/b',
  '/help',
  '/training',
  '/job-mode/schedule',
  '/job-mode/inbox',
  '/job-mode/customers',
] as const

function estimatorAllowedPaths(): string[] {
  return [
    '/estimator-jobs',
    '/dashboard',
    '/my-statement',
    '/my-logbook',
    '/map',
    '/materials',
    // Duplicate materials (punch list #188 row 75, v2.6766): the catalog's own clean-up, behind the typed part name.
    '/duplicates',
    '/estimates',
    '/documents',
    '/bids',
    // GC projects (door 1, v2.4832): the office and estimators, as `canOpenGcProjects` says.
    '/gc',
    // Messages in the header (residential R2): the same office team, as `canOpenMessages` says.
    '/messages',
    '/customers',
    // The Development page (v2.6040): one site's bids and jobs, which the estimator reads as the Bid Board's rows.
    '/developments',
    '/job-mode',
    // Prospects: the calling deck with the flag; the Research tab (punch list #292) for every estimator, so the path is open and the page keeps the deck behind the flag.
    '/prospects',
    '/calendar',
    '/checklist',
    // '/people' dropped (v2.2920, journey map J32-N5): ACCESS_CONTROL's matrix has estimators ❌ on
    // People, but this list admitted them to a two-tab roster with every address — a door the matrix
    // never granted. Layout hides the nav entry for the role as well.
    '/settings',
    '/tally',
    '/help',
    '/training',
  ]
}

function normalizeAppPathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1)
  return pathname
}

/** Exact root or subpath match (`/estimates` allows `/estimates/123`); `/` only matches itself. */
function matchesAllowedRoot(roots: readonly string[], pathname: string): boolean {
  const p = normalizeAppPathname(pathname)
  return roots.some((root) => (root === '/' ? p === '/' : p === root || p.startsWith(`${root}/`)))
}

/**
 * Estimator Layout guard: exact allowed path or a subpath (e.g. `/estimates/:id`, `/customers/.../edit`),
 * plus trailing-slash normalization.
 */
export function isEstimatorPathAllowed(pathname: string, _estimatorProspectsAccess: boolean): boolean {
  if (normalizeAppPathname(pathname) === '/') return false
  // The flag no longer moves a path (punch list #292): every estimator reaches /prospects for Research; the page keeps the deck behind the flag.
  return matchesAllowedRoot(estimatorAllowedPaths(), pathname)
}

/** Whether `pathname` is allowed for `role` without Layout redirecting away (see Layout `useEffect` on `location.pathname`). */
export function isPathAllowedForRole(
  role: UserRole | null,
  pathname: string,
  estimatorProspectsAccess: boolean,
): boolean {
  if (role == null) return false
  if (matchesAllowedRoot(['/estimator-jobs'], pathname)) return role === 'estimator'
  // A printed machine label opens its check for every signed-in role. The machine read still uses that person's access.
  if (/^\/m\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/i.test(pathname)) return true
  if (role === 'dev' || role === 'master_technician' || isAssistantLike(role)) {
    // Banking is controller and above (v2.3305): a plain assistant is bounced
    // off /banking like any other role outside its allow-list.
    return canAccessBanking(role) || !matchesAllowedRoot(BANKING_ONLY_PATHS, pathname)
  }

  if (role && isSubcontractorLikeRole(role)) {
    return matchesAllowedRoot(SUBCONTRACTOR_PATHS, pathname)
  }
  if (role === 'estimator') {
    return isEstimatorPathAllowed(pathname, estimatorProspectsAccess)
  }
  if (role === 'primary') {
    return normalizeAppPathname(pathname) !== '/' && matchesAllowedRoot(PRIMARY_PATHS, pathname)
  }
  if (role === 'superintendent') {
    return normalizeAppPathname(pathname) !== '/' && matchesAllowedRoot(SUPERINTENDENT_PATHS, pathname)
  }
  return true
}

/**
 * Whether the layout's redirect guard leaves the reader on the address they opened (finding 1053, punch list #439).
 * A page the role has is theirs to stay on. A site's link is every signed-in login's to land on: the Documents page
 * draws *This link is not for your login* in place of its tabs for a login without the Agreements tab, and a helper
 * or a subcontractor, who has no Documents page, was sent to the Dashboard before those words could draw.
 *
 * The guard alone reads this. A link in the nav, a pin and a search door still read `isPathAllowedForRole`: the
 * Documents page is no more theirs than it was, and nothing of a site is drawn for them.
 */
export function layoutLeavesReaderHere(
  role: UserRole | null,
  pathname: string,
  search: string,
  estimatorProspectsAccess: boolean,
): boolean {
  if (role == null) return false
  return isPathAllowedForRole(role, pathname, estimatorProspectsAccess) || addressIsASiteLink(`${normalizeAppPathname(pathname)}${search}`)
}
