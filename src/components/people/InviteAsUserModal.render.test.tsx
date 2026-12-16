// @vitest-environment jsdom
/**
 * The invite window (v2.9262). The press used to send with nothing on the screen: no look at the email, no word
 * while it worked, no note when it went. The smoke pins what the window shows before the send, what its button
 * says for each run of steps and while each runs, and what stands after a failure.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { InviteAsUserModal } from './InviteAsUserModal'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import type { InvitePerson } from '../../lib/people/inviteWindow'
import type { InviteRunResult } from '../../lib/people/inviteWindowIo'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

const io = vi.hoisted(() => ({
  loadInviteTemplate: vi.fn(),
  runInvitePlan: vi.fn(),
}))
vi.mock('../../lib/people/inviteWindowIo', () => io)

const SAVED = {
  subject: 'Invitation to join ClickTooling',
  body: "Hi {{name}},\n\nYou've been invited to join ClickTooling as a {{role}}. Click the link below to set up your account:\n\n{{link}}",
}

beforeEach(() => {
  io.loadInviteTemplate.mockReset().mockResolvedValue({ template: SAVED, unread: false })
  io.runInvitePlan.mockReset()
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const person: InvitePerson = { personId: 'p-zz', name: 'ZZ Test Sub', email: 'zz.sub@example.com', kind: 'sub', archived: false, accountUserId: null, endDate: null }

async function draw(p: Partial<InvitePerson> = {}, handlers: { onSent?: () => void; onClose?: () => void; onChanged?: () => void; onBringBack?: () => void } = {}) {
  const onSent = handlers.onSent ?? vi.fn()
  const onClose = handlers.onClose ?? vi.fn()
  renderWithProviders(<InviteAsUserModal person={{ ...person, ...p }} onSent={onSent} onClose={onClose} onChanged={handlers.onChanged} onBringBack={handlers.onBringBack} />)
  await settle()
  return { onSent, onClose }
}

/** The window's blue press: the last button in its footer. */
function sendPress(): HTMLButtonElement {
  const buttons = [...screen.getByRole('dialog').querySelectorAll('button')]
  return buttons[buttons.length - 1] as HTMLButtonElement
}

async function changeAddress(to: string) {
  fireEvent.click(screen.getByRole('button', { name: /their email, press to change/ }))
  const field = screen.getByRole('dialog').querySelector('input') as HTMLInputElement
  fireEvent.change(field, { target: { value: to } })
  fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
  await settle()
}

describe('InviteAsUserModal, before anything is sent', () => {
  it('draws the email as they will get it: From, To, Subject and the words, with the link as a placeholder', async () => {
    await draw()
    const preview = document.querySelector('[data-invite-preview]') as HTMLElement
    expect(preview.textContent).toContain('ClickTooling <')
    expect(preview.textContent).toContain('zz.sub@example.com')
    expect(preview.textContent).toContain('Invitation to join ClickTooling')
    const body = document.querySelector('[data-invite-body]') as HTMLElement
    expect(body.textContent).toContain('Hi ZZ Test Sub,')
    expect(body.textContent).toContain('as a Subcontractor.')
    expect(body.textContent).toContain('[their own link, made when the invite is sent]')
    expect(io.runInvitePlan).not.toHaveBeenCalled()
    expect(sendPress().textContent).toBe('Send the invite')
    expect(sendPress().disabled).toBe(false)
  })

  it('says so when the saved words could not be read', async () => {
    io.loadInviteTemplate.mockResolvedValue({ template: SAVED, unread: true })
    await draw()
    expect(screen.getByRole('dialog').textContent).toContain('The saved words could not be read.')
  })

  it('takes a new address on the To line, redraws the email and renames the press', async () => {
    await draw()
    await changeAddress('ZZ.New@example.com')
    expect((document.querySelector('[data-invite-preview]') as HTMLElement).textContent).toContain('zz.new@example.com')
    expect(sendPress().textContent).toBe('Save the address and send the invite')
  })

  it('says an archived person is restored first, and the press names it', async () => {
    await draw({ archived: true })
    expect(screen.getByRole('status').textContent).toContain('They are archived.')
    expect(sendPress().textContent).toBe('Restore and send the invite')
  })

  it('sends nothing where their employment ended, and offers Bring back', async () => {
    const onBringBack = vi.fn()
    const { onClose } = await draw({ archived: true, endDate: '2026-03-04' }, { onBringBack })
    expect(screen.getByRole('status').textContent).toContain('Their employment ended on Mar 4, 2026.')
    expect(sendPress().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Bring back…' }))
    expect(onBringBack).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(io.runInvitePlan).not.toHaveBeenCalled()
  })

  // Finding 871: the window never restores or sends for a person who already has a users row.
  it('holds a person who already has a users row, and promises no restore', async () => {
    await draw({ archived: true, accountUserId: 'u-zz' })
    expect(sendPress().disabled).toBe(true)
    expect(sendPress().textContent).toBe('Send the invite')
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('dialog').textContent).toContain('An invite would make them a second person.')
    fireEvent.click(sendPress())
    expect(io.runInvitePlan).not.toHaveBeenCalled()
  })

  it('holds a person with no address, with the reason beside a dead press', async () => {
    await draw({ email: null })
    expect(sendPress().disabled).toBe(true)
    expect(screen.getByRole('dialog').textContent).toContain('There is no address yet.')
  })
})

describe('InviteAsUserModal, the send', () => {
  it('says which step is running, stays up and dead, then closes with a note when the invite went', async () => {
    let finish: (r: InviteRunResult) => void = () => {}
    let step: (s: 'restore' | 'save_address' | 'send') => void = () => {}
    io.runInvitePlan.mockImplementation((_client: unknown, args: { onStep: typeof step }) => {
      step = args.onStep
      return new Promise<InviteRunResult>((resolve) => {
        finish = resolve
      })
    })
    const { onSent, onClose } = await draw({ archived: true })
    fireEvent.click(sendPress())
    await settle()
    expect(sendPress().textContent).toBe('Restoring…')
    expect(sendPress().disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(true)
    act(() => step('send'))
    expect(sendPress().textContent).toBe('Sending the invite…')
    expect(onClose).not.toHaveBeenCalled()

    await act(async () => finish({ ok: true, done: ['restore', 'send'], email: 'zz.sub@example.com', userId: 'u-new' }))
    await settle()
    expect(onSent).toHaveBeenCalledWith({ email: 'zz.sub@example.com', userId: 'u-new', done: ['restore', 'send'] })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).toContain('Restored. Invite sent to zz.sub@example.com.')
  })

  it('hands the plan it showed to the run: the person, the typed address and the steps', async () => {
    io.runInvitePlan.mockResolvedValue({ ok: true, done: ['save_address', 'send'], email: 'zz.new@example.com', userId: null })
    await draw()
    await changeAddress('zz.new@example.com')
    fireEvent.click(sendPress())
    await settle()
    const args = io.runInvitePlan.mock.calls[0]![1] as { plan: { steps: string[]; email: string; role: string }; redirectTo: string }
    expect(args.plan.steps).toEqual(['save_address', 'send'])
    expect(args.plan.email).toBe('zz.new@example.com')
    expect(args.plan.role).toBe('subcontractor')
    expect(args.redirectTo).toMatch(/\/accept-invite$/)
  })

  it('on a failure keeps the window up with the reason, what was done, and a live press for what is left', async () => {
    io.runInvitePlan.mockResolvedValue({ ok: false, done: ['restore'], failed: 'send', reason: 'Failed to send invite email' })
    const onChanged = vi.fn()
    const { onSent, onClose } = await draw({ archived: true }, { onChanged })
    fireEvent.click(sendPress())
    await settle()
    expect(screen.getByRole('alert').textContent).toBe('They are restored. The invite did not go: Failed to send invite email.')
    expect(onSent).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    // The restore landed, so the screen behind reads again and the next press only sends.
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(sendPress().textContent).toBe('Send the invite')
    expect(sendPress().disabled).toBe(false)
    expect(screen.queryByRole('status')).toBeNull()
    // The address is still theirs to change.
    expect(screen.getByRole('button', { name: /their email, press to change/ })).toBeTruthy()
  })

  it('a refusal before any write leaves the person as they were', async () => {
    io.runInvitePlan.mockResolvedValue({ ok: false, done: [], failed: 'restore', reason: 'ZZ Test Hand already signs in with zz.sub@example.com' })
    const onChanged = vi.fn()
    await draw({ archived: true }, { onChanged })
    fireEvent.click(sendPress())
    await settle()
    expect(screen.getByRole('alert').textContent).toContain('already signs in with zz.sub@example.com')
    expect(onChanged).not.toHaveBeenCalled()
    expect(sendPress().textContent).toBe('Restore and send the invite')
  })
})
