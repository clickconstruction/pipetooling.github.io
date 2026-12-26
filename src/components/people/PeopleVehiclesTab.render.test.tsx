// @vitest-environment jsdom
/**
 * Render smoke for the v2.1644 Vehicles fleet board: canned vehicles +
 * possessions + readings render as cards with holder, mileage/freshness, and
 * summary chips; clicking a card opens the ledger panel with the quick
 * odometer entry.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import PeopleVehiclesTab from './PeopleVehiclesTab'
import { renderSettled, renderWithProviders } from '../../test/renderSmokeMocks'
import { moneyText } from '../../test/moneyText'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const now = new Date()
const TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

const TABLE_ROWS: Record<string, unknown[]> = {
  vehicles: [
    { id: 'v1', year: 2019, make: 'Ram', model: 'ProMaster', vin: '3C6TRVDG7KE503K92', weekly_insurance_cost: 48, weekly_registration_cost: 13.5 },
    { id: 'v2', year: 2024, make: 'Chevy', model: 'Silverado', vin: null, weekly_insurance_cost: 0, weekly_registration_cost: 0 },
    { id: 'v3', year: 2000, make: 'Ford', model: 'F650', vin: null, weekly_insurance_cost: 0, weekly_registration_cost: 0 },
  ],
  vehicle_possessions: [
    { id: 'p1', vehicle_id: 'v1', user_id: 'u2', start_date: '2026-01-03', end_date: null, created_at: null },
    { id: 'p2', vehicle_id: 'v3', user_id: null, start_date: '2026-08-01', end_date: null, created_at: null },
  ],
  vehicle_odometer_entries: [
    { id: 'r1', vehicle_id: 'v1', odometer_value: 121480, read_date: TODAY, created_at: null, created_by: 'u3' },
  ],
  vehicle_replacement_value_entries: [],
  vehicle_service_events: [
    { id: 's1', vehicle_id: 'v1', service_type: 'oil_change', service_date: '2026-05-02', odometer_value: 115000, cost: 89, note: 'Tune 5', created_at: null, created_by: null },
  ],
  vehicle_problem_reports: [
    { id: 'q1', vehicle_id: 'v1', description: 'Brakes grinding front left', severity: 'needs_service', report_date: '2026-08-09', reported_by: 'u2', resolved_at: null, resolved_by: null, resolution_note: null, created_at: null },
  ],
  vehicle_insurance_plans: [
    { id: 'plan1', name: 'Progressive Commercial', carrier: 'Progressive', policy_number: '83-JX2-99', renewal_date: null, note: null },
  ],
  vehicle_maintenance_tasks: [
    { id: 't1', vehicle_id: 'v1', title: 'Change battery', note: null, source_problem_report_id: null, checklist_item_id: 'ci1', checklist_instance_id: 'cin1', assigned_user_id: 'u2', due_date: '2026-08-21', created_by: 'u3', created_at: '2026-08-12T10:00:00Z', completed_at: null, completed_by: null },
    { id: 't2', vehicle_id: 'v1', title: 'Fix door handle', note: null, source_problem_report_id: 'q1', checklist_item_id: null, checklist_instance_id: null, assigned_user_id: null, due_date: null, created_by: 'u3', created_at: '2026-08-13T10:00:00Z', completed_at: null, completed_by: null },
    { id: 't3', vehicle_id: 'v1', title: 'Rotate tires', note: null, source_problem_report_id: null, checklist_item_id: null, checklist_instance_id: null, assigned_user_id: null, due_date: null, created_by: 'u3', created_at: '2026-08-01T10:00:00Z', completed_at: '2026-08-08T15:00:00Z', completed_by: 'u2' },
  ],
  vehicle_insurance_periods: [
    { id: 'i1', vehicle_id: 'v1', plan_id: 'plan1', start_date: '2026-06-12', end_date: null, created_at: null },
    { id: 'i0', vehicle_id: 'v2', plan_id: 'plan1', start_date: '2026-01-09', end_date: '2026-05-30', created_at: null },
    { id: 'i2', vehicle_id: 'v3', plan_id: 'plan1', start_date: '2026-02-01', end_date: null, created_at: null },
  ],
}

const recordWrite = vi.fn()

vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'range', 'limit', 'or', 'lte', 'is']) {
      builder[m] = () => builder
    }
    for (const m of ['insert', 'update', 'upsert', 'delete']) {
      builder[m] = () => {
        recordWrite(m)
        return builder
      }
    }
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve({ data: rows, error: null, count: rows.length }).then(onFulfilled, onRejected)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(TABLE_ROWS[table] ?? []),
    },
  }
})

const USERS = [
  { id: 'u2', email: null, name: 'Tristen', role: 'master_technician', notes: null, phone: null },
  { id: 'u3', email: null, name: 'Danielle', role: 'assistant', notes: null, phone: null },
]

afterEach(cleanup)

describe('PeopleVehiclesTab selected vehicle actions', () => {
  afterEach(() => vi.unstubAllGlobals())

  async function openVehicle(width: number) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 640px)' && width <= 640,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    await renderSettled(<PeopleVehiclesTab users={USERS} />, {
      loaded: () => screen.findByText('2019 Ram ProMaster'),
    })
    fireEvent.click(screen.getByText('2019 Ram ProMaster'))
    await screen.findByText('Change battery')
    const log = screen.getByRole('button', { name: 'Log service' })
    // The maintenance tasks also have Edit buttons.
    const row = log.parentElement!
    return { row, log, edit: within(row).getByRole('button', { name: 'Edit' }) }
  }

  it.each([320, 390, 640, 641, 1280])('sizes only Edit and Log service on phones (%i px)', async (width) => {
    const { row, log, edit } = await openVehicle(width)
    const phone = width <= 640
    expect(row.style.flexWrap).toBe('wrap')
    expect(row.style.gap).toBe('0.4rem')
    expect(row.style.alignItems).toBe(phone ? 'center' : '')
    for (const button of within(row).getAllByRole('button')) {
      const minimum = phone && (button === edit || button === log) ? '44px' : ''
      expect(button.style.minHeight).toBe(minimum)
      expect(button.style.minWidth).toBe(minimum)
    }
  })

  it.each(['Edit', 'Log service'])('keeps keyboard focus in %s until Cancel and returns to the opener', async (action) => {
    const { log, edit } = await openVehicle(375)
    const opener = action === 'Edit' ? edit : log
    opener.focus()
    fireEvent.click(opener)
    const dialog = screen.getByRole('dialog')
    expect(document.activeElement).toBe(dialog)
    if (action === 'Log service') {
      expect(dialog.style.overflowY).toBe('auto')
      expect(dialog.style.maxHeight).toBeTruthy()
    }
    const first = dialog.querySelector<HTMLElement>('button, select')!
    const buttons = within(dialog).getAllByRole('button')
    const last = buttons[buttons.length - 1]!
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(document.activeElement).toBe(opener)
  })

  it('opens the vehicle and service forms and discards both drafts without writing', async () => {
    const { log, edit } = await openVehicle(375)
    recordWrite.mockClear()
    const dialog = () => within(screen.getByRole('dialog'))
    const cancel = () => {
      fireEvent.click(dialog().getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('dialog')).toBeNull()
    }
    fireEvent.click(edit)
    expect(dialog().getByRole('heading', { name: 'Edit vehicle' })).toBeTruthy()
    fireEvent.change(dialog().getByDisplayValue('ProMaster'), { target: { value: 'Draft model' } })
    cancel()
    fireEvent.click(edit)
    expect(dialog().getByDisplayValue('ProMaster')).toBeTruthy()
    cancel()

    fireEvent.click(log)
    expect(dialog().getByRole('heading', { name: 'Log service' })).toBeTruthy()
    const mileage = () => dialog().getByPlaceholderText<HTMLInputElement>('Needed for oil-due tracking')
    fireEvent.change(mileage(), { target: { value: '142100' } })
    fireEvent.change(dialog().getByRole('spinbutton'), { target: { value: '89' } })
    cancel()
    fireEvent.click(log)
    expect(mileage().value).toBe('')
    expect(dialog().getByRole<HTMLInputElement>('spinbutton').value).toBe('')
    cancel()
    expect(recordWrite).not.toHaveBeenCalled()
  })
})

describe('PeopleVehiclesTab fleet board', () => {
  it('renders cards with holder + freshness and opens the ledger panel with quick entry', async () => {
    renderWithProviders(<PeopleVehiclesTab users={USERS} />)

    // Board: both vehicles render as cards; the held one shows its holder, the
    // other shows Unassigned + amber chips in the summary row.
    expect(await screen.findByText('2019 Ram ProMaster')).toBeTruthy()
    expect(screen.getByText('2024 Chevy Silverado')).toBeTruthy()
    expect(screen.getByText('Tristen')).toBeTruthy()
    expect(screen.getByText('Unassigned')).toBeTruthy()
    expect(screen.getByText('3 vehicles')).toBeTruthy()
    expect(await screen.findByText(/121,480 mi · today/)).toBeTruthy()
    // Fleet strip (v2.2169): to-dos are rows (count + label), the two catch-up rows are buttons.
    expect(screen.getByTestId('fleet-attn-unassigned').textContent).toMatch(/^1\s*unassigned$/)
    expect(screen.getByRole('button', { name: '2 need a reading' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Hand off' }).length).toBe(2)
    expect(screen.getAllByRole('button', { name: 'Assign' }).length).toBe(1)

    // Motor pool (fleet phase 6): the board groups Active vs Inactive; the
    // parked card reads Motor pool (calm, dated) while Unassigned stays amber,
    // and the summary counts the pool separately.
    expect(screen.getByText('Active (1)')).toBeTruthy()
    expect(screen.getByText('Inactive (2)')).toBeTruthy()
    expect(screen.getByText('Motor pool')).toBeTruthy()
    expect(screen.getByText(/parked since/)).toBeTruthy()
    expect(screen.getByText('1 in motor pool')).toBeTruthy()

    // Insurance (fleet phase 5): the covered card names its plan with the on
    // date, the lapsed one shows the amber line with the off date, the summary
    // row counts it, and the header offers the plans manager. The parked-but-
    // covered card carries the "still insured while parked" nudge.
    expect(screen.getAllByText('Progressive Commercial').length).toBe(2)
    expect(screen.getAllByText(/on plan since/).length).toBe(2)
    expect(screen.getByText('Not on insurance')).toBeTruthy()
    expect(screen.getByText(/off since/)).toBeTruthy()
    expect(screen.getByTestId('fleet-attn-uninsured').textContent).toMatch(/^1\s*not on insurance$/)
    expect(screen.getByText(/still insured while parked/)).toBeTruthy()

    // Maintenance tasks (fleet phase 8): the card wears an open-task chip and
    // the summary row totals them (completed t3 doesn't count).
    expect(screen.getByText('2 tasks')).toBeTruthy()
    expect(screen.getByRole('button', { name: '2 maintenance tasks' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Insurance plans' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add to plan' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Change' }).length).toBe(2)

    // Odometer history sheet (v2.2172): the card's reading line opens it without opening the panel.
    fireEvent.click(screen.getByRole('button', { name: 'Odometer history for 2019 Ram ProMaster' }))
    expect(await screen.findByRole('dialog', { name: 'Odometer history' })).toBeTruthy()
    expect(await screen.findByText('first reading')).toBeTruthy()
    expect(screen.getByText('121,480 mi')).toBeTruthy()
    // Add a reading from the sheet: the button enables once miles are typed, saves, and clears the box.
    const addBox = screen.getByLabelText("Today's odometer reading") as HTMLInputElement
    expect((screen.getByRole('button', { name: 'Add reading' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(addBox, { target: { value: '121,900' } })
    expect((screen.getByRole('button', { name: 'Add reading' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Add reading' }))
    await waitFor(() => expect(addBox.value).toBe(''))
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!)

    // Click through to the panel: quick odometer entry + ledger rows appear.
    fireEvent.click(screen.getByText('2019 Ram ProMaster'))
    expect(await screen.findByText('Current odometer')).toBeTruthy()
    expect(screen.getByPlaceholderText('Miles')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save reading' })).toBeTruthy()
    expect(screen.getByText('Ledger')).toBeTruthy()
    expect(await screen.findByText('Reading entered by Danielle')).toBeTruthy()
    expect(screen.getByText('Assigned to Tristen')).toBeTruthy()
    expect(screen.getByRole('button', { name: '← All vehicles' })).toBeTruthy()

    // v2.1645: service stream — the Log service action, the ledger row with
    // note + cost, and the oil chip derived from last oil change vs latest
    // reading (115,000 + 5,000 interval vs 121,480 → overdue 1,480).
    expect(screen.getByRole('button', { name: 'Log service' })).toBeTruthy()
    expect(screen.getByText(moneyText('Oil change · Tune 5 · $89.00'))).toBeTruthy()
    expect(screen.getAllByText('Oil overdue 1,480 mi').length).toBeGreaterThan(0)

    // v2.1647: problem reports — Report problem action, the Open problems
    // block with severity chip + Resolve, and the ledger's Problem row.
    expect(screen.getByRole('button', { name: 'Report problem' })).toBeTruthy()
    expect(screen.getByText('Open problems (1)')).toBeTruthy()
    expect(screen.getByText('Needs service')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeTruthy()
    expect(screen.getByText('Brakes grinding front left — reported by Tristen')).toBeTruthy()

    // Maintenance section: open tasks with assignee/unassigned chips, the
    // assign + create-from-problem entry points, the add-task input, and the
    // completed task's ledger row.
    expect(screen.getByText('Maintenance (2 open)')).toBeTruthy()
    expect(screen.getByText('Change battery')).toBeTruthy()
    expect(screen.getByText(/Tristen · due/)).toBeTruthy()
    expect(screen.getByText('Fix door handle')).toBeTruthy()
    expect(screen.getByText(/from problem report/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Assign' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reassign' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Create task' })).toBeTruthy()
    expect(screen.getByLabelText('New maintenance task')).toBeTruthy()
    expect(screen.getByText('Task done · Rotate tires — by Tristen')).toBeTruthy()
  })
})

describe('PeopleVehiclesTab empty states (punch list #184, sweep C)', () => {
  const emptyText = () => document.querySelector('[data-empty-state]')?.textContent ?? null

  it('a search with no match quotes it, and Clear the search brings the cards back', async () => {
    renderWithProviders(<PeopleVehiclesTab users={USERS} />)
    expect(await screen.findByText('2019 Ram ProMaster')).toBeTruthy()
    const search = screen.getByPlaceholderText('Search vehicles or people') as HTMLInputElement
    fireEvent.change(search, { target: { value: 'zzzz' } })
    expect(emptyText()).toBe('No vehicles match ‘zzzz’. Clear the search')
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(search.value).toBe('')
    expect(screen.getByText('2019 Ram ProMaster')).toBeTruthy()
  })

  it('no vehicle at all offers + Add Vehicle, which opens Add vehicle', async () => {
    const saved = TABLE_ROWS.vehicles ?? []
    TABLE_ROWS.vehicles = []
    try {
      renderWithProviders(<PeopleVehiclesTab users={USERS} />)
      await waitFor(() => expect(emptyText()).toBe('No vehicles yet. + Add Vehicle adds the first.'))
      fireEvent.click(document.querySelector('[data-empty-state] button') as HTMLButtonElement)
      expect(await screen.findByRole('heading', { name: 'Add vehicle' })).toBeTruthy()
    } finally {
      TABLE_ROWS.vehicles = saved
    }
  })
})

// Punch list #519: the empty lines' presses stood 21 to 24 px on a phone and the toolbar's 36.
describe('PeopleVehiclesTab on a phone: the presses around the list', () => {
  it('the tab carries the phone rule, and the empty line’s press and the strip’s links are inside it', async () => {
    const saved = TABLE_ROWS.vehicles ?? []
    TABLE_ROWS.vehicles = []
    try {
      const { container } = renderWithProviders(<PeopleVehiclesTab users={USERS} />)
      await waitFor(() => expect(document.querySelector('[data-empty-state] button')).toBeTruthy())
      const tab = container.querySelector('[data-vehicles-tab]')!
      expect(tab.hasAttribute('data-pay-window')).toBe(true)
      const css = container.querySelector('style')!.textContent!
      expect(css).toContain('[data-pay-window] button { min-height: 44px !important; }')
      expect(css).toContain("[data-pay-window] input:not([type='checkbox']):not([type='radio']):not([type='file']) { min-height: 44px; box-sizing: border-box; }")
      for (const press of document.querySelectorAll('[data-empty-state] button')) expect(tab.contains(press)).toBe(true)
      expect(tab.contains(screen.getByPlaceholderText('Search vehicles or people'))).toBe(true)
      // Insurance plans sits in a line of facts: it grows inside the line.
      const plans = screen.getByRole('button', { name: 'Insurance plans' })
      expect(tab.contains(plans)).toBe(true)
      expect(plans.hasAttribute('data-press-in-line')).toBe(true)
      // A window the tab opens is drawn outside the tab, so it carries the mark itself.
      fireEvent.click(screen.getAllByRole('button', { name: '+ Add Vehicle' })[0]!)
      expect(await screen.findByRole('heading', { name: 'Add vehicle' })).toBeTruthy()
      expect(screen.getByRole('dialog').hasAttribute('data-pay-window')).toBe(true)
    } finally {
      TABLE_ROWS.vehicles = saved
    }
  })
})
