/**
 * The kinds of person on the People roster, the heading each kind's list carries and the account role each kind
 * signs in with. Their home is here, under `src/lib`, so the hire kernel and the People kernels can read them
 * without the roster hook or the Users tab's file (punch list #434: a lower layer reads nothing from one above
 * it, `npm run check:layers`).
 * `src/hooks/usePeopleRoster.ts` exports the type again, and `src/components/people/peopleUsersTabShared.ts` the
 * two tables.
 */

export type PersonKind =
  | 'assistant'
  | 'master_technician'
  | 'sub'
  | 'helper'
  | 'estimator'
  | 'primary'
  | 'superintendent'
  | 'controller'

export const KIND_LABELS: Record<PersonKind, string> = {
  assistant: 'Assistants',
  controller: 'Controllers',
  master_technician: 'Leaders',
  sub: 'Subcontractors',
  helper: 'Helper',
  estimator: 'Estimators',
  primary: 'Primaries',
  superintendent: 'Superintendents',
}

export const KIND_TO_USER_ROLE: Record<PersonKind, string> = {
  assistant: 'assistant',
  controller: 'controller',
  master_technician: 'master_technician',
  sub: 'subcontractor',
  helper: 'helpers',
  estimator: 'estimator',
  primary: 'primary',
  superintendent: 'superintendent',
}
