// @vitest-environment jsdom
/**
 * The sheet's No login banner (v2.9262). Its Invite as user press showed a corner note that sent the dev to the
 * Users row and did nothing else, and an archived person has no such press there. It now opens the invite window
 * on the sheet. Anyone but a dev is still told to ask one.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { PersonDeskHeader } from './PersonDeskHeader'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import type { PersonDeskViewer } from '../../lib/people/personDeskGates'
import type { PersonKey, PersonKeyPersonRow } from '../../lib/people/personKey'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => (await import('../../test/renderSmokeMocks')).useAuthModuleMock())
vi.mock('../../lib/people/fetchAllPendingClockSessions', () => ({ fetchAllPendingClockSessions: async () => [] }))
vi.mock('../../lib/people/awayNoteIo', () => ({ loadAwayNote: async () => ({ row: null }) }))
vi.mock('../../lib/loginAsUser', () => ({ loginAsUser: vi.fn() }))
vi.mock('../../lib/people/inviteWindowIo', () => ({
  loadInviteTemplate: async () => ({ template: { subject: 'Invitation to join ClickTooling', body: 'Hi {{name}},\n\n{{link}}' }, unread: false }),
  runInvitePlan: vi.fn(),
}))

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const dev: PersonDeskViewer = { role: 'dev', isDev: true, canAccessPay: true, canAccessHours: true, canAccessVehicles: true, canAccessLicenses: true, canAccessContracts: true, readOnly: false }

/** An archived subcontractor on the roster with no login: the sheet the banner stands on. */
const key: PersonKey = {
  userId: null,
  personId: 'p-zz',
  payName: 'ZZ Test Sub',
  displayName: 'ZZ Test Sub',
  email: 'zz.sub@example.com',
  role: null,
  personKind: 'sub',
  archived: true,
  isSub: true,
  gaps: ['no_login'],
  emailMatchedPersonId: null,
  emailMatchedPersonName: null,
  rosterName: 'ZZ Test Sub',
}
const row: PersonKeyPersonRow = { id: 'p-zz', name: 'ZZ Test Sub', email: 'zz.sub@example.com', kind: 'sub', archived_at: '2026-06-01T12:00:00Z', account_user_id: null, start_date: null, end_date: null }

async function draw(viewer: PersonDeskViewer, person: PersonKeyPersonRow | null = row) {
  renderWithProviders(
    <PersonDeskHeader personKey={key} user={null} person={person} viewer={viewer} serviceTypeNames={new Map()} changeKey={0} onChanged={() => {}} onClose={() => {}} placeholderName={null} onOpenFlow={() => {}} />,
  )
  await settle()
}

describe('PersonDeskHeader, the No login banner', () => {
  it('opens the invite window for a dev, with the email drawn and the restore named on its press', async () => {
    await draw(dev)
    expect(screen.queryByRole('dialog')).toBeNull()
    const press = screen.getByRole('button', { name: 'Invite as user' })
    expect(press.getAttribute('style') ?? '').toContain('var(--bg-amber-tint)')
    fireEvent.click(press)
    await settle()
    const window_ = screen.getByRole('dialog', { name: 'Invite ZZ Test Sub' })
    expect(window_.textContent).toContain('Invitation to join ClickTooling')
    expect(window_.textContent).toContain('zz.sub@example.com')
    expect(window_.textContent).toContain('Restore and send the invite')
  })

  it('tells anyone but a dev to ask one, and opens nothing', async () => {
    await draw({ ...dev, role: 'controller', isDev: false })
    fireEvent.click(screen.getByRole('button', { name: 'Ask a dev to invite' }))
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.textContent).toContain('Only a dev can send the invite.')
  })

  it('opens nothing for a dev in training mode', async () => {
    await draw({ ...dev, readOnly: true })
    fireEvent.click(screen.getByRole('button', { name: 'Invite as user' }))
    await settle()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
