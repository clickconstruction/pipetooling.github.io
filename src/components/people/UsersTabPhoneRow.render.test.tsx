// @vitest-environment jsdom
/**
 * Render smokes for UsersTabPhoneRow (v2.3185) — the phone directory row with
 * the swipe strip (Desk · Imitate · More), and since punch list #522 its ⋯ and
 * the two counts as presses.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { RailRow } from '../../lib/people/deskRailAttention'
import type { RowNeeds } from '../../lib/people/rowNeeds'
import { UsersTabPhoneRow } from './UsersTabPhoneRow'

const rail = (over: Partial<RailRow> = {}): RailRow =>
  ({
    userId: 'u1',
    personId: null,
    name: 'Malachi',
    kind: 'master_technician',
    archived: false,
    attention: 'red',
    badge: '',
    reasons: ['1 expiring license'],
    signals: [],
    rowNeeds: { hoursWaiting: 4, hoursLine: '4 sessions waiting', attention: 'red', reasons: ['1 expiring license'], needs: [{ subject: 'paperwork', tone: 'red', count: 1 }] } as unknown as RowNeeds,
    ...over,
  }) as RailRow

const item = { source: 'user' as const, login_attached_at: '2026-10-01T12:00:00Z', id: 'u1', name: 'Malachi', email: 'bram@clickplumbing.example', phone: null, notes: 'Master Plumber (#RMP41130)' }

describe('UsersTabPhoneRow', () => {
  it('shows the initial, name, note, hours count and Needs you pill; a tap opens the desk', () => {
    const openDesk = vi.fn()
    render(<UsersTabPhoneRow item={item} rail={rail()} openDesk={openDesk} imitating={false} swipeOpen={false} onSwipeChange={vi.fn()} />)
    const row = screen.getByTestId('users-tab-phone-row')
    expect(row.textContent).toContain('M')
    expect(row.textContent).toContain('Master Plumber (#RMP41130)')
    expect(row.textContent).toContain('⏱ 4')
    expect(row.textContent).toContain('Needs you 1')
    fireEvent.click(screen.getByRole('button', { name: /Malachi — swipe left for actions/ }))
    expect(openDesk).toHaveBeenCalledTimes(1)
    expect(openDesk).toHaveBeenCalledWith()
  })

  it('reveals Desk · Imitate · More when open; Imitate fires once, closes the strip, and never asks', () => {
    const imitate = vi.fn()
    const onSwipeChange = vi.fn()
    render(<UsersTabPhoneRow item={item} rail={rail()} openDesk={vi.fn()} imitate={imitate} imitating={false} onOpenMore={vi.fn()} swipeOpen onSwipeChange={onSwipeChange} />)
    expect(screen.getByRole('button', { name: 'Desk — Malachi' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'More — Malachi' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Imitate — Malachi' }))
    expect(imitate).toHaveBeenCalledTimes(1)
    expect(onSwipeChange).toHaveBeenLastCalledWith(false)
  })

  it("More opens the row's sheet and shuts the strip", () => {
    const onOpenMore = vi.fn()
    const onSwipeChange = vi.fn()
    render(<UsersTabPhoneRow item={item} rail={rail()} imitating={false} onOpenMore={onOpenMore} swipeOpen onSwipeChange={onSwipeChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'More — Malachi' }))
    expect(onOpenMore).toHaveBeenCalledTimes(1)
    expect(onSwipeChange).toHaveBeenLastCalledWith(false)
  })

  // Punch list #522: the swipe had no visible cue, so the row ends in a ⋯ a thumb can press.
  it('ends in a ⋯ that opens the same sheet, a thumb tall, with no swipe first', () => {
    const onOpenMore = vi.fn()
    const openDesk = vi.fn()
    render(<UsersTabPhoneRow item={item} rail={rail()} openDesk={openDesk} imitating={false} onOpenMore={onOpenMore} swipeOpen={false} onSwipeChange={vi.fn()} />)
    const more = screen.getByRole('button', { name: 'Actions for Malachi' })
    expect(more.textContent).toBe('⋯')
    expect(more.style.minHeight).toBe('44px')
    fireEvent.click(more)
    expect(onOpenMore).toHaveBeenCalledTimes(1)
    // The ⋯ stands beside the row's door, never inside it, so it does not open the desk too.
    expect(openDesk).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Malachi — swipe left for actions/ }).contains(more)).toBe(false)
  })

  it('the hours count opens the approvals queue on the person, and the Needs you pill opens the sheet', () => {
    const openHours = vi.fn()
    const onOpenMore = vi.fn()
    const openDesk = vi.fn()
    render(<UsersTabPhoneRow item={item} rail={rail()} openDesk={openDesk} openHours={openHours} imitating={false} onOpenMore={onOpenMore} swipeOpen={false} onSwipeChange={vi.fn()} />)
    const hours = screen.getByRole('button', { name: 'Malachi: 4 sessions waiting' })
    expect(hours.style.minHeight).toBe('44px')
    fireEvent.click(hours)
    expect(openHours).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Needs you 1: Malachi' }))
    expect(onOpenMore).toHaveBeenCalledTimes(1)
    expect(openDesk).not.toHaveBeenCalled()
  })

  it("without a queue to open, the hours count opens the desk's Hours", () => {
    const openDesk = vi.fn()
    render(<UsersTabPhoneRow item={item} rail={rail()} openDesk={openDesk} imitating={false} swipeOpen={false} onSwipeChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Malachi: 4 sessions waiting' }))
    expect(openDesk).toHaveBeenCalledWith('hours')
  })

  it('a viewer with no desk opens the sheet with a tap on the row', () => {
    const onOpenMore = vi.fn()
    render(<UsersTabPhoneRow item={item} rail={rail()} imitating={false} onOpenMore={onOpenMore} swipeOpen={false} onSwipeChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Malachi — swipe left for actions/ }))
    expect(onOpenMore).toHaveBeenCalledTimes(1)
  })

  it('a roster-only row reads "no login", gets no Imitate, and a twin shows the robot', () => {
    const { rerender } = render(
      <UsersTabPhoneRow item={{ ...item, source: 'people', id: 'p1', name: 'Paige', notes: null, login_attached_at: null }} rail={rail({ userId: null, personId: 'p1', name: 'Paige', attention: 'green', reasons: [], rowNeeds: undefined })} imitating={false} swipeOpen={false} onSwipeChange={vi.fn()} />,
    )
    expect(screen.getByTestId('users-tab-phone-row').textContent).toContain('no login')
    expect(screen.queryByRole('button', { name: /Imitate/ })).toBeNull()
    rerender(<UsersTabPhoneRow item={{ ...item, name: 'Twin Estimator 2', email: 'twin-estimator-2@twins.pipetooling.local', notes: null }} rail={rail({ name: 'Twin Estimator 2' })} imitating={false} swipeOpen={false} onSwipeChange={vi.fn()} />)
    expect(screen.getByTestId('users-tab-phone-row').textContent).toContain('🤖')
  })

  it('keyboard: ArrowLeft opens the strip, ArrowRight closes it', () => {
    const onSwipeChange = vi.fn()
    render(<UsersTabPhoneRow item={item} rail={rail()} openDesk={vi.fn()} imitating={false} swipeOpen={false} onSwipeChange={onSwipeChange} />)
    const row = screen.getByRole('button', { name: /Malachi — swipe/ })
    fireEvent.keyDown(row, { key: 'ArrowLeft' })
    expect(onSwipeChange).toHaveBeenLastCalledWith(true)
    fireEvent.keyDown(row, { key: 'ArrowRight' })
    expect(onSwipeChange).toHaveBeenLastCalledWith(false)
  })
})
