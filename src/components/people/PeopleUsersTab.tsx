import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { PayConfigRow } from '../../types/peoplePayConfig'
import type { PersonDeskSectionId } from '../../lib/people/personDeskSections'
import { USERS_TAB_LENSES, lensForcesNoLoginOpen, phoneLensFilter, resolveUsersTabLens, usersTabLensesFor, type UsersTabLens } from '../../lib/people/usersTabLens'
import { UsersLensHeader, UsersTabAccountCells, UsersTabPayCells, WorkdayScheduleModal } from './UsersTabLensCells'
import { UsersSitesLensSummary, UsersTabSiteCells } from './UsersTabSiteCells'
import { useSiteAccounts } from '../../hooks/useSiteAccounts'
import { hasSupervisionSwitch } from '../../lib/people/supervision'
import type { Person, PersonKind, UserRow } from '../../hooks/usePeopleRoster'
import type { UsersTabTagAnchor, UsersTabTagsApi } from '../../hooks/useUsersTabTags'
import { useOptionalPersonDesk } from '../../contexts/PersonDeskContext'
import { usePeopleAccess } from '../../hooks/usePeopleAccess'
import { useUsersTabSignals } from '../../hooks/useUsersTabSignals'
import { useUsersTabRowSignals } from '../../hooks/useUsersTabRowSignals'
import { buildRailRow, normaliseKind, type RailRow } from '../../lib/people/deskRailAttention'
import { buildRowNeeds } from '../../lib/people/rowNeeds'
import { inviteIsTheirDoor } from '../../lib/people/inviteWindow'
import { UsersRailHeader } from './UsersTabStatusColumn'
import { PeopleHoursApprovalsQueueModal } from './PeopleHoursApprovalsQueueModal'
import { ClockSessionEditSplitModal } from '../ClockSessionEditSplitModal'
import type { ClockSessionRow } from '../../types/clockSessions'
import { rosterStrayCount, rosterStrayWords } from '../../lib/people/rosterStrays'
import { USERS_TAB_FILTERS, describeGroupCount, foldNoLoginRows, orderUsersTabRows, rowMatchesFilter, type UsersTabFilter, applyRowNeeds } from '../../lib/people/usersTabRows'
import { UsersTabRow, type UsersTabRowMenuAction } from './UsersTabRow'
import type { PayConfigCellsProps } from './PayConfigCells'
import { UsersTabPayPhoneRow, UsersTabPayPhoneSheet } from './UsersTabPayPhone'
import { UsersTabAccountPhoneRow, UsersTabAccountPhoneSheet, type UsersTabAccountPhoneItem } from './UsersTabAccountPhone'
import { PHONE_PILL_MIN_HEIGHT, PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { ScrollableTabStrip } from '../ScrollableTabStrip'
import { UsersTabPhoneRow } from './UsersTabPhoneRow'
import { UsersTabPhoneRowSheet } from './UsersTabPhoneRowSheet'
import { USERS_TAB_PHONE_FILTERS, countUsersTabFilter, emptyGroupsLine, phoneSheetActions, splitPhoneGroups } from '../../lib/people/usersTabPhone'
import { thumbInLine } from '../../lib/phonePress'
import { loginAsUser } from '../../lib/loginAsUser'
import { APP_HOSTNAME } from '../../lib/appOrigin'
import { PeopleUserTagsPanel } from './PeopleUserTagsPanel'
import {
  buildUsersTabKindRoster,
  KIND_LABELS,
  KIND_TO_USER_ROLE,
  USERS_TAB_SECTIONS,
  usersTabRowMatchesSearch,
  type UsersTabRosterListRow,
  type UsersTabSection,
} from './peopleUsersTabShared'
import CombinePeopleModal from './CombinePeopleModal'
import { useAuth } from '../../hooks/useAuth'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { canArchiveAccount } from '../../lib/people/personDeskGates'
import { PersonDeskAwayNoteModal } from '../personDesk/PersonDeskAwayNoteModal'
import { awayRestoreConfirm, awaySectionTitle, splitAwayFromArchived, type AwayRow, type AwaySectionNote } from '../../lib/people/awaySection'
import { UsersTabAwayGroup } from './UsersTabAwayGroup'
import { AwayPreviewModal } from '../away/AwayPreviewModal'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { supabase } from '../../lib/supabase'
import { humanRoleLabel } from '../../lib/roleLabels'
import { EmptyState } from '../EmptyState'
import { HIRE_CONTROL, linkAccountEmptyWords, nobodyMatchesWords, nobodyUnderFilterWords, rosterGroupEmptyWords } from '../../lib/people/peopleEmptyWords'
import { formatErrorMessage } from '../../utils/errorHandling'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'

/** Account on the desk, PR D1: an archived login, listed under Archived beside the roster rows. */
type ArchivedLogin = { id: string; name: string | null; email: string | null; role: string; archived_at: string; /** v2.6523: the linked roster row's end date, when it has one — Bring back… instead of Restore. */ end_date?: string | null; /** v2.6723: whether a login stands behind the row, for the Away section's note window. */ login_attached_at?: string | null }

type EditingUserNote = { id: string; name: string; notes: string; phone: string }

interface PeopleUsersTabProps {
  isDev: boolean
  /** Punch list #188 row 57 (v2.6757): the Tags switch and the tag org panel — the owner or a dev (`canUseUsersTags`). */
  canUseTags: boolean
  /** Hire (v2.3701): the one form for a new person — login, roster row, pay, workday, packet. An empty group's press passes its kind (punch list #184, sweep C). */
  onOpenHire?: (kind?: PersonKind) => void
  /** v2.3702 lenses: the Pay lens's inputs — the `usePayConfig` cluster; undefined for viewers without pay access. */
  payLens?: {
    payConfig: Record<string, PayConfigRow>
    payConfigDraft: Record<string, string>
    payConfigOfficeWageDraft: Record<string, string>
    payConfigSaving: boolean
    salaryTemplateByPersonName: Record<string, boolean>
    onUpsertPayConfig: (personName: string, patch: Partial<PayConfigRow>) => void
    onHourlyWageChange: (personName: string, rawValue: string) => void
    onOfficeHourlyWageChange: (personName: string, rawValue: string) => void
  }
  /** v2.3702 Account lens: flip training mode (read-only) — dev, controller or pay-approved leader; never on your own row. */
  setTrainingMode?: (userId: string, on: boolean) => void
  /** v2.3702 Pay lens: the workday editor may set past day overrides (dev / master / assistant / controller). */
  canEditWorkdayOverrides?: boolean
  narrowViewport: boolean
  users: UserRow[]
  people: Person[]
  error: string | null
  setError: (value: string | null) => void
  canAccessContracts: boolean
  canSeePushStatus: boolean
  canEditUserNotes: boolean
  /** v2.3611 Supervision: flip a helper's or sub's "needs supervision" switch; undefined when the viewer may not (dev / master / assistant only). */
  setNeedsSupervision?: (userId: string, needsSupervision: boolean) => void
  canCreatePeopleInRoster: boolean
  authUserId: string | undefined
  creatorNames: Record<string, string>
  archivedPeople: Array<Person & { archived_at: string }>
  usersTabTags: UsersTabTagsApi
  showToast: (message: string, type: 'success' | 'error') => void
  setEditingUserNote: (value: EditingUserNote | null) => void
  /** Punch list #313: opens a teammate's card and footer. Absent when the viewer is not the office. */
  openCardAndFooter?: (row: { userId: string; name: string }) => void
  /** Punch list #313: opens Cards and footers for the team. Absent when the viewer is not the office. */
  openTeamCards?: () => void
  openAdd: (kind: PersonKind) => void
  openEdit: (item: Person) => void
  /** Sets people.account_user_id so the external row folds into the account row. */
  linkPersonToAccount: (personId: string, userId: string | null) => Promise<boolean>
  archivePerson: (id: string) => void
  archivingId: string | null
  restorePerson: (id: string) => void
  restoringId: string | null
  isAlreadyUser: (email: string | null) => boolean
  /** The ⋯ menu's Invite as user on a roster record with no users row (a straggler): the page opens the invite window, which shows the email before it sends. */
  inviteAsUser: (person: Person) => void
  /** v2.6789: Delete… on a users row with no login, for the people who may archive; undefined hides the press. */
  deleteFreshPerson?: (row: { userId: string; name: string }) => void
  /** Account on the desk, PR D1: reload the roster after an archived login is restored here. */
  reloadRoster?: () => void
}

/** A phone's press drawn as words (+ Add, + Hire): the words as they were, in a box a fingertip tall and wide. */
const PHONE_HEADER_PRESS: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none', minHeight: PHONE_PRESS_MIN_HEIGHT, minWidth: PHONE_PRESS_MIN_HEIGHT, padding: '0 0.6rem', border: 'none', background: 'none', color: 'var(--text-link)', fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer', fontFamily: 'inherit' }

export function PeopleUsersTab({
  isDev,
  canUseTags,
  onOpenHire,
  payLens,
  setTrainingMode,
  canEditWorkdayOverrides,
  narrowViewport,
  users,
  people,
  error,
  setError,
  canAccessContracts,
  canSeePushStatus,
  canEditUserNotes,
  setNeedsSupervision,
  canCreatePeopleInRoster,
  authUserId,
  creatorNames,
  archivedPeople,
  usersTabTags,
  showToast,
  setEditingUserNote,
  openCardAndFooter,
  openTeamCards,
  openAdd,
  openEdit,
  linkPersonToAccount,
  archivePerson,
  archivingId,
  restorePerson,
  restoringId,
  isAlreadyUser,
  inviteAsUser,
  deleteFreshPerson,
  reloadRoster,
}: PeopleUsersTabProps) {
  const { pushEnabledUserIds, contractSigningStatusByPersonName, personProjects } = useUsersTabRowSignals({ canSeePushStatus, canAccessContracts })
  const [loggingInAsId, setLoggingInAsId] = useState<string | null>(null)
  const [archivedSectionOpen, setArchivedSectionOpen] = useState(false)
  const [usersTabSearch, setUsersTabSearch] = useState('')
  const usersTabSearchQ = useMemo(() => usersTabSearch.trim().toLowerCase(), [usersTabSearch])
  /** v2.2762: roster-only rows fold behind "+ N more without a login" per kind; searching or the No-login filter opens every fold. */
  const [noLoginOpenKinds, setNoLoginOpenKinds] = useState<Set<PersonKind>>(() => new Set())
  /** The filter, and the lens it was picked in: on a phone a filter stays with its lens (`phoneLensFilter`). */
  const [picked, setPicked] = useState<{ filter: UsersTabFilter; lens: UsersTabLens | null }>({ filter: 'all', lens: null })
  // v2.3702 lenses: `?lens=contact|account|pay` — a column set over the same rows; the Payroll tab deep-links to pay.
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  /** A phone's fold of the groups that hold nobody: shut until pressed. */
  const [emptyGroupsOpen, setEmptyGroupsOpen] = useState(false)
  /** The person whose pay sheet is open on a phone. */
  const [payPhoneFor, setPayPhoneFor] = useState<UsersTabRosterListRow | null>(null)
  /** The person whose account sheet is open on a phone, looked up live so a kept value reads at once. */
  const [accountPhoneFor, setAccountPhoneFor] = useState<{ sectionKind: PersonKind | 'dev'; rowId: string } | null>(null)
  const [workdayFor, setWorkdayFor] = useState<{ userId: string; payName: string } | null>(null)
  // Link-to-account modal (external roster rows → app account).
  const [linkTarget, setLinkTarget] = useState<Person | null>(null)
  const [linkUserId, setLinkUserId] = useState('')
  const [linkSaving, setLinkSaving] = useState(false)
  // Combine-people modal (fold a duplicate roster identity into the keeper, v2.982).
  const [combineSource, setCombineSource] = useState<Person | null>(null)
  // Person Desk door (v2.2701): the name opens the per-person drawer for office roles.
  const personDesk = useOptionalPersonDesk()
  // v2.6789: the way back to the desk closed last — the dotted name and ⋯ → Open desk are there, but a first-timer who
  // closed the drawer after a hire did not find them. Shown while the desk is shut.
  const lastClosedDesk = personDesk?.lastClosed ?? null
  const backToDesk = useMemo(() => {
    if (!personDesk?.canOpen || !lastClosedDesk || personDesk.payload) return null
    const who = lastClosedDesk.displayName?.trim() || 'their'
    return { label: `Back to ${who === 'their' ? 'their' : `${who}'s`} desk`, open: () => personDesk.open(lastClosedDesk) }
  }, [personDesk, lastClosedDesk])
  const access = usePeopleAccess(authUserId)
  // Archived logins (PR D1): who may restore one is who may archive one (archive-user / restore-user).
  const { role: authRole, readOnly: authReadOnly } = useAuth()
  const canRestoreLogins = canArchiveAccount({ role: authRole, isDev, canAccessPay: access.canAccessPay, canAccessHours: false, canAccessVehicles: false, canAccessLicenses: false, canAccessContracts: false, readOnly: authReadOnly })
  const [archivedLogins, setArchivedLogins] = useState<ArchivedLogin[]>([])
  // The Away group (v2.6723, punch list #256 PR 10; roster rows since v2.6863): the notes on the archived logins, and the row whose note is open.
  const confirmDialog = useConfirmDialog()
  const [awayNotes, setAwayNotes] = useState<AwaySectionNote[]>([])
  const [awayNoteFor, setAwayNoteFor] = useState<AwayRow | null>(null)
  // See what they see (v2.6846): the row whose sign-in screen is up as a preview. A look, with no sign-in as them.
  const [awayPreviewFor, setAwayPreviewFor] = useState<AwayRow | null>(null)
  const [restoringLoginId, setRestoringLoginId] = useState<string | null>(null)
  const loadArchivedLogins = useCallback(async () => {
    if (!canRestoreLogins) return
    const { data } = await supabase
      .from('users')
      .select('id, name, email, role, archived_at, login_attached_at, is_sample, is_digital_twin, is_walk_tester')
      .not('archived_at', 'is', null)
      .order('archived_at', { ascending: false })
    const rows = ((data ?? []) as Array<ArchivedLogin & { is_sample?: boolean | null; is_digital_twin?: boolean | null; is_walk_tester?: boolean | null }>).filter((u) => !u.is_sample && !u.is_digital_twin && !u.is_walk_tester)
    // Bring back (v2.6523): a login whose roster row ended gets Bring back… in Restore's place.
    const endByUser = new Map<string, string>()
    if (rows.length > 0) {
      const { data: ends } = await supabase
        .from('people')
        .select('account_user_id, end_date')
        .in('account_user_id', rows.map((u) => u.id))
        .not('end_date', 'is', null)
      for (const r of (ends ?? []) as Array<{ account_user_id: string | null; end_date: string | null }>) {
        if (r.account_user_id && r.end_date) endByUser.set(r.account_user_id, r.end_date)
      }
    }
    setArchivedLogins(rows.map((u) => ({ ...u, end_date: endByUser.get(u.id) ?? null })))
    // The notes, read under RLS: the people who may archive read them; a refused or failed read leaves every row
    // under Archived as before.
    if (rows.length > 0) {
      const { data: notes, error: notesError } = await supabase
        .from('away_notes' as never)
        .select('user_id, countdown_ymd, alert_on_day, words')
        .in('user_id', rows.map((u) => u.id))
      setAwayNotes(notesError ? [] : ((notes ?? []) as unknown as AwaySectionNote[]))
    } else {
      setAwayNotes([])
    }
  }, [canRestoreLogins])
  useEffect(() => {
    void loadArchivedLogins()
  }, [loadArchivedLogins])
  // v2.6550: the desk's End employment and Bring back move a row between the roster and the Archived list
  // under it; the desk's change key reloads both, so the row leaves or returns without a page reload.
  const deskChangeKey = personDesk?.changeKey ?? 0
  const reloadRosterRef = useRef(reloadRoster)
  reloadRosterRef.current = reloadRoster
  useEffect(() => {
    if (deskChangeKey === 0) return
    void loadArchivedLogins()
    reloadRosterRef.current?.()
  }, [deskChangeKey, loadArchivedLogins])
  async function restoreLogin(u: ArchivedLogin) {
    setRestoringLoginId(u.id)
    try {
      const { data, error: e } = await supabase.functions.invoke('restore-user', { body: { user_id: u.id } })
      const msg = e?.message ?? (data as { error?: string } | null)?.error
      if (msg) {
        showToast(msg, 'error')
        return
      }
      showToast(`${u.name ?? u.email} can sign in again.`, 'success')
      await loadArchivedLogins()
      reloadRoster?.()
    } finally {
      setRestoringLoginId(null)
    }
  }
  /** Restore from an Away row (v2.6863): it takes the note down, so it asks first, and its button names the act. */
  async function restoreAwayLogin(r: AwayRow) {
    const u = archivedLogins.find((x) => x.id === r.userId)
    if (!u) return
    if (!(await confirmDialog(awayRestoreConfirm(r.displayName)))) return
    await restoreLogin(u)
  }
  // The Away section (v2.6723): an archived login with a note on lists above Archived, its roster row folded in,
  // so Archived holds the sealed and banned alone.
  const todayYmd = todayYmdInAppTz()
  const archivedSplit = useMemo(() => splitAwayFromArchived({ logins: archivedLogins, rosterRows: archivedPeople, notes: awayNotes, todayYmd }), [archivedLogins, archivedPeople, awayNotes, todayYmd])
  const awayRows = archivedSplit.away
  const archivedLoginRows = archivedSplit.logins
  const archivedPeopleRows = archivedSplit.rosterRows
  const archivedCount = archivedPeopleRows.length + archivedLoginRows.length
  // Punch list #265: the roster records the backfill left for the desk (a users row carries their name).
  const strayWords = rosterStrayWords(rosterStrayCount(people))
  const lens: UsersTabLens = resolveUsersTabLens(searchParams.get('lens'), { canAccessPay: access.canAccessPay && Boolean(payLens), isDev })
  // A phone's chips scroll sideways, so a filter picked in one lens could hide a person in the next with its chip
  // off the screen. There a filter belongs to the lens it was picked in, and a new lens opens on Everyone.
  const filter: UsersTabFilter = phoneLensFilter(picked, lens, narrowViewport, 'all')
  const setFilter = (next: UsersTabFilter) => setPicked({ filter: next, lens })
  // A phone with no search and no filter folds the groups that hold nobody under the list (the Pay lens drops them).
  const phoneFoldsEmptyGroups = narrowViewport && !usersTabSearchQ && filter === 'all' && lens !== 'pay'
  const lensChoices = usersTabLensesFor({ canAccessPay: access.canAccessPay && Boolean(payLens), isDev })
  // v2.8657: the Sites lens reads the two sister sites only while it is open, and only for a dev.
  const siteAccounts = useSiteAccounts(lens === 'sites' && isDev)
  function setLens(next: UsersTabLens) {
    setSearchParams(
      (prev) => {
        const n = new URLSearchParams(prev)
        if (next === 'contact') n.delete('lens')
        else n.set('lens', next)
        return n
      },
      { replace: true },
    )
  }
  const { facts: railFacts, refresh: refreshRailFacts } = useUsersTabSignals(
    { canAccessHours: access.canAccessHours, canAccessPay: access.canAccessPay, canAccessContracts: access.canAccessContracts, canAccessLicenses: access.canAccessLicenses },
    true,
  )
  // v2.2822: the hours cell opens the approvals queue pinned to that account, right here.
  const [hoursQueueFor, setHoursQueueFor] = useState<{ userId: string; name: string } | null>(null)
  const [hoursQueueReload, setHoursQueueReload] = useState(0)
  const [editSession, setEditSession] = useState<ClockSessionRow | null>(null)
  // Phone directory (v2.3185): which row's swipe strip is open (one at a time), and the toolbar's ⋯ menu.
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null)
  // Punch list #522: the row whose ⋯ sheet is open on a phone, by group and row, so the sheet reads the row as it stands now.
  const [rowSheetFor, setRowSheetFor] = useState<{ sectionKind: PersonKind | 'dev'; rowId: string } | null>(null)
  const [phoneToolsOpen, setPhoneToolsOpen] = useState(false)
  const phoneToolsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!phoneToolsOpen) return
    const onDown = (e: MouseEvent) => {
      if (phoneToolsRef.current && !phoneToolsRef.current.contains(e.target as Node)) setPhoneToolsOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [phoneToolsOpen])

  const byKind = useCallback(
    (k: PersonKind) => buildUsersTabKindRoster(k, users, people),
    [users, people],
  )

  /** One group's rows: a kind's roster, or the devs. */
  const itemsOf = useCallback(
    (sectionKind: PersonKind | 'dev'): UsersTabRosterListRow[] =>
      sectionKind === 'dev'
        ? users.filter((u) => u.role === 'dev').map((u) => ({ source: 'user' as const, id: u.id, name: u.name, email: u.email, phone: u.phone ?? null, notes: u.notes, role: u.role, needs_supervision: u.needs_supervision ?? null, read_only: u.read_only ?? null, last_sign_in_at: u.last_sign_in_at ?? null, login_attached_at: u.login_attached_at }))
        : byKind(sectionKind),
    [users, byKind],
  )

  const usersTabSectionHasVisibleRows = useCallback(
    (sec: UsersTabSection): boolean => {
      if (sec.type === 'dev') {
        if (!isDev) return false
        if (!usersTabSearchQ) return true
        const devUsersAll = users.filter((u) => u.role === 'dev')
        return devUsersAll.some((u) => usersTabRowMatchesSearch(u, usersTabSearchQ))
      }
      const k = sec.kind
      if (!usersTabSearchQ) return true
      if (k === 'sub' || k === 'helper') {
        const items = byKind(k)
        if (items.length === 0) return false
        const withAccount = items.filter((i) => i.source === 'user')
        const external = items.filter((i) => i.source === 'people')
        const q = usersTabSearchQ
        const withAccountF = withAccount.filter((i) => usersTabRowMatchesSearch(i, q))
        const externalF = external.filter((i) => usersTabRowMatchesSearch(i, q))
        return withAccountF.length > 0 || externalF.length > 0
      }
      const kindItems = byKind(k)
      if (kindItems.length === 0) return false
      return kindItems.some((i) => usersTabRowMatchesSearch(i, usersTabSearchQ))
    },
    [usersTabSearchQ, isDev, users, byKind],
  )

  const usersTabSearchShowsNoSections = useMemo(() => {
    if (!usersTabSearchQ) return false
    return USERS_TAB_SECTIONS.every((sec) => !usersTabSectionHasVisibleRows(sec))
  }, [usersTabSearchQ, usersTabSectionHasVisibleRows])

  const resolvePersonIdForUsersRow = useCallback(
    (
      item: { source: 'people' | 'user'; id: string; email: string | null },
      sectionKind: PersonKind | null,
    ): string | null => {
      if (item.source === 'people') return item.id
      const e = item.email?.trim().toLowerCase()
      if (!e) return null
      if (sectionKind) {
        const p = people.find((x) => x.kind === sectionKind && x.email?.toLowerCase() === e)
        return p?.id ?? null
      }
      const p = people.find((x) => x.email?.toLowerCase() === e)
      return p?.id ?? null
    },
    [people],
  )

  function resolveUsersTabTagAnchor(
    item: { source: 'user' | 'people'; id: string; email: string | null },
    sectionKind: PersonKind | null,
  ): UsersTabTagAnchor {
    const personId = resolvePersonIdForUsersRow(item, sectionKind)
    if (personId) return { kind: 'person', personId }
    return { kind: 'user', userId: item.id }
  }

  /**
   * Attention + signal chips for one row, from the same facts the Person tab rail uses.
   * v2.2809: the dot and the filters follow the grouped needs (hours beside paperwork /
   * account — hours never color the dot); the chips themselves switch over in the next PR.
   */
  function railFor(sectionKind: PersonKind | 'dev', item: UsersTabRosterListRow): RailRow {
    const personId = item.source === 'people' ? item.id : (people.find((p) => p.account_user_id === item.id)?.id ?? resolvePersonIdForUsersRow(item, sectionKind === 'dev' ? null : sectionKind))
    const person = { userId: item.source === 'user' ? item.id : null, hasLogin: item.source === 'user' && item.login_attached_at !== null, personId, name: item.name, kind: sectionKind === 'dev' ? 'dev' : normaliseKind(sectionKind), archived: false }
    const needs = buildRowNeeds({
      person,
      facts: railFacts,
      signingLight: canAccessContracts ? contractSigningStatusByPersonName[item.name] : undefined,
      canSeePush: canSeePushStatus,
      pushOn: item.source === 'user' ? pushEnabledUserIds.has(item.id) : undefined,
    })
    return applyRowNeeds(buildRailRow(person, railFacts), needs)
  }

  function menuFor(sectionKind: PersonKind | 'dev', item: UsersTabRosterListRow): UsersTabRowMenuAction[] {
    const out: UsersTabRowMenuAction[] = []
    if (personDesk?.canOpen) {
      out.push({ key: 'desk', label: 'Open desk', onClick: () => personDesk.open(item.source === 'user' ? { userId: item.id, displayName: item.name } : { personId: item.id, displayName: item.name }) })
    }
    if (isDev) {
      // v2.6612: the HR file from where a dev already is — the same deep link the Person Desk's Records section carries.
      const hrPersonId = item.source === 'people' ? item.id : (people.find((p) => p.account_user_id === item.id)?.id ?? resolvePersonIdForUsersRow(item, sectionKind === 'dev' ? null : sectionKind))
      if (hrPersonId) out.push({ key: 'hr', label: 'Open their HR file', title: 'People → Paperwork → HR, on their file', onClick: () => navigate(`/people?tab=hr&person=${hrPersonId}`) })
    }
    if (item.source === 'user') {
      if (canEditUserNotes) {
        out.push({
          key: 'note',
          label: 'Edit name, title & phone',
          onClick: () => setEditingUserNote({ id: item.id, name: item.name, notes: ('notes' in item ? item.notes : null) ?? '', phone: ('phone' in item ? item.phone : null) ?? '' }),
        })
      }
      // Punch list #313: the same card a person has on Your account, with this teammate's facts and photo.
      if (openCardAndFooter) out.push({ key: 'card', label: 'Card and footer…', onClick: () => openCardAndFooter({ userId: item.id, name: item.name }) })
      if (setNeedsSupervision && hasSupervisionSwitch(item.role) && item.id !== authUserId) {
        const needs = item.needs_supervision !== false
        out.push({
          key: 'supervision',
          label: needs ? 'Can run a job — switch off “needs supervision”' : 'Needs supervision — switch it back on',
          title: needs
            ? 'The office decides this person can be left to run a job: they count as coverage for a job-day and carry the supervisor’s duties.'
            : 'Put them back under supervision: a job-day with only people like this is unsupervised.',
          onClick: () => setNeedsSupervision(item.id, !needs),
        })
      }
      // Punch list #260 (v2.6518): a person with no sign-in behind their row gets one from their desk, on the same id.
      // v2.6789: the door opens the desk with the Attach form already up.
      if (isDev && item.login_attached_at === null && personDesk?.canOpen) {
        out.push({
          key: 'attach',
          label: 'Attach a login',
          title: 'Give them a sign-in on this same person: their hours, Charged as and pay stay where they are',
          onClick: () => personDesk.open({ userId: item.id, displayName: item.name, section: 'access', flow: 'attach_login' }),
        })
      }
      // v2.6789: a row made by mistake goes for good when nothing points at it; a row with history is handed to Archive.
      if (deleteFreshPerson && item.login_attached_at === null && item.id !== authUserId) {
        out.push({
          key: 'delete',
          label: 'Delete…',
          danger: true,
          title: 'For a row made by mistake: the person goes for good when nothing points at them yet. Someone with hours or pay is archived instead.',
          onClick: () => deleteFreshPerson({ userId: item.id, name: item.name }),
        })
      }
      return out
    }
    const person = item as Person
    const owner = person.master_user_id === authUserId || isDev
    // Only a dev may make a login (`invite-user` refuses anyone else, ACCESS_CONTROL → Create users), so only a dev is offered it (v2.4877).
    // Finding 871 (v2.9293): a roster row whose account is archived lists here too, and it is already a person. An
    // invite would make them a second one, so the press is for a row with no account behind it alone.
    if (isDev && !isAlreadyUser(person.email) && inviteIsTheirDoor({ accountUserId: person.account_user_id })) {
      out.push({
        key: 'invite',
        label: 'Invite as user',
        title: 'Give them a login by email. You see the email before it goes, and you can change the address there.',
        onClick: () => inviteAsUser(person),
      })
    }
    out.push({ key: 'edit', label: 'Edit', onClick: () => openEdit(person) })
    if (owner) {
      out.push({ key: 'link', label: 'Link account', title: 'Attach this roster row to an app account so only one row shows', onClick: () => { setLinkTarget(person); setLinkUserId('') } })
      out.push({ key: 'combine', label: 'Combine…', title: 'Fold this duplicate identity into another person', onClick: () => setCombineSource(person) })
      out.push({ key: 'archive', label: archivingId === person.id ? '…' : 'Archive', danger: true, disabled: archivingId === person.id, onClick: () => archivePerson(person.id) })
    }
    void sectionKind
    return out
  }

  /** One person's pay setup and its saves, for the Pay lens's columns and for a phone's sheet. */
  function payCellsFor(item: UsersTabRosterListRow): PayConfigCellsProps | null {
    if (!payLens) return null
    const n = item.name.trim()
    return {
      n,
      payConfig: payLens.payConfig,
      payConfigDraft: payLens.payConfigDraft,
      payConfigOfficeWageDraft: payLens.payConfigOfficeWageDraft,
      payConfigSaving: payLens.payConfigSaving,
      salaryTemplateActive: Boolean(payLens.salaryTemplateByPersonName[n]),
      onUpsertPayConfig: payLens.onUpsertPayConfig,
      onHourlyWageChange: payLens.onHourlyWageChange,
      onOfficeHourlyWageChange: payLens.onOfficeHourlyWageChange,
    }
  }

  /** v2.3702: the Account or Pay lens cells for one row; undefined on the contact lens (today's row). */
  function lensCellsFor(item: UsersTabRosterListRow, sectionKind: PersonKind | 'dev') {
    if (lens === 'contact') return undefined
    const openDesk = personDesk?.canOpen
      ? (section: PersonDeskSectionId) => personDesk.open(item.source === 'user' ? { userId: item.id, displayName: item.name, section } : { personId: item.id, displayName: item.name, section })
      : undefined
    if (lens === 'sites') {
      const linkedId = item.source === 'user' && siteAccounts.people?.ok ? (siteAccounts.people.countLinkByUserId.get(item.id) ?? null) : null
      return <UsersTabSiteCells person={{ email: item.email ?? null, linkedId }} name={item.name} reads={siteAccounts.reads} />
    }
    if (lens === 'account') {
      return (
        <UsersTabAccountCells
          item={{ source: item.source, id: item.id, name: item.name, role: 'role' in item ? item.role : null, needs_supervision: 'needs_supervision' in item ? item.needs_supervision : null, read_only: 'read_only' in item ? (item.read_only ?? null) : null, last_sign_in_at: 'last_sign_in_at' in item ? (item.last_sign_in_at ?? null) : null, login_attached_at: item.source === 'user' ? item.login_attached_at : null }}
          isSelf={item.source === 'user' && item.id === authUserId}
          canSetTraining={Boolean(setTrainingMode)}
          onSetTraining={setTrainingMode}
          canSetSupervision={Boolean(setNeedsSupervision) && sectionKind !== 'dev'}
          onSetSupervision={setNeedsSupervision}
          openDesk={openDesk}
        />
      )
    }
    const cells = payCellsFor(item)
    if (!cells) return undefined
    return (
      <UsersTabPayCells
        cells={cells}
        userId={item.source === 'user' ? item.id : null}
        onOpenWorkday={(args) => setWorkdayFor(args)}
      />
    )
  }

  function renderUsersTabRosterListItem(sectionKind: PersonKind | 'dev', item: UsersTabRosterListRow, rail: RailRow) {
    const activeProjectRows = personProjects[item.name.trim()] ?? []
    const person = item.source === 'people' ? (item as Person) : null
    return (
      <UsersTabRow
        key={item.source === 'user' ? `user-${item.id}` : `people-${item.id}`}
        item={{ source: item.source, id: item.id, name: item.name, email: item.email, phone: ('phone' in item ? item.phone : null) ?? null, notes: ('notes' in item ? item.notes : null) ?? null, master_user_id: person?.master_user_id, role: 'role' in item ? item.role : null, needs_supervision: 'needs_supervision' in item ? item.needs_supervision : null, read_only: 'read_only' in item ? (item.read_only ?? null) : null, last_sign_in_at: 'last_sign_in_at' in item ? (item.last_sign_in_at ?? null) : null, login_attached_at: item.source === 'user' ? item.login_attached_at : null }}
        cells={lensCellsFor(item, sectionKind)}
        rail={rail}
        narrowViewport={narrowViewport}
        isDev={isDev}
        openDesk={
          personDesk?.canOpen
            ? (section) => personDesk.open(item.source === 'user' ? { userId: item.id, displayName: item.name, section } : { personId: item.id, displayName: item.name, section })
            : undefined
        }
        openHours={item.source === 'user' && (access.canAccessHours || access.canAccessPay) ? () => setHoursQueueFor({ userId: item.id, name: item.name }) : undefined}
        activeProjects={activeProjectRows}
        loggingInAsId={loggingInAsId}
        setLoggingInAsId={setLoggingInAsId}
        setError={setError}
        menu={menuFor(sectionKind, item)}
        createdBy={person && person.master_user_id !== authUserId ? (creatorNames[person.master_user_id] ?? 'Unknown') : null}
        below={
          canUseTags && usersTabTags.showUsersTabTags ? (
            <PeopleUserTagsPanel anchor={resolveUsersTabTagAnchor({ source: item.source, id: item.id, email: item.email }, sectionKind === 'dev' ? null : sectionKind)} people={people} tags={usersTabTags} showToast={showToast} />
          ) : null
        }
      />
    )
  }

  /** Phone directory (v2.3185): imitate from the swipe strip — one tap, no confirm, same login door as the desktop row's icon. */
  async function imitateOnPhone(item: UsersTabRosterListRow) {
    const host = window.location.hostname
    // v2.3606: land on this page as them (the route guard answers if they cannot open it).
    const redirect = host === APP_HOSTNAME || host === 'localhost' || host === '127.0.0.1' ? window.location.href : null
    if (!redirect || !item.email) return
    setLoggingInAsId(item.id)
    setError(null)
    try {
      await loginAsUser({ email: item.email }, redirect)
    } catch (e) {
      setError(formatErrorMessage(e, 'Failed to imitate'))
    } finally {
      setLoggingInAsId(null)
    }
  }

  const phoneRowId = (item: UsersTabRosterListRow) => (item.source === 'user' ? `user-${item.id}` : `people-${item.id}`)

  /** Imitate on a phone: a dev, on a row with a login behind it, on the app's own address or a local one. */
  function canImitateOnPhone(item: UsersTabRosterListRow): boolean {
    const host = typeof window !== 'undefined' ? window.location.hostname : ''
    return isDev && item.source === 'user' && item.login_attached_at !== null && !!item.email && (host === APP_HOSTNAME || host === 'localhost' || host === '127.0.0.1')
  }

  /** The desk at a section, for a row's needs; undefined when the viewer cannot open the desk. */
  function deskDoorFor(item: UsersTabRosterListRow) {
    if (!personDesk?.canOpen) return undefined
    return (section?: PersonDeskSectionId) => personDesk.open({ ...(item.source === 'user' ? { userId: item.id } : { personId: item.id }), displayName: item.name, ...(section ? { section } : {}) })
  }

  /** The approvals queue on one account, for the people who may open it: the desk row's hours cell and a phone's hours count. */
  function hoursDoorFor(item: UsersTabRosterListRow) {
    return item.source === 'user' && (access.canAccessHours || access.canAccessPay) ? () => setHoursQueueFor({ userId: item.id, name: item.name }) : undefined
  }

  /** The facts the Account lens reads off a row, for a phone's row and its sheet. */
  function accountPhoneItem(item: UsersTabRosterListRow): UsersTabAccountPhoneItem {
    return { source: item.source, id: item.id, name: item.name, role: 'role' in item ? item.role : null, needs_supervision: 'needs_supervision' in item ? item.needs_supervision : null, read_only: 'read_only' in item ? (item.read_only ?? null) : null, last_sign_in_at: 'last_sign_in_at' in item ? (item.last_sign_in_at ?? null) : null, login_attached_at: item.source === 'user' ? item.login_attached_at : null }
  }

  function renderUsersTabPhoneRow(sectionKind: PersonKind | 'dev', item: UsersTabRosterListRow, rail: RailRow) {
    const rowId = phoneRowId(item)
    if (lens === 'pay') {
      const cells = payCellsFor(item)
      return cells ? <UsersTabPayPhoneRow key={rowId} cells={cells} onOpen={() => setPayPhoneFor(item)} /> : null
    }
    if (lens === 'account') {
      return <UsersTabAccountPhoneRow key={rowId} item={accountPhoneItem(item)} onOpen={() => setAccountPhoneFor({ sectionKind, rowId })} />
    }
    if (lens === 'sites') {
      // Read only, as at a desk: the name, and each site's seat on a line of its own under it.
      const linkedId = item.source === 'user' && siteAccounts.people?.ok ? (siteAccounts.people.countLinkByUserId.get(item.id) ?? null) : null
      return (
        <li key={rowId} data-sites-lens-phone-row={item.name} style={{ borderTop: '1px solid var(--border)', padding: '0.5rem 0.75rem' }}>
          <span style={{ display: 'block', fontSize: '1rem', fontWeight: 600, overflowWrap: 'anywhere', marginBottom: 2 }}>{item.name}</span>
          <UsersTabSiteCells stacked person={{ email: item.email ?? null, linkedId }} name={item.name} reads={siteAccounts.reads} />
        </li>
      )
    }
    const person = item.source === 'people' ? (item as Person) : null
    return (
      <UsersTabPhoneRow
        key={rowId}
        item={{ source: item.source, id: item.id, name: item.name, email: item.email, phone: ('phone' in item ? item.phone : null) ?? null, notes: ('notes' in item ? item.notes : null) ?? null, master_user_id: person?.master_user_id, role: 'role' in item ? item.role : null, needs_supervision: 'needs_supervision' in item ? item.needs_supervision : null, login_attached_at: item.source === 'user' ? item.login_attached_at : null }}
        rail={rail}
        openDesk={deskDoorFor(item)}
        openHours={hoursDoorFor(item)}
        imitate={canImitateOnPhone(item) ? () => void imitateOnPhone(item) : undefined}
        imitating={loggingInAsId === item.id}
        onOpenMore={() => setRowSheetFor({ sectionKind, rowId })}
        swipeOpen={swipeOpenId === rowId}
        onSwipeChange={(open) => setSwipeOpenId((cur) => (open ? rowId : cur === rowId ? null : cur))}
        below={
          canUseTags && usersTabTags.showUsersTabTags ? (
            <PeopleUserTagsPanel anchor={resolveUsersTabTagAnchor({ source: item.source, id: item.id, email: item.email }, sectionKind === 'dev' ? null : sectionKind)} people={people} tags={usersTabTags} showToast={showToast} />
          ) : null
        }
      />
    )
  }

  /** A phone's account sheet (punch list #522): the Account lens's columns one a line, the two ticks changed in place. */
  function renderAccountPhoneSheet() {
    if (!accountPhoneFor || !narrowViewport || lens !== 'account') return null
    const { sectionKind, rowId } = accountPhoneFor
    const item = itemsOf(sectionKind).find((i) => phoneRowId(i) === rowId)
    if (!item) return null
    const door = deskDoorFor(item)
    return (
      <UsersTabAccountPhoneSheet
        item={accountPhoneItem(item)}
        isSelf={item.source === 'user' && item.id === authUserId}
        onSetTraining={setTrainingMode}
        onSetSupervision={sectionKind !== 'dev' ? setNeedsSupervision : undefined}
        openDesk={door ? (section) => door(section) : undefined}
        onClose={() => setAccountPhoneFor(null)}
      />
    )
  }

  /** A phone row's sheet (punch list #522): what the desk's row draws beside the name, and the row's menu with Imitate. */
  function renderPhoneRowSheet() {
    if (!rowSheetFor || !narrowViewport) return null
    const { sectionKind, rowId } = rowSheetFor
    const item = itemsOf(sectionKind).find((i) => phoneRowId(i) === rowId)
    if (!item) return null
    const person = item.source === 'people' ? (item as Person) : null
    const imitating = loggingInAsId === item.id
    const imitate: UsersTabRowMenuAction | null = canImitateOnPhone(item)
      ? { key: 'imitate', label: imitating ? 'Imitating…' : 'Imitate', title: 'Sign in as them on this page, in one press.', disabled: imitating, onClick: () => void imitateOnPhone(item) }
      : null
    return (
      <UsersTabPhoneRowSheet
        name={item.name}
        email={item.email}
        phone={('phone' in item ? item.phone : null) ?? null}
        rowNeeds={railFor(sectionKind, item).rowNeeds}
        openHours={hoursDoorFor(item)}
        openDesk={deskDoorFor(item)}
        activeProjects={personProjects[item.name.trim()] ?? []}
        actions={phoneSheetActions(menuFor(sectionKind, item), imitate)}
        createdBy={person && person.master_user_id !== authUserId ? (creatorNames[person.master_user_id] ?? 'Unknown') : null}
        onClose={() => setRowSheetFor(null)}
      />
    )
  }

  /**
   * A phone's fold of the groups that hold nobody (punch list #522, PR 3). Six empty cards used to fill the first
   * screen with the first person under them. Now the groups that hold people come first and the empty ones are one
   * line that opens to a line each, with the same + Add and + Hire a desk's empty group has.
   */
  function renderEmptyGroupsFold() {
    if (!phoneFoldsEmptyGroups) return null
    const groups = USERS_TAB_SECTIONS.flatMap((sec) => (sec.type === 'dev' ? (isDev ? (['dev'] as const) : []) : [sec.kind])).map((kind) => ({ kind, count: itemsOf(kind).length }))
    const { held, empty } = splitPhoneGroups(groups)
    if (empty.length === 0) return null
    const labelOf = (kind: PersonKind | 'dev') => (kind === 'dev' ? 'Devs' : KIND_LABELS[kind])
    // With nobody on the roster at all the fold is the whole list, so it stands open.
    const open = emptyGroupsOpen || held.length === 0
    return (
      <section data-users-empty-groups style={{ marginBottom: '0.6rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'clip' }}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setEmptyGroupsOpen((v) => !v)}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0.5rem 0.75rem', border: 'none', borderRadius: 0, background: 'none', color: 'var(--text-base)', fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer' }}
        >
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: '0.9375rem', fontWeight: 600 }}>{emptyGroupsLine(empty.length)}</span>
            {open ? null : <span style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{empty.map(labelOf).join(', ')}</span>}
          </span>
          <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: 1 }}>{open ? '⌄' : '›'}</span>
        </button>
        {open ? (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {empty.map((kind) => {
              const label = labelOf(kind)
              const adds = kind !== 'dev' && canCreatePeopleInRoster
              return (
                <li key={kind} data-users-empty-group={label} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0 0.75rem', borderTop: '1px solid var(--border)' }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: '0.9375rem' }}>{label}</span>
                  {adds ? (
                    <button type="button" aria-label={`+ Add, ${label}`} onClick={() => openAdd(kind)} style={PHONE_HEADER_PRESS}>
                      + Add
                    </button>
                  ) : null}
                  {adds && onOpenHire ? (
                    <button type="button" aria-label={`${HIRE_CONTROL}, ${label}`} onClick={() => onOpenHire(kind)} style={{ ...PHONE_HEADER_PRESS, marginRight: '-0.6rem' }}>
                      {HIRE_CONTROL}
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        ) : null}
      </section>
    )
  }

  /** One group (a kind, or the devs): filtered, ordered, folded. Returns null when nothing in it shows. */
  function renderGroup(sectionKind: PersonKind | 'dev') {
    const items = itemsOf(sectionKind)
    const label = sectionKind === 'dev' ? 'Devs' : KIND_LABELS[sectionKind]
    const rails = items.map((item) => ({ item, rail: railFor(sectionKind, item) }))
    const visible = rails.filter(({ item, rail }) => (usersTabSearchQ ? usersTabRowMatchesSearch(item, usersTabSearchQ) : true) && rowMatchesFilter(rail, filter))
    const hasAnyRows = items.length > 0
    if ((usersTabSearchQ || filter !== 'all') && visible.length === 0) return null
    // A phone's Pay lens lists who is paid, so a group with nobody in it takes no room there.
    if (narrowViewport && lens === 'pay' && !hasAnyRows) return null
    // A phone opens on people: a group with nobody in it is one line of the fold under the list (renderEmptyGroupsFold).
    if (phoneFoldsEmptyGroups && !hasAnyRows) return null
    const orderedRails = orderUsersTabRows(visible.map((v) => v.rail))
    const byKey = new Map(rails.map((v) => [v.rail.userId ?? v.rail.personId ?? v.item.id, v]))
    const forceOpen = Boolean(usersTabSearchQ) || filter === 'nologin' || lensForcesNoLoginOpen(lens) || (sectionKind !== 'dev' && noLoginOpenKinds.has(sectionKind))
    const { shown, folded } = foldNoLoginRows(orderedRails, { forceOpen })
    const rowOf = (r: RailRow) => byKey.get(r.userId ?? r.personId ?? r.name)
    // Empty words (punch list #184, sweep C): an empty group's press is the Hire window on its kind, or the group's own Add.
    const groupEmpty = rosterGroupEmptyWords(
      sectionKind,
      sectionKind === 'dev' || !canCreatePeopleInRoster
        ? null
        : onOpenHire
          ? { label: HIRE_CONTROL, onPress: () => onOpenHire(sectionKind) }
          : { label: narrowViewport ? '+ Add' : 'Add', onPress: () => openAdd(sectionKind) },
    )
    if (narrowViewport) {
      // Phone directory (v2.3185): one card per kind, the header sticks while its list scrolls, Add is a text link.
      return (
        <section key={`users-tab-${sectionKind}`} style={{ marginBottom: '0.6rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'clip' }}>
          <div style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--surface)', display: 'flex', alignItems: 'baseline', gap: '0.5rem', padding: '0.55rem 0.75rem 0.25rem' }}>
            <h2 style={{ margin: 0, fontSize: '0.78rem', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>{label}</h2>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{describeGroupCount(rails.map((v) => v.rail))}</span>
            {sectionKind !== 'dev' && canCreatePeopleInRoster ? (
              <button type="button" aria-label={`+ Add, ${label}`} onClick={() => openAdd(sectionKind)} style={{ ...PHONE_HEADER_PRESS, ...thumbInLine(17), marginLeft: 'auto', marginRight: '-0.6rem' }}>
                + Add
              </button>
            ) : null}
          </div>
          {!hasAnyRows ? (
            <EmptyState compact {...groupEmpty} />
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {shown.map((r) => {
                const v = rowOf(r)
                return v ? renderUsersTabPhoneRow(sectionKind, v.item, v.rail) : null
              })}
              {folded.length > 0 && sectionKind !== 'dev' ? (
                <li style={{ borderTop: '1px solid var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => setNoLoginOpenKinds((prev) => new Set(prev).add(sectionKind))}
                    style={{ width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT, textAlign: 'left', border: 'none', background: 'none', padding: '0.55rem 0.75rem', cursor: 'pointer', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.85rem', fontWeight: 600 }}
                  >
                    + {folded.length} more without a login
                  </button>
                </li>
              ) : null}
            </ul>
          )}
        </section>
      )
    }
    return (
      <section key={`users-tab-${sectionKind}`} style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.35rem', gap: '0.5rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.0625rem' }}>
            {label} <span style={{ fontWeight: 500, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{describeGroupCount(rails.map((v) => v.rail))}</span>
          </h2>
          {sectionKind !== 'dev' && canCreatePeopleInRoster ? (
            <button type="button" onClick={() => openAdd(sectionKind)} style={{ padding: '0.25rem 0.65rem', fontSize: '0.8125rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}>
              Add
            </button>
          ) : null}
        </div>
        {!hasAnyRows ? (
          <EmptyState compact {...groupEmpty} />
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {shown.map((r) => {
              const v = rowOf(r)
              return v ? renderUsersTabRosterListItem(sectionKind, v.item, v.rail) : null
            })}
            {folded.length > 0 && sectionKind !== 'dev' ? (
              <li style={{ padding: '0.45rem 0' }}>
                <button
                  type="button"
                  onClick={() => setNoLoginOpenKinds((prev) => new Set(prev).add(sectionKind))}
                  style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.8125rem', textDecoration: 'underline' }}
                >
                  + {folded.length} more without a login
                </button>
              </li>
            ) : null}
          </ul>
        )}
      </section>
    )
  }

  // Phone directory (v2.3185): the two counted chips read every group's rows once per render.
  const phoneFilterCounts = narrowViewport
    ? (() => {
        const rails: RailRow[] = []
        for (const sec of USERS_TAB_SECTIONS) {
          if (sec.type === 'dev') {
            if (isDev) for (const u of users.filter((x) => x.role === 'dev')) rails.push(railFor('dev', { source: 'user', id: u.id, name: u.name, email: u.email, phone: u.phone ?? null, notes: u.notes, role: u.role, needs_supervision: u.needs_supervision ?? null, read_only: u.read_only ?? null, last_sign_in_at: u.last_sign_in_at ?? null, login_attached_at: u.login_attached_at }))
          } else {
            for (const item of byKind(sec.kind)) rails.push(railFor(sec.kind, item))
          }
        }
        return { attention: countUsersTabFilter(rails, 'attention'), hours: countUsersTabFilter(rails, 'hours') }
      })()
    : null
  const phoneTools: Array<{ key: string; label: string; onClick: () => void }> = [
    // A desk has + Add to roster beside + Hire. A phone's toolbar has room for one, so the other waits here.
    ...(canCreatePeopleInRoster && onOpenHire ? [{ key: 'add', label: '+ Add to roster', onClick: () => openAdd('helper') }] : []),
    ...(awayRows.length > 0
      ? [
          {
            key: 'away',
            label: awaySectionTitle(awayRows.length),
            onClick: () => {
              setTimeout(() => document.getElementById('users-tab-away')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
            },
          },
        ]
      : []),
    ...(openTeamCards ? [{ key: 'cards', label: 'Cards and footers', onClick: openTeamCards }] : []),
    {
      key: 'archived',
      label: `Archived (${archivedCount})`,
      onClick: () => {
        setArchivedSectionOpen((prev) => !prev)
        setTimeout(() => document.getElementById('users-tab-archived')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
      },
    },
  ]

  return (
    <>
      {error && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{error}</p>}
      {/* Wraps on phones: the search box plus both nowrap buttons need ~440px of
          min-content, which floored the whole page at 375px (E2E phone-overflow
          smoke). Wrapping keeps the one-row desktop layout untouched. */}
      {narrowViewport ? (
        /* Phone directory (v2.3185): search + Add + a ⋯ menu for the rarely-used doors; not sticky, so the
           group headers can pin instead; the filter chips are one row that scrolls sideways. */
        <div style={{ marginBottom: '0.6rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="search"
              value={usersTabSearch}
              onChange={(e) => setUsersTabSearch(e.target.value)}
              placeholder="Search name, email, phone…"
              aria-label="Search people on Users tab"
              style={{ flex: '1 1 8rem', minWidth: 0, height: PHONE_PRESS_MIN_HEIGHT, padding: '0.45rem 0.7rem', fontSize: '0.9375rem', lineHeight: 1.35, border: '1px solid var(--border-strong)', borderRadius: 8, boxSizing: 'border-box' }}
            />
            {backToDesk ? (
              <button type="button" onClick={backToDesk.open} className="activeAccountsCard__btnSecondary" style={{ whiteSpace: 'nowrap', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0.45rem 0.8rem', fontSize: '0.9375rem', borderRadius: 8 }} title="Reopen the desk you closed last">
                {backToDesk.label}
              </button>
            ) : null}
            {canCreatePeopleInRoster && onOpenHire ? (
              <button type="button" onClick={() => onOpenHire()} title="Hire someone — login, roster row, pay, workday, packet" style={{ whiteSpace: 'nowrap', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0.45rem 0.8rem', fontSize: '0.9375rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontFamily: 'inherit' }}>
                + Hire
              </button>
            ) : canCreatePeopleInRoster ? (
              <button type="button" onClick={() => openAdd('helper')} title="Add to roster" style={{ whiteSpace: 'nowrap', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0.45rem 0.8rem', fontSize: '0.9375rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontFamily: 'inherit' }}>
                + Add
              </button>
            ) : null}
            <div ref={phoneToolsRef} style={{ position: 'relative', flexShrink: 0 }}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={phoneToolsOpen}
                aria-label="More tools"
                onClick={() => setPhoneToolsOpen((v) => !v)}
                style={{ minHeight: PHONE_PRESS_MIN_HEIGHT, minWidth: PHONE_PRESS_MIN_HEIGHT, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', borderRadius: 8, padding: '0.35rem 0.7rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: '1rem', lineHeight: 1.35 }}
              >
                ⋯
              </button>
              {phoneToolsOpen ? (
                <div role="menu" style={{ position: 'absolute', right: 0, top: 'calc(100% + 4px)', zIndex: 5, minWidth: '11rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)', padding: '0.25rem' }}>
                  {phoneTools.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPhoneToolsOpen(false)
                        t.onClick()
                      }}
                      style={{ display: 'block', width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT, textAlign: 'left', border: 'none', background: 'none', padding: '0.5rem 0.6rem', fontSize: '0.9rem', color: 'var(--text-700)', cursor: 'pointer', fontFamily: 'inherit', borderRadius: 6 }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          {lensChoices.length > 1 ? (
            <div role="group" aria-label="Roster lens" style={{ display: 'flex', marginTop: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 8, overflow: 'hidden' }}>
              {USERS_TAB_LENSES.filter((l) => lensChoices.includes(l.key)).map((l) => (
                <button
                  key={l.key}
                  type="button"
                  aria-pressed={lens === l.key}
                  onClick={() => setLens(l.key)}
                  style={{ flex: 1, minHeight: PHONE_PRESS_MIN_HEIGHT, border: 'none', borderRadius: 0, fontSize: '0.9375rem', fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', background: lens === l.key ? 'var(--text-strong)' : 'var(--surface)', color: lens === l.key ? 'var(--surface)' : 'var(--text-700)' }}
                >
                  {l.label}
                </button>
              ))}
            </div>
          ) : null}
          {strayWords ? (
            <p data-testid="roster-strays" style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              {strayWords}{' '}
              <button type="button" onClick={() => setFilter('nologin')} style={{ display: 'inline-flex', alignItems: 'center', ...thumbInLine(18), border: 'none', background: 'none', padding: '0 0.25rem', cursor: 'pointer', color: 'var(--text-link)', fontWeight: 600, fontFamily: 'inherit', fontSize: 'inherit' }}>
                Show them
              </button>
            </p>
          ) : null}
          {/* Punch list #522, PR 3: each chip is a 32 px pill in a press a fingertip tall, and the strip's arrow says the row goes on.
              No `data-tabkey` on a chip: a person scrolls to a chip to press it, so it is in view already, and the People page's
              own test reads that attribute as the mark of its tab rows. */}
          <div style={{ marginTop: '0.15rem' }}>
            <ScrollableTabStrip role="group" ariaLabel="Filter people" align="start" gap="0.35rem" edgeMarks>
              {USERS_TAB_PHONE_FILTERS.map((f) => {
                const n = f.key === 'attention' ? phoneFilterCounts?.attention : f.key === 'hours' ? phoneFilterCounts?.hours : null
                const on = filter === f.key
                return (
                  <button
                    key={f.key}
                    type="button"
                    data-users-filter={f.key}
                    aria-pressed={on}
                    onClick={() => setFilter(f.key)}
                    style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: 0, border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: PHONE_PILL_MIN_HEIGHT, boxSizing: 'border-box', fontSize: '0.8125rem', fontWeight: 600, borderRadius: 999, padding: '0 0.8rem', whiteSpace: 'nowrap', border: on ? '1px solid #2563eb' : '1px solid var(--border)', background: on ? '#2563eb' : 'var(--surface)', color: on ? '#fff' : 'var(--text-700)' }}>
                      {f.label}
                      {f.counted && n != null && n > 0 ? (
                        <span style={{ fontSize: '0.7rem', borderRadius: 999, padding: '0 0.4rem', background: on ? 'rgba(255, 255, 255, 0.25)' : 'var(--bg-muted)', color: on ? '#fff' : 'var(--text-700)' }}>{n}</span>
                      ) : null}
                    </span>
                  </button>
                )
              })}
            </ScrollableTabStrip>
          </div>
        </div>
      ) : (
      <div style={{ position: 'sticky', top: 0, zIndex: 3, background: 'var(--bg-page)', padding: '0.25rem 0 0.5rem', marginBottom: '0.75rem' }}>
        <div style={{ width: '100%', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <input
            type="search"
            value={usersTabSearch}
            onChange={(e) => setUsersTabSearch(e.target.value)}
            placeholder="Search by name, email, phone…"
            aria-label="Search people on Users tab"
            style={{ flex: '1 1 12rem', minWidth: 0, padding: '0.3rem 0.65rem', fontSize: '0.875rem', lineHeight: 1.35, border: '1px solid var(--border-strong)', borderRadius: 6, boxSizing: 'border-box' }}
          />
          {lensChoices.length > 1 ? (
            <div role="group" aria-label="Roster lens" style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 6, overflow: 'hidden' }}>
              {USERS_TAB_LENSES.filter((l) => lensChoices.includes(l.key)).map((l) => (
                <button
                  key={l.key}
                  type="button"
                  aria-pressed={lens === l.key}
                  title={l.title}
                  onClick={() => setLens(l.key)}
                  style={{ fontSize: '0.8125rem', fontWeight: 600, padding: '0.3rem 0.7rem', border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: lens === l.key ? 'var(--text-strong)' : 'var(--surface)', color: lens === l.key ? 'var(--surface)' : 'var(--text-700)' }}
                >
                  {l.label}
                </button>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setArchivedSectionOpen((prev) => !prev)
              setTimeout(() => document.getElementById('users-tab-archived')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
            }}
            className="activeAccountsCard__btnSecondary"
            style={{ whiteSpace: 'nowrap', padding: '0.3rem 0.75rem' }}
            aria-expanded={archivedSectionOpen}
          >
            Archived ({archivedCount})
          </button>
          {openTeamCards ? (
            <button type="button" onClick={openTeamCards} className="activeAccountsCard__btnSecondary" style={{ whiteSpace: 'nowrap', padding: '0.3rem 0.75rem' }} title="A business card and an email footer for everyone at once">
              Cards and footers
            </button>
          ) : null}
          {backToDesk ? (
            <button type="button" onClick={backToDesk.open} className="activeAccountsCard__btnSecondary" style={{ whiteSpace: 'nowrap', padding: '0.3rem 0.75rem' }} title="Reopen the desk you closed last">
              {backToDesk.label}
            </button>
          ) : null}
          {canCreatePeopleInRoster && onOpenHire ? (
            <button type="button" onClick={() => onOpenHire()} style={{ whiteSpace: 'nowrap', padding: '0.3rem 0.75rem', fontSize: '0.875rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }} title="One form: the person, their login, pay, workday and paperwork (v2.3701)">
              + Hire
            </button>
          ) : null}
          {canCreatePeopleInRoster ? (
            <button type="button" onClick={() => openAdd('helper')} className="activeAccountsCard__btnSecondary" style={{ whiteSpace: 'nowrap', padding: '0.3rem 0.75rem' }} title="A roster row only — no login, no pay">
              + Add to roster
            </button>
          ) : null}
        </div>
        {strayWords ? (
          <p data-testid="roster-strays" style={{ margin: '0.45rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            {strayWords}{' '}
            <button type="button" onClick={() => setFilter('nologin')} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: 'inherit' }}>
              Show them
            </button>
          </p>
        ) : null}
        <div role="group" aria-label="Filter people" style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
          {USERS_TAB_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                borderRadius: 999,
                padding: '0.1rem 0.6rem',
                cursor: 'pointer',
                fontFamily: 'inherit',
                border: filter === f.key ? '1px solid #2563eb' : '1px solid var(--border)',
                background: filter === f.key ? '#2563eb' : 'var(--surface)',
                color: filter === f.key ? '#fff' : 'var(--text-700)',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      )}
      {usersTabSearchShowsNoSections ? (
        <div role="status" style={{ marginBottom: '1rem' }}>
          <EmptyState compact {...nobodyMatchesWords(usersTabSearch, () => setUsersTabSearch(''))} />
        </div>
      ) : null}
      {lens === 'sites' ? <UsersSitesLensSummary sites={siteAccounts} /> : null}
      {!narrowViewport ? (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.15rem' }}>
          {lens === 'contact' ? <UsersRailHeader /> : <UsersLensHeader lens={lens} />}
        </div>
      ) : null}
      {payPhoneFor && narrowViewport && lens === 'pay'
        ? (() => {
            const cells = payCellsFor(payPhoneFor)
            const userId = payPhoneFor.source === 'user' ? payPhoneFor.id : null
            return cells ? <UsersTabPayPhoneSheet key={cells.n} cells={cells} onOpenWorkday={userId ? () => setWorkdayFor({ userId, payName: cells.n }) : undefined} onClose={() => setPayPhoneFor(null)} /> : null
          })()
        : null}
      {renderAccountPhoneSheet()}
      {renderPhoneRowSheet()}
      {workdayFor ? <WorkdayScheduleModal userId={workdayFor.userId} payName={workdayFor.payName} canEditPastDayOverrides={Boolean(canEditWorkdayOverrides)} onClose={() => setWorkdayFor(null)} /> : null}
      {hoursQueueFor ? (
        <PeopleHoursApprovalsQueueModal
          pinUserId={hoursQueueFor.userId}
          pinDisplayName={hoursQueueFor.name}
          surface="users-row-queue"
          reloadKey={hoursQueueReload}
          authUserId={authUserId ?? undefined}
          onClose={() => setHoursQueueFor(null)}
          onChanged={() => {
            setHoursQueueReload((k) => k + 1)
            refreshRailFacts()
          }}
          onEditSession={(s) => setEditSession(s)}
        />
      ) : null}
      {editSession ? (
        <ClockSessionEditSplitModal
          session={{
            id: editSession.id,
            user_id: editSession.user_id,
            clocked_in_at: editSession.clocked_in_at,
            clocked_out_at: editSession.clocked_out_at,
            work_date: editSession.work_date,
            notes: editSession.notes,
            job_ledger_id: editSession.job_ledger_id,
            bid_id: editSession.bid_id,
            approved_at: editSession.approved_at,
          }}
          zIndex={810}
          onClose={() => setEditSession(null)}
          onSaved={() => {
            setHoursQueueReload((k) => k + 1)
            refreshRailFacts()
          }}
          showToast={(msg, kind) => showToast(msg, kind ?? 'success')}
        />
      ) : null}
      {USERS_TAB_SECTIONS.map((sec) => (sec.type === 'dev' ? (isDev ? renderGroup('dev') : null) : renderGroup(sec.kind)))}
      {renderEmptyGroupsFold()}
      {!usersTabSearchQ && filter !== 'all' && USERS_TAB_SECTIONS.every((sec) => (sec.type === 'dev' ? !isDev || renderGroup('dev') == null : renderGroup(sec.kind) == null)) ? (
        <EmptyState compact {...nobodyUnderFilterWords(() => setFilter('all'))} />
      ) : null}

      {/* Away (v2.6723, punch list #256 PR 10): a teammate who left with an Away note on — archived, and able to sign in
          to the note alone. Listed here and not under Archived, so Archived means sealed and banned. Since v2.6863 the
          group is drawn as roster rows (UsersTabAwayGroup). */}
      {awayRows.length > 0 && canRestoreLogins ? (
        <div style={{ marginTop: narrowViewport ? '0.6rem' : '2rem' }}>
          <UsersTabAwayGroup
            rows={awayRows}
            narrowViewport={narrowViewport}
            bringBackThroughDesk={Boolean(personDesk)}
            onSee={(r) => setAwayPreviewFor(r)}
            onEditNote={(r) => setAwayNoteFor(r)}
            onDoor={(r, kind) => {
              if (kind === 'bring_back') {
                personDesk?.open({ userId: r.userId, ...(r.personId ? { personId: r.personId } : {}), displayName: r.displayName, flow: 'bring_back' })
                return
              }
              void restoreAwayLogin(r)
            }}
            openDesk={personDesk?.canOpen ? (r) => personDesk.open({ userId: r.userId, ...(r.personId ? { personId: r.personId } : {}), displayName: r.displayName }) : undefined}
            restoringUserId={restoringLoginId}
            swipeOpenId={swipeOpenId}
            onSwipeChange={(rowId, open) => setSwipeOpenId((cur) => (open ? rowId : cur === rowId ? null : cur))}
          />
        </div>
      ) : null}

      {/* Archived people */}
      <div id="users-tab-archived" style={{ marginTop: '2rem', maxWidth: 640 }}>
        <button
          type="button"
          onClick={() => setArchivedSectionOpen((prev) => !prev)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            margin: 0,
            padding: '1rem',
            width: '100%',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontSize: '1rem',
            fontWeight: 600,
            textAlign: 'left',
          }}
        >
          <span style={{ fontSize: '0.75rem' }}>{archivedSectionOpen ? '▼' : '▶'}</span>
          Archived ({archivedCount})
        </button>
        {archivedSectionOpen && canRestoreLogins ? (
          <div style={{ padding: '0 1rem 1rem 1rem' }}>
            <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.875rem' }}>Logins ({archivedLoginRows.length})</h3>
            {archivedLoginRows.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No archived logins.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }} aria-label="Archived logins">
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left' }}>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Name</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Role</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Archived</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {archivedLoginRows.map((u) => (
                      <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.5rem 0.75rem' }}>
                          {u.name ?? '—'}
                          {u.email ? <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{u.email}</div> : null}
                        </td>
                        <td style={{ padding: '0.5rem 0.75rem', fontSize: '0.875rem' }}>{humanRoleLabel(u.role)}</td>
                        <td style={{ padding: '0.5rem 0.75rem', fontSize: '0.875rem' }}>{new Date(u.archived_at).toLocaleDateString()}</td>
                        <td style={{ padding: '0.5rem 0.75rem' }}>
                          {u.end_date && personDesk ? (
                            <button type="button" onClick={() => personDesk.open({ userId: u.id, displayName: u.name, flow: 'bring_back' })} style={{ padding: '0.25rem 0.5rem', whiteSpace: 'nowrap', border: '1px solid #2563eb', background: '#2563eb', color: '#fff', borderRadius: 4, cursor: 'pointer' }} title="Their employment ended. One window brings back the login and the roster row together, with a new stint.">
                              Bring back…
                            </button>
                          ) : (
                            <button type="button" onClick={() => void restoreLogin(u)} disabled={restoringLoginId === u.id} style={{ padding: '0.25rem 0.5rem', whiteSpace: 'nowrap' }} title="They can sign in again with the same email and history.">
                              {restoringLoginId === u.id ? 'Restoring…' : 'Restore'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
        {archivedSectionOpen && (
          <div style={{ padding: '0 1rem 1rem 1rem' }}>
            {canRestoreLogins ? <h3 style={{ margin: '0 0 0.4rem', fontSize: '0.875rem' }}>Roster rows ({archivedPeopleRows.length})</h3> : null}
            {archivedPeopleRows.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>No archived people.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left' }}>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Name</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Email</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Archived</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {archivedPeopleRows.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.5rem 0.75rem' }}>{p.name}</td>
                        <td style={{ padding: '0.5rem 0.75rem' }}>{p.email ?? '—'}</td>
                        <td style={{ padding: '0.5rem 0.75rem', fontSize: '0.875rem' }}>
                          {p.archived_at ? new Date(p.archived_at).toLocaleDateString() : '—'}
                        </td>
                        <td style={{ padding: '0.5rem 0.75rem' }}>
                          {p.end_date && canRestoreLogins && personDesk ? (
                            <button type="button" onClick={() => personDesk.open({ personId: p.id, userId: p.account_user_id, displayName: p.name, flow: 'bring_back' })} style={{ padding: '0.25rem 0.5rem', whiteSpace: 'nowrap', border: '1px solid #2563eb', background: '#2563eb', color: '#fff', borderRadius: 4, cursor: 'pointer' }} title="Their employment ended. One window brings back the roster row and the login together, with a new stint.">
                              Bring back…
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => restorePerson(p.id)}
                              disabled={restoringId === p.id}
                              style={{ padding: '0.25rem 0.5rem', whiteSpace: 'nowrap' }}
                            >
                              {restoringId === p.id ? 'Restoring…' : 'Restore'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
      {awayPreviewFor ? <AwayPreviewModal userId={awayPreviewFor.userId} displayName={awayPreviewFor.displayName} loginName={awayPreviewFor.loginName} leftYmd={awayPreviewFor.leftYmd} hasLogin={awayPreviewFor.hasLogin} onClose={() => setAwayPreviewFor(null)} /> : null}
      {awayNoteFor ? (
        <PersonDeskAwayNoteModal
          userId={awayNoteFor.userId}
          displayName={awayNoteFor.displayName}
          archived
          hasLogin={awayNoteFor.hasLogin}
          leftYmd={awayNoteFor.leftYmd}
          readOnly={Boolean(authReadOnly)}
          onClose={() => setAwayNoteFor(null)}
          onChanged={() => void loadArchivedLogins()}
        />
      ) : null}
      {canUseTags && (
        <>
          <div
            style={{
              marginTop: '1.5rem',
              width: '100%',
              alignSelf: 'stretch',
              display: 'flex',
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: '0.75rem 1rem',
            }}
          >
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.875rem',
                color: 'var(--text-700)',
                fontWeight: 500,
                // A tick is pressed by its label, so on a phone the label stands a fingertip tall.
                ...(narrowViewport ? { minHeight: PHONE_PRESS_MIN_HEIGHT, paddingRight: '0.75rem' } : {}),
              }}
            >
              <span>Tags</span>
              <input
                type="checkbox"
                checked={usersTabTags.showUsersTabTags}
                onChange={(e) => usersTabTags.setShowUsersTabTags(e.target.checked)}
              />
            </label>
            {usersTabTags.showUsersTabTags && (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.875rem',
                  color: 'var(--text-700)',
                  fontWeight: 500,
                }}
              >
                <span>{'·'}</span>
                <span>{'Tag org, signals & new tag'}</span>
                <input
                  type="checkbox"
                  checked={usersTabTags.showUsersTabTagOrgSignals}
                  onChange={(e) => usersTabTags.setShowUsersTabTagOrgSignals(e.target.checked)}
                />
              </label>
            )}
          </div>
          {usersTabTags.showUsersTabTags && usersTabTags.showUsersTabTagOrgSignals && (
            <div
              style={{
                marginTop: '1.25rem',
                width: '100%',
                maxWidth: '56rem',
              }}
            >
              <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-strong)', marginBottom: '0.5rem' }}>
                Label catalog
              </h3>
              {usersTabTags.usersTabLabelUsageLoading ? (
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Loading label usage…</p>
              ) : usersTabTags.usersTabLabels.length === 0 ? (
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>No labels loaded yet.</p>
              ) : (
                <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Tag</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Leader</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>People</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Users</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Total</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...usersTabTags.usersTabLabels]
                        .sort((a, b) => a.name.localeCompare(b.name))
                        .map((row) => {
                          const usage = usersTabTags.usersTabLabelUsageById[row.id] ?? { people: 0, users: 0 }
                          const total = usage.people + usage.users
                          const masterDisp = usersTabTags.tagOrgMasterLabel(row.master_user_id)
                          return (
                            <tr key={row.id} style={{ borderBottom: '1px solid var(--border)' }}>
                              <td style={{ padding: '0.45rem 0.75rem' }}>{row.name}</td>
                              <td style={{ padding: '0.45rem 0.75rem', color: 'var(--text-600)' }}>{masterDisp}</td>
                              <td style={{ padding: '0.45rem 0.75rem' }}>{usage.people}</td>
                              <td style={{ padding: '0.45rem 0.75rem' }}>{usage.users}</td>
                              <td style={{ padding: '0.45rem 0.75rem' }}>{total}</td>
                              <td style={{ padding: '0.45rem 0.75rem' }}>
                                <button
                                  type="button"
                                  disabled={total !== 0 || usersTabTags.usersTabLabelCatalogDeletingId === row.id}
                                  title={
                                    total !== 0
                                      ? 'Remove all assignments before deleting this tag'
                                      : 'Delete unused tag from catalog'
                                  }
                                  onClick={() => {
                                    if (total !== 0) return
                                    void usersTabTags.deleteLabelFromCatalog(row.id)
                                  }}
                                  style={{
                                    padding: '0.2rem 0.5rem',
                                    fontSize: '0.75rem',
                                    opacity: total !== 0 ? 0.45 : 1,
                                  }}
                                >
                                  {usersTabTags.usersTabLabelCatalogDeletingId === row.id ? 'Deleting…' : 'Delete'}
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {linkTarget && (() => {
        const linkTargetKind = linkTarget.kind as PersonKind
        const wantedRole = KIND_TO_USER_ROLE[linkTargetKind] ?? null
        const alreadyLinkedUserIds = new Set(
          people.filter((p) => p.id !== linkTarget.id && p.account_user_id).map((p) => p.account_user_id as string),
        )
        const candidates = users
          .filter((u) => (wantedRole ? u.role === wantedRole : true) && !alreadyLinkedUserIds.has(u.id))
          .sort((a, b) => a.name.localeCompare(b.name))
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Link ${linkTarget.name} to an app account`}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 760, paddingTop: 'var(--app-top-chrome, 0px)' }}
          >
            <div style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, minWidth: 320, maxWidth: 440 }}>
              <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.125rem' }}>Link {linkTarget.name} to an account</h2>
              <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                Their pay history, crew records, and payments stay on this person and follow the account —
                afterwards only the account row shows in the roster.
              </p>
              {candidates.length === 0 ? (
                <div style={{ marginBottom: '1rem' }}>
                  <EmptyState
                    compact
                    {...linkAccountEmptyWords(
                      wantedRole ? humanRoleLabel(wantedRole) : null,
                      canCreatePeopleInRoster && onOpenHire
                        ? () => {
                            setLinkTarget(null)
                            onOpenHire(linkTargetKind)
                          }
                        : null,
                    )}
                  />
                </div>
              ) : (
                <select
                  value={linkUserId}
                  onChange={(e) => setLinkUserId(e.target.value)}
                  aria-label="Account to link"
                  style={{ width: '100%', padding: '0.45rem 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 6, marginBottom: '1rem', boxSizing: 'border-box' }}
                >
                  <option value="">Choose an account…</option>
                  {candidates.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}{u.email ? ` — ${u.email}` : ''}
                    </option>
                  ))}
                </select>
              )}
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setLinkTarget(null)}
                  disabled={linkSaving}
                  style={{ padding: '0.45rem 0.9rem', border: '1px solid var(--border-strong)', background: 'var(--surface)', borderRadius: 6, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!linkUserId || linkSaving}
                  onClick={async () => {
                    if (!linkUserId) return
                    setLinkSaving(true)
                    const ok = await linkPersonToAccount(linkTarget.id, linkUserId)
                    setLinkSaving(false)
                    if (ok) {
                      showToast(`${linkTarget.name} linked — one row now shows in the roster`, 'success')
                      setLinkTarget(null)
                    }
                  }}
                  style={{ padding: '0.45rem 0.9rem', background: !linkUserId || linkSaving ? DEAD_PRESS_FILL : '#2563eb', color: !linkUserId || linkSaving ? DEAD_PRESS_TEXT : 'white', border: 'none', borderRadius: 6, cursor: !linkUserId || linkSaving ? 'not-allowed' : 'pointer', fontWeight: 600 }}
                >
                  {linkSaving ? 'Linking…' : 'Link'}
                </button>
              </div>
            </div>
          </div>
        )
      })()}
      {combineSource && (
        <CombinePeopleModal
          source={{ id: combineSource.id, name: combineSource.name, account_user_id: combineSource.account_user_id ?? null }}
          candidates={people
            .filter((p) => p.id !== combineSource.id)
            .map((p) => ({ id: p.id, name: p.name, account_user_id: p.account_user_id ?? null }))}
          onClose={() => setCombineSource(null)}
          onCombined={() => archivePerson(combineSource.id)}
        />
      )}
    </>
  )
}
