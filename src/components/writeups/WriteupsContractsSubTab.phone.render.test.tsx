// @vitest-environment jsdom
/**
 * People → Writeups on a phone (punch list #519): each record is a row that leads with the person and ends its first
 * line on the status, with View and Delete on a line of their own, and the windows fit the screen. Made-up people.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { appTzWallTimeMs, todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import { WriteupsContractsSubTab } from './WriteupsContractsSubTab'

vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: () => unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'gte', 'lte', 'in', 'is', 'order', 'range', 'limit', 'single', 'maybeSingle', 'abortSignal']) builder[m] = () => builder
    builder.then = (ok?: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(ok, no)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(() => TABLE_ROWS[table] ?? []),
      rpc: () => Promise.resolve({ data: null, error: null }),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    },
  }
})

const TODAY = todayYmdInAppTz()
const LATE_DAY = ymdAddDays(TODAY, -7)
const TABLE_ROWS: Record<string, unknown[]> = {
  writeup_templates: [{ id: 't-tardy', name: 'Tardiness', description: null, is_active: true, schema: { fields: [] }, created_at: '2026-06-01T00:00:00Z' }],
  writeups: [
    { id: 'w1', template_id: 't-tardy', subject_user_id: 'u-hal', filled_by_user_id: 'u-dev', status: 'submitted', disclosure: 'discussed_with_subject', answers: {}, submitted_at: '2026-10-20T15:00:00Z', created_at: '2026-10-20T15:00:00Z' },
    { id: 'w2', template_id: 't-tardy', subject_user_id: 'u-kim', filled_by_user_id: 'u-dev', status: 'draft', disclosure: null, answers: {}, submitted_at: null, created_at: '2026-10-21T15:00:00Z' },
  ],
  attendance_incidents: [
    { id: 'n1', subject_user_id: 'u-pat', work_date: '2026-10-25', created_by_user_id: 'u-dev', created_at: '2026-10-25T20:00:00Z', metadata: { had_approved_sessions: false }, details: null },
  ],
  job_schedule_blocks: [{ assignee_user_id: 'u-hal', work_date: LATE_DAY, time_start: '07:00:00' }],
  clock_sessions: [{ user_id: 'u-hal', work_date: LATE_DAY, clocked_in_at: new Date(appTzWallTimeMs(LATE_DAY, 8, 0)).toISOString(), rejected_at: null, revoked_at: null, origin: 'user_punch' }],
  attendance_annotations: [],
}
const USERS = [
  { id: 'u-hal', name: 'Hal Sample' },
  { id: 'u-pat', name: 'Pat Sample' },
  { id: 'u-kim', name: 'Kim Sample' },
  { id: 'u-dev', name: 'Robin Sample' },
]

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

const tab = () => <WriteupsContractsSubTab users={USERS} userOptions={[]} authUserId="u-dev" isDev myRole="dev" />
const rowOf = (name: string, type: string) =>
  [...document.querySelectorAll<HTMLElement>('table[data-phone-stack] tbody tr')].find((tr) => tr.querySelector('[data-cell="title"]')?.textContent === name && (tr.querySelector('td')?.textContent ?? '').includes(type))!

describe('Writeups on a phone', () => {
  it('a writeup leads with the person, ends on its status and keeps its presses on a line of their own', async () => {
    stubPhoneWidth(true)
    renderWithProviders(tab())
    await waitFor(() => expect(rowOf('Hal Sample', 'Writeup')).toBeTruthy())
    await settle()
    const hal = rowOf('Hal Sample', 'Writeup')
    expect(hal.closest('[data-pay-window]')).not.toBeNull()
    expect(hal.querySelector('[data-cell="end"]')!.textContent).toBe('submitted')
    expect(hal.querySelector('[data-label="Template"]')!.textContent).toBe('Tardiness')
    expect(hal.querySelector('[data-label="Author"]')!.textContent).toBe('Robin Sample')
    expect(hal.querySelector('[data-label="Disclosure"]')!.textContent).toBe('Discussed')
    expect([...hal.querySelector('[data-cell="whole"]')!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['View', 'Delete'])
    // A draft has no disclosure yet, so the phone leaves the fact out.
    const kim = rowOf('Kim Sample', 'Writeup')
    expect(kim.querySelector('[data-label="Disclosure"]')!.hasAttribute('data-blank')).toBe(true)
    expect(within(kim).getByRole('button', { name: 'Edit' })).toBeTruthy()
  })

  it('a no-show and a late read as rows too, and the note box wraps under its line', async () => {
    stubPhoneWidth(true)
    renderWithProviders(tab())
    await waitFor(() => expect(rowOf('Pat Sample', 'NCNS')).toBeTruthy())
    await settle()
    const pat = rowOf('Pat Sample', 'NCNS')
    expect(pat.querySelector('[data-cell="end"]')!.textContent).toBe('Recorded')
    expect(pat.querySelectorAll('[data-cell="whole"]')).toHaveLength(2)
    expect(within(pat).getByRole('button', { name: 'View' })).toBeTruthy()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Show attendance (derived)' }))
    await settle()
    const late = rowOf('Hal Sample', 'Late')
    expect(late.querySelector('[data-cell="end"]')!.textContent).toBe('Derived')
    fireEvent.click(within(late).getByRole('button', { name: 'Add note' }))
    const box = within(late).getByRole('textbox') as HTMLInputElement
    expect(box.style.minWidth).toBe('0')
    expect(box.parentElement!.style.flexWrap).toBe('wrap')
  })

  it('New writeup and Manage templates open windows no wider than the phone', async () => {
    stubPhoneWidth(true)
    renderWithProviders(tab())
    await waitFor(() => expect(rowOf('Hal Sample', 'Writeup')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'New writeup' }))
    const editor = await screen.findByRole('dialog')
    expect(editor.style.minWidth).toBe('0')
    expect(editor.style.boxSizing).toBe('border-box')
    cleanup()
    renderWithProviders(tab())
    await waitFor(() => expect(rowOf('Hal Sample', 'Writeup')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Manage templates' }))
    expect((await screen.findByRole('dialog')).style.minWidth).toBe('0')
  })

  // A height says nothing to a label drawn in the line, so the phone rule's 44 px never reached these two ticks.
  it('a template field’s required tick is a box of its own on a phone, so its label is the press', async () => {
    const requiredLabel = async (narrow: boolean) => {
      stubPhoneWidth(narrow)
      renderWithProviders(tab())
      await waitFor(() => expect(rowOf('Hal Sample', 'Writeup')).toBeTruthy())
      fireEvent.click(screen.getByRole('button', { name: 'Manage templates' }))
      const dialog = await screen.findByRole('dialog')
      fireEvent.click(within(dialog).getAllByRole('button', { name: /New template/ })[0]!)
      fireEvent.click(within(dialog).getByRole('button', { name: '+ text' }))
      const label = within(dialog).getByRole('checkbox', { name: /Required/ }).closest('label')!
      expect(dialog.hasAttribute('data-pay-window')).toBe(true)
      return label.style
    }
    expect((await requiredLabel(true)).display).toBe('inline-flex')
    cleanup()
    expect((await requiredLabel(false)).display).toBe('')
  })

  it('a desk keeps the windows at their own widths and the note box at its own', async () => {
    renderWithProviders(tab())
    await waitFor(() => expect(rowOf('Hal Sample', 'Writeup')).toBeTruthy())
    await settle()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show attendance (derived)' }))
    await settle()
    const late = rowOf('Hal Sample', 'Late')
    fireEvent.click(within(late).getByRole('button', { name: 'Add note' }))
    expect((within(late).getByRole('textbox') as HTMLInputElement).style.minWidth).toBe('220px')
    fireEvent.click(screen.getByRole('button', { name: 'New writeup' }))
    expect((await screen.findByRole('dialog')).style.minWidth).toBe('420px')
  })
})
