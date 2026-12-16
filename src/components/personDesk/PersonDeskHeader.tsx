import { useEffect, useState, type CSSProperties } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useUserReviewModal } from '../../contexts/UserReviewModalContext'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { cascadePersonNameInPayTables } from '../../lib/cascadePersonName'
import { loginAsUser } from '../../lib/loginAsUser'
import { describeLastSeen, describePersonGap, type PersonGap, type PersonKey } from '../../lib/people/personKey'
import { canArchiveAccount, canImitate, type PersonDeskViewer } from '../../lib/people/personDeskGates'
import { loadAwayNote } from '../../lib/people/awayNoteIo'
import { deskHeadPresses } from '../../lib/people/personDeskHeadRow'
import { buildApprovalsQueue } from '../../lib/people/approvalsQueue'
import { fetchAllPendingClockSessions } from '../../lib/people/fetchAllPendingClockSessions'
import { formatHoursShort } from '../../lib/myTeamApprovals'
import { shortJobOrBidLabelFromEmbeds } from '../../types/clockSessions'
import { denverCalendarDayKey, formatDenverTimeOnly } from '../../utils/dateUtils'
import { BTN, BTN_AMBER, BTN_QUIET, Chip, deskBtn, initials, DESK_LINK_PRESS } from './personDeskShared'
import type { PersonDeskUserRow } from '../../hooks/usePersonDesk'
import type { PersonKeyPersonRow } from '../../lib/people/personKey'
import { formatErrorMessage } from '../../utils/errorHandling'
import { InviteAsUserModal } from '../people/InviteAsUserModal'

type OpenSession = { id: string; clocked_in_at: string; label: string | null }

/** Every press on the head row: the desk's plain press, one line height so the Email link sits level with the buttons. */
const HEAD_PRESS: CSSProperties = { ...BTN, lineHeight: 1.5 }

const ROLE_LABEL: Record<string, string> = {
  dev: 'Dev',
  master_technician: 'Leader',
  assistant: 'Assistant',
  controller: 'Controller',
  subcontractor: 'Subcontractor',
  helpers: 'Helper',
  estimator: 'Estimator',
  primary: 'Primary',
  superintendent: 'Superintendent',
}
const KIND_LABEL: Record<string, string> = { sub: 'Subcontractor', helper: 'Helper', assistant: 'Assistant', master_technician: 'Leader', estimator: 'Estimator', primary: 'Primary', superintendent: 'Superintendent', dev: 'Dev', controller: 'Controller' }

const KINDS: Array<{ value: string; label: string }> = [
  { value: 'helper', label: 'Helper' },
  { value: 'sub', label: 'Subcontractor' },
  { value: 'assistant', label: 'Assistant' },
  { value: 'estimator', label: 'Estimator' },
  { value: 'master_technician', label: 'Leader' },
  { value: 'superintendent', label: 'Superintendent' },
  { value: 'primary', label: 'Primary' },
]
const ROLE_TO_KIND: Record<string, string> = { helpers: 'helper', subcontractor: 'sub', assistant: 'assistant', controller: 'assistant', estimator: 'estimator', master_technician: 'master_technician', superintendent: 'superintendent', primary: 'primary', dev: 'dev' }

export function PersonDeskHeader({
  personKey,
  user,
  person,
  viewer,
  serviceTypeNames,
  changeKey,
  onChanged,
  onClose,
  placeholderName,
  onOpenFlow,
  onBringBack,
  hideClose = false,
  pinName = false,
}: {
  personKey: PersonKey | null
  user: PersonDeskUserRow | null
  person: PersonKeyPersonRow | null
  viewer: PersonDeskViewer
  serviceTypeNames: Map<string, string>
  changeKey: number
  onChanged: () => void
  onClose: () => void
  placeholderName: string | null
  /** PR 2: the Start / End employment checklists (pay roles). */
  onOpenFlow?: (mode: 'start' | 'end') => void
  /** Bring back (v2.6523): set on an archived desk whose employment ended, for the people who may archive. */
  onBringBack?: () => void
  /** PR 3: the page variant has no close button. */
  hideClose?: boolean
  /**
   * A phone's drawer (punch list #365): the head is drawn inside the desk's one scrolling box, so it scrolls away
   * with the sections, and the name's row with its × stays pinned at the top.
   */
  pinName?: boolean
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { user: authUser } = useAuth()
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const userReview = useUserReviewModal()
  const prefixMap = useLedgerPrefixMap()
  const [openSession, setOpenSession] = useState<OpenSession | null>(null)
  const [pending, setPending] = useState<{ count: number; hours: number } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [kindPick, setKindPick] = useState<string>('')
  // The invite window (v2.9262): a dev's Invite as user on a roster row with no login opens it, here on the sheet.
  const [inviteOpen, setInviteOpen] = useState(false)
  const mayInviteHere = viewer.isDev && !viewer.readOnly && person != null && !personKey?.userId

  const userId = personKey?.userId ?? null

  // The Away note (v2.6723): on an archived desk, for the people who may archive, the header says away while a note
  // is on, since that teammate can sign in to it; read again on every desk write (Save note, Take the note down).
  const archivedDesk = personKey?.archived === true
  const mayReadNote = canArchiveAccount(viewer)
  const [awayNoteOn, setAwayNoteOn] = useState(false)
  useEffect(() => {
    if (!userId || !archivedDesk || !mayReadNote) {
      setAwayNoteOn(false)
      return
    }
    let on = true
    void loadAwayNote(userId)
      .then((n) => on && setAwayNoteOn(n.row != null))
      .catch(() => on && setAwayNoteOn(false))
    return () => {
      on = false
    }
  }, [userId, archivedDesk, mayReadNote, changeKey])

  useEffect(() => {
    if (!userId) {
      setOpenSession(null)
      setPending(null)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const [{ data: open }, rows] = await Promise.all([
          supabase
            .from('clock_sessions')
            .select('id, clocked_in_at, jobs_ledger!clock_sessions_job_ledger_id_fkey(hcp_number, click_number, job_name, job_address, service_type_id), bids!clock_sessions_bid_id_fkey(bid_number, project_name, address, service_type_id, customers(name))')
            .eq('user_id', userId)
            .is('clocked_out_at', null)
            .is('revoked_at', null)
            .order('clocked_in_at', { ascending: false })
            .limit(1),
          viewer.canAccessHours || viewer.canAccessPay ? fetchAllPendingClockSessions({ userId }) : Promise.resolve([]),
        ])
        if (cancelled) return
        const row = (open ?? [])[0] as (Record<string, unknown> & { id: string; clocked_in_at: string }) | undefined
        setOpenSession(
          row
            ? {
                id: row.id,
                clocked_in_at: row.clocked_in_at,
                label: shortJobOrBidLabelFromEmbeds(row as never, prefixMap),
              }
            : null,
        )
        const q = buildApprovalsQueue(rows, { todayYmd: denverCalendarDayKey(Date.now()) })
        setPending({ count: q.count, hours: q.hours })
      } catch {
        if (!cancelled) {
          setOpenSession(null)
          setPending(null)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [userId, changeKey, viewer.canAccessHours, viewer.canAccessPay, prefixMap])

  const name = personKey?.displayName ?? placeholderName ?? 'Loading…'
  const roleLabel = personKey?.role ? ROLE_LABEL[personKey.role] ?? personKey.role : personKey?.personKind ? KIND_LABEL[personKey.personKind] ?? personKey.personKind : null
  const serviceTypeIds = user
    ? user.role === 'estimator'
      ? user.estimator_service_type_ids
      : user.role === 'primary'
        ? user.primary_service_type_ids
        : user.role === 'superintendent'
          ? user.superintendent_service_type_ids
          : user.role === 'subcontractor'
            ? user.subcontractor_service_type_ids
            : user.role === 'helpers'
              ? user.helpers_service_type_ids
              : null
    : null
  const trades = (serviceTypeIds ?? []).map((id) => serviceTypeNames.get(id) ?? '').filter(Boolean)

  async function runGap(gap: PersonGap) {
    if (!personKey || viewer.readOnly) return
    setBusy(gap)
    try {
      if (gap === 'unlinked_email_match' && personKey.emailMatchedPersonId && personKey.userId) {
        const ok = await confirmDialog({
          message: `Link roster row "${personKey.emailMatchedPersonName}" to ${name}'s account? Their hours, portal and paperwork become one identity.`,
          confirmLabel: 'Link account',
        })
        if (!ok) return
        const { error } = await supabase.from('people').update({ account_user_id: personKey.userId }).eq('id', personKey.emailMatchedPersonId)
        if (error) throw error
        showToast('Account linked', 'success')
        onChanged()
      } else if (gap === 'pay_name_mismatch' && person && personKey.payName) {
        const ok = await confirmDialog({
          message: `Rename roster row "${person.name}" to "${personKey.payName}" and cascade every pay table? This is the one rename path the app has.`,
          confirmLabel: 'Reconcile',
        })
        if (!ok) return
        const { error } = await supabase.from('people').update({ name: personKey.payName }).eq('id', person.id)
        if (error) throw error
        await cascadePersonNameInPayTables(person.name, personKey.payName)
        showToast(`Roster row renamed to "${personKey.payName}"`, 'success')
        onChanged()
      } else if (gap === 'no_roster_row' && personKey.userId && authUser?.id) {
        const kind = kindPick || ROLE_TO_KIND[personKey.role ?? ''] || ''
        if (!kind || kind === 'dev') {
          showToast('Pick a kind first', 'warning')
          return
        }
        const ok = await confirmDialog({
          message: `Create a roster row for ${name} as ${KINDS.find((k) => k.value === kind)?.label ?? kind}? Nothing else changes.`,
          confirmLabel: 'Create roster row',
        })
        if (!ok) return
        const { error } = await supabase.from('people').insert({
          master_user_id: authUser.id,
          kind,
          name: personKey.displayName,
          email: personKey.email,
          account_user_id: personKey.userId,
        })
        if (error) throw error
        showToast('Roster row created', 'success')
        onChanged()
      } else if (gap === 'no_pay_config') {
        showToast('Pay setup lives on People → Payroll → pay config until the Pay section ships (PR 2).', 'info')
      } else if (gap === 'no_login') {
        if (mayInviteHere) setInviteOpen(true)
        else showToast(viewer.isDev ? 'They have no roster row yet. Create the roster row first, then invite them.' : 'Only a dev can send the invite. Ask a dev to invite them from this sheet.', 'info')
      }
    } catch (e) {
      showToast(formatErrorMessage(e, 'That did not save'), 'error')
    } finally {
      setBusy(null)
    }
  }

  async function imitate() {
    if (!user?.email || user.login_attached_at === null) return
    const ok = await confirmDialog({ message: `Sign in as ${name}? Your own session ends until you sign back in.`, confirmLabel: 'Imitate' })
    if (!ok) return
    try {
      await loginAsUser({ email: user.email, role: user.role })
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not imitate'), 'error')
    }
  }

  const presses = deskHeadPresses({
    hasAccount: Boolean(personKey?.userId),
    email: user?.email,
    loginAttached: user != null && user.login_attached_at !== null,
    mayImitate: canImitate(viewer),
    mayOpenFlow: Boolean(onOpenFlow && viewer.canAccessPay && personKey),
  })

  const avatar = (
      <div
        aria-hidden
        style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--bg-blue-tint)', color: 'var(--text-blue-800)', fontWeight: 800, display: 'grid', placeItems: 'center', fontSize: '0.9375rem', border: '1px solid #93c5fd' }}
      >
        {initials(name)}
      </div>
  )
  const nameRow = (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--text-strong)' }}>{name}</span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {[roleLabel, ...trades].filter(Boolean).join(' · ')}
            {personKey?.archived ? (awayNoteOn ? ' · away' : ' · archived') : ''}
          </span>
          {hideClose ? null : (
            <button type="button" aria-label="Close" onClick={onClose} style={{ marginLeft: 'auto', border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.25rem', lineHeight: 1, color: 'var(--text-muted)', padding: '0 0.15rem' }}>
              ×
            </button>
          )}
        </div>
  )
  const idDots = personKey ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.9rem', fontSize: '0.75rem', color: 'var(--text-700)', marginTop: '0.2rem' }}>
            <IdDot ok={Boolean(personKey.userId)}>
              {personKey.userId && user?.login_attached_at !== null ? (
                <>
                  Login{user?.email ? ` · ${user.email}` : ''} · {describeLastSeen(user?.last_sign_in_at, Date.now())}
                </>
              ) : personKey.userId ? (
                'Login not attached yet'
              ) : (
                'No login'
              )}
            </IdDot>
            <IdDot ok={Boolean(personKey.personId)}>{personKey.personId ? 'Roster row' : 'No roster row'}</IdDot>
            <IdDot ok={Boolean(personKey.payName) && !personKey.gaps.includes('pay_name_mismatch') && !personKey.gaps.includes('no_pay_config')}>
              {personKey.payName ? `Pay name "${personKey.payName}"` : 'No pay name'}
            </IdDot>
          </div>
        ) : null
  {/* v2.7015: the bands, chips and presses span under the avatar too, so a phone gives them the panel's whole width. */}
  const below = (
      <div style={{ gridColumn: '1 / -1', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {personKey && personKey.gaps.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {personKey.gaps.map((gap) => {
              const d = describePersonGap(gap, personKey, { canInvite: viewer.isDev })
              const actionable = !viewer.readOnly && (gap === 'unlinked_email_match' || gap === 'pay_name_mismatch' || gap === 'no_roster_row' || (gap === 'no_login' && mayInviteHere))
              return (
                // v2.7015: the words on the left (what is missing, then why it matters), the presses together on the right;
                // on a narrow panel the presses drop under the words as one group.
                <div key={gap} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem 0.75rem', flexWrap: 'wrap', background: 'var(--bg-amber-tint)', border: '1px solid #f59e0b', borderRadius: 6, padding: '0.45rem 0.65rem', fontSize: '0.75rem' }}>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem', flex: '1 1 14rem', minWidth: 0 }}>
                    <span style={{ color: 'var(--text-amber-800)', fontWeight: 700 }}>{d.label}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{d.detail}</span>
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', flex: '0 0 auto' }}>
                    {gap === 'no_roster_row' && actionable ? (
                      <select value={kindPick || ROLE_TO_KIND[personKey.role ?? ''] || ''} onChange={(e) => setKindPick(e.target.value)} style={{ fontSize: '0.75rem', padding: '0.1rem 0.3rem' }} aria-label="Roster kind">
                        <option value="">Kind…</option>
                        {KINDS.map((k) => (
                          <option key={k.value} value={k.value}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    <button type="button" style={deskBtn(actionable ? BTN_AMBER : BTN_QUIET, busy != null)} disabled={busy != null} onClick={() => void runGap(gap)}>
                      {busy === gap ? 'Working…' : d.action}
                    </button>
                  </span>
                </div>
              )
            })}
          </div>
        ) : null}
        {openSession || (pending && pending.count > 0) || personKey?.archived ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {openSession ? (
              <Chip tone="green" title={`Since ${formatDenverTimeOnly(new Date(openSession.clocked_in_at).getTime())}`}>
                On the clock{openSession.label ? ` · ${openSession.label.replace(/\n/g, ' ')}` : ''}
              </Chip>
            ) : null}
            {pending && pending.count > 0 ? (
              <Chip tone="amber">
                {pending.count} session{pending.count === 1 ? '' : 's'} waiting · {formatHoursShort(pending.hours)}
              </Chip>
            ) : null}
            {personKey?.archived ? <Chip tone="gray" title={awayNoteOn ? 'Archived, with an Away note on: their sign-in opens to the note and nothing else.' : undefined}>{awayNoteOn ? 'Away' : 'Archived'}</Chip> : null}
          </div>
        ) : null}
        {/* v2.7813: one weight for every press on the row. Imitate and the menu drew in the quiet grey and read as
            switched off beside their neighbours. The menu sits at the row's right edge and opens under it. */}
        {presses.length > 0 ? (
          <div data-desk-head-presses style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: '0.4rem' }}>
            {presses.includes('review') ? (
              <button type="button" style={HEAD_PRESS} onClick={() => { if (personKey?.userId) userReview?.open({ userId: personKey.userId, displayName: name }) }}>
                Day · week · month
              </button>
            ) : null}
            {presses.includes('email') ? (
              <a href={`mailto:${user?.email ?? ''}`} {...DESK_LINK_PRESS} style={{ ...HEAD_PRESS, textDecoration: 'none' }}>
                Email
              </a>
            ) : null}
            {presses.includes('imitate') ? (
              <button type="button" style={HEAD_PRESS} onClick={() => void imitate()} title="Sign in as this person (dev only)">
                Imitate
              </button>
            ) : null}
            {presses.includes('more') ? (
              <span style={{ position: 'relative', display: 'inline-flex', marginLeft: 'auto' }}>
                <button type="button" style={HEAD_PRESS} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)} title="Start or end employment">
                  ⋯
                </button>
                {menuOpen ? (
                  <div role="menu" style={{ position: 'absolute', top: '110%', right: 0, zIndex: 5, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, boxShadow: '0 8px 24px rgba(0,0,0,0.18)', minWidth: 190, padding: '0.25rem', display: 'flex', flexDirection: 'column' }}>
                    {onBringBack ? (
                      <button type="button" role="menuitem" style={{ ...BTN_QUIET, border: 'none', justifyContent: 'flex-start', color: 'var(--text-link)', fontWeight: 600 }} onClick={() => { setMenuOpen(false); onBringBack() }}>
                        Bring back…
                      </button>
                    ) : null}
                    <button type="button" role="menuitem" style={{ ...BTN_QUIET, border: 'none', justifyContent: 'flex-start', color: 'var(--text-700)' }} onClick={() => { setMenuOpen(false); onOpenFlow?.('start') }}>
                      Start employment…
                    </button>
                    <button type="button" role="menuitem" style={{ ...BTN_QUIET, border: 'none', justifyContent: 'flex-start', color: 'var(--text-red-600)' }} onClick={() => { setMenuOpen(false); onOpenFlow?.('end') }}>
                      End employment…
                    </button>
                  </div>
                ) : null}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
  )

  const inviteWindow =
    inviteOpen && person ? (
      <InviteAsUserModal
        person={{ personId: person.id, name: person.name, email: person.email, kind: person.kind, archived: Boolean(person.archived_at), accountUserId: person.account_user_id ?? null, endDate: person.end_date ?? null }}
        onClose={() => setInviteOpen(false)}
        onSent={onChanged}
        onChanged={onChanged}
        onBringBack={onBringBack}
      />
    ) : null

  // On a phone's drawer the head scrolls away with the sections and the name's row stays (punch list #365): the
  // simulator's walk of 2026-11-25 measured the head at about 445 of 874 points, with the sections in what was left.
  if (pinName) {
    return (
      <>
        <div data-desk-head-pinned style={PINNED_NAME_ROW}>
          {avatar}
          {nameRow}
        </div>
        {personKey || presses.length > 0 ? (
          <div data-desk-head-rest style={PINNED_REST}>
            {idDots}
            {below}
          </div>
        ) : null}
        {inviteWindow}
      </>
    )
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '44px minmax(0, 1fr)', gap: '0.7rem 0.85rem', padding: '0.85rem 1rem', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
      {avatar}
      <div style={{ minWidth: 0 }}>
        {nameRow}
        {idDots}
      </div>
      {below}
      {inviteWindow}
    </div>
  )
}

/** The name's row, pinned over the desk's scrolling box. The aim at a section clears it (`deskSectionAim.ts`). */
const PINNED_NAME_ROW: CSSProperties = { position: 'sticky', top: 0, zIndex: 3, display: 'grid', gridTemplateColumns: '44px minmax(0, 1fr)', alignItems: 'center', gap: '0 0.85rem', padding: '0.6rem 1rem', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }
/** The rest of the head under it: the three dots, the bands, the chips and the presses. It scrolls away. */
const PINNED_REST: CSSProperties = { display: 'flex', flexDirection: 'column', gap: '0.6rem', padding: '0.6rem 1rem 0.85rem', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }

function IdDot({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
      <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: ok ? '#22c55e' : 'transparent', border: ok ? 'none' : '2px solid #f59e0b', display: 'inline-block' }} />
      {children}
    </span>
  )
}
