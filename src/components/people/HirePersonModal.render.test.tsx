// @vitest-environment jsdom
/**
 * + Hire finds a teammate who left (punch list #256 PR 4, v2.6525): a name or an email that matches an archived
 * person stops the form with the amber line, "Bring back <first>" opens their desk's Bring back window, and
 * "This is someone else" lets the form go on.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { HirePersonModal } from './HirePersonModal'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

const open = vi.fn()
const invoke = vi.hoisted(() => vi.fn())
vi.mock('../../contexts/PersonDeskContext', () => ({ useOptionalPersonDesk: () => ({ open, close: () => {}, payload: null, changeKey: 0, markChanged: () => {}, canOpen: true }) }))

vi.mock('../../lib/supabase', () => {
  function builder(table: string): Record<string, unknown> {
    const b: Record<string, unknown> = {}
    for (const op of ['select', 'is', 'in', 'limit', 'order', 'not', 'or']) {
      b[op] = () => b
    }
    // The name-collision read asks for one exact name: answer it truly, so a new name can be hired.
    let exactName: string | null = null
    b.eq = (col: string, value: unknown) => {
      if (col === 'name') exactName = String(value)
      return b
    }
    b.then = (ok: (v: unknown) => unknown) => {
      const rows =
        table === 'users'
          ? [{ id: 'u-corinne', name: 'Corinne Vela', email: 'corinne.vela@example.com', is_sample: false, is_digital_twin: false, is_walk_tester: false }]
          : table === 'people'
            ? [{ id: 'p-corinne', name: 'Corinne Vela', email: null, end_date: '2026-11-03', account_user_id: 'u-corinne', archived_at: '2026-11-03T18:00:00Z' }]
            : []
      const data = exactName == null ? rows : rows.filter((r) => r.name === exactName)
      return Promise.resolve({ data, error: null }).then(ok)
    }
    return b
  }
  return { supabase: { from: (table: string) => builder(table), functions: { invoke } } }
})

describe('HirePersonModal and a teammate who left', () => {
  beforeEach(() => {
    open.mockClear()
    invoke.mockReset()
    invoke.mockResolvedValue({ data: null, error: null })
  })

  it('stops on the old name, offers Bring back, and goes on after This is someone else', async () => {
    const onClose = vi.fn()
    renderWithProviders(<HirePersonModal authUserId="u-dev" isDev={true} canAccessPay={true} canAccessContracts={false} canSetSchedule={true} onClose={onClose} onHired={vi.fn()} />)
    await settle()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'corinne vela' } })
    await screen.findByText('Corinne Vela left on Nov 3, 2026.')
    expect(screen.getByText('Their hours, logbook and HR file are on that account.')).toBeTruthy()
    const hire = screen.getByRole('button', { name: /^Hire/ }) as HTMLButtonElement
    expect(hire.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'This is someone else' }))
    await waitFor(() => expect(screen.queryByText('Corinne Vela left on Nov 3, 2026.')).toBeNull())
  })

  it('matches the old email under a new name and opens the desk with the window up', async () => {
    const onClose = vi.fn()
    renderWithProviders(<HirePersonModal authUserId="u-dev" isDev={true} canAccessPay={true} canAccessContracts={false} canSetSchedule={true} onClose={onClose} onHired={vi.fn()} />)
    await settle()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Corinne Ortega' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'Corinne.Vela@example.com' } })
    await screen.findByText('Corinne Vela left on Nov 3, 2026.')
    fireEvent.click(screen.getByRole('button', { name: 'Bring back Corinne' }))
    expect(open).toHaveBeenCalledWith({ userId: 'u-corinne', personId: 'p-corinne', displayName: 'Corinne Vela', flow: 'bring_back' })
    expect(onClose).toHaveBeenCalled()
  })

  it('asks a dev or the controller for a salaried hire\'s workday start, and tells anyone else who sets the hours', async () => {
    const { unmount } = renderWithProviders(<HirePersonModal authUserId="u-dev" isDev={true} canAccessPay={true} canAccessContracts={false} canSetSchedule={true} onClose={vi.fn()} onHired={vi.fn()} />)
    await settle()
    fireEvent.click(screen.getByLabelText(/Salaried/))
    expect(screen.getByLabelText('Workday start')).toBeTruthy()
    expect(document.querySelector('[data-hire-hours-later]')).toBeNull()
    unmount()
    renderWithProviders(<HirePersonModal authUserId="u-owner" isDev={false} canAccessPay={true} canAccessContracts={false} canSetSchedule={false} onClose={vi.fn()} onHired={vi.fn()} />)
    await settle()
    fireEvent.click(screen.getByLabelText(/Salaried/))
    expect(screen.queryByLabelText('Workday start')).toBeNull()
    expect(document.querySelector('[data-hire-hours-later]')?.textContent).toBe('A dev or the controller sets their hours after. Until then they clock in and out.')
  })
})

describe('HirePersonModal, a link with no email (finding 988)', () => {
  beforeEach(() => {
    invoke.mockReset()
  })

  it('asks the function for the link alone and shows it with a copy press', async () => {
    invoke.mockResolvedValue({ data: { success: true, sent: false, invite_link: 'https://clicktooling.com/accept-invite#zz-test-link', user_id: 'u-new', person_id: 'p-new' }, error: null })
    const onHired = vi.fn()
    renderWithProviders(<HirePersonModal authUserId="u-dev" isDev={true} canAccessPay={false} canAccessContracts={false} canSetSchedule={false} onClose={vi.fn()} onHired={onHired} />)
    await settle()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'ZZ Test Link Hire' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'zz-test-link@example.com' } })
    fireEvent.click(screen.getByLabelText('Make a link, send no email'))
    expect(screen.getByText('No email goes out. The link shows here once the login is made.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Hire ZZ Test Link Hire' }))
    const box = (await screen.findByLabelText('The invite link')) as HTMLInputElement
    expect(box.value).toBe('https://clicktooling.com/accept-invite#zz-test-link')
    expect(box.readOnly).toBe(true)
    expect(screen.getByRole('button', { name: 'Copy the link' })).toBeTruthy()
    expect(screen.getByText('No email went. Give this link to ZZ Test Link Hire. They choose a password from it.')).toBeTruthy()
    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke.mock.calls[0]![0]).toBe('invite-user')
    expect((invoke.mock.calls[0]![1] as { body: Record<string, unknown> }).body).toMatchObject({ email: 'zz-test-link@example.com', send_email: false })
    await waitFor(() => expect(onHired).toHaveBeenCalled())
  })

  it('says so when an older function answers with no link', async () => {
    invoke.mockResolvedValue({ data: { success: true, user_id: 'u-new', person_id: 'p-new' }, error: null })
    renderWithProviders(<HirePersonModal authUserId="u-dev" isDev={true} canAccessPay={false} canAccessContracts={false} canSetSchedule={false} onClose={vi.fn()} onHired={vi.fn()} />)
    await settle()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'ZZ Test Link Hire' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'zz-test-link@example.com' } })
    fireEvent.click(screen.getByLabelText('Make a link, send no email'))
    fireEvent.click(screen.getByRole('button', { name: 'Hire ZZ Test Link Hire' }))
    await screen.findByText('The login was made, but no link came back. The invite went by email instead.')
    expect(screen.queryByLabelText('The invite link')).toBeNull()
  })
})

describe('HirePersonModal, a dead Hire says why beside it (run 24’s remark)', () => {
  it('names the first thing to mend at the press, and nothing once Hire can be pressed', async () => {
    renderWithProviders(<HirePersonModal authUserId="u-dev" isDev={true} canAccessPay={true} canAccessContracts={false} canSetSchedule={false} onClose={vi.fn()} onHired={vi.fn()} />)
    await settle()
    const reason = () => document.querySelector('[data-hire-dead-reason]')?.textContent ?? null
    expect(reason()).toBe('Type a name first.')
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'ZZ Test Dead Hire' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'zz-test-dead@example.com' } })
    // The pay rate is empty: the press is dead and says so, beside it and on hover.
    const hire = screen.getByRole('button', { name: 'Hire ZZ Test Dead Hire' }) as HTMLButtonElement
    expect(hire.disabled).toBe(true)
    expect(reason()).toBe('An hourly wage is required — a pay row with no wage cannot be paid.')
    expect(hire.title).toBe(reason())
    expect(hire.getAttribute('aria-describedby')).toBe('hire-dead-reason')
    fireEvent.change(screen.getByLabelText('Hourly wage'), { target: { value: '22' } })
    expect(reason()).toBeNull()
    expect(hire.disabled).toBe(false)
    expect(hire.title).toBe('')
  })
})
