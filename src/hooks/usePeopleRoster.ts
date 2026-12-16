import { useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { supabase } from '../lib/supabase'
import { addWorker } from '../lib/people/addWorker'
import { formatErrorMessage } from '../utils/errorHandling'
import { cascadePersonNameInPayTables } from '../lib/cascadePersonName'
import { fetchActiveUsers } from '../lib/people/fetchActiveUsers'
import type { PersonKind } from '../lib/people/personKinds'
import { individualContractorPatch, isIndividualContractor } from '../lib/people/individualContractor'

/** Account roles that belong on the People roster (dev is appended only for dev viewers). */
const PEOPLE_ROSTER_ROLES = ['assistant', 'master_technician', 'subcontractor', 'helpers', 'estimator', 'primary', 'superintendent', 'controller'] as const

export type Person = {
  id: string
  master_user_id: string
  kind: string
  name: string
  email: string | null
  phone: string | null
  notes: string | null
  /** App account (users.id) this roster row is linked to; folds the external row into the account row. */
  account_user_id: string | null
  /** v2.3618: `people.end_date` — set means a sub is on the bench since that day (`lib/people/subBench.ts`). */
  end_date?: string | null
  /** `people.individual_contractor` (punch list #457, call A): a sub who is one person working for themselves. */
  individual_contractor?: boolean | null
}
export type UserRow = {
  id: string
  email: string | null
  name: string
  role: string
  notes: string | null
  phone: string | null
  /** v2.3611 Supervision: helpers and subs only — true until the office says they can run a job. */
  needs_supervision?: boolean | null
  /** v2.3702 (the Users tab's Account lens): training mode and the last sign-in. */
  read_only?: boolean | null
  last_sign_in_at?: string | null
  /** Punch list #260 (v2.6514): when a sign-in was attached; null is a worker with no login (`users.login_attached_at`). Required since v2.6527 (#264), so a reader that leaves it out of its select fails to compile. */
  login_attached_at: string | null
}
/** The kinds of person live in `src/lib/people/personKinds.ts`, so a kernel can name one without reading this hook (punch list #434). */
export type { PersonKind }

/**
 * Page-owned dependencies the roster loaders/handlers reach into. These live on
 * the parent component (general page error/loading/role state and the active
 * projects loader) and are read lazily via a ref so this hook can be invoked at
 * the top of the component before those values are declared, while still
 * observing their latest values when a loader/handler actually runs.
 */
export type UsePeopleRosterDeps = {
  setLoading: Dispatch<SetStateAction<boolean>>
  setError: Dispatch<SetStateAction<string | null>>
  setAuthUserRole: Dispatch<SetStateAction<string | null>>
  isDev: boolean
  authUserRole: string | null
}

/**
 * Owns the People page roster layer: the `users`/`people`/`archivedPeople`
 * lists, creator-name lookups, the person create/edit form state, and the
 * loaders/handlers that mutate them. The parent component destructures the
 * returned object; loaders that touch page-level state read those through the
 * `depsRef` so the boundary stays explicit.
 */
export function usePeopleRoster(
  authUserId: string | undefined,
  depsRef: MutableRefObject<UsePeopleRosterDeps>,
) {
  const [users, setUsers] = useState<UserRow[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [archivedPeople, setArchivedPeople] = useState<Array<Person & { archived_at: string }>>([])
  const [creatorNames, setCreatorNames] = useState<Record<string, string>>({})
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Person | null>(null)
  const [kind, setKind] = useState<PersonKind>('assistant')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  /** **Individual contractor**, the tick on a sub's file in the Edit window (punch list #457, call A). */
  const [individualContractor, setIndividualContractor] = useState(false)
  const [saving, setSaving] = useState(false)

  async function loadPeople() {
    const deps = depsRef.current
    if (!authUserId) {
      deps.setLoading(false)
      return
    }
    deps.setError(null)
    // Tier-2 #19: the roster is the shared "active people" query — archived and
    // digital-twin accounts never reach the People tabs or their pickers; dev
    // rows (the `test` fixture) only when the viewer is dev.
    const [peopleRes, usersRes, meRes] = await Promise.all([
      supabase.from('people').select('id, master_user_id, kind, name, email, phone, notes, account_user_id, end_date, individual_contractor').is('archived_at', null).order('kind').order('name'),
      fetchActiveUsers<UserRow>('id, email, name, role, notes, phone, needs_supervision, read_only, last_sign_in_at, login_attached_at', { roles: PEOPLE_ROSTER_ROLES, orderByName: false }),
      supabase.from('users').select('role').eq('id', authUserId).single(),
    ])
    if (peopleRes.error) deps.setError(peopleRes.error.message)
    // Cast through unknown until the generated types hold `individual_contractor` (20261204140600): they are the dev seat's to fold.
    else setPeople((peopleRes.data as unknown as Person[]) ?? [])
    let usersList = usersRes.data
    const myRole = (meRes.data as { role?: string } | null)?.role ?? null
    deps.setAuthUserRole(myRole)
    if (myRole === 'dev') {
      const { data: devUsers } = await fetchActiveUsers<UserRow>('id, email, name, role, notes, phone, needs_supervision, read_only, last_sign_in_at, login_attached_at', { roles: [], includeDev: true, orderByName: false })
      if (devUsers.length > 0) {
        const existingIds = new Set(usersList.map((u) => u.id))
        const newDevs = devUsers.filter((u) => !existingIds.has(u.id))
        usersList = [...usersList, ...newDevs]
      }
    }
    if (usersRes.error) deps.setError(usersRes.error.message)
    setUsers(usersList)

    // Load creator names for shared people (created by others)
    const peopleData = (peopleRes.data as unknown as Person[]) ?? []
    const creatorIds = [...new Set(peopleData.filter((p) => p.master_user_id !== authUserId).map((p) => p.master_user_id))]
    if (creatorIds.length > 0) {
      const { data: creators } = await supabase.from('users').select('id, name, email').is('archived_at', null).in('id', creatorIds)
      const map: Record<string, string> = {}
      for (const c of (creators as Array<{ id: string; name: string | null; email: string | null }>) ?? []) {
        map[c.id] = c.name ?? c.email ?? 'Unknown'
      }
      setCreatorNames(map)
    } else {
      setCreatorNames({})
    }

    await loadArchivedPeople(myRole === 'dev')
    deps.setLoading(false)
  }

  /** Link (or unlink with null) an external roster person to an app account. RLS: dev or the row's creator. */
  async function linkPersonToAccount(personId: string, userId: string | null): Promise<boolean> {
    const { error } = await supabase.from('people').update({ account_user_id: userId }).eq('id', personId)
    if (error) {
      depsRef.current.setError(error.message)
      return false
    }
    await loadPeople()
    return true
  }

  function openAdd(k: PersonKind) {
    setEditing(null)
    setKind(k)
    setName('')
    setEmail('')
    setPhone('')
    setNotes('')
    setIndividualContractor(false)
    setFormOpen(true)
    depsRef.current.setError(null)
  }

  function openEdit(p: Person) {
    setEditing(p)
    setKind(p.kind as PersonKind)
    setName(p.name)
    setEmail(p.email ?? '')
    setPhone(p.phone ?? '')
    setNotes(p.notes ?? '')
    setIndividualContractor(isIndividualContractor(p))
    setFormOpen(true)
    depsRef.current.setError(null)
  }

  function closeForm() {
    setFormOpen(false)
  }

  async function checkDuplicateName(nameToCheck: string, excludeId?: string): Promise<boolean> {
    const trimmedName = nameToCheck.trim().toLowerCase()
    if (!trimmedName) return false

    // Check in people table (excluding current person if editing, exclude archived)
    const peopleQuery = supabase
      .from('people')
      .select('id, name')
      .is('archived_at', null)
    if (excludeId) {
      peopleQuery.neq('id', excludeId)
    }
    const { data: peopleData } = await peopleQuery

    // Check in users table
    const { data: usersData } = await supabase
      .from('users')
      .select('id, name')
      .is('archived_at', null)
      .eq('is_sample', false) // v2.3606: sample accounts hide like twins
      .eq('is_walk_tester', false) // v2.5738: the walk kit's tester hides like a sample

    // Case-insensitive comparison
    const hasDuplicateInPeople = peopleData?.some(p => p.name?.toLowerCase() === trimmedName) ?? false
    const hasDuplicateInUsers = usersData?.some(u => u.name?.toLowerCase() === trimmedName) ?? false

    return hasDuplicateInPeople || hasDuplicateInUsers
  }

  /** Returns the saved roster row (v2.2762) so the Add dialog can open their desk or send an invite; null on validation failure or error. */
  async function handleSave(e: React.FormEvent): Promise<Person | null> {
    const deps = depsRef.current
    e.preventDefault()
    if (!authUserId) return null
    setSaving(true)
    deps.setError(null)

    const trimmedName = name.trim()
    if (!trimmedName) {
      deps.setError('Name is required')
      setSaving(false)
      return null
    }

    // Check for duplicate names (case-insensitive)
    const isDuplicate = await checkDuplicateName(trimmedName, editing?.id)
    if (isDuplicate) {
      deps.setError(`A person or user with the name "${trimmedName}" already exists. Names must be unique.`)
      setSaving(false)
      return null
    }

    const canCreatePeopleInRoster =
      deps.authUserRole !== null && ['dev', 'master_technician', 'assistant', 'controller'].includes(deps.authUserRole)
    if (!editing && !canCreatePeopleInRoster) {
      deps.setError('You do not have permission to add people to the roster.')
      setSaving(false)
      return null
    }

    const payload = {
      kind,
      name: trimmedName,
      email: email.trim() || null,
      phone: phone.trim() || null,
      notes: notes.trim() || null,
    }
    let saved: Person | null = null
    if (editing) {
      // The tick is named only when it changed, so a save that leaves it alone writes what it always wrote.
      const tick = individualContractorPatch(kind, individualContractor, editing.individual_contractor)
      const { error: err } = await supabase.from('people').update({ ...payload, ...tick }).eq('id', editing.id)
      if (err) deps.setError(err.message)
      else {
        const oldName = editing.name?.trim()
        if (oldName && oldName !== trimmedName) {
          await cascadePersonNameInPayTables(oldName, trimmedName)
        }
        setPeople((prev) => prev.map((p) => (p.id === editing.id ? { ...p, ...payload, ...tick } : p)))
        saved = { ...editing, ...payload, ...tick }
        closeForm()
      }
    } else {
      // Punch list #260 (v2.6514): the person is a users row with no login and the People record linked to it, in one
      // transaction (`add_worker`), so they can hold a clock session and a Charged as from day one.
      try {
        const added = await addWorker(supabase, { name: trimmedName, kind, email: payload.email, phone: payload.phone, notes: payload.notes })
        const data: Person = { id: added.personId, master_user_id: authUserId, ...payload, account_user_id: added.userId }
        setPeople((prev) => [...prev, data].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)))
        closeForm()
        setSaving(false)
        return data
      } catch (e) {
        deps.setError(formatErrorMessage(e, 'The person was not added.'))
      }
      setSaving(false)
      return null
    }
    setSaving(false)
    return saved
  }

  async function loadArchivedPeople(showAll?: boolean) {
    if (!authUserId) return
    const { data } = await supabase
      .from('people')
      .select('id, master_user_id, kind, name, email, phone, notes, account_user_id, archived_at, end_date, individual_contractor')
      .not('archived_at', 'is', null)
      .order('archived_at', { ascending: false })
    const list = (data ?? []) as unknown as Array<Person & { archived_at: string }>
    const visible = (showAll ?? depsRef.current.isDev) ? list : list.filter((p) => p.master_user_id === authUserId)
    setArchivedPeople(visible)
  }

  useEffect(() => {
    loadPeople()
  }, [authUserId])

  return {
    users,
    setUsers,
    people,
    setPeople,
    archivedPeople,
    setArchivedPeople,
    creatorNames,
    setCreatorNames,
    formOpen,
    setFormOpen,
    editing,
    setEditing,
    kind,
    setKind,
    name,
    setName,
    email,
    setEmail,
    phone,
    setPhone,
    notes,
    setNotes,
    individualContractor,
    setIndividualContractor,
    saving,
    setSaving,
    loadPeople,
    loadArchivedPeople,
    linkPersonToAccount,
    handleSave,
    openAdd,
    openEdit,
    closeForm,
  }
}
