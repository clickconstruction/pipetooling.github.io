// @vitest-environment jsdom
/**
 * Render smoke for the Users tab: it mounts, lists the accounts it is handed, and reads its
 * own row signals (v2.3912) — the active projects a name is assigned to arrive from the
 * tab's load, not from a prop.
 */
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { PeopleUsersTab } from './PeopleUsersTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import type { UsersTabTagsApi } from '../../hooks/useUsersTabTags'
import type { Person, UserRow } from '../../hooks/usePeopleRoster'

/** v2.6550: the desk's change key, bumped by End employment and Bring back, reloads the roster under it. */
const desk = vi.hoisted(() => ({ changeKey: 0, canOpen: false, open: vi.fn() }))
vi.mock('../../contexts/PersonDeskContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/PersonDeskContext')>()
  return { ...actual, useOptionalPersonDesk: () => ({ open: desk.open, close: () => {}, payload: null, changeKey: desk.changeKey, markChanged: () => {}, canOpen: desk.canOpen }) }
})

/** Pay access, for the Pay lens on a phone: the hook's own answer unless a test sets one. */
const access = vi.hoisted(() => ({ canAccessPay: undefined as boolean | undefined }))
vi.mock('../../hooks/usePeopleAccess', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../hooks/usePeopleAccess')>()
  return {
    ...actual,
    usePeopleAccess: (...args: Parameters<typeof actual.usePeopleAccess>) => {
      const own = actual.usePeopleAccess(...args)
      return access.canAccessPay === undefined ? own : { ...own, canAccessPay: access.canAccessPay }
    },
  }
})

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const TABLE_ROWS: Record<string, unknown[]> = {
  users: [{ role: 'dev' }],
  project_workflow_steps: [
    { workflow_id: 'w1', assigned_to_name: 'Alex Rivera' },
    { workflow_id: 'w1', assigned_to_name: 'Alex Rivera' },
  ],
  project_workflows: [{ id: 'w1', project_id: 'p1' }],
  projects: [{ id: 'p1', name: 'Oak Ridge Rough-in' }],
  push_subscriptions: [{ user_id: 'u1' }],
  person_contract_documents: [],
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'in', 'order', 'range', 'limit', 'or', 'lt', 'lte', 'gt', 'gte', 'is', 'not', 'filter', 'match']) {
      builder[m] = () => builder
    }
    builder.single = () => Promise.resolve({ data: rows[0] ?? null, error: null })
    builder.maybeSingle = () => Promise.resolve({ data: rows[0] ?? null, error: null })
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve({ data: rows, error: null, count: rows.length }).then(onFulfilled, onRejected)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(TABLE_ROWS[table] ?? []),
      rpc: () => Promise.resolve({ data: [], error: null }),
      auth: { getSession: () => Promise.resolve({ data: { session: null }, error: null }) },
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    },
  }
})

const DAY = 86_400_000
const USERS: UserRow[] = [
  { id: 'u1', email: 'alex@example.com', name: 'Alex Rivera', role: 'master_technician', notes: null, phone: null, last_sign_in_at: new Date(Date.now() - 12 * DAY).toISOString(), read_only: false, login_attached_at: '2026-10-01T12:00:00Z' },
  { id: 'u2', email: 'sam@example.com', name: 'Sam Lee', role: 'assistant', notes: null, phone: null, last_sign_in_at: new Date().toISOString(), read_only: false, login_attached_at: '2026-10-01T12:00:00Z' },
  { id: 'u3', email: 'kai@example.com', name: 'Kai Moss', role: 'helpers', notes: null, phone: null, last_sign_in_at: null, read_only: true, login_attached_at: '2026-10-01T12:00:00Z', needs_supervision: true },
]

const TAGS = { showUsersTabTags: false, showUsersTabTagOrgSignals: false } as unknown as UsersTabTagsApi

/** A roster row with an email and no login: the one row the ⋯ menu offers Invite as user on. */
const ROSTER_ONLY: Person = { id: 'p1', master_user_id: 'u2', kind: 'helper', name: 'Rio Vance', email: 'rio@example.com', phone: null, notes: null, account_user_id: null }

function renderTab(extra: { setTrainingMode?: (userId: string, on: boolean) => void; setNeedsSupervision?: (userId: string, needsSupervision: boolean) => void; setEditingUserNote?: ComponentProps<typeof PeopleUsersTab>['setEditingUserNote']; isDev?: boolean; people?: Person[]; users?: UserRow[]; narrowViewport?: boolean; payLens?: ComponentProps<typeof PeopleUsersTab>['payLens']; onOpenHire?: (kind?: string) => void; openAdd?: (kind: string) => void; reloadRoster?: () => void; deleteFreshPerson?: (row: { userId: string; name: string }) => void } = {}) {
  const ui = () => (
    <PeopleUsersTab
      isDev={false}
      canUseTags={false}
      narrowViewport={false}
      users={USERS}
      people={[]}
      error={null}
      setError={() => {}}
      canAccessContracts
      canSeePushStatus
      canEditUserNotes
      canCreatePeopleInRoster
      authUserId="u2"
      creatorNames={{}}
      archivedPeople={[]}
      usersTabTags={TAGS}
      showToast={() => {}}
      setEditingUserNote={() => {}}
      openAdd={() => {}}
      openEdit={() => {}}
      linkPersonToAccount={() => Promise.resolve(true)}
      archivePerson={() => {}}
      archivingId={null}
      restorePerson={() => {}}
      restoringId={null}
      isAlreadyUser={() => false}
      inviteAsUser={() => {}}
      {...extra}
    />
  )
  return { ...renderWithProviders(ui()), ui }
}

describe('PeopleUsersTab', () => {
  it('lists the accounts and the active projects its own load finds', async () => {
    renderTab()

    // Produced by the tab's load: two steps on one workflow name the project once, under Alex only.
    const links = await screen.findAllByText('Oak Ridge Rough-in')
    expect(links).toHaveLength(1)
    expect(links[0]?.closest('a')?.getAttribute('href')).toBe('/workflows/p1')

    expect(screen.getAllByText('Alex Rivera').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Sam Lee').length).toBeGreaterThan(0)
  })

  it('the Account lens reads each account\'s own sign-in and training mode', async () => {
    renderTab({ setTrainingMode: () => {} })
    fireEvent.click(await screen.findByRole('button', { name: 'Account' }))

    // Before v2.4336 the roster rows dropped both fields and every account read "never signed in".
    const alexRow = (await screen.findAllByText('Alex Rivera'))[0]!.closest('li')!
    expect(within(alexRow).getByText('12d ago')).toBeTruthy()
    const samRow = screen.getAllByText('Sam Lee')[0]!.closest('li')!
    expect(within(samRow).getByText('today')).toBeTruthy()
    const kaiRow = screen.getAllByText('Kai Moss')[0]!.closest('li')!
    expect(within(kaiRow).getByText('never')).toBeTruthy()
    expect((within(kaiRow).getByLabelText('Training mode (read-only): Kai Moss') as HTMLInputElement).checked).toBe(true)
    expect((within(alexRow).getByLabelText('Training mode (read-only): Alex Rivera') as HTMLInputElement).checked).toBe(false)

    // The Supervision column says it, so the row's own chip steps aside.
    expect(within(kaiRow).queryByText('needs supervision')).toBeNull()
    expect(within(kaiRow).getByText('needs')).toBeTruthy()
  })

  // v2.4877: `invite-user` refuses anyone but a dev, so the ⋯ menu offers Invite as user to a dev alone.
  it.each([
    ['a dev', true],
    ['a leader', false],
    ['an assistant', false],
    ['a controller', false],
  ])('a roster row with no login: %s %s offered Invite as user', async (_who, isDev) => {
    renderTab({ isDev, people: [ROSTER_ONLY] })
    fireEvent.click((await screen.findAllByRole('button', { name: 'Actions for Rio Vance' }))[0]!)
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('Edit')).toBeTruthy()
    expect(within(menu).queryByText('Invite as user') !== null).toBe(isDev)
    // v2.6612: a dev's menu also opens the person's HR file.
    expect(within(menu).queryByText('Open their HR file') !== null).toBe(isDev)
  })

  // Finding 871 (v2.9293): Archive on a desk's Access section archives the account alone, so the roster row stays in
  // this list. It is already a person, and an invite would make them a second one.
  it('a roster row whose account is archived is not offered Invite as user, even to a dev', async () => {
    const linked: Person = { ...ROSTER_ONLY, id: 'p2', name: 'ZZ Test Papers Helper', email: null, account_user_id: 'u-archived' }
    renderTab({ isDev: true, people: [linked] })
    fireEvent.click((await screen.findAllByRole('button', { name: 'Actions for ZZ Test Papers Helper' }))[0]!)
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('Edit')).toBeTruthy()
    expect(within(menu).queryByText('Invite as user')).toBeNull()
  })

  // v2.6789: a users row with no login offers Delete… to the people who may archive, and never on your own row.
  const RIO_ROW: UserRow = { id: 'u-rio', email: null, name: 'Rio Vance', role: 'helpers', notes: null, phone: null, last_sign_in_at: null, read_only: false, login_attached_at: null }
  it('a users row with no login offers Delete… when the page hands the press, and a login row never does', async () => {
    const deleteFreshPerson = vi.fn()
    renderTab({ isDev: true, users: [...USERS, RIO_ROW], deleteFreshPerson })
    fireEvent.click((await screen.findAllByRole('button', { name: 'Actions for Rio Vance' }))[0]!)
    let menu = await screen.findByRole('menu')
    fireEvent.click(within(menu).getByText('Delete…'))
    expect(deleteFreshPerson).toHaveBeenCalledWith({ userId: 'u-rio', name: 'Rio Vance' })
    fireEvent.click((await screen.findAllByRole('button', { name: 'Actions for Alex Rivera' }))[0]!)
    menu = await screen.findByRole('menu')
    expect(within(menu).queryByText('Delete…')).toBeNull()
  })
  it('without the press from the page, no row offers Delete…', async () => {
    renderTab({ isDev: true, users: [...USERS, RIO_ROW] })
    fireEvent.click((await screen.findAllByRole('button', { name: 'Actions for Rio Vance' }))[0]!)
    const menu = await screen.findByRole('menu')
    expect(within(menu).queryByText('Delete…')).toBeNull()
  })

  // Empty states (punch list #184, sweep C): each one names its press, and the press works.
  const groupOf = (label: string) => screen.getByText(label, { selector: 'h2' }).closest('section') as HTMLElement
  const emptyIn = (el: ParentNode) => el.querySelector('[data-empty-state]')?.textContent ?? null

  it('an empty roster group offers + Hire on its own kind, or its Add without Hire', async () => {
    const onOpenHire = vi.fn()
    const { unmount } = renderTab({ onOpenHire })
    await screen.findAllByText('Alex Rivera')
    const estimators = groupOf('Estimators')
    expect(emptyIn(estimators)).toBe('No estimators yet. + Hire adds the first.')
    fireEvent.click(within(estimators).getByRole('button', { name: '+ Hire' }))
    expect(onOpenHire).toHaveBeenCalledWith('estimator')
    unmount()
    const openAdd = vi.fn()
    renderTab({ openAdd })
    await screen.findAllByText('Alex Rivera')
    const supers = groupOf('Superintendents')
    expect(emptyIn(supers)).toBe('No superintendents yet. Add adds the first.')
    const adds = within(supers).getAllByRole('button', { name: 'Add' })
    fireEvent.click(adds[adds.length - 1]!)
    expect(openAdd).toHaveBeenCalledWith('superintendent')
  })

  it('a search with no match quotes it, and Clear the search brings the roster back', async () => {
    renderTab()
    await screen.findAllByText('Alex Rivera')
    const search = screen.getByRole('searchbox', { name: 'Search people on Users tab' }) as HTMLInputElement
    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(screen.getByRole('status').textContent).toBe('Nobody matches ‘zzz’. Clear the search')
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(search.value).toBe('')
    expect(screen.getAllByText('Alex Rivera').length).toBeGreaterThan(0)
  })

  it('a filter chip that hides everyone offers Everyone', async () => {
    renderTab()
    await screen.findAllByText('Alex Rivera')
    fireEvent.click(screen.getByRole('button', { name: 'No login' }))
    expect(emptyIn(document)).toBe('Nobody matches this filter. Everyone shows the whole roster.')
    fireEvent.click(document.querySelector('[data-empty-state] button') as HTMLButtonElement)
    expect(screen.getByRole('button', { name: 'Everyone' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByText('Alex Rivera').length).toBeGreaterThan(0)
  })

  it("the desk's change key reloads the roster and the archived logins without a page reload (v2.6550)", async () => {
    const reloadRoster = vi.fn()
    desk.changeKey = 0
    const { rerender, ui } = renderTab({ reloadRoster })
    await screen.findAllByText('Alex Rivera')
    expect(reloadRoster).not.toHaveBeenCalled()
    desk.changeKey = 1
    rerender(ui())
    await waitFor(() => expect(reloadRoster).toHaveBeenCalledTimes(1))
    desk.changeKey = 2
    rerender(ui())
    await waitFor(() => expect(reloadRoster).toHaveBeenCalledTimes(2))
  })

  // v2.6723: an archived login with an Away note on is away, not gone — it lists above Archived with the day back and
  // leaves the Archived lists, so Archived means sealed and banned.
  it('an archived login with an Away note on lists under Away with the day back, and leaves Archived', async () => {
    const users = TABLE_ROWS.users!
    // The viewer row the other reads share gets an id here, since the Archived list keys its rows by one.
    TABLE_ROWS.users = [{ ...(users[0] as object), id: 'u-viewer', archived_at: '2026-01-01T00:00:00Z' }, { id: 'u9', name: 'Nadia Test', email: 'nadia@example.com', role: 'helpers', archived_at: '2026-11-08T17:01:23Z', login_attached_at: '2026-02-16T23:25:04Z' }]
    TABLE_ROWS.people = [{ account_user_id: 'u9', end_date: '2026-11-03' }]
    TABLE_ROWS.away_notes = [{ user_id: 'u9', countdown_ymd: '2029-11-08', alert_on_day: true, words: 'Rest up, Nadia.\nSee you soon.' }]
    try {
      renderTab({ isDev: true })
      // v2.6863: the group is roster rows under a heading in the roster's style, the note on the second line.
      const away = await screen.findByRole('region', { name: 'Away' })
      expect(within(away).getByRole('heading', { level: 2 }).textContent).toBe('Away 1')
      expect(within(away).getByText('Nadia Test')).toBeTruthy()
      expect(within(away).getByTestId('away-when').textContent).toMatch(/^Left Nov 3(, 2026)? · back Nov 8, 2029, in /)
      expect(within(away).getByTestId('away-when').getAttribute('title')).toMatch(/^Left Nov 3, 2026 · Back on Thursday, Nov 8, 2029 · /)
      expect(within(away).getByRole('img', { name: 'You get a Needs you item on the day the countdown ends.' })).toBeTruthy()
      expect(within(away).getByText('“Rest up, Nadia.”')).toBeTruthy()
      // The rare presses wait in the ⋯ menu while the day back is ahead.
      expect(within(away).queryByRole('button', { name: 'Bring back…' })).toBeNull()
      fireEvent.click(within(away).getByRole('button', { name: 'Actions for Nadia Test' }))
      expect(within(away).getByRole('menuitem', { name: 'Edit the note…' })).toBeTruthy()
      expect(within(away).getByRole('menuitem', { name: 'Bring back…' })).toBeTruthy()
      // v2.6846: See what they see opens their sign-in screen as a preview, named for whose it is, and closes again.
      fireEvent.click(within(away).getByRole('button', { name: 'See what they see' }))
      const preview = await screen.findByRole('dialog', { name: "Preview of Nadia Test's sign-in screen" })
      expect(within(preview).getByText(/Nadia Test meets this screen at sign-in/)).toBeTruthy()
      await within(preview).findByText('See you soon, Nadia.')
      fireEvent.click(within(preview).getByRole('button', { name: 'Close the preview' }))
      await waitFor(() => expect(screen.queryByRole('dialog', { name: "Preview of Nadia Test's sign-in screen" })).toBeNull())
      fireEvent.click(screen.getAllByRole('button', { name: /^Archived \(/ })[0]!)
      const archived = await screen.findByRole('table', { name: 'Archived logins' })
      expect(within(archived).queryByText('Nadia Test')).toBeNull()
    } finally {
      TABLE_ROWS.users = users
      delete TABLE_ROWS.people
      delete TABLE_ROWS.away_notes
    }
  })
})

describe('the Pay lens on a phone (punch list #516)', () => {
  afterEach(() => {
    access.canAccessPay = undefined
  })

  const wages = () => ({
    payConfig: {
      'Alex Rivera': { person_name: 'Alex Rivera', hourly_wage: 41.5, office_hourly_wage: null, is_salary: false, record_hours_but_salary: false, vehicle_arrangement: 'none' as const },
      'Sam Lee': { person_name: 'Sam Lee', hourly_wage: 30, office_hourly_wage: null, is_salary: true, record_hours_but_salary: false, vehicle_arrangement: 'none' as const },
    },
    payConfigDraft: {},
    payConfigOfficeWageDraft: {},
    payConfigSaving: false,
    salaryTemplateByPersonName: {},
    onUpsertPayConfig: vi.fn(),
    onHourlyWageChange: vi.fn(),
    onOfficeHourlyWageChange: vi.fn(),
  })
  const row = (name: string) => document.querySelector<HTMLElement>(`[data-pay-lens-phone-row="${name}"]`)!

  it('lists each wage, says who has none, and changes a wage only on Keep', async () => {
    access.canAccessPay = true
    const payLens = wages()
    renderTab({ narrowViewport: true, payLens })
    fireEvent.click(await screen.findByRole('button', { name: 'Pay' }))
    expect(row('Alex Rivera').textContent).toContain('$41.50')
    expect(within(row('Kai Moss')).getByText('Wage not set')).toBeTruthy()
    // Punch list #522: the chips a desk has over the Pay lens are over it on a phone too.
    expect(within(screen.getByRole('group', { name: 'Filter people' })).getByRole('button', { name: 'Everyone' }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(row('Alex Rivera'))
    const sheet = within(await screen.findByRole('dialog', { name: 'Pay setup for Alex Rivera' }))
    fireEvent.click(sheet.getByRole('button', { name: /hourly wage/ }))
    fireEvent.change(sheet.getByRole('spinbutton'), { target: { value: '43' } })
    expect(payLens.onHourlyWageChange).not.toHaveBeenCalled()
    fireEvent.click(sheet.getByRole('button', { name: 'Keep' }))
    expect(payLens.onHourlyWageChange).toHaveBeenCalledWith('Alex Rivera', '43')
  })

  it('a salaried person has Record hours and Workday, and no office wage to change', async () => {
    access.canAccessPay = true
    renderTab({ narrowViewport: true, payLens: wages() })
    fireEvent.click(await screen.findByRole('button', { name: 'Pay' }))
    fireEvent.click(row('Sam Lee'))
    const sheet = within(await screen.findByRole('dialog', { name: 'Pay setup for Sam Lee' }))
    expect(sheet.getByText('Record hours')).toBeTruthy()
    expect(sheet.getByRole('button', { name: 'Workday…' })).toBeTruthy()
    expect(sheet.queryByRole('button', { name: /office wage/ })).toBeNull()
  })

  it('a filter stays with the lens it was picked in, so none picked on Contact hides a person on Pay', async () => {
    access.canAccessPay = true
    renderTab({ narrowViewport: true, payLens: wages(), people: [ROSTER_ONLY] })
    const chip = (name: string) => within(screen.getByRole('group', { name: 'Filter people' })).getByRole('button', { name })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions for Alex Rivera' })).toBeTruthy())
    await settle()
    fireEvent.click(chip('No login'))
    expect(screen.queryByRole('button', { name: 'Actions for Alex Rivera' })).toBeNull()

    // Pay opens on Everyone: the chip picked on Contact is not carried over, and everyone paid is listed.
    fireEvent.click(screen.getByRole('button', { name: 'Pay' }))
    expect(chip('Everyone').getAttribute('aria-pressed')).toBe('true')
    expect(chip('No login').getAttribute('aria-pressed')).toBe('false')
    expect(row('Alex Rivera')).toBeTruthy()

    // A chip picked on Pay filters Pay, and it reads as picked.
    fireEvent.click(chip('No login'))
    expect(chip('No login').getAttribute('aria-pressed')).toBe('true')
    expect(row('Alex Rivera')).toBeNull()
    expect(row('Rio Vance')).toBeTruthy()

    // And it does not follow back to Contact.
    fireEvent.click(screen.getByRole('button', { name: 'Contact' }))
    expect(chip('Everyone').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Actions for Alex Rivera' })).toBeTruthy()
  })

  it('offers no Pay to someone without pay access, and still offers Account', async () => {
    access.canAccessPay = false
    renderTab({ narrowViewport: true, payLens: wages() })
    await screen.findAllByText('Alex Rivera')
    const lenses = within(screen.getByRole('group', { name: 'Roster lens' }))
    expect(lenses.getByRole('button', { name: 'Contact' })).toBeTruthy()
    expect(lenses.getByRole('button', { name: 'Account' })).toBeTruthy()
    expect(lenses.queryByRole('button', { name: 'Pay' })).toBeNull()
    expect(lenses.queryByRole('button', { name: 'Sites' })).toBeNull()
  })
})

describe('the Account and Sites lenses on a phone (punch list #522)', () => {
  afterEach(() => {
    desk.canOpen = false
    desk.open.mockReset()
  })

  const row = (name: string) => document.querySelector<HTMLElement>(`[data-account-lens-phone-row="${name}"]`)!
  const openAccount = async (extra: Parameters<typeof renderTab>[0]) => {
    renderTab({ narrowViewport: true, ...extra })
    fireEvent.click(await screen.findByRole('button', { name: 'Account' }))
  }

  it('reads each role, sign-in, training mode and supervision down a row', async () => {
    await openAccount({ setTrainingMode: () => {} })
    expect(row('Alex Rivera').textContent).toContain('signed in 12d ago')
    expect(row('Sam Lee').textContent).toContain('Assistant · signed in today')
    expect(row('Kai Moss').textContent).toContain('Helper · never signed in')
    expect(within(row('Kai Moss')).getByText('training mode')).toBeTruthy()
    expect(within(row('Kai Moss')).getByText('needs supervision')).toBeTruthy()
    expect(within(row('Alex Rivera')).queryByText('training mode')).toBeNull()
    // The desk's ticks are not drawn in a phone's row: they are changed in the sheet.
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('changes training mode and supervision in the sheet, and only on Keep', async () => {
    const setTrainingMode = vi.fn()
    const setNeedsSupervision = vi.fn()
    await openAccount({ setTrainingMode, setNeedsSupervision })
    fireEvent.click(row('Kai Moss'))
    const sheet = within(await screen.findByRole('dialog', { name: 'Account for Kai Moss' }))
    expect(sheet.getByText('Helper')).toBeTruthy()
    expect(sheet.getByText('never signed in')).toBeTruthy()

    fireEvent.click(sheet.getByRole('button', { name: /training mode for Kai Moss/ }))
    fireEvent.change(sheet.getByRole('combobox'), { target: { value: 'off' } })
    expect(setTrainingMode).not.toHaveBeenCalled()
    fireEvent.click(sheet.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(setTrainingMode).toHaveBeenCalledWith('u3', false))

    fireEvent.click(sheet.getByRole('button', { name: /supervision for Kai Moss/ }))
    fireEvent.change(sheet.getByRole('combobox'), { target: { value: 'can' } })
    fireEvent.click(sheet.getByRole('button', { name: 'Cancel' }))
    expect(setNeedsSupervision).not.toHaveBeenCalled()
    fireEvent.click(sheet.getByRole('button', { name: /supervision for Kai Moss/ }))
    fireEvent.change(sheet.getByRole('combobox'), { target: { value: 'can' } })
    fireEvent.click(sheet.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(setNeedsSupervision).toHaveBeenCalledWith('u3', false))
  })

  it('reads your own account, and an account you may not flag, without a press to change it', async () => {
    await openAccount({ setTrainingMode: () => {} })
    // Sam Lee is the viewer in this file.
    fireEvent.click(row('Sam Lee'))
    const own = within(await screen.findByRole('dialog', { name: 'Account for Sam Lee' }))
    expect(own.getByText('You cannot flag your own account.')).toBeTruthy()
    expect(own.queryByRole('button', { name: /training mode/ })).toBeNull()
    // An assistant has no supervision switch, as at a desk.
    expect(own.queryByText('Supervision')).toBeNull()
  })

  it('says who sets training mode when the viewer may not', async () => {
    await openAccount({})
    fireEvent.click(row('Kai Moss'))
    const sheet = within(await screen.findByRole('dialog', { name: 'Account for Kai Moss' }))
    expect(sheet.getByText('A dev, a controller or a pay-approved leader sets this.')).toBeTruthy()
    expect(sheet.queryByRole('button', { name: /training mode/ })).toBeNull()
    expect(sheet.queryByRole('button', { name: /supervision for/ })).toBeNull()
    expect(sheet.getByText('Needs supervision')).toBeTruthy()
    // No desk for this viewer, so no door to one.
    expect(sheet.queryByRole('button', { name: 'Open desk' })).toBeNull()
  })

  it('Open desk goes to the Access section, and a roster row with no account reads no login', async () => {
    desk.canOpen = true
    await openAccount({ people: [ROSTER_ONLY] })
    expect(row('Rio Vance').textContent).toContain('no login')
    fireEvent.click(row('Rio Vance'))
    const sheet = within(await screen.findByRole('dialog', { name: 'Account for Rio Vance' }))
    expect(sheet.queryByText('Training mode')).toBeNull()
    fireEvent.click(sheet.getByRole('button', { name: 'Open desk' }))
    expect(desk.open).toHaveBeenCalledWith({ personId: 'p1', displayName: 'Rio Vance', section: 'access' })
    expect(screen.queryByRole('dialog', { name: 'Account for Rio Vance' })).toBeNull()
  })

  it('a dev has Sites on a phone: each person with the two sites named under them', async () => {
    renderTab({ narrowViewport: true, isDev: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Sites' }))
    const alex = document.querySelector<HTMLElement>('[data-sites-lens-phone-row="Alex Rivera"]')!
    expect(alex.textContent).toContain('CountTooling')
    expect(alex.textContent).toContain('TakeoffTooling')
    expect(within(alex).getByLabelText(/^Alex Rivera on CountTooling: /)).toBeTruthy()
    expect(screen.getByTestId('users-sites-lens-summary')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Filter people' })).toBeTruthy()
    await settle()
  })
})

describe('a phone row reaches what the desk row has (punch list #522)', () => {
  const ALEX: UserRow = { ...USERS[0]!, phone: '512-555-0142' }

  it("the row's ⋯ opens a sheet with call, email, the active projects and the row's menu, Imitate with it for a dev", async () => {
    const setEditingUserNote = vi.fn()
    renderTab({ narrowViewport: true, isDev: true, users: [ALEX, USERS[1]!, USERS[2]!], setEditingUserNote })
    // The row's own load: the project a step names Alex on.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions for Alex Rivera' })).toBeTruthy())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Alex Rivera' }))
    const sheet = within(await screen.findByRole('dialog', { name: 'More for Alex Rivera' }))
    expect(sheet.getByRole('link', { name: /Call/ }).getAttribute('href')).toBe('tel:+15125550142')
    expect(sheet.getByRole('link', { name: /Email/ }).getAttribute('href')).toBe('mailto:alex@example.com')
    expect((await sheet.findByRole('link', { name: /Oak Ridge Rough-in/ })).getAttribute('href')).toBe('/workflows/p1')
    // jsdom's address is localhost, where a dev may imitate: the press a phone had behind the swipe alone.
    const labels = sheet.getAllByRole('menuitem').map((m) => m.firstElementChild?.firstElementChild?.textContent)
    expect(labels).toContain('Imitate')
    expect(labels).toContain('Edit name, title & phone')
    fireEvent.click(sheet.getByRole('menuitem', { name: /^Edit name, title & phone/ }))
    expect(setEditingUserNote).toHaveBeenCalledWith({ id: 'u1', name: 'Alex Rivera', notes: '', phone: '512-555-0142' })
    expect(screen.queryByRole('dialog', { name: 'More for Alex Rivera' })).toBeNull()
  })

  it('offers no Imitate to someone who is not a dev', async () => {
    renderTab({ narrowViewport: true })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions for Alex Rivera' })).toBeTruthy())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Alex Rivera' }))
    const sheet = within(await screen.findByRole('dialog', { name: 'More for Alex Rivera' }))
    expect(sheet.queryByRole('menuitem', { name: /Imitate/ })).toBeNull()
    expect(sheet.getByRole('menuitem', { name: /^Edit name, title & phone/ })).toBeTruthy()
  })

  it('counts the roster records with no users row, and Show them picks No login', async () => {
    renderTab({ narrowViewport: true, people: [ROSTER_ONLY] })
    const strays = await screen.findByTestId('roster-strays')
    expect(strays.textContent).toContain('1 roster record has no users row yet.')
    await settle()
    fireEvent.click(within(strays).getByRole('button', { name: 'Show them' }))
    expect(within(screen.getByRole('group', { name: 'Filter people' })).getByRole('button', { name: 'No login' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Actions for Rio Vance' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Actions for Alex Rivera' })).toBeNull()
  })

  it('keeps + Add to roster under the toolbar ⋯ when + Hire has the toolbar', async () => {
    const openAdd = vi.fn()
    renderTab({ narrowViewport: true, onOpenHire: () => {}, openAdd })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions for Alex Rivera' })).toBeTruthy())
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'More tools' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '+ Add to roster' }))
    expect(openAdd).toHaveBeenCalledWith('helper')
  })
})

describe('the Users list on a phone opens on people (punch list #522, PR 3)', () => {
  const fold = () => screen.queryByRole('button', { name: /roles? ha(s|ve) nobody yet/ })

  it('draws the groups that hold people first and folds the empty ones into one line', async () => {
    const openAdd = vi.fn()
    const onOpenHire = vi.fn()
    renderTab({ narrowViewport: true, openAdd, onOpenHire })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions for Alex Rivera' })).toBeTruthy())
    await settle()
    // No card for a group with nobody in it, so the first screen is people.
    expect(screen.queryByText(/No estimators yet/)).toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Leaders', 'Assistants', 'Helper'])
    const line = fold()!
    expect(line.getAttribute('aria-expanded')).toBe('false')
    expect(line.textContent).toContain('Estimators')
    expect(line.style.minHeight).toBe('44px')
    // It stands after the last group that holds someone.
    const helpers = screen.getByRole('heading', { level: 2, name: 'Helper' })
    expect(helpers.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // Open, each empty role is a line with the presses a desk's empty group has.
    fireEvent.click(line)
    expect(line.getAttribute('aria-expanded')).toBe('true')
    const estimators = document.querySelector<HTMLElement>('[data-users-empty-group="Estimators"]')!
    const add = within(estimators).getByRole('button', { name: '+ Add, Estimators' })
    const hire = within(estimators).getByRole('button', { name: '+ Hire, Estimators' })
    expect(add.style.minHeight).toBe('44px')
    expect(hire.style.minHeight).toBe('44px')
    fireEvent.click(add)
    expect(openAdd).toHaveBeenCalledWith('estimator')
    fireEvent.click(hire)
    expect(onOpenHire).toHaveBeenCalledWith('estimator')
  })

  it('a filter or a search leaves the fold out, as it leaves out an empty group', async () => {
    renderTab({ narrowViewport: true })
    await waitFor(() => expect(fold()).toBeTruthy())
    await settle()
    fireEvent.click(within(screen.getByRole('group', { name: 'Filter people' })).getByRole('button', { name: 'Field' }))
    expect(fold()).toBeNull()
    fireEvent.click(within(screen.getByRole('group', { name: 'Filter people' })).getByRole('button', { name: 'Everyone' }))
    expect(fold()).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people on Users tab' }), { target: { value: 'alex' } })
    expect(fold()).toBeNull()
  })

  it('with nobody on the roster the fold is the list, so it stands open', async () => {
    renderTab({ narrowViewport: true, users: [] })
    await waitFor(() => expect(fold()).toBeTruthy())
    expect(fold()!.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelector('[data-users-empty-group="Leaders"]')).toBeTruthy()
  })

  it('every press of the shell is a fingertip tall: the search, the toolbar, the chips and a group header', async () => {
    renderTab({ narrowViewport: true, onOpenHire: () => {} })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions for Alex Rivera' })).toBeTruthy())
    await settle()
    expect(screen.getByRole('searchbox', { name: 'Search people on Users tab' }).style.height).toBe('44px')
    expect(screen.getByRole('button', { name: '+ Hire' }).style.minHeight).toBe('44px')
    const more = screen.getByRole('button', { name: 'More tools' })
    expect(more.style.minHeight).toBe('44px')
    expect(more.style.minWidth).toBe('44px')
    const chips = within(screen.getByRole('group', { name: 'Filter people' })).getAllByRole('button')
    expect(chips.map((c) => c.getAttribute('data-users-filter'))).toEqual(['all', 'attention', 'hours', 'nologin', 'field', 'office'])
    for (const chip of chips) expect(chip.style.minHeight).toBe('44px')
    // A header's + Add grows to a fingertip and its margin gives the growth back, so the header stays as tall.
    const add = screen.getByRole('button', { name: '+ Add, Leaders' })
    expect(add.style.minHeight).toBe('44px')
    expect(add.style.marginTop).toBe('-13.5px')
    fireEvent.click(more)
    for (const item of screen.getAllByRole('menuitem')) expect(item.style.minHeight).toBe('44px')
  })

  it('a desk keeps every group in the roster order, the empty ones with their own line', async () => {
    renderTab()
    await screen.findAllByText('Alex Rivera')
    expect(fold()).toBeNull()
    expect(screen.getByText(/No estimators yet/)).toBeTruthy()
  })
})
