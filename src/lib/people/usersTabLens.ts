/**
 * People → Users lenses (People spine PR 5, v2.3702): the one roster, four column sets.
 *
 *   contact — today's row: email, phone, note, the needs rail (the default);
 *   account — what Active Accounts showed per person: role, last sign-in, training mode,
 *             supervision, and the desk door for password / name / merge / archive;
 *   pay     — what the People pay config modal showed: wage, office wage, salary, record
 *             hours, vehicle deal, and the salaried workday;
 *   sites   — v2.8657, a dev's alone: each person's seat on CountTooling and on TakeoffTooling, read
 *             over the two bridges. It shows and changes nothing.
 *
 * A lens is only a column set over the same grouped rows and search; the pay lens is for
 * viewers with pay access and the sites lens for a dev. `?lens=` on the URL is the deep link the Payroll tab uses.
 *
 * A phone has the lenses a desk has (punch list #522). It draws each as rows, and Account and Pay open a sheet.
 * There a filter is the lens's own (`phoneLensFilter`), so the chips can stay on every lens.
 */

import { describeLastSeen } from './personKey'

export type UsersTabLens = 'contact' | 'account' | 'pay' | 'sites'

export const USERS_TAB_LENSES: ReadonlyArray<{ key: UsersTabLens; label: string; title: string }> = [
  { key: 'contact', label: 'Contact', title: 'Email, phone, note and what needs you' },
  { key: 'account', label: 'Account', title: 'Role, sign-in, training mode, supervision' },
  { key: 'pay', label: 'Pay', title: 'Wage, office rate, salary, vehicle deal, workday' },
  { key: 'sites', label: 'Sites', title: 'Their seat on CountTooling and on TakeoffTooling' },
]

export function parseUsersTabLens(raw: string | null | undefined): UsersTabLens {
  return raw === 'account' || raw === 'pay' || raw === 'sites' ? raw : 'contact'
}

/** The lenses this viewer may switch to, at a desk and on a phone alike: the pay lens needs pay access, the sites lens a dev. */
export function usersTabLensesFor(viewer: { canAccessPay: boolean; isDev?: boolean }): UsersTabLens[] {
  const lenses: UsersTabLens[] = viewer.canAccessPay ? ['contact', 'account', 'pay'] : ['contact', 'account']
  if (viewer.isDev) lenses.push('sites')
  return lenses
}

/** A lens the viewer may not use falls back to contact — never a blank roster. */
export function resolveUsersTabLens(raw: string | null | undefined, viewer: { canAccessPay: boolean; isDev?: boolean }): UsersTabLens {
  const wanted = parseUsersTabLens(raw)
  return usersTabLensesFor(viewer).includes(wanted) ? wanted : 'contact'
}

/** The pay lens shows every pay-config person, so the no-login fold stays open there. */
export function lensForcesNoLoginOpen(lens: UsersTabLens): boolean {
  return lens === 'pay'
}

/** The deep link the Payroll tab's old "People pay config" button becomes. */
export const USERS_TAB_PAY_LENS_PATH = '/people?tab=users&lens=pay'

/**
 * The Account lens's Sign-in cell: the column header already says "Sign-in", so the words are
 * the desk's `describeLastSeen` without its "signed in" — "today", "12d ago", "2mo ago", "never".
 */
export function lensSignInLabel(lastSignInIso: string | null | undefined, nowMs: number): string {
  if (!lastSignInIso) return 'never'
  return describeLastSeen(lastSignInIso, nowMs).replace(/^signed in /, '')
}

/**
 * The filter a phone's lens shows (punch list #522). On a phone the chips are one row that slides sideways, so the
 * chip that is on can sit off the screen. A filter picked in one lens and carried to the next could then hide a
 * person with nothing in sight saying so, which is why v2.9838 left the chips off the Pay lens. So on a phone a
 * filter belongs to the lens it was picked in, and every other lens opens on Everyone. A desk's chips wrap and are
 * all in sight, and its filter stays across the lenses as it did.
 */
export function phoneLensFilter<F extends string>(picked: { filter: F; lens: UsersTabLens | null }, lens: UsersTabLens, narrowViewport: boolean, everyone: F): F {
  return narrowViewport && picked.lens !== lens ? everyone : picked.filter
}

/**
 * A phone's Account row has no column header over it, so its sign-in words are whole: "signed in 12d ago",
 * "never signed in", or "no login" for a person with no sign-in behind the row.
 */
export function accountSignInWords(row: { isAccount: boolean; loginAttachedAt: string | null; lastSignInAt: string | null | undefined }, nowMs: number): string {
  if (!row.isAccount || row.loginAttachedAt === null) return 'no login'
  return describeLastSeen(row.lastSignInAt ?? null, nowMs)
}
