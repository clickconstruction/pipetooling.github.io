import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { payConfigNamesForViewer, resolvePersonKey, type PersonKey, type PersonKeyPersonRow, type PersonKeyUserRow } from '../lib/people/personKey'
import { formatErrorMessage } from '../utils/errorHandling'

export type PersonDeskUserRow = PersonKeyUserRow & {
  estimator_service_type_ids: string[] | null
  primary_service_type_ids: string[] | null
  superintendent_service_type_ids: string[] | null
  subcontractor_service_type_ids: string[] | null
  helpers_service_type_ids: string[] | null
  /** Account on the desk (PR B): the switches and seat the Active Accounts window used to hold. */
  needs_supervision: boolean | null
  team_prospects_access: boolean | null
  estimator_prospects_access: boolean | null
  counttooling_user_id: string | null
  /** Punch list #260 (v2.6518): when a sign-in was attached; null is a person with no login. Required since v2.6527 (#264). */
  login_attached_at: string | null
}

export type PersonDeskData = {
  key: PersonKey | null
  user: PersonDeskUserRow | null
  person: PersonKeyPersonRow | null
  loading: boolean
  error: string | null
  reload: () => void
}

const USER_SELECT =
  'id, name, email, role, archived_at, read_only, last_sign_in_at, estimator_service_type_ids, primary_service_type_ids, superintendent_service_type_ids, subcontractor_service_type_ids, helpers_service_type_ids, needs_supervision, team_prospects_access, estimator_prospects_access, counttooling_user_id, login_attached_at'
const PERSON_SELECT = 'id, name, email, kind, archived_at, account_user_id, start_date, end_date'

/**
 * Resolve a Person Desk key from whichever id the opener had (v2.2701):
 * the account row, its linked roster row (or an email-matched unlinked one,
 * reported as a gap, never auto-linked), and whether a pay-config row exists
 * under the pay name. `changeKey` refetches after a section writes. `viewerCanAccessPay` says whether the viewer
 * reads pay rows at all (finding 1029): without it the pay rows are not read and no pay gap is drawn.
 */
export function usePersonDesk(
  args: { userId?: string | null; personId?: string | null; payName?: string | null } | null,
  changeKey: number,
  viewerCanAccessPay: boolean,
): PersonDeskData {
  const [user, setUser] = useState<PersonDeskUserRow | null>(null)
  const [person, setPerson] = useState<PersonKeyPersonRow | null>(null)
  const [key, setKey] = useState<PersonKey | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [localBump, setLocalBump] = useState(0)

  const reload = useCallback(() => setLocalBump((n) => n + 1), [])

  const userId = args?.userId ?? null
  const personId = args?.personId ?? null
  const payName = args?.payName ?? null

  useEffect(() => {
    if (!userId && !personId && !payName) {
      setUser(null)
      setPerson(null)
      setKey(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        let u: PersonDeskUserRow | null = null
        let p: PersonKeyPersonRow | null = null

        // Name-keyed door (PR 4): the pay identity is the account name first, then the roster name.
        let resolvedUserId = userId
        let resolvedPersonId = personId
        if (!resolvedUserId && !resolvedPersonId && payName && !payName.includes('"')) {
          const { data: byUser } = await supabase.from('users').select('id').is('archived_at', null).eq('name', payName).limit(2)
          const users = (byUser ?? []) as Array<{ id: string }>
          if (users.length === 1) resolvedUserId = users[0]!.id
          else {
            const { data: byPerson } = await supabase.from('people').select('id').is('archived_at', null).eq('name', payName).limit(2)
            const rows = (byPerson ?? []) as Array<{ id: string }>
            if (rows.length === 1) resolvedPersonId = rows[0]!.id
          }
          if (!resolvedUserId && !resolvedPersonId) throw new Error(`No account or roster row is named "${payName}" — open them from People → Users to link or create one.`)
        }

        if (resolvedPersonId) {
          const { data, error: e } = await supabase.from('people').select(PERSON_SELECT).eq('id', resolvedPersonId).maybeSingle()
          if (e) throw e
          p = (data as PersonKeyPersonRow | null) ?? null
        }
        const accountId = resolvedUserId ?? p?.account_user_id ?? null
        if (accountId) {
          const { data, error: e } = await supabase.from('users').select(USER_SELECT).eq('id', accountId).maybeSingle()
          if (e) throw e
          u = (data as PersonDeskUserRow | null) ?? null
        }
        if (!p && u) {
          const { data, error: e } = await supabase
            .from('people')
            .select(PERSON_SELECT)
            .eq('account_user_id', u.id)
            .order('archived_at', { ascending: true, nullsFirst: true })
            .limit(1)
          if (e) throw e
          p = ((data ?? [])[0] as PersonKeyPersonRow | undefined) ?? null
        }
        let emailMatched: PersonKeyPersonRow | null = null
        if (!p && u?.email && !u.email.includes('"')) {
          const { data } = await supabase
            .from('people')
            .select(PERSON_SELECT)
            .is('account_user_id', null)
            .is('archived_at', null)
            .ilike('email', u.email.trim())
            .limit(1)
          emailMatched = ((data ?? [])[0] as PersonKeyPersonRow | undefined) ?? null
        }

        const names = Array.from(new Set([u?.name?.trim(), p?.name?.trim()].filter((n): n is string => Boolean(n))))
        let payConfigNames: string[] | null = null
        // A viewer with no pay access is handed an empty list, not a refusal, so the rows are not read for them (finding 1029).
        if (names.length > 0 && viewerCanAccessPay) {
          const { data, error: e } = await supabase.from('people_pay_config').select('person_name').in('person_name', names)
          // A read that fails gets no gap rather than a false one.
          payConfigNames = payConfigNamesForViewer({ viewerCanAccessPay, rows: data as Array<{ person_name: string }> | null, failed: Boolean(e) })
        }

        if (cancelled) return
        setUser(u)
        setPerson(p)
        setKey(resolvePersonKey({ user: u, person: p, emailMatchedPerson: emailMatched, payConfigNames }))
      } catch (e) {
        if (cancelled) return
        setError(formatErrorMessage(e, 'Could not load this person'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [userId, personId, payName, changeKey, localBump, viewerCanAccessPay])

  return { key, user, person, loading, error, reload }
}
