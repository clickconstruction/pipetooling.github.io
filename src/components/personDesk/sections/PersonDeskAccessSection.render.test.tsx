// @vitest-environment jsdom
/**
 * Account on the desk (PR B): the desk's Access & account section holds every per-person account
 * control, so nothing on it opens the Active Accounts window any more. A dev changes the name,
 * trades, extra access and password here; a leader sees the values with a tag saying who can, and
 * flips what the database lets them (supervision, training).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import { PersonDeskAccessSection } from './PersonDeskAccessSection'
import { renderWithProviders, settle } from '../../../test/renderSmokeMocks'
import type { PersonDeskUserRow } from '../../../hooks/usePersonDesk'
import type { PersonDeskViewer } from '../../../lib/people/personDeskGates'

const calls: Array<{ table: string; op: string; args: unknown[] }> = []
const invoke = vi.fn(async () => ({ data: {}, error: null }))

vi.mock('../../../lib/supabase', () => {
  function builder(table: string): Record<string, unknown> {
    const b: Record<string, unknown> = {}
    let write = false
    for (const op of ['select', 'eq', 'ilike', 'is', 'limit', 'in', 'order', 'or']) {
      b[op] = (...args: unknown[]) => {
        calls.push({ table, op, args })
        return b
      }
    }
    b.update = (...args: unknown[]) => {
      write = true
      calls.push({ table, op: 'update', args })
      return b
    }
    b.single = () => Promise.resolve({ data: null, error: null })
    b.maybeSingle = () => Promise.resolve({ data: null, error: null })
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: write ? [{ id: 'u-kai' }] : [], error: null }).then(ok)
    return b
  }
  return {
    supabase: {
      from: (table: string) => builder(table),
      functions: { invoke: (...args: unknown[]) => invoke(...(args as [])) },
    },
  }
})

// v2.8667: the Sites rows read two other sites on mount and have a render test of their own
// (PersonDeskSitesRows.render.test.tsx). Here they are a marker, so this file's presses stay the only calls.
vi.mock('./PersonDeskSitesRows', () => ({ PersonDeskSitesRows: () => <div data-testid="sites-rows" /> }))
// v2.8671: the Ways in row reads on mount too, and has its own render test (PersonDeskWaysInRow.render.test.tsx).
vi.mock('./PersonDeskWaysInRow', () => ({ PersonDeskWaysInRow: () => <div data-testid="ways-in-row" /> }))

const KAI: PersonDeskUserRow = {
  id: 'u-kai',
  name: 'Kai Moss',
  email: 'kai@example.com',
  role: 'helpers',
  archived_at: null,
  read_only: false,
  last_sign_in_at: null,
  estimator_service_type_ids: null,
  primary_service_type_ids: null,
  superintendent_service_type_ids: null,
  subcontractor_service_type_ids: null,
  helpers_service_type_ids: ['plum'],
  needs_supervision: true,
  team_prospects_access: false,
  estimator_prospects_access: false,
  counttooling_user_id: null,
  login_attached_at: '2026-10-01T12:00:00Z',
}
const WENDI: PersonDeskUserRow = { ...KAI, id: 'u-wendi', name: 'Wendi', email: 'wendi@example.com', role: 'estimator', helpers_service_type_ids: null, estimator_service_type_ids: null, needs_supervision: false, team_prospects_access: true }

const DEV: PersonDeskViewer = { role: 'dev', isDev: true, canAccessPay: true, canAccessHours: true, canAccessVehicles: true, canAccessLicenses: true, canAccessContracts: true, readOnly: false }
const LEADER: PersonDeskViewer = { ...DEV, role: 'master_technician', isDev: false }
const TRADES = new Map([
  ['plum', 'Plumbing'],
  ['elec', 'Electrical'],
])

function renderSection(user: PersonDeskUserRow, viewer: PersonDeskViewer, onChanged = vi.fn()) {
  renderWithProviders(<PersonDeskAccessSection user={user} viewer={viewer} viewerUserId="u-me" serviceTypeNames={TRADES} onChanged={onChanged} />)
  return { onChanged }
}

const updates = () => calls.filter((c) => c.op === 'update').map((c) => c.args[0])

describe('PersonDeskAccessSection', () => {
  beforeEach(() => {
    calls.length = 0
    invoke.mockClear()
  })

  it('a dev sees every account control on the desk, and no door to the Active Accounts window', () => {
    renderSection(KAI, DEV)
    expect(screen.getByText('Kai Moss')).toBeTruthy()
    expect(screen.getByText('kai@example.com')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Trades…' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Set password…' })).toBeTruthy()
    expect(screen.getByLabelText('Can run a job on their own')).toBeTruthy()
    expect(screen.getByText('Plumbing')).toBeTruthy()
    expect(screen.queryByText(/Manage account/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Merge a duplicate…' })).toBeTruthy()
    // A helper has no Hiring board. A dev sees the Sites rows for anyone with a login, whatever their role (v2.8667).
    expect(screen.queryByText('Extra access')).toBeNull()
    expect(screen.getByTestId('sites-rows')).toBeTruthy()
  })

  it('renames in place, and the pay rows follow', async () => {
    const { onChanged } = renderSection(KAI, DEV)
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByText('Their pay and hours rows follow the new name.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Kai Moss Jr' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await settle()
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(updates()).toContainEqual({ name: 'Kai Moss Jr' })
  })

  it('trades open as a checklist and save to the role\'s own column', async () => {
    const { onChanged } = renderSection(KAI, DEV)
    fireEvent.click(screen.getByRole('button', { name: 'Trades…' }))
    const box = screen.getByRole('group', { name: 'Trades' })
    fireEvent.click(within(box).getByLabelText('Electrical'))
    fireEvent.click(within(box).getByRole('button', { name: 'Save trades' }))
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(updates()).toContainEqual({ helpers_service_type_ids: ['plum', 'elec'] })
  })

  it('the supervision box asks "can they run a job", stored as needs_supervision', async () => {
    const { onChanged } = renderSection(KAI, DEV)
    expect(screen.getByText('While this is off, someone who can run a job works beside them.')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Can run a job on their own'))
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(updates()).toContainEqual({ needs_supervision: false })
  })

  it('Set password checks the two boxes match before it calls the function', async () => {
    renderSection(KAI, DEV)
    fireEvent.click(screen.getByRole('button', { name: 'Set password…' }))
    const dialog = screen.getByRole('dialog', { name: 'Set a password for Kai Moss' })
    fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: 'secret12' } })
    fireEvent.change(within(dialog).getByLabelText('Type it again'), { target: { value: 'secret13' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set password' }))
    expect(await within(dialog).findByText('The two passwords do not match.')).toBeTruthy()
    expect(invoke).not.toHaveBeenCalled()
    fireEvent.change(within(dialog).getByLabelText('Type it again'), { target: { value: 'secret12' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set password' }))
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('set-user-password', { body: { user_id: 'u-kai', password: 'secret12' } }))
  })

  it('Change… moves the sign-in email through change-user-email, after checking the address', async () => {
    const { onChanged } = renderSection(KAI, DEV)
    fireEvent.click(screen.getByRole('button', { name: 'Change…' }))
    const dialog = screen.getByRole('dialog', { name: "Change Kai Moss's sign-in email" })
    expect(within(dialog).getByText('Now: kai@example.com')).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText('New email'), { target: { value: 'not an email' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change email' }))
    expect(await within(dialog).findByText('That email does not look right.')).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText('New email'), { target: { value: 'KAI@example.com' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change email' }))
    expect(await within(dialog).findByText('That is the address they already sign in with.')).toBeTruthy()
    expect(invoke).not.toHaveBeenCalled()
    fireEvent.change(within(dialog).getByLabelText('New email'), { target: { value: ' Ansel@ClickPlumbing.example ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change email' }))
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith('change-user-email', { body: { user_id: 'u-kai', email: 'ansel@clickplumbing.example' } }))
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
  })

  it('an estimator has Extra access and the Sites rows', () => {
    renderSection(WENDI, DEV)
    expect((screen.getByLabelText('Hiring board') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('Prospects') as HTMLInputElement).checked).toBe(false)
    expect(screen.getByTestId('sites-rows')).toBeTruthy()
    // An estimator has no supervision switch.
    expect(screen.queryByLabelText('Can run a job on their own')).toBeNull()
  })

  it('a leader sees the values with a tag, and flips only what the database lets them', () => {
    renderSection(KAI, LEADER)
    // The Sites rows are a dev's alone: both bridges answer devs only.
    expect(screen.queryByTestId('sites-rows')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Set password…' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Trades…' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Change…' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Merge a duplicate…' })).toBeNull()
    expect(screen.getAllByText('dev only').length).toBeGreaterThan(0)
    expect((screen.getByLabelText('Can run a job on their own') as HTMLInputElement).disabled).toBe(false)
    expect(screen.getByRole('button', { name: 'Archive…' })).toBeTruthy()
  })
})

describe('PersonDeskAccessSection — a person with no login (punch list #260, v2.6518)', () => {
  const RIO: PersonDeskUserRow = { ...KAI, id: 'u-rio', name: 'Rio Vance', email: null, login_attached_at: null }
  const KAI_LOGIN: PersonDeskUserRow = { ...KAI, login_attached_at: '2026-10-01T12:00:00Z' }

  beforeEach(() => {
    calls.length = 0
    invoke.mockClear()
  })

  it('a dev sees the Login row with Attach a login, and not the rows that need a login', () => {
    renderSection(RIO, DEV)
    expect(screen.getByTestId('no-login-words')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Attach a login…' })).toBeTruthy()
    expect(screen.queryByText('Training mode')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Set password…' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Send sign-in email' })).toBeNull()
    // v2.6519: the address can change on the person alone, so Change… stays.
    expect(screen.getByRole('button', { name: 'Change…' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Merge a duplicate…' })).toBeTruthy()
  })

  it('a dev may remove a login, never their own (punch list #266)', () => {
    renderSection(KAI_LOGIN, DEV)
    expect(screen.getByTestId('remove-login')).toBeTruthy()
    const { unmount } = renderWithProviders(<PersonDeskAccessSection user={{ ...KAI_LOGIN, id: 'u-me' }} viewer={DEV} viewerUserId="u-me" serviceTypeNames={TRADES} onChanged={vi.fn()} />)
    expect(screen.getAllByRole('button', { name: /Remove the login/ })).toHaveLength(1)
    unmount()
  })

  it('a login row reads as before', () => {
    renderSection(KAI_LOGIN, DEV)
    expect(screen.queryByTestId('no-login-words')).toBeNull()
    expect(screen.getByRole('button', { name: 'Set password…' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Change…' })).toBeTruthy()
  })

  it('a leader reads the Login row with a lock and no press', () => {
    renderSection(RIO, LEADER)
    expect(screen.getByTestId('no-login-words')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Attach a login…' })).toBeNull()
  })

  // v2.6789: a row made by mistake has Delete… beside Archive…, for the people who may archive, never on a login.
  it('a dev sees Delete… on a row with no login, and not on a login', () => {
    renderSection(RIO, DEV)
    expect(screen.getByTestId('delete-fresh')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Archive…' })).toBeTruthy()
    const { unmount } = renderWithProviders(<PersonDeskAccessSection user={KAI_LOGIN} viewer={DEV} viewerUserId="u-me" serviceTypeNames={TRADES} onChanged={vi.fn()} />)
    expect(screen.getAllByTestId('delete-fresh')).toHaveLength(1)
    unmount()
  })

  it('a leader with no pay access sees no Delete…; the door prop opens the Attach form with the address filled', () => {
    renderSection(RIO, { ...LEADER, canAccessPay: false })
    expect(screen.queryByTestId('delete-fresh')).toBeNull()
    const { unmount } = renderWithProviders(<PersonDeskAccessSection user={{ ...RIO, email: 'rio@example.test' }} viewer={DEV} viewerUserId="u-me" serviceTypeNames={TRADES} onChanged={vi.fn()} openAttach />)
    expect((screen.getByLabelText('Login email') as HTMLInputElement).value).toBe('rio@example.test')
    unmount()
  })

  it('Attach checks the address, then calls create-user with the id and sends the sign-in email', async () => {
    const { onChanged } = renderSection(RIO, DEV)
    fireEvent.click(screen.getByRole('button', { name: 'Attach a login…' }))
    const box = screen.getByLabelText('Login email')
    fireEvent.change(box, { target: { value: 'not an email' } })
    fireEvent.click(screen.getByRole('button', { name: 'Attach and send the sign-in email' }))
    expect(await screen.findByText('That email does not look right.')).toBeTruthy()
    expect(invoke).not.toHaveBeenCalled()
    fireEvent.change(box, { target: { value: ' Rio@Example.test ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Attach and send the sign-in email' }))
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(invoke).toHaveBeenNthCalledWith(1, 'create-user', { body: { user_id: 'u-rio', email: 'rio@example.test' } })
    expect(invoke).toHaveBeenNthCalledWith(2, 'send-sign-in-email', { body: { email: 'rio@example.test', redirectTo: expect.stringContaining('/dashboard') } })
  })

  it('Set a password now attaches with the password typed and sends no email (v2.7901)', async () => {
    const { onChanged } = renderSection({ ...RIO, email: 'rio@example.test' }, DEV)
    fireEvent.click(screen.getByRole('button', { name: 'Attach a login…' }))
    expect(screen.queryByLabelText('Password')).toBeNull()
    fireEvent.click(screen.getByLabelText('Set a password now'))
    expect(screen.queryByRole('button', { name: 'Attach and send the sign-in email' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw-rio-123' } })
    fireEvent.change(screen.getByLabelText('Type the password again'), { target: { value: 'pw-rio-124' } })
    fireEvent.click(screen.getByRole('button', { name: 'Attach with this password' }))
    expect((await screen.findByRole('alert')).textContent).toBe('The two passwords do not match.')
    expect(invoke).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Type the password again'), { target: { value: 'pw-rio-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Attach with this password' }))
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledWith('create-user', { body: { user_id: 'u-rio', email: 'rio@example.test', password: 'pw-rio-123' } })
  })

  it('a press that passes the checks takes the last refusal down, even when the server then refuses (v2.7901)', async () => {
    renderSection({ ...RIO, email: 'rio@example.test' }, DEV)
    fireEvent.click(screen.getByRole('button', { name: 'Attach a login…' }))
    fireEvent.click(screen.getByLabelText('Set a password now'))
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw-rio-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Attach with this password' }))
    expect(await screen.findByText('The two passwords do not match.')).toBeTruthy()
    invoke.mockResolvedValueOnce({ data: { error: 'Rio Vance already has a login.' }, error: null } as never)
    fireEvent.change(screen.getByLabelText('Type the password again'), { target: { value: 'pw-rio-123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Attach with this password' }))
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('The two passwords do not match.')).toBeNull()
    // The form stays open with what was typed, so the office can read the refusal and press again.
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('pw-rio-123')
  })

  it('back on Email them a link, the press sends the email and carries no password (v2.7901)', async () => {
    const { onChanged } = renderSection({ ...RIO, email: 'rio@example.test' }, DEV)
    fireEvent.click(screen.getByRole('button', { name: 'Attach a login…' }))
    fireEvent.click(screen.getByLabelText('Set a password now'))
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw-rio-123' } })
    fireEvent.change(screen.getByLabelText('Type the password again'), { target: { value: 'pw-rio-123' } })
    fireEvent.click(screen.getByLabelText('Email them a link'))
    expect(screen.queryByLabelText('Password')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Attach and send the sign-in email' }))
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(invoke).toHaveBeenNthCalledWith(1, 'create-user', { body: { user_id: 'u-rio', email: 'rio@example.test' } })
    expect(invoke).toHaveBeenNthCalledWith(2, 'send-sign-in-email', { body: { email: 'rio@example.test', redirectTo: expect.stringContaining('/dashboard') } })
  })

  it('an archived account whose employment ended offers Bring back… in place of Restore (v2.6523)', () => {
    const gone = { ...KAI, archived_at: '2026-11-03T18:00:00Z' }
    const onBringBack = vi.fn()
    renderWithProviders(<PersonDeskAccessSection user={gone} viewer={DEV} viewerUserId="u-me" serviceTypeNames={TRADES} onChanged={vi.fn()} onBringBack={onBringBack} />)
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Bring back…' }))
    expect(onBringBack).toHaveBeenCalled()
    expect(invoke).not.toHaveBeenCalled()
  })

  it('an archived account with no end date keeps Restore', () => {
    const gone = { ...KAI, archived_at: '2026-11-03T18:00:00Z' }
    renderSection(gone, DEV)
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Bring back…' })).toBeNull()
  })
})
